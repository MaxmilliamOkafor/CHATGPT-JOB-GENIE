/* Job Genie - Apply for me, in the popup.
 *
 * One button on the Apply tab. On a job posting it hands that job to the
 * background runner (the same one Bulk Apply uses), so the popup can be
 * closed and the job still finishes: tailored if it has not been, form
 * opened, job-site login done, documents attached, every page filled, the
 * written questions answered, submitted when every check is clean.
 * Anywhere else it runs Autopilot: find jobs that fit, apply to the best.
 *
 * And a "Job site accounts" card in Settings: the login used on job-site
 * account pages, and the optional read-only Gmail connection for
 * verification codes. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !window.chrome || !chrome.storage) return;
  if (window.JG_BULK_RUNNER) return;             // a runner has no buttons to show

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const send = (msg) => new Promise((r) => { try { chrome.runtime.sendMessage(msg, (x) => { void chrome.runtime.lastError; r(x || {}); }); } catch (e) { r({}); } });
  const STATUS = { queued: 'Waiting', running: 'Working', submitted: 'Submitted', ready: 'Ready to submit', 'needs-you': 'Needs you', failed: 'Failed', skipped: 'Skipped' };
  const COLOR = { submitted: 'var(--success)', ready: 'var(--success)', 'needs-you': 'var(--warning)', failed: 'var(--error)', skipped: 'var(--text-secondary)' };

  // ---- the button --------------------------------------------------------
  function buildButton() {
    const panel = $('jgPanel-apply');
    if (!panel || $('jgApplyForMe')) return;
    const card = el('div', 'jg-card');
    card.id = 'jgApplyCard';
    const btn = el('button', 'btn btn-primary btn-full', 'Apply for me');
    btn.id = 'jgApplyForMe';
    btn.type = 'button';
    const help = el('p', 'setting-help', 'On a job posting: opens the application, signs in to the job site if it asks, attaches your tailored CV and cover letter, fills every page, writes the answers to the written questions from those documents, and submits it. Anywhere else: finds open jobs that fit you and applies to the best ones through Bulk Apply. If anything is left it cannot answer, it stops and tells you instead of submitting.');
    const toggle = el('label', 'setting-help');
    const box = el('input');
    box.type = 'checkbox'; box.id = 'jgAutoSubmit';
    toggle.append(box, ' Submit when everything checks out');
    chrome.storage.local.get(['jg_auto_submit'], (r) => { box.checked = !(r && r.jg_auto_submit === false); });
    box.addEventListener('change', () => chrome.storage.local.set({ jg_auto_submit: box.checked }));
    const status = el('p', 'setting-help');
    status.id = 'jgApplyStatus';
    status.setAttribute('aria-live', 'polite');
    card.append(btn, toggle, help, status);
    const actions = panel.querySelector('.actions-card');
    if (actions && actions.nextSibling) panel.insertBefore(card, actions.nextSibling); else panel.appendChild(card);
    btn.addEventListener('click', start);
  }

  let watching = '';
  function show(job) {
    const s = $('jgApplyStatus');
    if (!s || !job) return;
    s.textContent = (STATUS[job.status] || job.status) + (job.reason ? ': ' + job.reason : '');
    s.style.color = COLOR[job.status] || '';
    const done = ['submitted', 'ready', 'needs-you', 'failed', 'skipped'].includes(job.status);
    const b = $('jgApplyForMe');
    if (b) b.disabled = !done;
  }

  // Not on a job posting: find jobs that fit, and apply to the best of them.
  async function findAndApply(status) {
    status.style.color = '';
    status.textContent = 'Looking for open jobs that fit you. This takes a minute or two; you can close this popup.';
    $('jgApplyForMe').disabled = true;
    // Pressing it is saying yes to Autopilot, so the daily run is switched on
    // the first time. It can be switched off under Settings, Autopilot.
    const cur = (await chrome.storage.local.get(['jg_autopilot'])).jg_autopilot;
    if (!cur || cur.enabled === undefined) {
      await chrome.storage.local.set({ jg_autopilot: Object.assign({}, cur || {}, { enabled: true }) });
      send({ action: 'JG_AUTOPILOT_SCHEDULE' });
    }
    const r = await send({ action: 'JG_AUTOPILOT_RUN' });
    $('jgApplyForMe').disabled = false;
    status.style.color = r.ok && r.queued ? 'var(--success)' : '';
    status.textContent = (r.reason || 'Autopilot did not answer.')
      + (r.ok && r.queued ? ' Open Bulk Apply to watch it apply.' : '')
      + (!cur || cur.enabled === undefined ? ' Autopilot will now do this every day; change it under Settings.' : '');
    renderAutopilot();
  }

  async function start() {
    const app = window.atsTailor;
    const status = $('jgApplyStatus');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!app || !app.session) { status.textContent = 'Log in to Job Genie first.'; return; }
    if (!tab || !/^https?:/i.test(tab.url || '') || !app.currentJob) { await findAndApply(status); return; }
    const job = app.currentJob || {};
    // Documents already tailored for this posting are used again.
    let reuse = false;
    try {
      const last = (await chrome.storage.local.get(['jg_last_tailored_for'])).jg_last_tailored_for;
      const k = (u) => (window.BulkQueue ? window.BulkQueue.canonical(u) : String(u || '').split('#')[0]);
      reuse = !!(last && last.url && (k(last.url) === k(job.url || tab.url) || k(last.url) === k(tab.url)) && Date.now() - (last.at || 0) < 12 * 3600 * 1000);
    } catch (e) {}
    status.style.color = '';
    status.textContent = 'Starting...';
    const r = await send({ action: 'JG_BULK_APPLY_TAB', tabId: tab.id, url: tab.url, title: job.title || '', company: job.company || '', reuse });
    if (!r.jobId) { status.textContent = 'Could not start: ' + (r.error || 'Job Genie did not answer.'); return; }
    watching = r.jobId;
    status.textContent = (r.busy ? 'Queued behind the Bulk Apply job in progress. ' : '')
      + (reuse ? 'Using the CV and cover letter you already tailored. ' : 'Tailoring first, then applying. ')
      + 'You can close this popup; it keeps going.';
    $('jgApplyForMe').disabled = true;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !watching || !changes.jg_bulk_v2) return;
    const s = changes.jg_bulk_v2.newValue || {};
    const job = (s.jobs || []).find((j) => j.id === watching);
    if (job) show(job);
  });

  // ---- the settings card --------------------------------------------------
  function genPassword() {
    const up = 'ABCDEFGHJKLMNPQRSTUVWXYZ', lo = 'abcdefghijkmnpqrstuvwxyz', dg = '23456789', sp = '!@#$%';
    const pick = (set) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
    let core = '';
    for (let i = 0; i < 10; i++) core += pick(lo + up + dg);
    return pick(up) + pick(lo) + core + pick(dg) + pick(sp);
  }

  async function buildSettings() {
    const panel = $('jgPanel-settings');
    if (!panel || $('jgAtsAccount')) return;
    const card = el('div', 'jg-card');
    card.id = 'jgAtsAccount';
    card.appendChild(el('h3', 'jg-card-title', 'Job site accounts'));
    card.appendChild(el('p', 'setting-help', 'Many job sites (Workday, iCIMS, SuccessFactors, Taleo and others) want an account before you can apply. Apply for me creates it, or signs in, with this login. It is used only on job-site account pages, never on LinkedIn, Indeed or Google, and is kept on this computer only.'));
    const email = el('input', 'fu-input');
    email.type = 'email'; email.id = 'jgAtsEmail'; email.setAttribute('aria-label', 'Job site login email');
    const pw = el('input', 'fu-input');
    pw.type = 'password'; pw.id = 'jgAtsPassword'; pw.setAttribute('aria-label', 'Job site login password');
    pw.placeholder = 'Password for job-site accounts';
    const row = el('div', 'jg-row');
    const showBtn = el('button', 'btn btn-secondary btn-small', 'Show');
    const genBtn = el('button', 'btn btn-secondary btn-small', 'Make a strong one');
    const saveBtn = el('button', 'btn btn-primary btn-small', 'Save login');
    for (const b of [showBtn, genBtn, saveBtn]) b.type = 'button';
    row.append(showBtn, genBtn, saveBtn);
    const note = el('p', 'setting-help');
    note.setAttribute('aria-live', 'polite');
    card.append(email, pw, row, note);

    // Gmail verification codes, read-only.
    card.appendChild(el('h3', 'jg-card-title', 'Verification codes from Gmail'));
    card.appendChild(el('p', 'setting-help', 'Some sites email a code after you create the account. Connect this and Apply for me reads that one email and carries on. Read-only: it cannot send, delete or change anything, and it only looks at the last 15 minutes of mail from the site you are applying to. Uses the Google client ID saved under Follow-up.'));
    const mailBtn = el('button', 'btn btn-secondary btn-small', 'Connect');
    mailBtn.type = 'button';
    const mailNote = el('p', 'setting-help');
    card.append(mailBtn, mailNote);
    panel.appendChild(card);

    const saved = (await chrome.storage.local.get(['jg_ats_account', 'ats_profile'])).jg_ats_account || {};
    const prof = (await chrome.storage.local.get(['ats_profile'])).ats_profile || {};
    email.value = saved.email || '';
    email.placeholder = prof.email || 'Email for job-site accounts';
    pw.value = saved.password || '';

    showBtn.addEventListener('click', () => { pw.type = pw.type === 'password' ? 'text' : 'password'; showBtn.textContent = pw.type === 'password' ? 'Show' : 'Hide'; });
    genBtn.addEventListener('click', () => {
      pw.value = genPassword(); pw.type = 'text'; showBtn.textContent = 'Hide';
      note.textContent = 'A new password is in the box. Press Save login, and keep a copy in your password manager.';
    });
    saveBtn.addEventListener('click', async () => {
      const e = (email.value || prof.email || '').trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) { note.textContent = 'Enter a valid email.'; return; }
      if ((pw.value || '').length < 10) { note.textContent = 'Use at least 10 characters. Job sites often ask for upper and lower case, a number and a symbol.'; return; }
      await chrome.storage.local.set({ jg_ats_account: { email: e, password: pw.value } });
      note.textContent = 'Saved. Apply for me uses this on job-site sign-in pages.';
    });

    const refreshMail = async () => {
      const on = window.MailboxCodes ? await window.MailboxCodes.isOn() : false;
      mailBtn.textContent = on ? 'Disconnect' : 'Connect';
      mailNote.textContent = on ? 'Connected, read-only.' : 'Not connected. Codes are left for you to type.';
    };
    mailBtn.addEventListener('click', async () => {
      if (!window.MailboxCodes) return;
      mailBtn.disabled = true;
      try {
        if (await window.MailboxCodes.isOn()) await window.MailboxCodes.disconnect();
        else await window.MailboxCodes.connect();
      } catch (err) { mailNote.textContent = String(err && err.message || err); }
      mailBtn.disabled = false;
      refreshMail();
    });
    refreshMail();
  }

  // ---- Autopilot settings ------------------------------------------------
  async function renderAutopilot() {
    const box = $('jgAutopilotLast');
    if (!box) return;
    const last = (await chrome.storage.local.get(['jg_autopilot_last'])).jg_autopilot_last;
    if (!last) { box.textContent = 'Not run yet.'; return; }
    const when = new Date(last.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const top = (last.top || []).slice(0, 3).map((t) => t.title + (t.company ? ' at ' + t.company : '') + ' (' + t.fit + '%)').join('; ');
    box.textContent = 'Last run ' + when + ': ' + (last.reason || '') + (top ? ' Top: ' + top + '.' : '')
      + (last.companies ? ' ' + last.companies + ' employers checked' + (last.discovered ? ', ' + last.discovered + ' new found' : '') + '.' : '');
  }

  async function buildAutopilot() {
    const panel = $('jgPanel-settings');
    if (!panel || $('jgAutopilot')) return;
    const cfg = Object.assign({ enabled: false, hour: 9, perDay: 10, minFit: 40, discover: true },
      (await chrome.storage.local.get(['jg_autopilot'])).jg_autopilot || {});
    const card = el('div', 'jg-card');
    card.id = 'jgAutopilot';
    card.appendChild(el('h3', 'jg-card-title', 'Autopilot: find jobs and apply'));
    card.appendChild(el('p', 'setting-help', 'Once a day it asks the job boards of the employers you follow (Greenhouse, Lever, Ashby) what is open, keeps the jobs that match your titles and locations and fit your profile, and sends the best to Bulk Apply, which applies to each one. It starts with a list of 85 employers and adds more from searches for your titles. Your titles come from Daily Job Search, or from your profile if you have not set any.'));
    const row = (label, input) => { const l = el('label', 'setting-help'); l.append(input, ' ' + label); card.appendChild(l); return l; };
    const on = el('input'); on.type = 'checkbox'; on.checked = !!cfg.enabled;
    const hour = el('select');
    for (let h = 5; h <= 22; h++) hour.add(new Option(String(h).padStart(2, '0') + ':00', String(h)));
    hour.value = String(cfg.hour);
    const l1 = row('Every day at', on); l1.append(' ', hour);
    const per = el('input'); per.type = 'number'; per.min = '1'; per.max = '50'; per.value = String(cfg.perDay); per.style.width = '56px';
    const l2 = el('label', 'setting-help'); l2.append('Up to ', per, ' jobs a day'); card.appendChild(l2);
    const fit = el('input'); fit.type = 'number'; fit.min = '0'; fit.max = '100'; fit.value = String(cfg.minFit); fit.style.width = '56px';
    const l3 = el('label', 'setting-help'); l3.append('Only jobs that fit your profile at least ', fit, '%'); card.appendChild(l3);
    const disc = el('input'); disc.type = 'checkbox'; disc.checked = cfg.discover !== false;
    row('Find new employers with a few searches for my titles', disc);
    const runBtn = el('button', 'btn btn-primary btn-small', 'Find and apply now');
    runBtn.type = 'button';
    const last = el('p', 'setting-help'); last.id = 'jgAutopilotLast';
    card.append(runBtn, last);
    panel.appendChild(card);
    const save = async () => {
      await chrome.storage.local.set({ jg_autopilot: {
        enabled: on.checked, hour: Number(hour.value), discover: disc.checked,
        perDay: Math.max(1, Math.min(50, Number(per.value) || 10)), minFit: Math.max(0, Math.min(100, Number(fit.value) || 0)),
      } });
      send({ action: 'JG_AUTOPILOT_SCHEDULE' });
    };
    for (const x of [on, hour, per, fit, disc]) x.addEventListener('change', save);
    runBtn.addEventListener('click', async () => {
      runBtn.disabled = true;
      last.textContent = 'Looking for open jobs that fit you...';
      await send({ action: 'JG_AUTOPILOT_RUN' });
      runBtn.disabled = false;
      renderAutopilot();
    });
    renderAutopilot();
  }

  function init() { buildButton(); buildAutopilot(); buildSettings(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
  else setTimeout(init, 0);
})();
