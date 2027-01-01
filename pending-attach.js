// THE CV AND LETTER ATTACH WHEN THE UPLOAD FIELD APPEARS.
//
// Tailoring takes a minute or two, and the attach ran once, at the end. If
// the form was not on the page yet (you were on the job description, the
// form opens after "Apply", it is the next page, or it was still
// loading), the documents were tailored and never attached, with nothing
// to say so. Now any document that did not attach is kept against the
// job's tab, and the page is watched: the moment an upload field for it
// appears (on this page or a page the tab moves to on the same site or an
// application site), it is attached, once. The watch ends when both are
// attached, the tab closes, or after 20 minutes.
//
// Runs in the background worker, so it does not need the popup open.
(function (root) {
  'use strict';

  const KEY = 'jg_pending_attach';
  const TTL = 20 * 60 * 1000;
  // Where a careers page sends you to apply.
  const ATS_HOST = /(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|myworkdaysite\.com|workday\.com|smartrecruiters\.com|workable\.com|icims\.com|jobvite\.com|bamboohr\.com|teamtailor\.com|recruitee\.com|personio\.(?:de|com)|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com|breezy\.hr|applytojob\.com|pinpointhq\.com|rippling\.com|dover\.com|homerun\.co|comeet\.com|join\.com|jazzhr\.com|gem\.com|eightfold\.ai|avature\.net)$/i;

  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
  const siteOf = (h) => String(h || '').split('.').slice(-2).join('.');
  function allowed(entry, url) {
    const h = hostOf(url);
    if (!h || /^chrome|^about|^edge/.test(String(url))) return false;
    const sameSite = siteOf(h) === siteOf(entry.host);
    if (!sameSite && !ATS_HOST.test(h)) return false;
    return !movedOn(entry, url);
  }
  // The tab is on another job now (LazyApply moved it on, or you opened
  // the next one): the CV tailored for the first job never goes there.
  // A careers page that hands you to its ATS is the same job, whatever
  // number the ATS gives it.
  function movedOn(entry, url) {
    const Q = root.BulkQueue;
    const h = hostOf(url);
    // LazyApply's tab: another site is the next job, which makes its own CV.
    if (entry.lazy && entry.host && siteOf(h) !== siteOf(entry.host)) return true;
    if (!Q || !Q.anotherPosting || !entry.url) return false;
    const near = siteOf(h) === siteOf(entry.host) || (ATS_HOST.test(h) && ATS_HOST.test(entry.host));
    return near && Q.anotherPosting(entry.url, url);
  }

  async function all() { try { return (await chrome.storage.local.get([KEY]))[KEY] || {}; } catch (e) { return {}; } }
  async function save(map) { try { await chrome.storage.local.set({ [KEY]: map }); } catch (e) {} }
  // One change at a time, so two "attached" notes never overwrite each other.
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));

  // What runs in each frame of the page: watch for the field, attach once.
  function watch(cfg) {
    const A = window.JobGenieAttachments;
    if (!A) return { armed: false };
    const W = window.__jgPendingAttach || (window.__jgPendingAttach = { docs: {}, until: 0, busy: false, timer: null, obs: null });
    Object.assign(W.docs, cfg.docs);
    W.until = cfg.until;
    if (W.timer) return { armed: true, kinds: Object.keys(W.docs) };
    const labelOf = (el) => {
      const parts = [el.getAttribute('aria-label') || '', el.name || '', el.id || '', el.getAttribute('accept') || ''];
      if (el.id) { try { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) parts.push(l.textContent || ''); } catch (e) {} }
      const wrap = el.closest('label'); if (wrap) parts.push(wrap.textContent || '');
      let p = el.parentElement;
      for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
        if (p.querySelectorAll('input[type="file"]').length > 1) break;
        parts.push((p.textContent || '').slice(0, 240));
      }
      return parts.join(' ').toLowerCase();
    };
    // A picture upload (profile photo) is never the CV or the letter.
    const picture = (el) => {
      const acc = String(el.getAttribute('accept') || '').toLowerCase();
      if (acc && /image\/|\.(png|jpe?g|gif|webp|heic|bmp)\b/.test(acc) && !/pdf|doc|rtf|odt|txt|application\/|\*\/\*/.test(acc)) return true;
      const t = labelOf(el);
      return /(^|[^a-z])(photo|photograph|picture|headshot|avatar|portrait|selfie)([^a-z]|$)/.test(t) && !/resume|résumé|\bcv\b|curriculum|cover/.test(t);
    };
    const kindOf = (el) => { if (picture(el)) return ''; const t = labelOf(el); return /cover|letter of (?:motivation|interest|application)|motivation(?:al)?[\s_-]*(?:letter|statement)|anschreiben|(?:motivations|bewerbungs)schreiben|lettre de (?:motivation|candidature)|carta de (?:presentaci|motivaci|apresenta|motiva)|lettera di (?:presentazione|motivazione)|motivatiebrief|list motywacyjny|personligt brev/.test(t) ? 'cover' : /resume|résumé|\bcv\b|curriculum|lebenslauf/.test(t) ? 'cv' : ''; };
    const fileOf = (d) => {
      const bin = atob(String(d.b64).split(',').pop());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new File([bytes], d.name, { type: /\.pdf$/i.test(d.name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', lastModified: Date.now() });
    };
    // PDF only (Max, 14 Dec 2026): nothing else goes in its place.
    const filesOf = (d) => (d.pdf && d.pdf.b64 ? { file: fileOf(d.pdf), alternatives: [] } : { file: fileOf(d), alternatives: [] });
    const namesOf = (d) => [d.name].concat(d.pdf && d.pdf.name ? [d.pdf.name] : []);
    // Told twice: a page that moves on straight after the attach can drop
    // the first note.
    // Written to storage straight from the page as well, which survives
    // the page leaving at once.
    const told = (kind) => {
      try { chrome.storage.local.set({ ['jg_pa_done_' + cfg.tabId + '_' + kind]: Date.now() }); } catch (e) {}
      try { chrome.runtime.sendMessage({ action: 'JG_PENDING_ATTACH_DONE', kind }).catch(() => {}); } catch (e) {}
    };
    const stop = () => { clearInterval(W.timer); W.timer = null; if (W.obs) W.obs.disconnect(); W.obs = null; };
    // The job this page showed when the watch began (BulkQueue.postingId,
    // repeated here because this runs inside the page). A page that swaps
    // in another job without reloading ends the watch.
    const jobOf = (href) => {
      try {
        const u = new URL(href);
        const q = u.searchParams.get('gh_jid') || u.searchParams.get('jobId') || u.searchParams.get('jobid') || u.searchParams.get('currentJobId');
        if (q) return q.toLowerCase();
        const m = u.pathname.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || u.pathname.match(/_((?:J?R|REQ)[-_]?\d{3,})(?=$|[/?#])/i) || u.pathname.match(/\/(\d{5,})(?=$|[/?#-])/);
        return m ? (m[1] || m[0]).toLowerCase() : '';
      } catch (e) { return ''; }
    };
    if (!W.job) W.job = jobOf(location.href);
    const tick = async () => {
      if (W.busy) return;
      const now = jobOf(location.href);
      if (W.job && now && now !== W.job) { W.docs = {}; stop(); return; }
      if (Date.now() > W.until || !Object.keys(W.docs).length) { stop(); return; }
      const inputs = Array.from(document.querySelectorAll('input[type="file"]')).filter((el) => !(A.isForeignUi && A.isForeignUi(el)));
      if (!inputs.length) return;
      W.busy = true;
      try {
        for (const kind of Object.keys(W.docs)) {
          const d = W.docs[kind];
          // Already holding this file (the popup's attach worked after all).
          if (inputs.some((el) => Array.from(el.files || []).some((f) => namesOf(d).includes(f.name)))) { delete W.docs[kind]; told(kind); continue; }
          // Workday empties its file box once the file is up and shows the
          // name instead (6 Dec 2026): a file the page already names is in,
          // and is never sent a second time.
          const shown = String((document.body && document.body.innerText) || '');
          if (/myworkday(jobs|site)\.com$|workday\.com$/i.test(location.hostname) && namesOf(d).some((n) => n && shown.includes(n))) { delete W.docs[kind]; told(kind); continue; }
          const matches = (el) => kindOf(el) === kind || (kind === 'cv' && inputs.length === 1 && kindOf(el) !== 'cover' && !picture(el));
          if (!inputs.some(matches)) continue;
          // The field holding the file is the attach, whether or not the
          // page shows a sign of it, and the note goes the moment it does:
          // the page may move on before the confirmation wait is over.
          const holds = () => Array.from(document.querySelectorAll('input[type="file"]')).some((el) => Array.from(el.files || []).some((f) => namesOf(d).includes(f.name)));
          let noted = false;
          const note = () => { if (noted) return; noted = true; delete W.docs[kind]; told(kind); };
          window.__JG_FILE_ATTACH_AUTHORISED__ = true;
          let r = null;
          // Noted in the same moment the field takes the file (its change
          // event), so a page that moves on at once cannot lose it. The
          // timer is the backstop for a site that sends no event.
          const onChange = () => { if (holds()) note(); };
          document.addEventListener('change', onChange, true);
          document.addEventListener('input', onChange, true);
          const watchHold = setInterval(onChange, 50);
          try { const o = filesOf(d); r = await A.replace({ doc: document, file: o.file, alternatives: o.alternatives, kind, matches }); } catch (e) { r = null; } finally {
            window.__JG_FILE_ATTACH_AUTHORISED__ = false; clearInterval(watchHold);
            document.removeEventListener('change', onChange, true); document.removeEventListener('input', onChange, true);
          }
          if ((r && r.success) || holds()) note();
        }
      } finally { W.busy = false; }
      if (!Object.keys(W.docs).length) stop();
    };
    W.timer = setInterval(tick, 1500);
    try {
      let t = null;
      W.obs = new MutationObserver(() => { clearTimeout(t); t = setTimeout(tick, 300); });
      W.obs.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(tick, 50);
    return { armed: true, kinds: Object.keys(W.docs) };
  }

  // KEPT ATTACHED (Align, 6 Nov). Another autofill tool pressed "Enter
  // manually" on the cover letter after Job Genie attached it, which drops
  // the file, and the application went without it. For two minutes after
  // the attach, a file that leaves its box is attached again, twice at
  // most per file, so two tools can never take turns forever. Runs in the
  // page, after document-attachments.js.
  function keepAttached(cfg) {
    const A = window.JobGenieAttachments;
    if (!A || !cfg || !cfg.docs) return { kept: false };
    // ONLY ON THE JOB IT WENT INTO (IRIS, 31 Dec 2026). Put back "for two
    // minutes" without a look at the page: LazyApply had moved the tab on to
    // the next job, whose empty Resume box got the last job's CV, and it was
    // sent. The page must still be the one the file was attached on.
    const jobOf = (href) => {
      try {
        const u = new URL(href);
        const q = u.searchParams.get('gh_jid') || u.searchParams.get('jobId') || u.searchParams.get('jobid') || u.searchParams.get('currentJobId');
        if (q) return q.toLowerCase();
        const m = u.pathname.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || u.pathname.match(/_((?:J?R|REQ)[-_]?\d{3,})(?=$|[/?#])/i)
          || u.pathname.match(/\/j\/([a-z0-9]{8,12})(?=$|\/)/i) || u.pathname.match(/\/p\/([0-9a-f]{10,})(?=$|[/-])/i) || u.pathname.match(/\/o\/([a-z0-9-]{4,})(?=$|\/)/i)
          || u.pathname.match(/\/(\d{5,})(?=$|[/?#-])/);
        return m ? (m[1] || m[0]).toLowerCase() : '';
      } catch (e) { return ''; }
    };
    const hostIn = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
    const anotherJob = () => {
      if (!cfg.page) return false;
      let top = true; try { top = window.top === window; } catch (e) { top = false; }
      if (top) { const a = jobOf(cfg.page), b = jobOf(location.href); return hostIn(cfg.page) !== location.hostname.toLowerCase() || !!(a && b && a !== b); }
      const up = location.ancestorOrigins; const around = up && up.length ? hostIn(up[up.length - 1]) : '';
      return !!around && around !== hostIn(cfg.page);
    };
    if (anotherJob()) return { kept: false, anotherJob: true };
    const K = window.__jgKeepAttached || (window.__jgKeepAttached = { docs: {}, tries: {}, timer: null, until: 0 });
    Object.assign(K.docs, cfg.docs);
    K.until = Date.now() + (cfg.ms || 120000);
    if (K.timer) return { kept: true };
    const labelOf = (el) => {
      const parts = [el.getAttribute('aria-label') || '', el.name || '', el.id || ''];
      if (el.id) { try { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) parts.push(l.textContent || ''); } catch (e) {} }
      let p = el.parentElement;
      for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
        if (p.querySelectorAll('input[type="file"]').length > 1) break;
        parts.push((p.textContent || '').slice(0, 240));
      }
      return parts.join(' ').toLowerCase();
    };
    // A picture upload (profile photo) is never the CV or the letter.
    const picture = (el) => {
      const acc = String(el.getAttribute('accept') || '').toLowerCase();
      if (acc && /image\/|\.(png|jpe?g|gif|webp|heic|bmp)\b/.test(acc) && !/pdf|doc|rtf|odt|txt|application\/|\*\/\*/.test(acc)) return true;
      const t = labelOf(el);
      return /(^|[^a-z])(photo|photograph|picture|headshot|avatar|portrait|selfie)([^a-z]|$)/.test(t) && !/resume|résumé|\bcv\b|curriculum|cover/.test(t);
    };
    const kindOf = (el) => { if (picture(el)) return ''; const t = labelOf(el); return /cover|letter of (?:motivation|interest|application)|motivation(?:al)?[\s_-]*(?:letter|statement)|anschreiben|(?:motivations|bewerbungs)schreiben|lettre de (?:motivation|candidature)|carta de (?:presentaci|motivaci|apresenta|motiva)|lettera di (?:presentazione|motivazione)|motivatiebrief|list motywacyjny|personligt brev/.test(t) ? 'cover' : /resume|résumé|\bcv\b|curriculum|lebenslauf/.test(t) ? 'cv' : ''; };
    const fileOf = (d) => {
      const bin = atob(String(d.b64).split(',').pop());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new File([bytes], d.name, { type: /\.pdf$/i.test(d.name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', lastModified: Date.now() });
    };
    // PDF only (Max, 14 Dec 2026): nothing else goes in its place.
    const filesOf = (d) => (d.pdf && d.pdf.b64 ? { file: fileOf(d.pdf), alternatives: [] } : { file: fileOf(d), alternatives: [] });
    const namesOf = (d) => [d.name].concat(d.pdf && d.pdf.name ? [d.pdf.name] : []);
    const shows = (name) => { const stem = String(name || '').replace(/\.[a-z0-9]+$/i, ''); const t = (document.querySelector('form') || document.body).textContent || ''; return !!stem && stem.length > 4 && (t.indexOf(name) !== -1 || t.indexOf(stem) !== -1); };
    let busy = false;
    const tick = async () => {
      if (busy) return;
      if (Date.now() > K.until || anotherJob()) { clearInterval(K.timer); K.timer = null; K.docs = {}; return; }
      busy = true;
      try {
        const inputs = Array.from(document.querySelectorAll('input[type="file"]')).filter((el) => !(A.isForeignUi && A.isForeignUi(el)));
        for (const kind of Object.keys(K.docs)) {
          const d = K.docs[kind];
          if ((K.tries[kind] || 0) >= 2) continue;
          const matches = (el) => kindOf(el) === kind || (kind === 'cv' && inputs.length === 1 && kindOf(el) !== 'cover' && !picture(el));
          const field = inputs.filter(matches);
          if (!field.length) continue;
          const holds = field.some((el) => Array.from(el.files || []).some((f) => namesOf(d).includes(f.name)));
          if (holds || namesOf(d).some(shows)) continue;
          K.tries[kind] = (K.tries[kind] || 0) + 1;
          window.__JG_FILE_ATTACH_AUTHORISED__ = true;
          try { const o = filesOf(d); await A.replace({ doc: document, file: o.file, alternatives: o.alternatives, kind, matches }); } catch (e) {} finally { window.__JG_FILE_ATTACH_AUTHORISED__ = false; }
        }
      } finally { busy = false; }
    };
    K.timer = setInterval(tick, 1500);
    return { kept: true };
  }

  // A lasting record of what attached in which tab, kept two hours after
  // the waiting list itself is gone (the follow-up reads it when the tab
  // has closed).
  const ATTACHED = 'jg_pa_attached';
  async function remember(tabId, kind, at) {
    try {
      const r = (await chrome.storage.local.get([ATTACHED]))[ATTACHED] || {};
      for (const k of Object.keys(r)) if (Date.now() - Math.max(...Object.values(r[k]).map(Number)) > 2 * 3600000) delete r[k];
      r[tabId] = Object.assign({}, r[tabId], { [kind]: at || Date.now() });
      await chrome.storage.local.set({ [ATTACHED]: r });
    } catch (e) {}
  }

  // The notes the pages wrote themselves, folded in.
  async function pageNotes(map, tabId) {
    const keys = ['cv', 'cover'].map((k) => 'jg_pa_done_' + tabId + '_' + k);
    let got = {};
    try { got = await chrome.storage.local.get(keys); } catch (e) {}
    const e = map[tabId];
    for (const k of ['cv', 'cover']) {
      const at = got['jg_pa_done_' + tabId + '_' + k];
      if (!at) continue;
      await remember(tabId, k, at);
      if (e) e.done = Object.assign({}, e.done, { [k]: at });
    }
    if (Object.keys(got).length) { try { await chrome.storage.local.remove(keys); } catch (err) {} }
    return e;
  }

  function arm(tabId) { return serial(() => armNow(tabId)); }
  async function armNow(tabId) {
    const map = await all();
    const e = await pageNotes(map, tabId);
    if (!e) return;
    const left = Object.keys(e.docs || {}).filter((k) => !(e.done || {})[k]);
    if (Date.now() - e.at > TTL || !left.length) { delete map[tabId]; await save(map); return; }
    await save(map);
    let tab = null;
    try { tab = await chrome.tabs.get(Number(tabId)); } catch (err) { delete map[tabId]; await save(map); return; }
    if (tab && movedOn(e, tab.url || '')) { delete map[tabId]; await save(map); return; }
    if (!tab || !allowed(e, tab.url || '')) return;
    const docs = {};
    for (const k of left) docs[k] = e.docs[k];
    try {
      await chrome.scripting.executeScript({ target: { tabId: Number(tabId), allFrames: true }, files: ['document-attachments.js'] });
      // Started, not waited on: the watch runs for minutes in the page, and
      // waiting on it held every later request in the queue behind it
      // (Workable, 4 Dec 2026: "Fill this form now" never came back).
      chrome.scripting.executeScript({ target: { tabId: Number(tabId), allFrames: true }, func: watch, args: [{ docs, until: e.at + TTL, tabId: Number(tabId) }] }).catch(() => {});
    } catch (err) { /* a page that cannot be scripted; tried again when it changes */ }
  }

  /** Keep the documents that did not attach, and watch the tab for their fields. */
  function register(tabId, entry) { return serial(() => store(tabId, entry)).then((r) => (r.armed ? arm(tabId).then(() => r) : r)); }
  async function store(tabId, entry) {
    if (!tabId || !entry || !entry.docs || !Object.keys(entry.docs).length) return { armed: false };
    const map = await all();
    for (const k of Object.keys(map)) if (Date.now() - (map[k].at || 0) > TTL) delete map[k];
    let lazy = false;
    try {
      const r = await chrome.scripting.executeScript({ target: { tabId: Number(tabId), frameIds: [0] }, func: () => Date.now() - Number(document.documentElement.getAttribute('data-lazyapply-run') || 0) < 70000 });
      lazy = !!(r && r[0] && r[0].result);
    } catch (e) {}
    map[tabId] = { at: Date.now(), host: hostOf(entry.url), url: entry.url || '', docs: entry.docs, done: {}, lazy };
    await save(map);
    return { armed: true };
  }

  function done(tabId, kind) { return serial(() => markDone(tabId, kind)); }
  async function markDone(tabId, kind) {
    const map = await all();
    const e = await pageNotes(map, tabId);
    if (!e) return;
    e.done = Object.assign({}, e.done, { [kind]: Date.now() });
    await remember(tabId, kind);
    if (Object.keys(e.docs).every((k) => e.done[k])) delete map[tabId];
    await save(map);
  }

  function install() {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg) return;
      if (msg.action === 'JG_PENDING_ATTACH') {
        register(msg.tabId, msg).then(sendResponse, () => sendResponse({ armed: false }));
        return true;
      }
      if (msg.action === 'JG_PENDING_ATTACH_DONE' && sender && sender.tab) {
        done(sender.tab.id, msg.kind);
      }
    });
    chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.status === 'complete') arm(tabId); });
    chrome.tabs.onRemoved.addListener(async (tabId) => { const map = await all(); if (map[tabId]) { delete map[tabId]; await save(map); } });
  }

  const api = { register, arm, done, allowed, movedOn, watch, keepAttached, install, KEY, TTL, ATTACHED };
  root.PendingAttach = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && typeof window === 'undefined') install();
})(typeof globalThis !== 'undefined' ? globalThis : this);
