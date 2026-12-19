// A GREENHOUSE OR LEVER FORM ON AN EMPLOYER'S OWN CAREERS SITE (19 Dec 2026).
//
// Rubrik's careers site (rubrik.com/company/careers/departments/job.8154541)
// draws Greenhouse's application form in its own page, posting to
// /bin/greenhouse/submitForm: no greenhouse.io frame, so Job Genie's page
// script, which loads only on job-site addresses, never ran and nothing was
// tailored. This file runs on every page but only looks: when the page holds
// such a form with a CV upload, it asks the service worker to load the page
// script here, exactly as on greenhouse.io. Tailoring still waits for the
// "Tailor automatically" switch, and nothing is submitted.
(function () {
  'use strict';
  try { if (window.top !== window) return; } catch (e) { return; }
  if (window.__JG_CONTENT__ || window.__JG_CAREERS_FORM__) return;
  window.__JG_CAREERS_FORM__ = true;
  const SIGN = [
    'form[action*="greenhouse" i]', 'form#job_application_form', 'form.job_application_form',
    '#grnhse_app form', 'input[name^="job_application["]',
    'form[action*="lever.co" i]',
  ].join(', ');
  // Pure so the test can run it on a page's markup.
  function formOf(doc) {
    let hit = null;
    try { hit = doc.querySelector(SIGN); } catch (e) { return null; }
    const form = hit && (String(hit.tagName).toUpperCase() === 'FORM' ? hit : hit.closest && hit.closest('form'));
    return form && form.querySelector('input[type="file"]') ? form : null;
  }
  window.JGCareersSiteForm = { formOf: formOf, SIGN: SIGN };
  let asked = false, tries = 0;
  function check() {
    if (asked || window.__JG_CONTENT__) return true;
    if (!formOf(document)) return false;
    asked = true;
    try {
      chrome.runtime.sendMessage({ action: 'JG_CAREERS_SITE_FORM', url: location.href }, (r) => {
        void chrome.runtime.lastError;
        if (r && r.injected) console.log('[Job Genie] Careers-site application form found: page script loaded.');
      });
    } catch (e) {}
    return true;
  }
  if (check()) return;
  // Forms drawn by script appear late: look for 30 seconds.
  const t = setInterval(() => { if (check() || ++tries > 20) clearInterval(t); }, 1500);
})();
