// JOB GENIE'S OWN WORK HAPPENS OUT OF SIGHT.
//
// The follow-up and the Apollo search each need a tab of their own, and
// those tabs sat in your tab bar beside your applications (2 Nov), where
// one was easy to click into or type over, which ended it. They open in
// one minimised window of their own instead, which Chrome closes when its
// last tab closes.
(function (root) {
  'use strict';
  const KEY = 'jg_quiet_window';

  async function windowId() {
    let id = 0;
    try { id = (await chrome.storage.session.get(KEY))[KEY] || 0; } catch (e) {}
    if (!id) return 0;
    try { await chrome.windows.get(id); return id; } catch (e) { return 0; }
  }

  /** A tab for Job Genie's own work, in the minimised window. */
  async function open(url) {
    const id = await windowId();
    // Windows can show a window it was asked to open minimised (6 Nov: the
    // follow-up runner appeared over the job page), so it is minimised
    // again once open, and whenever it is used.
    const tuck = async (wid) => { try { await chrome.windows.update(wid, { state: 'minimized' }); } catch (e) {} };
    if (id) {
      try { const t = await chrome.tabs.create({ windowId: id, url, active: false }); await tuck(id); return t; } catch (e) {}
    }
    try {
      const w = await chrome.windows.create({ url, state: 'minimized', focused: false });
      try { await chrome.storage.session.set({ [KEY]: w.id }); } catch (e) {}
      await tuck(w.id);
      setTimeout(() => { tuck(w.id); }, 400);
      if (w && w.tabs && w.tabs[0]) return w.tabs[0];
    } catch (e) {}
    // No window could be made: a background tab, as before.
    return chrome.tabs.create({ url, active: false });
  }

  const api = { open, KEY };
  root.QuietTab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
