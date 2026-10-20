/* Local profile autofill for application forms. No AI calls or submission. */
(function () {
  'use strict';
  if (window.JobGenieAutofill) return;
  let enabled = false, active = null, timer = null, pending = false;
  const core = window.AutofillCore;
  function eligible() {
    const platform = window.ATSPlatforms?.detect(location.hostname, location.href);
    const hasResume = [...document.querySelectorAll('input[type="file"]')].some(el => /resume|cv/i.test(core.labelFor(el) + ' ' + el.id + ' ' + el.name));
    if (document.querySelector('input[type="password"]')) return false;
    const applicationPath = /\/(apply|application|candidate)(?:[/?#-]|$)/i.test(location.pathname);
    return !!(hasResume || (platform && applicationPath)) && !!document.querySelector('input:not([type="hidden"]):not([type="password"]),select,textarea,[role="combobox"]');
  }
  function run() {
    if (active) return active;
    active = (async () => {
      await ready;
      if (!enabled) return { success: false, reason: 'autofill-disabled', filledCount: 0 };
      // Apply for me is filling this tab right now: it is not filled twice.
      if (window.__JG_DRIVER_AT && Date.now() - window.__JG_DRIVER_AT < 60000) return { success: false, reason: 'apply-for-me-running', filledCount: 0 };
      // WORKDAY: its fields are buttons and search lists the general filler
      // cannot work, so the switch did nothing there. Each wizard page is
      // filled by the Workday engine, one page per change of step, and left
      // for you to check and press Save and Continue.
      const W = window.JGWorkday;
      if (W && W.isWorkday() && W.isWizard()) {
        const stepName = (W.activeStepName && W.activeStepName()) || location.pathname;
        if (window.__JG_WD_FILLED === stepName) return { success: true, filledCount: 0, reason: 'workday-page-done' };
        window.__JG_WD_FILLED = stepName;
        const r = await W.step({ fillOnly: true, submit: false, docs: null });
        const report = { success: enabled, filledCount: (r && r.filled) || 0, workday: true, state: r && r.state };
        if (r && r.state === 'needs-you') { try { window.JGFieldGuide?.show(); } catch (e) {} }
        window.JobGenieAutofill.lastResult = report;
        return report;
      }
      if (!eligible()) return { success: false, reason: 'no-application-form', filledCount: 0 };
      const profile = await core.loadProfile();
      if (!enabled) return { success: false, reason: 'autofill-disabled', filledCount: 0 };
      const result = await core.fillContainer(document, profile, {shouldContinue: () => enabled});
      const validation = window.ApplicationValidator?.checkRequiredFields();
      // What your profile could not answer is outlined and listed.
      if (enabled && validation && validation.missing && validation.missing.length) { try { window.JGFieldGuide?.show(); } catch (e) {} }
      const report = { success: enabled, filledCount: result.filled, alreadySet: result.alreadySet, validation };
      window.JobGenieAutofill.lastResult = report;
      return report;
    })().finally(() => { active = null; if (pending) { pending = false; schedule(); } });
    return active;
  }
  function schedule() {
    if (!enabled) return;
    if (active) { pending = true; return; }
    if (timer) return;
    timer = setTimeout(() => { timer = null; run().catch(() => {}); }, 500);
  }
  const observer = new MutationObserver(schedule);
  function setEnabled(value) {
    enabled = value === true;
    observer.disconnect();
    pending = false;
    clearTimeout(timer); timer = null;
    if (enabled) { observer.observe(document.documentElement, {childList:true,subtree:true}); schedule(); }
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.autofill_enabled) setEnabled(changes.autofill_enabled.newValue);
  });
  const ready = new Promise(resolve => chrome.storage.local.get(['autofill_enabled'], values => { setEnabled(values?.autofill_enabled); resolve(); }));
  window.JobGenieAutofill = {run, lastResult:null};
})();
