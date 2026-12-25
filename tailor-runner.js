/**
 * Job Genie - tailoring runner
 *
 * The tailoring itself happens in the popup. A job tab that asks for it
 * while the popup is closed only left a note that the popup read when it
 * next opened, within 30 seconds. While LazyApply or Jobright fills a job
 * nobody opens the popup, so nothing was tailored and the stored base CV
 * went in (Genesys, 15 Dec 2026). The background script now opens this
 * copy of the popup, out of sight, as popup.html?tailorTab=<job tab>. It
 * reads the note, tailors for that tab exactly as the popup does, keeps
 * the files for the Workday upload step, and closes when it is done.
 *
 * Loaded before popup.js, so the popup's "active tab" is the job's tab
 * from its very first call.
 */
(function () {
  'use strict';
  let params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  const tabId = Number(params.get('tailorTab'));
  if (!tabId || typeof chrome === 'undefined' || !chrome.tabs) return;

  // ad: you only opened the job. The files are made, nothing is applied to.
  window.JG_TAILOR_RUNNER = { tabId, ad: params.get('ad') === '1' };
  try { document.title = 'Job Genie: tailoring your CV and cover letter'; } catch (e) {}

  const origQuery = chrome.tabs.query.bind(chrome.tabs);
  const target = () => chrome.tabs.get(tabId).then((t) => [t]).catch(() => []);
  const wrappedQuery = function (info, cb) {
    if (info && info.active) {
      const p = target();
      if (typeof cb === 'function') { p.then(cb); return undefined; }
      return p;
    }
    return origQuery(info, cb);
  };
  const origCreate = chrome.tabs.create.bind(chrome.tabs);
  const wrappedCreate = function (props, cb) {
    const made = origCreate(Object.assign({}, props || {}, { active: false }));
    if (typeof cb === 'function') { made.then(cb, () => cb(undefined)); return undefined; }
    return made;
  };
  try {
    chrome.tabs.query = wrappedQuery;
    chrome.tabs.create = wrappedCreate;
    if (chrome.tabs.query !== wrappedQuery) throw new Error('read-only');
  } catch (e) {
    try {
      Object.defineProperty(chrome.tabs, 'query', { value: wrappedQuery, configurable: true, writable: true });
      Object.defineProperty(chrome.tabs, 'create', { value: wrappedCreate, configurable: true, writable: true });
    } catch (x) {}
  }

  // The popup closes itself after some actions; this tab closes when the
  // run ends, never halfway through.
  const realClose = window.close.bind(window);
  try { window.close = function () {}; } catch (e) {}
  let closing = false;
  function finish(ms) {
    if (closing) return;
    closing = true;
    setTimeout(() => {
      try { chrome.runtime.sendMessage({ action: 'JG_TAILOR_RUNNER_DONE', tabId }, () => void chrome.runtime.lastError); } catch (e) {}
      try {
        chrome.tabs.getCurrent((t) => {
          void chrome.runtime.lastError;
          if (t && t.id) chrome.tabs.remove(t.id).catch(() => realClose()); else realClose();
        });
      } catch (e) { realClose(); }
    }, ms);
  }

  // The end of a run: the popup reports it complete, or tells the page it
  // did not finish.
  const origSend = chrome.runtime.sendMessage.bind(chrome.runtime);
  try {
    chrome.runtime.sendMessage = function (msg) {
      if (msg && msg.action === 'EXTRACT_APPLY_COMPLETE') finish(4000);
      return origSend.apply(null, arguments);
    };
  } catch (e) {}
  const origTabSend = chrome.tabs.sendMessage.bind(chrome.tabs);
  try {
    chrome.tabs.sendMessage = function (id, msg) {
      if (msg && msg.action === 'UPDATE_BANNER' && msg.status === 'error') finish(4000);
      return origTabSend.apply(null, arguments);
    };
  } catch (e) {}

  // Nothing started (already applied, already tailored, the note expired):
  // the tab does not linger. And never more than 8 minutes in all.
  const busy = () => {
    const b = document.getElementById('tailorBtn');
    return !!(b && (b.disabled || b.classList.contains('loading') || b.classList.contains('btn-tailoring')));
  };
  let idle = 0;
  setTimeout(function check() {
    if (closing) return;
    idle = busy() ? 0 : idle + 1;
    if (idle >= 2) { finish(0); return; }
    setTimeout(check, 10000);
  }, 20000);
  setTimeout(() => finish(0), 8 * 60000);
})();
