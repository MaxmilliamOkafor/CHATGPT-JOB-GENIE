/**
 * Job Genie next to LazyApply.
 *
 * LazyApply fills and submits, Job Genie tailors. While a LazyApply run owns
 * the tab (it marks the page with data-lazyapply-run), Job Genie's own
 * autofill stands aside, so two tools never type into the same field, and it
 * still tailors the CV and cover letter and attaches them. It marks the page
 * while it does (data-jobgenie-tailor), and LazyApply's Submit waits for it.
 * Without LazyApply nothing here does anything.
 *
 * window.JGLazy = { running, working, answers }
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
  /** Tailoring or attaching: yes / no. Only said on a page LazyApply is filling. */
  let last = false;
  function working(on) {
    try {
      const d = document.documentElement;
      if (on && running()) { d.setAttribute('data-jobgenie-tailor', 'working|' + Date.now()); last = true; }
      else if (last) { d.setAttribute('data-jobgenie-tailor', 'done|' + Date.now()); last = false; }
    } catch (e) {}
  }
  /** LazyApply's own answers, so both tools answer the same. {} without LazyApply. */
  function answers() {
    return new Promise((res) => {
      const t = setTimeout(() => res({}), 800);
      const end = (r) => { clearTimeout(t); res((r && r.ok && r.answers) || {}); };
      try { chrome.runtime.sendMessage(LAZY_ID, { type: 'LAZY_SHARED_ANSWERS' }, (r) => { void chrome.runtime.lastError; end(r); }); } catch (e) { end(null); }
    });
  }
  window.JGLazy = { running, working, answers };
})();
