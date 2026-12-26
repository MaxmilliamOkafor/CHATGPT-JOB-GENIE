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
  const SIGN = [
    'form[action*="greenhouse" i]', 'form#job_application_form', 'form.job_application_form',
    '#grnhse_app form', 'input[name^="job_application["]',
    'form[action*="lever.co" i]',
    // Teamtailor on the employer's own address (careers.holafly.com, 25 Dec
    // 2026): its form is known by its field names on any domain.
    'input[name^="candidate[job_applications_attributes]"]',
  ].join(', ');
  // A Teamtailor form is its own page, /jobs/<id>-<slug>/applications/new,
  // and so is Breezy's, /p/<id>-<slug>/apply (zerohash, 25 Dec 2026), with
  // no description on it: the posting is the same path without the last
  // part. '' for any other page.
  function postingPathOf(pathname) {
    const x = String(pathname || '');
    const m = /^((?:\/[a-z]{2}(?:-[a-z]{2})?)?\/jobs\/\d{4,}[^/]*)\/applications?(?:\/new)?\/?$/i.exec(x)
      || /^(\/p\/[0-9a-f]{8,}-[^/]+)\/apply\/?$/i.exec(x)
      || /^((?:\/[a-z]{2}(?:-[a-z]{2})?)?\/o\/[^/]+)\/c\/new\/?$/i.exec(x);
    return m ? m[1] : '';
  }
  // Pure so the test can run it on a page's markup.
  function formOf(doc) {
    let hit = null;
    try { hit = doc.querySelector(SIGN); } catch (e) { return null; }
    const form = hit && (String(hit.tagName).toUpperCase() === 'FORM' ? hit : hit.closest && hit.closest('form'));
    return form && form.querySelector('input[type="file"]') ? form : null;
  }
  // THE AD ITSELF ON THE EMPLOYER'S OWN ADDRESS (Hostaway on Recruitee,
  // careers.hostaway.com/o/..., 26 Dec 2026, live): the form comes only after
  // Apply, so nothing ever started there. The page's own files name the job
  // site that serves it, its address is one ad's, and it says it is a job.
  const HOSTED = [
    { files: 'recruiteecdn.com', path: /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/o\/[a-z0-9-]{4,}(?:\/c\/new)?\/?$/i },
    { files: 'teamtailor-cdn.com', path: /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/jobs\/\d{4,}[^/]*(?:\/applications\/new)?\/?$/i },
    // SAP SuccessFactors: careers.ornua.com/job/<name>/<id>/ (26 Dec 2026).
    { files: 'successfactors.', path: /^(?:\/[\w-]+)?\/job\/[^/]+\/\d{6,}\/?$/i, markup: true },
  ];
  function adOf(doc, pathname) {
    try {
      const h = HOSTED.find((x) => x.path.test(String(pathname || '')) && doc.querySelector('script[src*="' + x.files + '"], link[href*="' + x.files + '"]' + (x.markup ? ', img[src*="' + x.files + '"]' : '')));
      if (!h) return '';
      const says = Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).some((s) => /"@type"\s*:\s*\[?\s*"JobPosting"/i.test(s.textContent || ''));
      return says || (h.markup && doc.querySelector('[itemtype$="schema.org/JobPosting" i]')) ? h.files : '';
    } catch (e) { return ''; }
  }
  window.JGCareersSiteForm = { adOf: adOf, formOf: formOf, SIGN: SIGN, postingPathOf: postingPathOf };
  // Defined above on every page, the job sites' too (Breezy, where the page
  // script loads first and reads postingPathOf); only the looking below
  // is for careers sites, and once.
  if (window.__JG_CONTENT__ || window.__JG_CAREERS_FORM__) return;
  window.__JG_CAREERS_FORM__ = true;
  let asked = false, tries = 0;
  function check() {
    if (asked || window.__JG_CONTENT__) return true;
    if (!formOf(document) && !adOf(document, location.pathname)) return false;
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
