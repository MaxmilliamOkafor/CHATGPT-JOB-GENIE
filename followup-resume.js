/**
 * A FOLLOW-UP LOST TO A RESTART (Equinix, 15 Dec 2026).
 *
 * The follow-up is handed over when tailoring ends. Equinix was tailored,
 * its follow-up waited for the confirmation, and the browser closed. When
 * the job ran again, the Workday upload step put the kept CV and letter
 * back in (nothing was tailored twice), so no follow-up was handed over
 * and the confirmed application got no note.
 *
 * Now, when the kept files are in place on a Workday application and no
 * follow-up waits for that posting, one is handed over from the kept
 * files. Never twice: not when a note for that posting is in the sent
 * log, not while a runner for it is open, and once per posting a day.
 */
(function (root) {
  'use strict';
  const KEY = 'jg_followup_handoff';
  const DONE = 'jg_followup_resumed';
  const DAY = 24 * 3600 * 1000;

  async function resume(url, tabId, deps) {
    const d = deps || {};
    const J = d.JobKey || root.JobKey;
    const st = d.storage || (root.chrome && chrome.storage && chrome.storage.local);
    const runnerUrl = d.runnerUrl || chrome.runtime.getURL('popup.html');
    const openTab = d.open || ((u) => (root.QuietTab ? root.QuietTab.open(u) : chrome.tabs.create({ url: u, active: false })));
    const listRunners = d.listRunners || (async () => {
      try { return (await chrome.tabs.query({ url: runnerUrl + '*' })).map((t) => String(t.url || '')); } catch (e) { return []; }
    });
    if (!J || !st || !tabId) return { ok: false, why: 'unavailable' };
    const key = J.workdayJobKey(url || '');
    if (!key) return { ok: false, why: 'not a Workday posting' };
    const got = await st.get(['followup_enabled', KEY, 'followup_sent_log', DONE]);
    if (got.followup_enabled === false) return { ok: false, why: 'follow-up is off' };
    const sent = got.followup_sent_log || {};
    const stale = (e) => !!(e && e.pending === true && Date.now() - new Date(e.at).getTime() > 48 * 3600 * 1000);
    if (Object.keys(sent).some((k) => !stale(sent[k]) && J.workdayJobKey(String(k).split('|')[0]) === key)) return { ok: false, why: 'already sent' };
    const done = got[DONE] || {};
    if (done[key] && Date.now() - done[key] < DAY) return { ok: false, why: 'already resumed' };
    const all = got[KEY] || {};
    const runners = await listRunners();
    const mine = Object.keys(all).filter((k) => all[k] && all[k].job && J.workdayJobKey(all[k].job.url || all[k].job.jobUrl || '') === key);
    if (mine.some((k) => runners.some((u) => u.includes('handoff=' + k)))) return { ok: false, why: 'a follow-up is already waiting' };
    const docs = J.workdayDocsFor ? await J.workdayDocsFor(url) : null;
    if (!docs || !docs.cv) return { ok: false, why: 'no kept files' };
    const fileOf = (kind) => (Array.isArray(docs.files) ? docs.files : []).find((f) => f && f.kind === kind && f.base64);
    const cv = fileOf('cv'), cover = fileOf('cover');
    if (!cv) return { ok: false, why: 'no kept CV' };
    const id = mine[0] || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    for (const k of Object.keys(all)) if (k !== id && (!all[k] || Date.now() - (all[k].at || 0) > 3600000)) delete all[k];
    all[id] = {
      at: Date.now(), tab: tabId, fromRunner: true, resumed: true,
      job: { title: docs.title || '', company: docs.company || '', location: docs.location || '', url },
      docs: { cv: docs.cv, coverLetter: docs.coverLetter || '', cvPdf: cv.base64, cvFileName: cv.name || '',
        coverPdf: cover ? cover.base64 : null, coverFileName: cover ? cover.name || '' : '' },
      typedTo: '', waitForSubmit: true, attached: true, waitingAttach: [], files: null,
    };
    done[key] = Date.now();
    await st.set({ [KEY]: all, [DONE]: done });
    await openTab(runnerUrl + '?followupTab=' + tabId + '&handoff=' + id);
    return { ok: true, id };
  }

  const api = { resume };
  root.FollowupResume = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
