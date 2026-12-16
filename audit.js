// THE AUDIT PAGE: everything Job Genie recorded, in one place, and one
// file with all of it.
//
// The timeline merges the audit log (audit-log.js, written by every part
// of the extension) with the older logs that still exist on their own:
// the popup tracer (jg-trace.js), the debug logger's lists, and the
// follow-up and submission records. "Export everything" adds every
// setting and stored record, the last CV and cover letter text and the
// checks run on them, and the system details, with passwords, tokens, API
// keys and file contents taken out.
(function (root) {
  'use strict';

  // Never in an export: these hold a credential whatever their shape.
  const SECRET_STORE = /^(jg_ats_account|workday_password|followup_oauth_token|enrichment_config|ats_session|jg_vault.*|uws_.*licen[cs]e.*|.*_api_key|openai_.*key|kimi_.*key|apollo_.*key)$/i;
  const SECRET_KEY = /(pass(word)?|token|api_?key|secret|authorization|credential|bearer|refresh|cookie|sealed|licen[cs]e_?key)/i;
  const SECRET_VAL = /^(Bearer\s+|ya29\.|sk-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{10,})/;
  const BASE64 = /^(?:data:[^,]*,)?[A-Za-z0-9+/=\r\n]{2000,}$/;

  function clean(v, depth) {
    const d = depth || 0;
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') {
      if (SECRET_VAL.test(v)) return '[hidden]';
      if (BASE64.test(v)) return '[file data, ' + Math.round(v.length * 0.75 / 1024) + ' KB, not included]';
      return v.length > 60000 ? v.slice(0, 60000) + '... (' + v.length + ' chars)' : v;
    }
    if (typeof v !== 'object') return v;
    if (d > 12) return '[...]';
    if (Array.isArray(v)) return v.map((x) => clean(x, d + 1));
    const out = {};
    for (const k of Object.keys(v)) out[k] = SECRET_KEY.test(k) ? '[hidden]' : clean(v[k], d + 1);
    return out;
  }

  // The older logs, as timeline entries.
  function fromOther(all) {
    const out = [];
    const t = all.jg_trace;
    if (t && Array.isArray(t.trace)) {
      const base = Date.parse(t.exportedAt) || Date.now();
      const last = t.trace.length ? t.trace[t.trace.length - 1].ms || 0 : 0;
      for (const e of t.trace) {
        const lvl = /error|throw|fail/i.test(e.event) ? 'error' : 'info';
        if (lvl !== 'error') continue;
        out.push({ at: base - (last - (e.ms || 0)), level: lvl, where: 'popup', area: e.scope || 'trace', what: e.event, details: e.data });
      }
    }
    for (const key of ['ats_error_logs', 'ats_debug_logs', 'ats_auto_tailor_logs']) {
      for (const e of [].concat(all[key] || [])) {
        const lvl = e.level === 'error' ? 'error' : e.level === 'warn' ? 'warning' : e.level === 'success' ? 'success' : 'info';
        out.push({ at: e.ts || Date.parse(e.timestamp) || 0, level: lvl, where: 'page', area: e.event || 'log', what: e.message || e.event || '', details: e.data, site: e.url ? String(e.url).replace(/^https?:\/\//, '').slice(0, 80) : '' });
      }
    }
    const sent = all.followup_sent_log || {};
    for (const k of Object.keys(sent)) out.push({ at: Date.parse(sent[k].at) || 0, level: sent[k].pending ? 'info' : 'success', where: 'follow-up', area: 'follow-up', what: sent[k].pending ? 'Follow-up opened in Gmail, not sent yet' : 'Follow-up email sent', details: Object.assign({ posting: k }, sent[k]) });
    const sub = all.jg_submitted || {};
    for (const k of Object.keys(sub)) out.push({ at: Number(sub[k]) || 0, level: 'success', where: 'apply', area: 'apply', what: 'Application submitted and confirmed by the site', details: { posting: k } });
    return out;
  }

  async function load() {
    const all = await chrome.storage.local.get(null);
    const audit = [].concat(all.jg_audit || []);
    // The same event recorded twice (the audit log and an older record):
    // once, by what happened and to which posting.
    const keyOf = (e) => e.what + '|' + ((e.details && e.details.posting) || e.at);
    const seen = new Set(audit.map(keyOf));
    const merged = audit.concat(fromOther(all).filter((e) => !seen.has(keyOf(e)))).filter((e) => e.at).sort((a, b) => b.at - a.at);
    return { all, entries: merged };
  }

  const fmt = (t) => { const d = new Date(t); return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const jobOf = (e) => (e.details && (e.details.job || e.details.posting || e.details.url)) || e.site || '';

  // The same problem, grouped: its words with the numbers taken out.
  function problems(entries) {
    const groups = new Map();
    for (const e of entries) {
      if (e.level !== 'error' && e.level !== 'warning') continue;
      const key = e.level + '|' + e.area + '|' + String(e.what).replace(/\d+/g, '#').slice(0, 140);
      const g = groups.get(key) || { n: 0, last: 0, e };
      g.n++; if (e.at > g.last) { g.last = e.at; g.e = e; }
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => (b.e.level === 'error') - (a.e.level === 'error') || b.n - a.n);
  }

  function summary(state) {
    const { entries, all } = state;
    const day = entries.filter((e) => Date.now() - e.at < 86400000);
    const count = (lvl, list) => list.filter((e) => e.level === lvl).length;
    const lines = [
      'Job Genie audit summary',
      'Version ' + chrome.runtime.getManifest().version + ', ' + new Date().toISOString(),
      'Last 24 hours: ' + count('error', day) + ' errors, ' + count('warning', day) + ' warnings, ' + count('success', day) + ' done',
      'Applications confirmed: ' + Object.keys(all.jg_submitted || {}).length + ', follow-ups sent: ' + Object.values(all.followup_sent_log || {}).filter((e) => e && !e.pending).length,
      '',
      'Problems (most frequent first):',
    ];
    for (const g of problems(entries).slice(0, 25)) lines.push('  ' + g.n + 'x  [' + g.e.level + '] ' + g.e.where + ' / ' + g.e.area + ': ' + g.e.what + '  (last ' + fmt(g.last) + ')');
    return lines.join('\n');
  }

  /** One file with everything, credentials and file contents taken out. */
  async function exportAll() {
    const { all, entries } = await load();
    let scripts = [], platform = null;
    try { scripts = (await chrome.scripting.getRegisteredContentScripts()).map((s) => ({ id: s.id, files: s.js, matches: (s.matches || []).length })); } catch (e) {}
    try { platform = await chrome.runtime.getPlatformInfo(); } catch (e) {}
    const storage = {};
    for (const k of Object.keys(all).sort()) storage[k] = SECRET_STORE.test(k) ? '[hidden]' : clean(all[k]);
    const m = chrome.runtime.getManifest();
    const docs = all.ats_lastGeneratedDocuments || {};
    const report = {
      what: 'Job Genie full audit export. Passwords, tokens, API keys and file contents are removed.',
      exportedAt: new Date().toISOString(),
      version: m.version,
      system: { userAgent: navigator.userAgent, language: navigator.language, platform, extensionId: chrome.runtime.id,
        permissions: m.permissions, hostPermissions: m.host_permissions, contentScripts: (m.content_scripts || []).map((c) => ({ files: c.js, matches: c.matches.length })), registeredScripts: scripts },
      summary: summary({ entries, all }),
      problems: problems(entries).map((g) => ({ times: g.n, last: new Date(g.last).toISOString(), level: g.e.level, where: g.e.where, area: g.e.area, what: g.e.what, details: g.e.details })),
      timeline: entries.map((e) => Object.assign({}, e, { time: new Date(e.at).toISOString() })),
      lastDocuments: clean({ job: all.ats_lastJob, cv: docs.cv || all.cvText, coverLetter: docs.coverLetter || all.coverLetterText, matchScore: docs.matchScore,
        checks: docs.recruiterAudit, files: { cv: docs.cvFileName || all.cvFileName, cover: docs.coverFileName || all.coverFileName } }),
      storage,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'JobGenie_Audit_v' + m.version + '_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return report;
  }

  // ---- the page
  let state = null, level = 'all';
  const toast = (msg) => { const t = document.getElementById('toast'); if (!t) return; t.textContent = msg; t.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => (t.style.display = 'none'), 2500); };

  function render() {
    if (!state || typeof document === 'undefined') return;
    const { entries, all } = state;
    const day = entries.filter((e) => Date.now() - e.at < 86400000);
    const n = (lvl) => day.filter((e) => e.level === lvl).length;
    document.getElementById('meta').textContent = 'Version ' + chrome.runtime.getManifest().version + ' - ' + entries.length + ' entries';
    document.getElementById('cards').innerHTML = [
      [n('error'), 'errors, last 24 hours'], [n('warning'), 'warnings, last 24 hours'], [n('success'), 'steps done, last 24 hours'],
      [Object.keys(all.jg_submitted || {}).length, 'applications confirmed'], [Object.values(all.followup_sent_log || {}).filter((e) => e && !e.pending).length, 'follow-ups sent'],
      [Object.keys(all.jg_pending_attach || {}).length, 'files waiting for a field'],
    ].map(([v, l]) => '<div class="card"><b>' + v + '</b><span>' + l + '</span></div>').join('');

    const probs = problems(entries).slice(0, 60);
    document.getElementById('problems').innerHTML = probs.length ? probs.map((g) => '<tr><td>' + g.n + 'x</td><td class="when">' + fmt(g.last) + '</td><td>' + esc(g.e.where + ' / ' + g.e.area) + '</td><td><span class="lvl ' + g.e.level + '">' + g.e.level + '</span> ' + esc(g.e.what) + '</td></tr>').join('')
      : '<tr><td colspan="4" class="empty">No problems recorded.</td></tr>';

    const jobs = entries.filter((e) => /^(tailor|attach|apply|follow-up|autopilot|checks)$/.test(e.area)).slice(0, 150);
    document.getElementById('jobs').innerHTML = jobs.length ? jobs.map((e) => '<tr><td class="when">' + fmt(e.at) + '</td><td><span class="lvl ' + e.level + '">' + e.level + '</span> ' + esc(e.what) + '</td><td>' + esc(jobOf(e)).slice(0, 120) + '</td></tr>').join('')
      : '<tr><td colspan="3" class="empty">No jobs recorded yet.</td></tr>';

    const areaSel = document.getElementById('area');
    const areas = [...new Set(entries.map((e) => e.area))].sort();
    const chosen = areaSel.value;
    areaSel.innerHTML = '<option value="">Every part</option>' + areas.map((a) => '<option' + (a === chosen ? ' selected' : '') + '>' + esc(a) + '</option>').join('');
    const range = Number(document.getElementById('range').value) || 0;
    const q = document.getElementById('q').value.trim().toLowerCase();
    const shown = entries.filter((e) => (level === 'all' || e.level === level) && (!chosen || e.area === chosen) && (!range || Date.now() - e.at < range)
      && (!q || JSON.stringify(e).toLowerCase().includes(q))).slice(0, 1500);
    document.getElementById('rows').innerHTML = shown.length ? shown.map((e, i) => '<tr class="row" data-i="' + i + '"><td class="when">' + fmt(e.at) + '</td><td><span class="lvl ' + e.level + '">' + e.level + '</span></td><td>' + esc(e.where) + '</td><td>' + esc(e.area) + '</td><td>' + esc(e.what) + '</td><td>' + esc(e.site || '').slice(0, 60) + '</td></tr>'
      + '<tr class="det" data-for="' + i + '" style="display:none"><td></td><td colspan="5"><pre class="details">' + esc(JSON.stringify({ details: e.details, version: e.v, time: new Date(e.at).toISOString() }, null, 2)) + '</pre></td></tr>').join('')
      : '<tr><td colspan="6" class="empty">Nothing matches.</td></tr>';
  }

  async function refresh() { state = await load(); render(); }

  if (typeof document !== 'undefined' && document.getElementById('rows')) {
    document.getElementById('exportAll').addEventListener('click', async () => { await exportAll(); toast('Exported: one file with everything, passwords and keys removed.'); });
    document.getElementById('copySummary').addEventListener('click', async () => { await navigator.clipboard.writeText(summary(state || await load())); toast('Summary copied.'); });
    document.getElementById('refresh').addEventListener('click', refresh);
    document.getElementById('clearLog').addEventListener('click', async () => { if (confirm('Empty the audit log? Exports made before stay as they are.')) { await root.JGAudit.clear(); refresh(); } });
    document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { level = b.dataset.level; document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b)); render(); }));
    for (const id of ['area', 'range']) document.getElementById(id).addEventListener('change', render);
    document.getElementById('q').addEventListener('input', render);
    document.getElementById('rows').addEventListener('click', (ev) => {
      const tr = ev.target.closest('tr.row'); if (!tr) return;
      const det = document.querySelector('tr.det[data-for="' + tr.dataset.i + '"]'); if (det) det.style.display = det.style.display === 'none' ? '' : 'none';
    });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.jg_audit || ch.jg_submitted || ch.followup_sent_log)) { clearTimeout(refresh._t); refresh._t = setTimeout(refresh, 800); } });
    refresh();
  }

  root.JGAuditPage = { load, exportAll, summary, problems, clean, fromOther, SECRET_STORE };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JGAuditPage;
})(typeof globalThis !== 'undefined' ? globalThis : this);
