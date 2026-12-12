/**
 * Job Genie next to LazyApply.
 *
 * LazyApply fills and submits, Job Genie tailors. While a LazyApply run owns
 * the tab (it marks the page with data-lazyapply-run), Job Genie's own
 * autofill stands aside, so two tools never type into the same field, and it
 * still tailors the CV and cover letter and attaches them. It marks the page
 * while it does (data-jobgenie-tailor), and LazyApply's Submit waits for it.
 *
 * TAILORING FIRST, ALWAYS (11 Dec 2026, Max: nothing is submitted before the
 * tailoring is 100% finished). The mark is now set on EVERY job page Job
 * Genie tailors for, with or without LazyApply, from the moment tailoring
 * starts until the tailored CV and cover letter are attached. Job Genie's own
 * page autofill, its Submit, LazyApply's Submit and Jobright's Submit all wait
 * while it is there (tailoring(), waitTailoring()).
 *
 * window.JGLazy = { running, working, answers, tailoring, waitTailoring }
 */
(function () {
  'use strict';
  if (window.JGLazy) return;
  // A background tab's timers can slow to one a minute, hence 70 seconds.
  const FRESH = 70000;
  const LAZY_ID = 'pgnfaifdbfoiehcndkoeemaifhhbgkmm';
  const fresh = (v) => Number(v) > 0 && Date.now() - Number(v) < FRESH;
  let far = null;
  function topDoc() { try { return window.top.document; } catch (e) { return null; } }
  function running() {
    const d = topDoc();
    if (d) {
      const mark = d.documentElement && d.documentElement.getAttribute('data-lazyapply-run');
      if (mark != null) return fresh(mark);   // "0": its run is over, whatever panel is left
      // LazyApply before 0.9.93 sets no mark: its "Automation In Progress" panel is the sign.
      const p = d.getElementById('autoFillTemplate') || d.getElementById('lazyRunDialog');
      return !!(p && p.getClientRects().length && (p.id === 'lazyRunDialog' || /automation in progress/i.test(p.textContent || '')));
    }
    return !!far;
  }
  // A form in another site's frame cannot see the page around it: asked for.
  if (!topDoc()) {
    const ask = () => { try { chrome.runtime.sendMessage({ action: 'JG_LAZY_ASK' }, (r) => { void chrome.runtime.lastError; far = !!(r && r.running); }); } catch (e) { far = false; } };
    ask();
    setInterval(ask, 2000);
  }
  /** Tailoring or attaching: yes / no. Said on every page Job Genie tailors
   *  for (LazyApply, Jobright and Job Genie's own Submit read it). */
  let last = false;
  const TAILOR_FRESH = 100000;  // a background tab's timers slow to one a minute
  function working(on) {
    try {
      const d = document.documentElement;
      if (on) { d.setAttribute('data-jobgenie-tailor', 'working|' + Date.now()); last = true; }
      else if (last) { d.setAttribute('data-jobgenie-tailor', 'done|' + Date.now()); last = false; }
    } catch (e) {}
  }
  const markFresh = (d) => {
    try {
      const m = /^working\|(\d+)$/.exec((d && d.documentElement && d.documentElement.getAttribute('data-jobgenie-tailor')) || '');
      return !!m && Date.now() - Number(m[1]) < TAILOR_FRESH;
    } catch (e) { return false; }
  };
  let farTailor = 0, farAsked = 0;
  /** Is Job Genie still tailoring or attaching for the job on this tab? */
  function tailoring() {
    if (markFresh(document)) return true;
    const t = topDoc();
    if (t) return t !== document && markFresh(t);
    // A form in another site's frame: the page around it is asked.
    if (Date.now() - farAsked > 1500) {
      farAsked = Date.now();
      try { chrome.runtime.sendMessage({ action: 'JG_TAILOR_ASK' }, (r) => { void chrome.runtime.lastError; farTailor = r && r.working ? Date.now() : 0; }); } catch (e) {}
    }
    return !!farTailor && Date.now() - farTailor < 10000;
  }
  /** Resolves once tailoring is finished (true when it had to wait). The
   *  ceiling only covers a Job Genie that stopped answering. */
  async function waitTailoring(maxMs, onWait) {
    const t0 = Date.now(), max = maxMs || 6 * 60000;
    if (!tailoring()) return false;
    try { onWait && onWait(); } catch (e) {}
    while (tailoring() && Date.now() - t0 < max) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 1200)); // the attach settles on the form
    return true;
  }
  /** LazyApply's own answers, so both tools answer the same. {} without LazyApply. */
  function answers() {
    return new Promise((res) => {
      const t = setTimeout(() => res({}), 800);
      const end = (r) => { clearTimeout(t); res((r && r.ok && r.answers) || {}); };
      try { chrome.runtime.sendMessage(LAZY_ID, { type: 'LAZY_SHARED_ANSWERS' }, (r) => { void chrome.runtime.lastError; end(r); }); } catch (e) { end(null); }
    });
  }
  window.JGLazy = { running, working, answers, tailoring, waitTailoring };
})();
