/* Local profile autofill for application forms. No AI calls or submission. */
(function () {
  'use strict';
  if (window.JobGenieAutofill) return;
  let enabled = false, active = null, timer = null, pending = false;
  let waitingForTailor = false, retryTimer = null;
  const core = window.AutofillCore;
  function eligible() {
    const platform = window.ATSPlatforms?.detect(location.hostname, location.href);
    const hasResume = [...document.querySelectorAll('input[type="file"]')].some(el => /resume|cv/i.test(core.labelFor(el) + ' ' + el.id + ' ' + el.name));
    if (document.querySelector('input[type="password"]')) return false;
    const applicationPath = /\/(apply|application|candidate)(?:[/?#-]|$)/i.test(location.pathname);
    return !!(hasResume || (platform && applicationPath)) && !!document.querySelector('input:not([type="hidden"]):not([type="password"]),select,textarea,[role="combobox"]');
  }
  // The employer and the job's location, read off the page: the posting's
  // own JobPosting data first, then the board's location element and the
  // board token in the address (greenhouse.io/<employer>, lever.co/<employer>).
  function pageJobContext() {
    const out = { _company: '', _jobLocation: '' };
    try {
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        let d; try { d = JSON.parse(s.textContent); } catch (e) { continue; }
        for (const x of [].concat(d && d['@graph'] ? d['@graph'] : d)) {
          if (!x || !/JobPosting/i.test(String(x['@type'] || ''))) continue;
          const org = x.hiringOrganization;
          if (!out._company && org) out._company = String(typeof org === 'string' ? org : org.name || '').trim();
          const loc = [].concat(x.jobLocation || [])[0];
          const a = loc && loc.address;
          if (!out._jobLocation && a) out._jobLocation = (typeof a === 'string' ? a : [a.addressLocality, a.addressRegion, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter(Boolean).join(', ')).trim();
        }
      }
      if (!out._jobLocation) {
        const el = document.querySelector('.job__location, .location, [class*="job-location" i], [class*="jobLocation" i], .posting-categories .location, [data-automation-id="locations"], [itemprop="jobLocation"]');
        const t = el && el.textContent.replace(/\s+/g, ' ').trim();
        if (t && t.length > 2 && t.length < 90) out._jobLocation = t;
      }
      if (!out._company) {
        const u = new URL(location.href);
        const seg = u.pathname.split('/').filter(Boolean)[0] || '';
        const tok = u.searchParams.get('for') || (/(greenhouse\.io|lever\.co|ashbyhq\.com)$/.test(u.hostname) ? seg : '');
        if (tok && !/^(embed|jobs|apply)$/i.test(tok)) out._company = tok;
      }
    } catch (e) {}
    return out;
  }
  let workdayNoProfile = false;
  function workdayFieldsDrawn() {
    return [...document.querySelectorAll('[data-automation-id^="formField"], [data-automation-id^="applyFlow"] :is(input:not([type="hidden"]), textarea, button[aria-haspopup="listbox"], [data-automation-id="add-button"]), [data-automation-id="file-upload-drop-zone"], [data-automation-id^="applyFlowReview"]')]
      .some((el) => el.getClientRects().length > 0);
  }
  function run() {
    if (active) return active;
    active = (async () => {
      await ready;
      if (!enabled) return { success: false, reason: 'autofill-disabled', filledCount: 0 };
      if (window.JGLazy && window.JGLazy.running()) return { success: false, reason: 'lazyapply-filling', filledCount: 0 };
      // TAILORING FIRST (11 Dec 2026, Max): while Job Genie is still
      // tailoring this job's CV and cover letter, the form is left alone and
      // looked at again every 2 s. It is filled once the tailored documents
      // are attached, so the letter box and written answers get this job's
      // letter, and the fill never finishes ahead of the tailoring.
      if (window.JGLazy && window.JGLazy.tailoring && window.JGLazy.tailoring()) {
        waitingForTailor = true;
        return { success: false, reason: 'waiting-for-tailoring', filledCount: 0 };
      }
      waitingForTailor = false;
      // Apply for me is filling this tab right now: it is not filled twice.
      if (window.__JG_DRIVER_AT && Date.now() - window.__JG_DRIVER_AT < 60000) return { success: false, reason: 'apply-for-me-running', filledCount: 0 };
      // WORKDAY: its fields are buttons and search lists the general filler
      // cannot work, so the switch did nothing there. Each wizard page is
      // filled by the Workday engine, one page per change of step, and left
      // for you to check and press Save and Continue.
      const W = window.JGWorkday;
      if (W && W.isWorkday() && W.isWizard()) {
        const nameNow = () => (W.activeStepName && W.activeStepName()) || location.pathname;
        if (window.__JG_WD_FILLED === nameNow()) return { success: true, filledCount: 0, reason: 'workday-page-done' };
        // THE STEP BAR IS DRAWN BEFORE THE FIELDS (Salesforce, 24 Dec 2026):
        // the page was looked at once, had no fields yet, was marked done and
        // stayed blank. The fields are waited for before it is marked.
        for (let i = 0; i < 120 && enabled && !workdayFieldsDrawn(); i++) await new Promise((r) => setTimeout(r, 250));
        if (!enabled) return { success: false, reason: 'autofill-disabled', filledCount: 0 };
        window.__JG_WD_FILLED = nameNow();
        // Signed out, or just installed: there is no profile yet. The page is
        // filled again when it arrives (the storage listener below).
        const p = await core.loadProfile();
        workdayNoProfile = !(p && (p.first_name || p.firstName || p.email));
        const r = await W.step({ fillOnly: true, submit: false, docs: null });
        const report = { success: enabled, filledCount: (r && r.filled) || 0, workday: true, state: r && r.state };
        if (r && r.state === 'needs-you') { try { window.JGFieldGuide?.show(); } catch (e) {} }
        window.JobGenieAutofill.lastResult = report;
        return report;
      }
      if (!eligible()) return { success: false, reason: 'no-application-form', filledCount: 0 };
      // The employer and where the job is, as Apply for me passes them, so
      // "Do you require sponsorship?" is answered for the job's country and
      // "Have you worked here before?" against your history, not left blank.
      const profile = Object.assign({}, await core.loadProfile(), pageJobContext());
      // THIS JOB'S LETTER WHEN IT WAS TAILORED FOR THE JOB ON SCREEN
      // (SmartRecruiters, SAP, 4 Dec 2026): the message box got the old
      // letter saved on your profile. Used only when that job's title is on
      // this page; otherwise no other job's letter goes in.
      try {
        const s = await chrome.storage.local.get(['ats_lastJob', 'coverLetterText']);
        const title = String((s.ats_lastJob && s.ats_lastJob.title) || '').trim().toLowerCase();
        const onPage = title.length > 3 && (String(document.title || '') + ' ' + String((document.body && document.body.innerText) || '').slice(0, 4000)).toLowerCase().includes(title);
        if (onPage && s.coverLetterText) profile._coverLetter = s.coverLetterText;
        // An apply page on its own address often drops the job's place
        // (Breezy, Pinpoint, 24 Dec 2026), and "are you authorised to work
        // here?" went unanswered: the place read on the ad, same job only.
        if (onPage && !profile._jobLocation && s.ats_lastJob.location) profile._jobLocation = String(s.ats_lastJob.location);
      } catch (e) {}
      // This page's own tailoring wins: it is this job's, whatever the popup last saw.
      try {
        const here = window.JGTailoredHere && window.JGTailoredHere();
        if (here && here.cover) profile._coverLetter = here.cover;
        if (here && here.cv && !profile._docText) profile._docText = here.cv;
      } catch (e) {}
      if (!enabled) return { success: false, reason: 'autofill-disabled', filledCount: 0 };
      // "Submit for me" on: the required privacy/consent box is ticked too, or
      // the submit is refused (Workable, TetraScience, 22 Dec 2026). Never a
      // marketing opt-in: fillContainer ticks only affirmative consent boxes.
      let submitForMe = false;
      try { const a = await chrome.storage.local.get(['jg_auto_submit']); submitForMe = !!(a && a.jg_auto_submit !== false); } catch (e) {}
      const result = await core.fillContainer(document, profile, {allowConsent: submitForMe, shouldContinue: () => enabled && !(window.JGLazy && window.JGLazy.running())});
      const validation = window.ApplicationValidator?.checkRequiredFields();
      // What your profile could not answer is outlined and listed.
      if (enabled && validation && validation.missing && validation.missing.length) { try { window.JGFieldGuide?.show(); } catch (e) {} }
      const report = { success: enabled, filledCount: result.filled, alreadySet: result.alreadySet, validation };
      window.JobGenieAutofill.lastResult = report;
      return report;
    })().finally(() => {
      active = null;
      if (pending) { pending = false; schedule(); }
      else if (waitingForTailor && enabled && !retryTimer) retryTimer = setTimeout(() => { retryTimer = null; schedule(); }, 2000);
    });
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
    if (area === 'local' && workdayNoProfile && ((changes.ats_profile && changes.ats_profile.newValue) || (changes.ats_session && changes.ats_session.newValue))) {
      workdayNoProfile = false;
      window.__JG_WD_FILLED = null;
      schedule();
    }
  });
  const ready = new Promise(resolve => chrome.storage.local.get(['autofill_enabled'], values => { setEnabled(values?.autofill_enabled); resolve(); }));
  window.JobGenieAutofill = {run, lastResult:null};
})();
