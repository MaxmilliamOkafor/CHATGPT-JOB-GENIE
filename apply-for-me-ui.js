/* Job Genie - Apply for me, in the popup.
 *
 * One button on the Apply tab. On a job posting it hands that job to the
 * background runner (the same one Bulk Apply uses), so the popup can be
 * closed and the job still finishes: tailored if it has not been, form
 * opened, job-site login done, documents attached, every page filled, the
 * written questions answered, submitted when every check is clean.
 * Anywhere else it finds jobs that fit and applies to them (autopilot.js).
 *
 * And a "Job site accounts" card in Settings: the login used on job-site
 * account pages, and the optional read-only Gmail connection for
 * verification codes. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !window.chrome || !chrome.storage) return;
  if (window.JG_BULK_RUNNER || window.JG_FOLLOWUP_RUNNER) return;   // a runner has no buttons to show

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
    const help = el('p', 'setting-help', '');
    // The button says what it will do here: this job, or a search.
    const label = () => {
      const t = ($('jobTitle') || {}).textContent || '';
      const onJob = !!t.trim() && !/no job detected|scanning page/i.test(t);
      if (!btn.disabled || btn.textContent === 'Apply for me' || /^(Apply to this job|Find jobs and apply)$/.test(btn.textContent)) {
        btn.textContent = onJob ? 'Apply to this job' : 'Find jobs and apply';
      }
      help.textContent = onJob
        ? 'Fills every page, answers the questions and attaches your CV and cover letter.'
        : 'Finds jobs that match your profile and applies for you. Pause or stop at any time.';
    };
    if ($('jobTitle')) new MutationObserver(label).observe($('jobTitle'), { childList: true, characterData: true, subtree: true });
    const status = el('p', 'setting-help');
    status.id = 'jgApplyStatus';
    status.setAttribute('aria-live', 'polite');
    // Pause and Stop, shown while Apply for me is finding or applying.
    const controls = el('div', 'jg-row');
    controls.id = 'jgApplyControls';
    controls.style.display = 'none';
    const pause = el('button', 'btn btn-secondary btn-small', 'Pause');
    pause.id = 'jgApplyPause';
    const stop = el('button', 'btn btn-secondary btn-small', 'Stop');
    stop.id = 'jgApplyStop';
    for (const b of [pause, stop]) b.type = 'button';
    controls.append(pause, stop);
    card.append(btn, help, controls, status);
    label();
    const actions = panel.querySelector('.actions-card');
    if (actions && actions.nextSibling) panel.insertBefore(card, actions.nextSibling); else panel.appendChild(card);
    btn.addEventListener('click', start);
    pause.addEventListener('click', async () => {
      const paused = pause.dataset.paused === '1';
      await send({ action: paused ? 'JG_BULK_RESUME' : 'JG_BULK_PAUSE' });
      status.style.color = '';
      status.textContent = paused ? 'Resumed.' : 'Paused. The job in progress finishes, then it waits until you press Resume.';
      refreshControls();
    });
    stop.addEventListener('click', async () => {
      stop.disabled = true;
      await send({ action: 'JG_AUTOPILOT_STOP' });
      await send({ action: 'JG_BULK_STOP' });
      status.style.color = '';
      status.textContent = 'Stopped. The job in progress went back into the queue; nothing else is applied to.';
      watching = '';
      const b = $('jgApplyForMe');
      if (b) b.disabled = false;
      stop.disabled = false;
      refreshControls();
    });
    refreshControls();
  }

  // The two buttons follow what is happening: Pause or Resume while
  // applying, Stop while finding or applying, hidden otherwise.
  async function refreshControls() {
    const box = $('jgApplyControls');
    if (!box) return;
    let run = {}, finding = false;
    try {
      const got = await chrome.storage.local.get(['jg_bulk_v2', 'jg_autopilot_progress']);
      run = (got.jg_bulk_v2 && got.jg_bulk_v2.run) || {};
      const p = got.jg_autopilot_progress;
      // A search line older than ten minutes is from a run the browser ended.
      finding = !!(p && p.running && Date.now() - (p.at || 0) < 10 * 60 * 1000);
    } catch (e) {}
    let applying = run.state === 'running' || run.state === 'paused';
    // A run whose tab is gone (the browser restarted mid-run) is not
    // running: Pause and Stop would sit there doing nothing (4 Dec 2026).
    if (applying && run.runnerTabId) {
      try { await chrome.tabs.get(run.runnerTabId); } catch (e) { applying = false; }
    }
    // style, not hidden: .jg-row's display: flex would override it.
    box.style.display = applying || finding ? '' : 'none';
    const pause = $('jgApplyPause');
    if (pause) {
      pause.style.display = applying ? '' : 'none';
      pause.dataset.paused = run.state === 'paused' ? '1' : '';
      pause.textContent = run.state === 'paused' ? 'Resume' : 'Pause';
    }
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

  // Not on a job posting: find jobs that fit, and apply to them.
  //
  // The popup closes as soon as anything else takes focus, so the run is
  // started in the background and followed on the Bulk Apply page, which
  // shows each step and then each application.
  async function findAndApply(status) {
    const app = window.atsTailor || {};
    const profile = app._cachedProfile || app.baseCVContent || null;
    status.textContent = 'Finding jobs that fit you. Progress shows in Bulk Apply, here in the popup.';
    try {
      chrome.runtime.sendMessage({ action: 'JG_AUTOPILOT_RUN', profile: profile && typeof profile === 'object' ? profile : null }, () => void chrome.runtime.lastError);
    } catch (e) {}
    // Shown inside the popup, not as a browser tab.
    if (window.JGSheet) window.JGSheet.page('bulk');
    else chrome.tabs.create({ url: chrome.runtime.getURL('bulk-apply.html'), active: true });
  }

  async function start(opts) {
    const o = opts && !(opts instanceof Event) ? opts : {};
    const app = window.atsTailor;
    const status = $('jgApplyStatus');
    if (!status) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!app || !app.session) { status.textContent = 'Log in to Job Genie first.'; return; }
    if (!tab || !/^https?:/i.test(tab.url || '') || !app.currentJob) { await findAndApply(status); return; }
    const job = app.currentJob || {};
    // Documents already tailored for this posting are used again.
    let reuse = false;
    try {
      const last = (await chrome.storage.local.get(['jg_last_tailored_for'])).jg_last_tailored_for;
      const same = (a, b) => (window.BulkQueue && window.BulkQueue.samePosting ? window.BulkQueue.samePosting(a, b) : String(a || '').split('#')[0] === String(b || '').split('#')[0]);
      reuse = !!(last && last.url && (same(last.url, job.url || tab.url) || same(last.url, tab.url)) && Date.now() - (last.at || 0) < 12 * 3600 * 1000);
    } catch (e) {}
    status.style.color = '';
    status.textContent = 'Starting...';
    const r = await send({ action: 'JG_BULK_APPLY_TAB', tabId: tab.id, url: tab.url, title: job.title || '', company: job.company || '', reuse });
    if (!r.jobId) { status.textContent = 'Could not start: ' + (r.error || 'Job Genie did not answer.'); return; }
    watching = r.jobId;
    status.textContent = (r.busy ? 'Queued behind the Bulk Apply job in progress. ' : '')
      + (o.afterTailor ? 'Tailored. Now applying: opening the application, the job-site account, then every page. ' : '')
      + (reuse ? 'Using the CV and cover letter you already tailored. ' : 'Tailoring first, then applying. ')
      + 'You can close this popup; it keeps going.';
    $('jgApplyForMe').disabled = true;
  }

  window.JGApplyForMe = { start };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.jg_bulk_v2 || changes.jg_autopilot_progress)) refreshControls();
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
    card.appendChild(el('p', 'setting-help', 'For sites that need an account first, such as Workday. Kept on this computer and never used on LinkedIn, Indeed or Google.'));
    const email = el('input', 'fu-input');
    email.type = 'email'; email.id = 'jgAtsEmail'; email.setAttribute('aria-label', 'Job site login email');
    const pw = el('input', 'fu-input');
    pw.type = 'password'; pw.id = 'jgAtsPassword'; pw.setAttribute('aria-label', 'Job site login password');
    pw.placeholder = 'Password for job-site accounts';
    const row = el('div', 'jg-row');
    const showBtn = el('button', 'btn btn-secondary btn-small', 'Show');
    const genBtn = el('button', 'btn btn-secondary btn-small', 'Generate password');
    genBtn.title = 'Generate a strong password';
    const saveBtn = el('button', 'btn btn-primary btn-small', 'Save login');
    for (const b of [showBtn, genBtn, saveBtn]) b.type = 'button';
    row.append(showBtn, genBtn, saveBtn);
    const note = el('p', 'setting-help');
    note.setAttribute('aria-live', 'polite');
    const lab = (forId, text) => { const l = el('label', 'jg-field-label', text); l.htmlFor = forId; return l; };
    card.append(lab('jgAtsEmail', 'Email'), email, lab('jgAtsPassword', 'Password'), pw, row, note);
    // Applying and the Gmail codes are their own cards: one subject per card.
    const applying = el('div', 'jg-card');
    applying.id = 'jgApplyingCard';
    const codes = el('div', 'jg-card');
    codes.id = 'jgCodesCard';

    // Tailor & Review, then Apply for me, in one go.
    const chainRow = el('label', 'setting-help');
    const chain = el('input');
    chain.type = 'checkbox'; chain.id = 'jgApplyAfterTailor';
    const chainText = el('span', 'jg-sw-text'); chainText.append(el('span', 'jg-sw-name', 'Apply straight after tailoring'), (() => { const h = el('span', 'jg-sw-help jg-sw-warn', ''); const b = document.createElement('strong'); b.textContent = 'Submits for you. '; h.append(b, document.createTextNode('When you press Tailor, Job Genie also fills in the application and sends it once every check passes, with the new CV and cover letter attached.')); return h; })());
    chainRow.append(chain, chainText);
    applying.appendChild(el('h3', 'jg-card-title', 'Applying'));
    applying.appendChild(chainRow);
    try { chain.checked = (await chrome.storage.local.get(['jg_apply_after_tailor'])).jg_apply_after_tailor !== false; } catch (e) { chain.checked = true; }
    chain.addEventListener('change', () => chrome.storage.local.set({ jg_apply_after_tailor: chain.checked }));

    // Submitting, or stopping at the filled form. The driver has always read
    // this setting; nothing in the popup could change it (22 Dec 2026).
    const subRow = el('label', 'setting-help');
    const sub = el('input');
    sub.type = 'checkbox'; sub.id = 'jgAutoSubmit';
    const subText = el('span', 'jg-sw-text'); subText.append(el('span', 'jg-sw-name', 'Submit for me'), el('span', 'jg-sw-help', 'When off, Job Genie fills in the application and stops before Submit, so you can check it and send it yourself. LinkedIn Easy Apply has its own switch.'));
    subRow.append(sub, subText);
    applying.append(subRow);
    try { sub.checked = (await chrome.storage.local.get(['jg_auto_submit'])).jg_auto_submit !== false; } catch (e) { sub.checked = true; }
    sub.addEventListener('change', () => chrome.storage.local.set({ jg_auto_submit: sub.checked }));

    // The "I'm not a robot" box, ticked once just before Submit. Chrome
    // shows its "started debugging this browser" bar for the moment of the
    // click. Off until you turn it on.
    const capRow = el('label', 'setting-help');
    const cap = el('input');
    cap.type = 'checkbox'; cap.id = 'jgCaptchaTick';
    const capText = el('span', 'jg-sw-text'); capText.append(el('span', 'jg-sw-name', 'Tick “I’m not a robot” before Submit'), el('span', 'jg-sw-help', 'When on, Job Genie ticks the box just before Submit. If a picture puzzle appears, it is left for you to solve.'));
    capRow.append(cap, capText);
    const capNote = el('p', 'setting-help');
    capNote.setAttribute('aria-live', 'polite');
    applying.append(capRow, capNote);
    try { cap.checked = (await chrome.storage.local.get(['jg_captcha_tick'])).jg_captcha_tick === true; } catch (e) { cap.checked = false; }
    cap.addEventListener('change', async () => {
      if (cap.checked && !chrome.debugger) {
        cap.checked = false;
        capNote.textContent = 'Reload Job Genie on chrome://extensions first: this version needs it for the click.';
        return;
      }
      await chrome.storage.local.set({ jg_captcha_tick: cap.checked });
      capNote.textContent = cap.checked
        ? 'On. Chrome shows a "started debugging this browser" bar for the moment of the click; that is this.'
        : '';
    });

    // Gmail verification codes, read-only.
    codes.appendChild(el('h3', 'jg-card-title', 'Verification codes from Gmail'));
    codes.appendChild(el('p', 'setting-help', 'Some sites email a code after you sign up. Once connected, Job Genie reads that one email and finishes the sign-up. It can only read: it never sends, deletes or changes anything.'));
    const mailBtn = el('button', 'btn btn-secondary btn-small', 'Connect');
    mailBtn.type = 'button';
    const mailNote = el('p', 'setting-help');
    mailNote.classList.add('jg-mailnote');
    codes.append(mailNote, mailBtn);
    panel.append(card, applying, codes);

    // Sealed (vault.js): opened here only to show it in the box.
    const saved = window.JGVault ? await window.JGVault.loadAccount().catch(() => ({})) : {};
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
      if (!window.JGVault) { note.textContent = 'Could not save: reopen Job Genie and try again.'; return; }
      await window.JGVault.saveAccount(e, pw.value);
      note.textContent = 'Saved, encrypted. Apply for me uses this on job-site sign-in pages.';
    });

    const refreshMail = async () => {
      const on = window.MailboxCodes ? await window.MailboxCodes.isOn() : false;
      mailBtn.textContent = on ? 'Disconnect' : 'Connect';
      mailBtn.classList.toggle('jg-disconnect', on);
      mailNote.textContent = on ? 'Connected, read-only' : 'Not connected. Codes are left for you to type.';
    };
    mailBtn.addEventListener('click', async () => {
      if (!window.MailboxCodes) return;
      mailBtn.disabled = true;
      try {
        if (await window.MailboxCodes.isOn()) await window.MailboxCodes.disconnect();
        else {
          // THE SIGN-IN RUNS IN THE BACKGROUND (23 Nov). Google's window
          // takes the focus and the popup closes, and with it the code
          // waiting for Google's answer: Connect never finished. The
          // background keeps running whether the popup is open or not.
          mailNote.textContent = 'Opening Google sign-in...';
          const r = await new Promise((resolve) => {
            try { chrome.runtime.sendMessage({ action: 'JG_MAILBOX_CONNECT' }, (x) => { void chrome.runtime.lastError; resolve(x || null); }); }
            catch (e) { resolve(null); }
          });
          if (!r) await window.MailboxCodes.connect();
          else if (!r.ok) throw new Error(r.error || 'Gmail did not connect.');
        }
      } catch (err) { mailNote.textContent = String(err && err.message || err); }
      mailBtn.disabled = false;
      refreshMail();
    });
    refreshMail();
  }

  function init() { buildButton(); buildSettings(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
  else setTimeout(init, 0);
})();
