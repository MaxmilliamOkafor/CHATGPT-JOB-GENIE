// ATS Tailored CV & Cover Letter - Background Service Worker
// Handles extension lifecycle, Workday full flow coordination, Bulk CSV automation, and Auto-Trigger for ATS

// The audit log first, so it records everything after it (audit-log.js).
try { importScripts('audit-log.js'); } catch (e) {}
console.log('[ATS Tailor] Background service worker started');
try { importScripts('quiet-tab.js'); } catch (e) {}
// A follow-up lost to a restart is handed over again from the kept
// Workday files (followup-resume.js, Equinix 15 Dec 2026).
try { importScripts('job-key.js', 'followup-resume.js'); } catch (e) {}
// LinkedIn Easy Apply gets the CV on your profile as it is, never a
// tailored one (profile-cv.js, 20 Dec 2026). Only this extension's own
// LinkedIn page script asks, and only for that file.
try { importScripts('profile-cv.js'); } catch (e) {}
// Forms are filled from the profile as it is on your account now, not from
// the copy of the last time the popup was open (27 Dec 2026): read again when
// this script starts and when the sign-in is renewed, at most every 10 min.
try {
  const freshProfile = (renew) => { try { if (globalThis.JGProfileCv) JGProfileCv.refreshSavedProfile({ maxAgeMs: 600000, renew: !!renew }); } catch (e) {} };
  freshProfile(true);
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.ats_session && c.ats_session.newValue) freshProfile(); });
} catch (e) {}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== 'JG_PROFILE_CV') return;
  if (sender.id !== chrome.runtime.id) return;
  (async () => {
    let r = { ok: false, reason: 'unavailable' };
    try { if (globalThis.JGProfileCv) r = await JGProfileCv.getProfileCv(); } catch (e) { r = { ok: false, reason: String(e && e.message || e) }; }
    try { sendResponse(r); } catch (e) {}
  })();
  return true;
});
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== 'JG_FOLLOWUP_RESUME') return;
  if (sender.id !== chrome.runtime.id || !sender.tab || !sender.tab.id) return;
  // A moment first, so a follow-up handed over by tailoring right now is
  // found and not made twice.
  setTimeout(async () => {
    let r = { ok: false, why: 'unavailable' };
    try { if (globalThis.FollowupResume) r = await FollowupResume.resume(String(message.url || ''), sender.tab.id); } catch (e) { r = { ok: false, why: String(e && e.message || e) }; }
    try { if (globalThis.JGAudit && r.ok) JGAudit.event('follow-up', 'Follow-up handed over again from the kept files', { url: message.url }); } catch (e) {}
    try { sendResponse(r); } catch (e) {}
  }, 15000);
  return true;
});
// The follow-up window is minimised once the popup closes, never while it
// is open: taking focus from the popup closes it (6 Nov).
try {
  chrome.runtime.onConnect.addListener((port) => {
    if (!port || port.name !== 'jg-popup') return;
    port.onDisconnect.addListener(() => {
      try { if (globalThis.QuietTab && QuietTab.tuckAway) QuietTab.tuckAway(); } catch (e) {}
    });
  });
} catch (e) {}
try {
  importScripts('contact-enrichment.js', 'apollo-browser.js');
} catch (e) {
  console.warn('[Job Genie] Apollo browser lookup unavailable:', e && e.message);
}

// The job-site password, sealed (vault.js). One saved in plain text by an
// earlier version is sealed now, and the plain copy removed.
try {
  importScripts('vault.js');
  chrome.storage.local.get(['jg_ats_account', 'workday_password']).then((r) => {
    const a = r.jg_ats_account || {};
    if ((a.password && !a.sealed) || r.workday_password) self.JGVault.loadAccount().catch(() => {});
  }).catch(() => {});
} catch (e) {
  console.warn('[ATS Tailor] vault load failed:', e && e.message);
}

// 3.9.0 briefly scheduled follow-up nudges. Removed: one email per
// application, to the right person. Clear what it left behind (its
// timer and the documents it kept).
try {
  if (chrome.alarms) chrome.alarms.clear('jg_outreach').catch(() => {});
  chrome.storage.local.get(null).then((all) => {
    const old = Object.keys(all || {}).filter((k) => k === 'jg_outreach' || k === 'jg_outreach_paused' || k.startsWith('jg_outreach_files_'));
    if (old.length) chrome.storage.local.remove(old);
  }).catch(() => {});
} catch (e) {}

// A note that bounced: looked for once, a few minutes after it was sent
// (the popup sets the one-off alarm). Read-only, with Gmail read access on.
try {
  importScripts('followup-email.js', 'mailbox-codes.js', 'shared-inboxes.js', 'warm-contacts.js', 'bounces.js');
  chrome.alarms.onAlarm.addListener((al) => {
    if (al && al.name === 'jg_bounce_check' && globalThis.Bounces) globalThis.Bounces.check().catch(() => {});
  });
} catch (e) {
  console.warn('[Job Genie] bounce check unavailable:', e && e.message);
}

// Cross-origin fetch is only available here, so the published-recruiting-
// address finder runs in the worker rather than the popup.
try {
  importScripts('email-reveal.js', 'careers-address-finder.js', 'email-format-finder.js');
} catch (e) {
  console.warn('[ATS Tailor] careers-address-finder load failed:', e && e.message);
}

// Bulk Apply: the queue and the part that keeps it running when the
// dashboard is closed.
try {
  importScripts('bulk-queue.js', 'bulk-controller.js');
} catch (e) {
  console.warn('[ATS Tailor] bulk apply load failed:', e && e.message);
}

// OUTCOMES INTO THE AUDIT LOG. Every part writes its result to storage
// (a submission, a follow-up sent or not, a late attach, a tailored job,
// an Autopilot run); each change is recorded here as a step, so the audit
// shows what happened to every job in order, from one place.
try {
  const A = () => self.JGAudit;
  const newKeys = (o, n) => Object.keys(n || {}).filter((k) => !(o && k in o));
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !A()) return;
    try {
      if (ch.followup_last_outcome && ch.followup_last_outcome.newValue) {
        const v = ch.followup_last_outcome.newValue;
        A().event('follow-up', v.message || v.state || 'follow-up update', { state: v.state, job: v.job },
          /not-submitted|failed|error|no address/i.test((v.state || '') + ' ' + (v.message || '')) ? 'warning' : 'info');
      }
      if (ch.followup_sent_log) {
        const o = ch.followup_sent_log.oldValue || {}, n = ch.followup_sent_log.newValue || {};
        for (const k of Object.keys(n)) {
          const e = n[k] || {}, was = o[k];
          if (!was) A().event('follow-up', e.pending ? 'Follow-up opened in Gmail, not sent yet' : 'Follow-up email sent', Object.assign({ posting: k }, e), e.pending ? 'info' : 'success');
          else if (was.pending && !e.pending) A().event('follow-up', 'Follow-up email sent', Object.assign({ posting: k }, e), 'success');
        }
      }
      if (ch.jg_submitted) for (const k of newKeys(ch.jg_submitted.oldValue, ch.jg_submitted.newValue)) {
        A().event('apply', 'Application submitted and confirmed by the site', { posting: k }, 'success');
      }
      if (ch.jg_pa_attached && ch.jg_pa_attached.newValue) {
        const o = ch.jg_pa_attached.oldValue || {}, n = ch.jg_pa_attached.newValue;
        for (const tab of Object.keys(n)) for (const kind of Object.keys(n[tab] || {})) {
          if (!(o[tab] && o[tab][kind])) A().event('attach', (kind === 'cv' ? 'CV' : 'Cover letter') + ' attached when its upload field appeared', { tab }, 'success');
        }
      }
      if (ch.jg_pending_attach) {
        for (const tab of newKeys(ch.jg_pending_attach.oldValue, ch.jg_pending_attach.newValue)) {
          const e = ch.jg_pending_attach.newValue[tab];
          A().event('attach', 'Waiting for the upload field: ' + Object.keys((e && e.docs) || {}).join(' and '), { tab, site: e && e.host }, 'warning');
        }
      }
      if (ch.jg_last_tailored_for && ch.jg_last_tailored_for.newValue) {
        const v = ch.jg_last_tailored_for.newValue;
        A().event('tailor', 'Tailored: ' + (v.title || 'a job'), { url: v.url }, 'success');
      }
      if (ch.jg_autopilot_last && ch.jg_autopilot_last.newValue) {
        A().event('autopilot', 'Autopilot run finished', ch.jg_autopilot_last.newValue);
      }
    } catch (e) {}
  });
} catch (e) {}

// THE TOOLBAR ICON OPENS THE POPUP, as it always did. A side panel was
// tried on 28 Oct and taken out again on 2 Nov at your request; this
// undoes the panel setting Chrome kept from that version.
try {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
} catch (e) {}

// A tailored CV or letter that could not attach yet waits for its upload
// field on the job's tab.
try {
  importScripts('pending-attach.js');
} catch (e) {
  console.warn('[ATS Tailor] pending attach load failed:', e && e.message);
}

// Apply for me: is the posting still open, and Greenhouse's question list.
try {
  // The job ad guard first: the board's feed is cleaned as it is read.
  importScripts('job-ad-guard.js');
  importScripts('posting-check.js');
} catch (e) {
  console.warn('[ATS Tailor] posting check load failed:', e && e.message);
}

// Daily Job Search: the optional morning fetch from the boards.
try {
  importScripts('daily-job-search-engine.js', 'job-board-api.js', 'daily-job-fetch.js', 'euro-top-tech.js', 'daily-job-auto.js', 'search-collect.js');
} catch (e) {
  console.warn('[ATS Tailor] daily job search load failed:', e && e.message);
}

// Autopilot: find jobs that fit, then send them to Bulk Apply.
try {
  importScripts('ghost-jobs.js');
  // Who may apply, languages and closing dates. Its own try: Autopilot
  // runs without it, only without those checks.
  try { importScripts('autofill-core.js', 'posting-gates.js'); } catch (e) { console.warn('[ATS Tailor] posting gates load failed:', e && e.message); }
  importScripts('keyword-taxonomy.js', 'jd-requirements.js', 'job-match.js', 'starter-companies.js', 'named-employers.js', 'my-search-list.js', 'autopilot.js');
} catch (e) {
  console.warn('[ATS Tailor] autopilot load failed:', e && e.message);
}

// ============ AUTO-TRIGGER ATS DETECTION ============
// ATS Platform Detection Map - EXCLUDED: Lever, Ashby, Rippling, LinkedIn, Indeed
// v3.3: EXPANDED with 50+ additional platforms for maximum coverage
const ATS_PLATFORMS = {
  // Workday ecosystem
  'workday.com': 'Workday',
  'myworkdayjobs.com': 'Workday',
  'wd1.myworkdayjobs.com': 'Workday',
  'wd2.myworkdayjobs.com': 'Workday',
  'wd3.myworkdayjobs.com': 'Workday',
  'wd5.myworkdayjobs.com': 'Workday',
  // Greenhouse ecosystem
  'greenhouse.io': 'Greenhouse',
  'job-boards.greenhouse.io': 'Greenhouse',
  'boards.greenhouse.io': 'Greenhouse',
  'embed.greenhouse.io': 'Greenhouse',
  // iCIMS
  'icims.com': 'iCIMS',
  'jobs.icims.com': 'iCIMS',
  'careers.icims.com': 'iCIMS',
  // Major standalone ATS
  'smartrecruiters.com': 'SmartRecruiters',
  'jobs.smartrecruiters.com': 'SmartRecruiters',
  'jobs.ashbyhq.com': 'Ashby',
  'jobvite.com': 'Jobvite',
  'app.jobvite.com': 'Jobvite',
  'hire.jobvite.com': 'Jobvite',
  'bamboohr.com': 'BambooHR',
  'recruitee.com': 'Recruitee',
  'breezy.hr': 'Breezy',
  'app.breezy.hr': 'Breezy',
  'taleo.net': 'Oracle Taleo',
  'tbe.taleo.net': 'Oracle Taleo',
  'chk.tbe.taleo.net': 'Oracle Taleo',
  'apply.workable.com': 'Workable',
  'workable.com': 'Workable',
  'jobs.workable.com': 'Workable',
  'recruiting.ultipro.com': 'UltiPro',
  'recruiting2.ultipro.com': 'UltiPro',
  'teamtailor.com': 'Teamtailor',
  'bullhorn.com': 'Bullhorn',
  'bullhornstaffing.com': 'Bullhorn',
  // v3.3 expanded ATS coverage
  'pinpointhq.com': 'Pinpoint',
  'jobs.pinpointhq.com': 'Pinpoint',
  'jobadder.com': 'JobAdder',
  'jazzhr.com': 'JazzHR',
  'applytojob.com': 'JazzHR',
  'app.jazzhr.com': 'JazzHR',
  'recruiterbox.com': 'RecruiterBox',
  'hirebridge.com': 'HireBridge',
  'silkroad.com': 'SilkRoad',
  'kenexa.com': 'IBM Kenexa',
  'brassring.com': 'IBM BrassRing',
  'sjobs.brassring.com': 'IBM BrassRing',
  'workforcenow.adp.com': 'ADP',
  'myworkforce.adp.com': 'ADP',
  'successfactors.com': 'SAP SuccessFactors',
  'jobs.sap.com': 'SAP SuccessFactors',
  'career.successfactors.eu': 'SAP SuccessFactors',
  'cornerstoneondemand.com': 'Cornerstone',
  'csod.com': 'Cornerstone',
  'peopleclick.com': 'PeopleClick',
  'ukg.com': 'UKG',
  'jobs.ukg.com': 'UKG',
  'ukg.net': 'UKG',
  'eightfold.ai': 'Eightfold',
  'clearcompany.com': 'ClearCompany',
  'hrmdirect.com': 'ClearCompany',
  'recruiting.paylocity.com': 'Paylocity',
  'homerun.co': 'Homerun',
  'catsone.com': 'CATS',
  'careerpuck.com': 'CareerPuck',
  'join.com': 'JOIN',
  'hire.trakstar.com': 'Trakstar Hire',
  'ceipal.com': 'Ceipal',
  'zohorecruit.com': 'Zoho Recruit',
  'jobs.personio.com': 'Personio',
  'jobs.personio.de': 'Personio',
  'factorialhr.com': 'Factorial',
  'jobs.gem.com': 'Gem',
  'peoplehr.com': 'PeopleHR',
  'app.hibob.com': 'Bob',
  'oraclecloud.com': 'Oracle HCM',
  'fa.oraclecloud.com': 'Oracle HCM',
  'jobs.oracle.com': 'Oracle',
  'careers.oracle.com': 'Oracle',
  // Tier-1 direct career sites
  'amazon.jobs': 'Amazon Jobs',
  'careers.google.com': 'Google Careers',
  'careers.microsoft.com': 'Microsoft Careers',
  'careers.meta.com': 'Meta Careers',
  'jobs.apple.com': 'Apple Careers',
  'careers.netflix.com': 'Netflix Careers',
  'jobs.netflix.com': 'Netflix Careers',
  'openai.com/careers': 'OpenAI Careers',
  'anthropic.com/careers': 'Anthropic Careers',
  'stripe.com/jobs': 'Stripe Careers',
  'careers.ibm.com': 'IBM Careers',
  'careers.accenture.com': 'Accenture Careers',
  'careers.deloitte.com': 'Deloitte Careers',
  'careers.pwc.com': 'PwC Careers',
  'jobs.jpmorgan.com': 'JPMorgan Careers',
  'jobs.gs.com': 'Goldman Sachs Careers',
  'careers.morganstanley.com': 'Morgan Stanley Careers'
};

// Thank you page URL patterns to SKIP
const THANK_YOU_URL_PATTERNS = [
  '/thank-you', '/thankyou', '/thanks', 
  '/application-submitted', '/application-complete', '/application-success',
  '/submitted', '/success', '/confirmation', '/confirmed',
  '/complete', '/applied', '/finished'
];

// Track processed tabs to avoid duplicate triggers (capped to prevent memory leak)
const processedTabs = new Set();
const MAX_PROCESSED_TABS = 100;

// Track thank you pages to skip (capped)
const thankYouPages = new Set();
const MAX_THANK_YOU_PAGES = 200;

function cappedAddProcessedTab(tabId) {
  if (processedTabs.size >= MAX_PROCESSED_TABS) {
    processedTabs.delete(processedTabs.values().next().value);
  }
  processedTabs.add(tabId);
}

function cappedAddThankYouPage(url) {
  if (thankYouPages.size >= MAX_THANK_YOU_PAGES) {
    thankYouPages.delete(thankYouPages.values().next().value);
  }
  thankYouPages.add(url);
}

// Check if URL is a thank you page
function isThankYouPageUrl(url) {
  if (!url) return false;
  const urlLower = url.toLowerCase();
  
  for (const pattern of THANK_YOU_URL_PATTERNS) {
    if (urlLower.includes(pattern)) {
      return true;
    }
  }
  return false;
}

// Detect if URL matches an ATS platform (EXCLUDED platforms ignored)
function detectATSPlatform(url) {
  if (!url) return null;
  const urlLower = url.toLowerCase();
  
  // Skip thank you pages
  if (isThankYouPageUrl(urlLower)) {
    console.log('[ATS Tailor] 🛑 Skipping Thank You page:', url);
    return null;
  }
  
  // Excluded platforms - never auto-trigger
  if (urlLower.includes('lever.co') || 
      urlLower.includes('rippling.com') || urlLower.includes('linkedin.com') || 
      urlLower.includes('indeed.com')) {
    return null;
  }

  for (const [domain, platform] of Object.entries(ATS_PLATFORMS)) {
    if (urlLower.includes(domain)) {
      return platform;
    }
  }
  return null;
}

// Check if auto-trigger is enabled
async function isAutoTriggerEnabled() {
  try {
    const data = await chrome.storage.local.get(['autoTriggerEnabled']);
    return data.autoTriggerEnabled !== false; // Default enabled
  } catch (error) {
    console.error('[ATS Tailor] Error checking auto-trigger setting:', error);
    return true; // Default enabled
  }
}

// THE TAILORING RUNNER (tailor-runner.js): one per job tab, only while
// another tool fills that tab, or you open a Workday ad, with the popup closed.
const tailorRunners = new Map();
// A WORKDAY AD YOU OPEN IS TAILORED WITH THE POPUP CLOSED TOO (MSIG USA,
// 25 Dec 2026: "Not tailored yet. Click the Job Genie icon"). An ad has no
// upload box, so the page itself never starts. Only the tab in front, only
// signed in, and the runner is marked "ad": it makes the files and stops,
// it never presses Apply or Submit.
// The same for any other job site's ad, once its page has looked for an upload
// box and found none (content.js, adPage): the page has no form to start from.
async function workdayAdInFront(tabId, adPage) {
  try {
    const t = await chrome.tabs.get(tabId);
    const u = new URL(t.url || '');
    if (!t.active) return false;
    const wd = /(?:^|\.)(?:myworkdayjobs|myworkdaysite)\.com$/i.test(u.hostname);
    if (!wd && !(adPage && /^https:$/.test(u.protocol) && !isThankYouPageUrl(u.pathname))) return false;
    if (wd && !/\/(?:job|details)\//i.test(u.pathname)) return false;
    if (/\/(?:apply|applyManually|autofillWithResume|useMyLastApplication|login|createAccount)(?!\/job\/)(?:\/|$)/i.test(u.pathname)) return false;
    const s = await chrome.storage.local.get(['ats_session']);
    return !!(s.ats_session && s.ats_session.access_token);
  } catch (e) { return false; }
}
// One key for a job on every page of its application.
const runnerJobKey = (url) => { try { return (JobKey.workdayJobKey && JobKey.workdayJobKey(url)) || JobKey.of(url); } catch (e) { return String(url || '').split('#')[0]; } };
/** The runner page working for this tab, also after this worker was restarted. */
async function runnerPageFor(tabId) {
  try {
    const all = await chrome.tabs.query({ url: chrome.runtime.getURL('popup.html') + '*' });
    return all.find((t) => new RegExp('[?&]tailorTab=' + tabId + '(?:&|$)').test(t.url || t.pendingUrl || '')) || null;
  } catch (e) { return null; }
}
async function openTailorRunner(tabId, adPage, note) {
  const jobUrl = (note && note.jobInfo && note.jobInfo.url) || '';
  const key = jobUrl ? runnerJobKey(jobUrl) : '';
  const open = tailorRunners.get(tabId);
  // Being opened this very moment for the same job (the page asks twice).
  if (open && open.runner === -1 && open.key === key && Date.now() - open.at < 30000) return false;
  const page = await runnerPageFor(tabId);
  if (page) {
    let was = open ? open.key : '';
    try { was = was || new URL(page.url || page.pendingUrl).searchParams.get('job') || ''; } catch (e) {}
    if (!key || !was || was === key) return false;
    // THE TAB IS ON THE NEXT JOB (LazyApply skipped the first one): its
    // runner was left making files for the old job, this job was told
    // "queued", and it went out with the general CV (31 Dec 2026).
    try { await chrome.tabs.remove(page.id); } catch (e) {}
  }
  tailorRunners.delete(tabId);
  if (!(await isAutoTriggerEnabled())) return false;
  if (typeof BulkController !== 'undefined' && await BulkController.isBulkTab(tabId)) return false;
  let tool = await toolFilling(tabId);
  const ad = !tool && await workdayAdInFront(tabId, adPage);
  if (ad) tool = true;
  if (!tool) return false;
  const url = chrome.runtime.getURL('popup.html') + '?tailorTab=' + tabId + (ad ? '&ad=1' : '') + (key ? '&job=' + encodeURIComponent(key) : '');
  tailorRunners.set(tabId, { runner: -1, at: Date.now(), key });
  // This tab's own note: the shared one is overwritten by the next tab that asks.
  if (note) { try { await chrome.storage.local.set({ ['jg_tailor_note_' + tabId]: Object.assign({}, note, { timestamp: Date.now() }) }); } catch (e) {} }
  try {
    const t = globalThis.QuietTab && QuietTab.open ? await QuietTab.open(url) : await chrome.tabs.create({ url, active: false });
    tailorRunners.set(tabId, { runner: t && t.id, at: Date.now(), key });
    console.log('[ATS Tailor] Tailoring runner opened for tab', tabId);
    return true;
  } catch (e) { tailorRunners.delete(tabId); return false; }
}
chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.action !== 'JG_TAILOR_RUNNER_DONE') return;
  const id = Number(message.tabId), open = tailorRunners.get(id), from = sender && sender.tab && sender.tab.id;
  // A runner already replaced by the next job's says nothing about that one.
  if (open && open.runner > 0 && from && from !== open.runner) return;
  tailorRunners.delete(id);
});
/** Is LazyApply or Jobright filling this tab? */
async function toolFilling(tabId) {
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => !!(window.JGLazy ? window.JGLazy.running() : Date.now() - Number(document.documentElement.getAttribute('data-lazyapply-run') || 0) < 70000) });
    return !!(r && r[0] && r[0].result);
  } catch (e) { return false; }
}
// An ad another tool is about to open the form of: the page makes the CV
// itself once its upload box is drawn, so the runner is opened only when no
// box has come after a few seconds (never two tailorings of one job).
async function formCame(tabId, url) {
  if (JobKey.isWorkday && JobKey.isWorkday(url)) return false;
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const t = await chrome.tabs.get(tabId);
      if (t.url && runnerJobKey(t.url) !== runnerJobKey(url)) return true;   // another page: it asks for itself
      const r = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => Array.from(document.querySelectorAll('input[type="file"]')).some((i) => !i.closest('[id^="ua-"],[id*="lazy" i],#autoFillTemplate,#ats-auto-banner')) });
      if (r && r[0] && r[0].result) return true;
    } catch (e) { return true; }
  }
  return false;
}

// Main auto-trigger handler
async function handleAutoTrigger(tabId, url) {
  try {
    // Check if already processed this tab
    if (processedTabs.has(tabId)) {
      console.log('[ATS Tailor] Tab already processed, skipping:', tabId);
      return;
    }

    // A Bulk Apply tab is tailored by its runner; a second run here would
    // race it for the same upload fields.
    if (typeof BulkController !== 'undefined' && await BulkController.isBulkTab(tabId)) {
      console.log('[ATS Tailor] Bulk Apply tab, auto-trigger stands aside:', tabId);
      return;
    }

    // Check if auto-trigger is enabled
    const enabled = await isAutoTriggerEnabled();
    if (!enabled) {
      console.log('[ATS Tailor] Auto-trigger disabled in settings');
      return;
    }

    // Detect ATS platform (EXCLUDED: Lever, Rippling, LinkedIn, Indeed)
    const platform = detectATSPlatform(url);
    if (!platform) {
      console.log('[ATS Tailor] No supported ATS platform detected:', url);
      return;
    }

    console.log(`[ATS Tailor] ⚡ ATS Platform detected: ${platform} on tab ${tabId}`);
    
    // Mark as processed immediately to prevent duplicate triggers
    cappedAddProcessedTab(tabId);

    // Wait for content script to be ready (2 seconds delay)
    await delay(2000);

    // Send auto-trigger message to content script
    chrome.tabs.sendMessage(
      tabId,
      {
        action: 'AUTO_TRIGGER_EXTRACT_APPLY',
        platform: platform,
        url: url
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.warn('[ATS Tailor] Content script not ready:', chrome.runtime.lastError.message);
          // Remove from processed tabs so it can retry on next load
          processedTabs.delete(tabId);
        } else if (response && response.success) {
          console.log(`[ATS Tailor] ✅ Auto-trigger successful on ${platform}`);
          
          // Set badge to indicate auto-trigger is running
          chrome.action.setBadgeText({ text: '⚡', tabId });
          chrome.action.setBadgeBackgroundColor({ color: '#f59e0b', tabId });
          
          // Remove from processed tabs after 5 minutes (allow re-trigger on page refresh)
          setTimeout(() => processedTabs.delete(tabId), 300000);
        } else {
          // Remove from processed so it can retry
          processedTabs.delete(tabId);
        }
      }
    );
  } catch (error) {
    console.error('[ATS Tailor] Auto-trigger error:', error);
    processedTabs.delete(tabId);
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Listen for tab updates - Auto-trigger when ATS page loads
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    handleAutoTrigger(tabId, tab.url);
  }
});

// ORACLE ON AN EMPLOYER'S OWN DOMAIN (Dell, 6 Dec 2026): the job page was
// enterpriseplatform.dell.com, which no content-script match covers, so
// Job Genie never loaded there: no job read, no tailoring, no autofill.
// Oracle's candidate site is known by its path on any domain; the page
// scripts are loaded there once, the same files the manifest loads.
const ORACLE_CX_PATH = /^\/hcmUI\/CandidateExperience\//i;
async function ensureJobGenieOnOwnDomainOracle(tabId, url) {
  let u;
  try { u = new URL(url); } catch (e) { return; }
  if (u.protocol !== 'https:' || !ORACLE_CX_PATH.test(u.pathname)) return;
  if (/(?:^|\.)(?:oraclecloud\.(?:com|eu)|oracle\.com)$/i.test(u.hostname)) return; // loaded by the manifest
  if (_isAutofillBlockedUrl(url)) return;
  try {
    const [probe] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => {
      if (window.__jgOwnDomainLoaded) return true;
      window.__jgOwnDomainLoaded = true;
      return false;
    } });
    if (probe && probe.result) return;
    const main = (chrome.runtime.getManifest().content_scripts || [])[0];
    if (!main || !main.js) return;
    if (main.css && main.css.length) await chrome.scripting.insertCSS({ target: { tabId, frameIds: [0] }, files: main.css }).catch(() => {});
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: main.js });
    console.log('[ATS Tailor] Oracle candidate site on its own domain, page scripts loaded:', u.hostname);
  } catch (e) {
    console.warn('[ATS Tailor] Could not load page scripts on', u.hostname, e && e.message);
  }
}
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab && tab.url) ensureJobGenieOnOwnDomainOracle(tabId, tab.url);
});

// Listen for tab activation - Auto-trigger when switching to ATS tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url && tab.status === 'complete') {
      handleAutoTrigger(activeInfo.tabId, tab.url);
    }
  } catch (error) {
    console.error('[ATS Tailor] Tab activation error:', error);
  }
});

// Clean up processed tabs when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  processedTabs.delete(tabId);
});

console.log('[ATS Tailor] Background script ready - Auto-trigger ACTIVE (Workday, Greenhouse, iCIMS, SmartRecruiters, etc.)');

// Bulk CSV queue state
let bulkQueue = [];
let currentBulkTabId = null;
let bulkProgress = { completed: 0, total: 0, currentJob: '', isPaused: false, isStopped: false };

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[ATS Tailor] Extension installed - setting defaults');
    chrome.storage.local.set({
      workday_auto_enabled: true,
      autoTriggerEnabled: true
    });
  } else if (details.reason === 'update') {
    console.log('[ATS Tailor] Extension updated to version', chrome.runtime.getManifest().version);
    chrome.storage.local.get(['workday_auto_enabled', 'autoTriggerEnabled'], (result) => {
      if (result.workday_auto_enabled === undefined) {
        chrome.storage.local.set({ workday_auto_enabled: true });
      }
      if (result.autoTriggerEnabled === undefined) {
        chrome.storage.local.set({ autoTriggerEnabled: true });
      }
    });
  }
});

// Update bulk progress in storage for popup sync
function updateBulkProgressStorage() {
  chrome.storage.local.set({ bulkProgress });
}

// Process next job in bulk queue
async function processNextBulkJob() {
  if (bulkProgress.isStopped || bulkProgress.isPaused) {
    console.log('[ATS Tailor Bulk] Queue paused/stopped');
    return;
  }
  
  if (bulkQueue.length === 0) {
    console.log('[ATS Tailor Bulk] Queue complete!');
    bulkProgress.currentJob = 'Complete!';
    updateBulkProgressStorage();
    
    // Close bulk tab if exists
    if (currentBulkTabId) {
      try { chrome.tabs.remove(currentBulkTabId); } catch {}
      currentBulkTabId = null;
    }
    return;
  }
  
  const job = bulkQueue.shift();
  bulkProgress.currentJob = job.url;
  updateBulkProgressStorage();
  
  console.log('[ATS Tailor Bulk] Processing:', job.url);
  
  try {
    // Create or navigate to tab
    if (currentBulkTabId) {
      await chrome.tabs.update(currentBulkTabId, { url: job.url });
    } else {
      const tab = await chrome.tabs.create({ url: job.url, active: false });
      currentBulkTabId = tab.id;
    }
    
    // Wait for tab to load, then trigger automation
    const onTabUpdated = (tabId, changeInfo) => {
      if (tabId === currentBulkTabId && changeInfo.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(onTabUpdated);
        
        // Wait 2s for page JS to initialize, then trigger automation
        setTimeout(() => {
          chrome.tabs.sendMessage(currentBulkTabId, { 
            action: 'TRIGGER_BULK_AUTOMATION',
            jobUrl: job.url
          }).catch(err => {
            console.log('[ATS Tailor Bulk] Could not message tab:', err);
            // Move to next job on error
            bulkProgress.completed++;
            updateBulkProgressStorage();
            processNextBulkJob();
          });
        }, 2000);
      }
    };
    
    chrome.tabs.onUpdated.addListener(onTabUpdated);
    
  } catch (err) {
    console.error('[ATS Tailor Bulk] Error processing job:', err);
    bulkProgress.completed++;
    updateBulkProgressStorage();
    processNextBulkJob();
  }
}

// GMAIL READ-ONLY CONNECT, run here so it finishes when the popup closes
// behind Google's sign-in window (23 Nov). Only the extension's own pages.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== 'JG_MAILBOX_CONNECT') return;
  if (sender.id !== chrome.runtime.id || sender.tab) return;
  (async () => {
    try {
      if (typeof MailboxCodes === 'undefined') { sendResponse({ ok: false, error: 'The Gmail reader did not load: reload Job Genie.' }); return; }
      await MailboxCodes.connect();
      sendResponse({ ok: true });
    } catch (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); }
  })();
  return true;
});

// Keep service worker alive and handle messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.action === 'JG_APOLLO_BROWSER_LOOKUP') {
    // Only our popup may start a lookup, never a website/content script.
    // popup.html itself or a Bulk Apply runner (popup.html?bulkTab=...).
    const page = String(sender.url || '').split(/[?#]/)[0];
    if (sender.id !== chrome.runtime.id || page !== chrome.runtime.getURL('popup.html')) {
      sendResponse({ ok: false, results: [], reason: 'unauthorized' });
      return false;
    }
    if (typeof ApolloBrowser === 'undefined') {
      sendResponse({ ok: false, results: [], reason: 'apollo-browser-unavailable' });
      return false;
    }
    const ctx = {};
    for (const key of ['company', 'title', 'location', 'domain', 'url', 'jobId']) {
      ctx[key] = String(message.context?.[key] || '').slice(0, 2000);
    }
    // Addresses already written to at this employer, never chosen again.
    ctx.avoid = (Array.isArray(message.context?.avoid) ? message.context.avoid : [])
      .map((e) => String(e || '').toLowerCase().trim()).filter((e) => /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(e)).slice(0, 60);
    ApolloBrowser.lookup(ctx).then(sendResponse, () => sendResponse({ ok: false, results: [], reason: 'apollo-browser-unavailable' }));
    return true;
  }
  // ============ APPLY FOR ME: POSTING STILL OPEN? ============
  if (message && message.action === 'JG_POSTING_CHECK' && typeof PostingCheck !== 'undefined') {
    PostingCheck.check(message.url, null, { text: typeof message.text === 'string' ? message.text.slice(0, 60000) : '' })
      .then((r) => sendResponse(r), () => sendResponse({ live: null }));
    return true;
  }

  // ============ THE FULL POSTING TEXT, FROM THE BOARD'S FEED ============
  if (message && message.action === 'JG_POSTING_TEXT' && typeof PostingCheck !== 'undefined') {
    PostingCheck.text(message.url, message.links).then((r) => sendResponse(r), (e) => sendResponse({ ok: false, reason: String(e && e.message || e) }));
    return true;
  }

  // ============ THE EMPLOYER'S NAME, FROM THE JOB BOARD ============
  if (message && message.action === 'JG_COMPANY_NAME' && typeof PostingCheck !== 'undefined') {
    PostingCheck.company(message.url, message.links).then((r) => sendResponse(r), () => sendResponse({ name: '' }));
    return true;
  }

  // ============ DAILY JOB SEARCH: A SEARCH TAB THAT HAS BEEN READ ============
  if (message && message.action === 'JG_SEARCH_TAB_DONE') {
    const tabId = sender && sender.tab && sender.tab.id;
    chrome.storage.local.get(['jg_daily_search_tabs']).then(async (r) => {
      const list = (r && r.jg_daily_search_tabs) || [];
      if (!tabId || !list.includes(tabId)) { sendResponse({ closed: false }); return; }
      await chrome.storage.local.set({ jg_daily_search_tabs: list.filter((x) => x !== tabId) });
      try { await chrome.tabs.remove(tabId); } catch (e) {}
      sendResponse({ closed: true });
    }, () => sendResponse({ closed: false }));
    return true;
  }

  // ============ YOUR PROFILE, FOR A PAGE THAT HAS NONE SAVED ============
  if (message && message.action === 'JG_PROFILE_GET' && typeof Autopilot !== 'undefined') {
    chrome.storage.local.get(['ats_session'])
      .then((r) => Autopilot.loadProfile(null, r && r.ats_session))
      .then((p) => sendResponse({ profile: p || null }), () => sendResponse({ profile: null }));
    return true;
  }

  // ============ AUTOPILOT ============
  if (message && message.action === 'JG_AUTOPILOT_RUN' && typeof Autopilot !== 'undefined') {
    const p = Autopilot.run({ limit: message.limit, profile: message.profile });
    p.then((r) => sendResponse(r || { ok: true }), (e) => sendResponse({ ok: false, reason: String(e && e.message || e) }));
    return true;
  }

  // Every search read in the background, and its Stop.
  if (message && message.action === 'JG_COLLECT_START' && typeof SearchCollect !== 'undefined') {
    const busy = SearchCollect.isRunning();
    SearchCollect.run({ searches: message.searches, restart: !!message.restart })
      .catch((e) => console.warn('[Daily Job Search] collect failed:', e && e.message));
    sendResponse({ ok: true, busy });
    return false;
  }
  if (message && message.action === 'JG_COLLECT_STOP' && typeof SearchCollect !== 'undefined') {
    sendResponse({ ok: true, running: SearchCollect.stop() });
    return false;
  }

  // Stop for Apply for me: ends the job search, and the applying with it.
  if (message && message.action === 'JG_AUTOPILOT_STOP') {
    const searching = typeof Autopilot !== 'undefined' ? Autopilot.stop() : false;
    sendResponse({ ok: true, searching });
    return false;
  }

  // ============ DAILY JOB SEARCH, MORNING FETCH ============
  if (message && (message.action === 'JG_DAILY_SCHEDULE' || message.action === 'JG_DAILY_RUN_NOW' || message.action === 'JG_DAILY_CLEAR_BADGE')
    && typeof DailyJobAuto !== 'undefined') {
    const p = message.action === 'JG_DAILY_SCHEDULE' ? DailyJobAuto.schedule()
      : message.action === 'JG_DAILY_RUN_NOW' ? DailyJobAuto.run().then(() => ({ ok: true }))
        : DailyJobAuto.clearBadge().then(() => ({ ok: true }));
    p.then((r) => sendResponse(r || { ok: true }), (e) => sendResponse({ error: String(e && e.message || e) }));
    return true;
  }

  // ============ BULK APPLY ============
  if (message && typeof message.action === 'string' && message.action.indexOf('JG_BULK_') === 0
    && typeof BulkController !== 'undefined') {
    const tabId = sender && sender.tab && sender.tab.id;
    let p;
    if (message.action === 'JG_BULK_RESULT') p = BulkController.onResult(message.jobId, message.result, tabId).then(() => ({ ok: true }));
    else if (message.action === 'JG_BULK_IS_BULK_TAB') p = BulkController.isBulkTab(tabId).then((bulk) => ({ bulk }));
    else p = BulkController.handle(message);
    p.then((r) => sendResponse(r || { ok: true }), (e) => sendResponse({ error: String(e && e.message || e) }));
    return true;
  }

  if (message.action === 'keepAlive') {
    sendResponse({ status: 'alive' });
    return true;
  }
  
  // THE POSTING FROM THE PLATFORM'S OWN API, FETCHED HERE.
  //
  // A content script's fetch carries the page's origin, so a
  // cross-origin call to boards-api.greenhouse.io is a CORS request that
  // the page cannot make. The service worker has the extension's host
  // permissions and no such restriction, which is why this hop exists
  // rather than fetching inline.
  //
  // The URL is built by ats-platforms.js from the page's own URL, and
  // checked again here: a message handler that fetches whatever it is
  // handed is an open proxy inside the extension's permissions.
  if (message.action === 'JD_API_FETCH' && message.url) {
    (async () => {
      const ALLOWED = [
        /^https:\/\/boards-api\.greenhouse\.io\/v1\/boards\//,
        /^https:\/\/api\.smartrecruiters\.com\/v1\/companies\/[A-Za-z0-9._%-]+\/postings\/[A-Za-z0-9-]+$/,
        /^https:\/\/[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com\/wday\/cxs\//i,
        /^https:\/\/[a-z0-9-]+\.fa(?:\.[a-z0-9-]+)?\.oraclecloud\.(?:com|eu)\/hcmRestApi\/resources\/latest\/recruitingCEJobRequisitionDetails\?/i,
        // The same feed on an employer's own domain (enterpriseplatform.dell.com).
        /^https:\/\/[a-z0-9.-]+\/hcmRestApi\/resources\/latest\/recruitingCEJobRequisitionDetails\?expand=all&onlyData=true&finder=ById;Id=%22\d+%22,siteNumber=[A-Za-z0-9_%-]+$/i,
      ];
      if (!ALLOWED.some((re) => re.test(message.url))) {
        sendResponse({ ok: false, error: 'url not allowed' });
        return;
      }
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 6000);
      try {
        const res = await fetch(message.url, {
          method: 'GET',
          headers: Object.assign({ Accept: 'application/json' }, message.headers || {}),
          credentials: 'omit',
          signal: ctl.signal,
        });
        if (!res.ok) { sendResponse({ ok: false, error: 'HTTP ' + res.status }); return; }
        const text = await res.text();
        // A posting is tens of kilobytes; anything far larger is not the
        // thing we asked for.
        sendResponse(text.length > 600000
          ? { ok: false, error: 'response too large' }
          : { ok: true, body: text });
      } catch (e) {
        sendResponse({ ok: false, error: (e && e.name === 'AbortError') ? 'timeout' : String(e && e.message) });
      } finally {
        clearTimeout(timer);
      }
    })();
    return true;                       // async sendResponse
  }

  // Reset processed tab for re-triggering
  if (message.action === 'resetProcessedTab' && message.tabId) {
    processedTabs.delete(message.tabId);
    sendResponse({ success: true });
    return true;
  }
  
  // Toggle auto-trigger setting
  if (message.action === 'SET_AUTO_TRIGGER') {
    chrome.storage.local.set({ autoTriggerEnabled: message.enabled });
    console.log('[ATS Tailor] Auto-trigger setting changed to:', message.enabled);
    sendResponse({ success: true });
    return true;
  }
  
  // A form in a frame asks whether LazyApply is filling the page around it.
  // A form in another site's frame asks whether the page around it is
  // still being tailored for (lazyapply-sync.js tailoring()).
  if (message.action === 'JG_TAILOR_ASK') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (!tabId) { sendResponse({ working: false }); return true; }
    chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => { const m = /^working\|(\d+)$/.exec(document.documentElement.getAttribute('data-jobgenie-tailor') || ''); return !!m && Date.now() - Number(m[1]) < 100000; } })
      .then((r) => sendResponse({ working: !!(r && r[0] && r[0].result) }), () => sendResponse({ working: false }));
    return true;
  }
  // The Workday engine's upload step, for a Workday application another
  // tool is filling (content.js wdWatch). It is otherwise loaded only with
  // "Fill application forms automatically" on, or by Apply for me.
  if (message.action === 'JG_WD_ENGINE') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (!tabId) { sendResponse({ ok: false }); return true; }
    chrome.scripting.executeScript({ target: { tabId, frameIds: [sender.frameId || 0] }, files: ['workday-engine.js', 'workday-steps.js'] })
      .then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: e && e.message }));
    return true;
  }
  if (message.action === 'JG_LAZY_ASK') {
    const tabId = sender && sender.tab && sender.tab.id;
    if (!tabId) { sendResponse({ running: false }); return true; }
    chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => !!(window.JGLazy ? window.JGLazy.running() : Date.now() - Number(document.documentElement.getAttribute('data-lazyapply-run') || 0) < 70000) })
      .then((r) => sendResponse({ running: !!(r && r[0] && r[0].result) }), () => sendResponse({ running: false }));
    return true;
  }

  // Open the extension popup when automation starts
  if (message.action === 'openPopup') {
    chrome.action.setBadgeText({ text: '⚙️' });
    chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    sendResponse({ status: 'badge_set' });
    return true;
  }
  
  // Clear badge when automation completes
  if (message.action === 'clearBadge') {
    chrome.action.setBadgeText({ text: '' });
    sendResponse({ status: 'badge_cleared' });
    return true;
  }

  // Handle Workday full flow trigger from popup
  if (message.action === 'TRIGGER_WORKDAY_FLOW') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: 'START_WORKDAY_FLOW',
          candidateData: message.candidateData
        });
      }
    });
    sendResponse({ status: 'triggered' });
    return true;
  }

  // Handle ATS Tailor autofill (from Workday flow completion)
  if (message.action === 'ATS_TAILOR_AUTOFILL') {
    console.log('[ATS Tailor] Received autofill request for platform:', message.platform);
    chrome.storage.local.set({
      pending_autofill: {
        platform: message.platform,
        candidate: message.candidate,
        jobData: message.jobData,
        timestamp: Date.now()
      }
    });
    sendResponse({ status: 'queued' });
    return true;
  }

  // Handle Workday credentials update
  if (message.action === 'UPDATE_WORKDAY_CREDENTIALS') {
    // The password is never kept in plain text: it is saved sealed by the
    // page (vault.js). Only the email is kept here.
    if (message.email) chrome.storage.local.set({ workday_email: message.email });
    sendResponse({ status: 'updated' });
    return true;
  }
  
  // Handle TRIGGER_EXTRACT_APPLY from content script - forward to popup or queue
  if (message.action === 'TRIGGER_EXTRACT_APPLY') {
    console.log('[ATS Tailor Background] Received TRIGGER_EXTRACT_APPLY, forwarding to popup');
    
    chrome.action.setBadgeText({ text: '⚡' });
    chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    
    chrome.storage.local.set({
      pending_extract_apply: {
        jobInfo: message.jobInfo,
        timestamp: Date.now(),
        triggeredFromAutomation: true,
        tabId: (sender && sender.tab && sender.tab.id) || 0,
        showButtonAnimation: message.showButtonAnimation !== false
      }
    });
    
    // The popup's answer goes back to the page, so its banner says what
    // really happened (started, already done, another tab) rather than
    // "Tailoring…" for ever.
    chrome.runtime.sendMessage({
      action: 'POPUP_TRIGGER_EXTRACT_APPLY',
      jobInfo: message.jobInfo,
      showButtonAnimation: message.showButtonAnimation !== false
    }).then(async (r) => {
      const st = r && r.status, tabId = sender && sender.tab && sender.tab.id;
      // NO ANSWER IS NO POPUP (31 Dec 2026, 426 jobs in three tabs). Another
      // tab's runner or the follow-up's page hears this too and says nothing,
      // which was taken for "queued": nobody tailored, and every Workday job
      // went out with the general CV. And an open popup answers for the tab
      // in front only, never for one LazyApply fills behind it.
      if (!st) { noPopup(true); return; }
      if (tabId && !message.formHere && /^(?:not-the-active-tab|busy)$/.test(st) && await toolFilling(tabId)) { noPopup(true); return; }
      sendResponse({ status: st });
    }).catch(() => noPopup(false));
    const noPopup = async (heard) => {
      console.log('[ATS Tailor Background] Popup not open, stored pending trigger');
      const jobTab = sender && sender.tab && sender.tab.id;
      const note = { jobInfo: message.jobInfo, triggeredFromAutomation: true, tabId: jobTab, showButtonAnimation: message.showButtonAnimation !== false };
      if (jobTab && await toolFilling(jobTab)) {
        // The page tailors on its own form (content.js): one tailoring is enough.
        if (heard && message.formHere) { sendResponse({ status: 'queued' }); return; }
        if (!message.formHere && await formCame(jobTab, (message.jobInfo && message.jobInfo.url) || sender.tab.url || '')) { sendResponse({ status: 'queued' }); return; }
      }
      // Nobody opens the popup while LazyApply or Jobright fills a job, so
      // the note expired and the base CV went in (Genesys, 15 Dec 2026).
      // A copy of the popup tailors for that tab out of sight instead.
      const ran = sender && sender.tab && sender.tab.id ? openTailorRunner(sender.tab.id, !!message.adPage, note).catch(() => false) : Promise.resolve(false);
      // With no popup and no runner nothing is tailoring: the page is told
      // so, not "Tailoring…" for ever (Salesforce, 24 Dec 2026).
      ran.then((ok) => { const at = ok || (sender && sender.tab && tailorRunners.has(sender.tab.id)); sendResponse({ status: at ? 'queued' : 'needs-popup', runner: !!at }); });
    };
    return true;
  }
  
  // Handle completion from popup to clear badge
  if (message.action === 'EXTRACT_APPLY_COMPLETE') {
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
    sendResponse({ status: 'acknowledged' });
    return true;
  }
  
  // ============ BULK CSV AUTOMATION HANDLERS ============
  
  // Start bulk CSV automation
  if (message.action === 'START_BULK_CSV_AUTOMATION') {
    console.log('[ATS Tailor Bulk] Starting bulk automation with', message.jobs?.length, 'jobs');
    bulkQueue = message.jobs || [];
    bulkProgress = { 
      completed: 0, 
      total: bulkQueue.length, 
      currentJob: 'Starting...', 
      isPaused: false, 
      isStopped: false 
    };
    updateBulkProgressStorage();
    processNextBulkJob();
    sendResponse({ status: 'started' });
    return true;
  }
  
  // Pause bulk automation
  if (message.action === 'PAUSE_BULK_AUTOMATION') {
    bulkProgress.isPaused = true;
    updateBulkProgressStorage();
    sendResponse({ status: 'paused' });
    return true;
  }
  
  // Resume bulk automation
  if (message.action === 'RESUME_BULK_AUTOMATION') {
    bulkProgress.isPaused = false;
    updateBulkProgressStorage();
    processNextBulkJob();
    sendResponse({ status: 'resumed' });
    return true;
  }
  
  // Stop bulk automation
  if (message.action === 'STOP_BULK_AUTOMATION') {
    bulkProgress.isStopped = true;
    bulkQueue = [];
    updateBulkProgressStorage();
    if (currentBulkTabId) {
      try { chrome.tabs.remove(currentBulkTabId); } catch (e) {
        console.warn('[ATS Tailor Bulk] Could not close tab:', e.message);
      }
      currentBulkTabId = null;
    }
    sendResponse({ status: 'stopped' });
    return true;
  }
  
  // Job completed - move to next
  if (message.action === 'BULK_JOB_COMPLETED') {
    console.log('[ATS Tailor Bulk] Job completed:', message.jobUrl || bulkProgress.currentJob);
    bulkProgress.completed++;
    updateBulkProgressStorage();
    
    // Wait before next job (Workday uses completion signal, others use timeout)
    setTimeout(() => {
      processNextBulkJob();
    }, message.delay || 1000);
    
    sendResponse({ status: 'next' });
    return true;
  }
  
  // Workday skip job (required field error on assessment)
  if (message.action === 'WORKDAY_SKIP_JOB') {
    console.log('[ATS Tailor Bulk] Skipping job due to required field error');
    bulkProgress.completed++;
    updateBulkProgressStorage();
    processNextBulkJob();
    sendResponse({ status: 'skipped' });
    return true;
  }
  
  // Get bulk progress
  if (message.action === 'GET_BULK_PROGRESS') {
    sendResponse({ progress: bulkProgress });
    return true;
  }
  
  // ============ LAZYAPPLY INTEGRATION HANDLERS ============
  
  // External automation tools (LazyApply) can check if extension is ready
  if (message.action === 'CHECK_EXTENSION_READY') {
    sendResponse({ 
      ready: true, 
      version: chrome.runtime.getManifest().version,
      name: 'ATS PERFECTION',
      capabilities: ['tailor', 'attach', 'autofill', 'workday', 'greenhouse']
    });
    return true;
  }
  
  // LazyApply can trigger automation on active tab
  if (message.action === 'LAZYAPPLY_START_AUTOMATION') {
    console.log('[ATS Tailor] 🚀 LazyApply automation trigger received');
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          // Clear badge
          chrome.action.setBadgeText({ text: '⚡', tabId: tab.id });
          chrome.action.setBadgeBackgroundColor({ color: '#f59e0b', tabId: tab.id });
          
          // Trigger automation on content script
          chrome.tabs.sendMessage(tab.id, {
            action: 'LAZYAPPLY_TRIGGER',
            source: 'background',
            timestamp: Date.now()
          }, (response) => {
            if (chrome.runtime.lastError) {
              console.warn('[ATS Tailor] LazyApply trigger failed:', chrome.runtime.lastError.message);
              sendResponse({ status: 'error', error: chrome.runtime.lastError.message });
            } else {
              sendResponse({ status: response?.status || 'triggered' });
            }
          });
        } else {
          sendResponse({ status: 'error', error: 'No active tab' });
        }
      } catch (e) {
        sendResponse({ status: 'error', error: e.message });
      }
    })();
    return true;
  }
  
  // Get automation status for current tab
  if (message.action === 'GET_AUTOMATION_STATUS') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          chrome.tabs.sendMessage(tab.id, { action: 'CHECK_READY_STATUS' }, (response) => {
            if (chrome.runtime.lastError) {
              sendResponse({ status: 'unknown', error: chrome.runtime.lastError.message });
            } else {
              sendResponse(response || { status: 'unknown' });
            }
          });
        } else {
          sendResponse({ status: 'unknown', error: 'No active tab' });
        }
      } catch (e) {
        sendResponse({ status: 'error', error: e.message });
      }
    })();
    return true;
  }
  
  // Signal that automation completed (from popup)
  if (message.action === 'AUTOMATION_COMPLETE_SIGNAL') {
    console.log('[ATS Tailor] 📡 Automation complete signal from popup');
    
    // Update badge to success
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          chrome.action.setBadgeText({ text: '✓', tabId: tab.id });
          chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId: tab.id });
          
          // Clear badge after 5 seconds
          setTimeout(() => {
            chrome.action.setBadgeText({ text: '', tabId: tab.id }).catch(() => {});
          }, 5000);
          
          // Mark as processed
          cappedAddProcessedTab(tab.id);
        }
      } catch (e) {}
    })();
    
    sendResponse({ status: 'acknowledged' });
    return true;
  }
  
  // Listen for new job page detection from content script - FORCE NEW AUTOMATION
  if (message.action === 'NEW_JOB_PAGE_DETECTED') {
    console.log('[ATS Tailor] 🔄 New job page detected:', message.url, message.forceNew ? '(FORCED)' : '');
    
    // Clear processed status for ALL tabs with this URL
    (async () => {
      try {
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
          if (tab.url === message.url || message.forceNew) {
            processedTabs.delete(tab.id);
            
            // Update badge to indicate ready for new automation
            chrome.action.setBadgeText({ text: '🔄', tabId: tab.id }).catch(() => {});
            chrome.action.setBadgeBackgroundColor({ color: '#3b82f6', tabId: tab.id }).catch(() => {});
            
            // Clear badge after 2 seconds
            setTimeout(() => {
              chrome.action.setBadgeText({ text: '', tabId: tab.id }).catch(() => {});
            }, 2000);
          }
        }
        
        // Also clear from thank you pages set
        thankYouPages.delete(message.url);
        
      } catch (e) {
        console.error('[ATS Tailor] Error clearing processed tabs:', e);
      }
    })();
    
    sendResponse({ status: 'acknowledged', forceNew: message.forceNew });
    return true;
  }
  
  // Handle thank you page detection - SKIP AUTOMATION
  if (message.action === 'THANK_YOU_PAGE_DETECTED') {
    console.log('[ATS Tailor] 🛑 Thank You page detected, marking as processed:', message.url);
    
    // Add to thank you pages set to prevent re-processing
    cappedAddThankYouPage(message.url);

    // Mark sender tab as processed
    if (sender.tab?.id) {
      cappedAddProcessedTab(sender.tab.id);
      
      // Update badge to indicate skipped
      chrome.action.setBadgeText({ text: '⏭️', tabId: sender.tab.id }).catch(() => {});
      chrome.action.setBadgeBackgroundColor({ color: '#6b7280', tabId: sender.tab.id }).catch(() => {});
      
      // Clear badge after 3 seconds
      setTimeout(() => {
        chrome.action.setBadgeText({ text: '', tabId: sender.tab.id }).catch(() => {});
      }, 3000);
    }
    
    sendResponse({ status: 'skipped', reason: 'thank_you_page' });
    return true;
  }
  
  // Force reset for external automation tools
  if (message.action === 'FORCE_RESET_FOR_NEW_JOB') {
    console.log('[ATS Tailor] 🔄 Force reset requested from external tool');
    
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          processedTabs.delete(tab.id);
          
          // Notify content script to reset
          chrome.tabs.sendMessage(tab.id, {
            action: 'AUTOMATION_RESET_COMPLETE',
            source: 'background',
            timestamp: Date.now()
          }).catch((e) => {
            console.warn('[ATS Tailor] Reset message failed (content script may not be loaded):', e.message);
          });
        }
      } catch (e) {
        console.warn('[ATS Tailor] Force reset error:', e.message);
      }
    })();
    
    sendResponse({ status: 'reset_triggered' });
    return true;
  }

  // ============ A GREENHOUSE/LEVER FORM ON A CAREERS SITE (19 Dec 2026) ============
  // careers-site-form.js found one (Rubrik draws Greenhouse's form in its own
  // page): the page script goes in that frame as it would on greenhouse.io,
  // only when "Tailor automatically" is on and never twice.
  if (message.action === 'JG_CAREERS_SITE_FORM') {
    const tabId = sender && sender.tab && sender.tab.id;
    const frameId = (sender && sender.frameId) || 0;
    if (!tabId || _isAutofillBlockedUrl(sender.tab.url || '')) { sendResponse({ ok: false, reason: 'not-here' }); return true; }
    (async () => {
      const st = await new Promise((r) => chrome.storage.local.get(['autoTriggerEnabled'], r));
      if (st && st.autoTriggerEnabled === false) return sendResponse({ ok: false, reason: 'auto-tailor-off' });
      const target = { tabId, frameIds: [frameId] };
      const there = await chrome.scripting.executeScript({ target, func: () => !!window.__JG_CONTENT__ });
      if (there && there[0] && there[0].result) return sendResponse({ ok: true, already: true });
      const cs = (chrome.runtime.getManifest().content_scripts || []).find((c) => (c.js || []).indexOf('content.js') !== -1);
      if (!cs) return sendResponse({ ok: false, reason: 'no-bundle' });
      if (cs.css && cs.css.length) { try { await chrome.scripting.insertCSS({ target, files: cs.css }); } catch (e) {} }
      await chrome.scripting.executeScript({ target, files: cs.js });
      sendResponse({ ok: true, injected: cs.js.length });
    })().catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
  }

  // ============ AI PAGE AUTOFILL INJECTION (Jobright v1.5.4 engine) ============
  if (message.action === 'JG_AUTOFILL_INJECT') {
    // From a page, its own tab; from the popup (after tailoring), the
    // job's tab it names.
    const tabId = sender?.tab?.id || (sender?.id === chrome.runtime.id && !sender?.tab && Number(message.tabId)) || null;
    if (!tabId) {
      sendResponse({ ok: false, error: 'no-tab' });
      return true;
    }
    injectAutofillEngine(tabId)
      .then((r) => sendResponse({ ok: r?.injected === true, ...r }))
      .catch((e) => sendResponse({ ok: false, error: String(e && e.message || e) }));
    return true;
  }
});

// ===================================================================
// AI Page Autofill engine (Jobright v1.5.4 Ultimate Edition) integration
// -------------------------------------------------------------------
// All vendor files live under /autofill-engine. We register them as
// dynamic content scripts only when the user's `autofill_enabled`
// preference is true, and provide an on-demand injector for Run Now.
// ===================================================================

const AUTOFILL_SCRIPT_ID = 'jg-autofill-engine-v1_5_4';
const AUTOFILL_STYLE_ID = 'jg-autofill-engine-v1_5_4-css';
const AUTOFILL_VENDOR_FILES = ['lazyapply-sync.js', 'audit-log.js', 'ats-platforms.js', 'autofill-core.js', 'application-validator.js', 'written-answers.js', 'job-key.js', 'workday-engine.js', 'workday-steps.js', 'autofill-runner.js'];
const AUTOFILL_VENDOR_CSS = [];

// Hosts where the 7.5 MB vendor bundle would crash heavy SPAs.  Mirror of
// the EXCLUDE_MATCHES list used for static registration.
const AUTOFILL_DENYLIST_HOSTS = [
  'hiring.cafe', 'linkedin.com', 'indeed.com', 'glassdoor.com',
  'levels.fyi', 'teamblind.com', 'otta.com', 'welcometothejungle.com',
  'angel.co', 'wellfound.com', 'jobright.ai',
  'chat.openai.com', 'chatgpt.com', 'claude.ai',
  // Never-ATS hosts -- keep in sync with DENYLIST_HOSTS in
  // autofill-controller.js. Added after autofill fired on a GitHub
  // settings page: these sites have forms and file inputs everywhere
  // and are never where an application is filled in.
  'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com',
  'stackexchange.com', 'reddit.com', 'youtube.com', 'x.com', 'twitter.com',
  'facebook.com', 'instagram.com', 'wikipedia.org', 'medium.com',
  'notion.so', 'figma.com', 'openai.com',
  'docs.google.com', 'drive.google.com', 'mail.google.com',
  'console.cloud.google.com', 'console.aws.amazon.com', 'portal.azure.com',
  'localhost',
];

function _isAutofillBlockedUrl(url) {
  if (!url) return true;
  try {
    const u = new URL(url);
    const host = u.hostname;
    // A Google Form may be a job application: the page script decides that
    // from the form's own title (autofill-controller.js), so its forms are
    // not refused here. The rest of docs.google.com stays blocked.
    if (host === 'docs.google.com' && /^\/forms\/(?:u\/\d+\/)?d\//.test(u.pathname)) return false;
    return AUTOFILL_DENYLIST_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  } catch (e) {
    return true;
  }
}

async function injectAutofillEngine(tabId) {
  // Defense-in-depth: even when called via Run Now / toggle ON, refuse
  // to inject the multi-MB vendor bundle into job-aggregator SPAs that
  // have no forms to fill and crash under the memory load.
  let tabUrl = '';
  try {
    const tab = await chrome.tabs.get(tabId);
    tabUrl = tab?.url || '';
  } catch (e) {}
  if (_isAutofillBlockedUrl(tabUrl)) {
    console.warn('[JG-Autofill] Skipping inject for denied host:', tabUrl);
    return { injected: false, reason: 'denied-host', url: tabUrl };
  }

  // THE TOGGLE IS CHECKED HERE TOO, NOT ONLY IN THE PAGE.
  //
  // Every caller of this function is supposed to have checked already,
  // which is exactly why it was never checked here -- and a stale
  // message, a race, or one caller forgetting is then enough to inject
  // a 7.5 MB filler into a page the user switched off. The service
  // worker owns the stored value; it can afford one read.
  try {
    const r = await new Promise((resolve) =>
      chrome.storage.local.get(['autofill_enabled'], resolve));
    if (!r || r.autofill_enabled !== true) {
      console.warn('[JG-Autofill] Skipping inject: master toggle is OFF');
      return { injected: false, reason: 'autofill-disabled' };
    }
  } catch (e) {
    return { injected: false, reason: 'toggle-unreadable' };
  }

  try {
    if (AUTOFILL_VENDOR_CSS.length) await chrome.scripting.insertCSS({
      target: { tabId, allFrames: true },
      files: AUTOFILL_VENDOR_CSS,
    });
  } catch (e) {
    console.warn('[JG-Autofill] CSS insert failed:', e.message);
  }
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: AUTOFILL_VENDOR_FILES,
    world: 'ISOLATED',
  });
  return { injected: true };
}

async function registerAutofillContentScripts() {
  // Match list: only actual ATS application hosts where forms exist to fill.
  // Loading the 7.5 MB vendor bundle on every page (`<all_urls>`) was
  // crashing job-aggregator SPAs (hiring.cafe, etc.) under memory pressure.
  const ATS_MATCHES = [
    'https://*.greenhouse.io/*',
    'https://*.workday.com/*',
    'https://*.myworkdayjobs.com/*',
    'https://*.myworkdaysite.com/*',
    'https://*.smartrecruiters.com/*',
    'https://*.bullhornstaffing.com/*',
    'https://*.bullhorn.com/*',
    'https://*.teamtailor.com/*',
    'https://*.workable.com/*',
    'https://*.icims.com/*',
    'https://*.oracle.com/*',
    'https://*.oraclecloud.com/*',
    'https://*.taleo.net/*',
    'https://*.jobvite.com/*',
    'https://*.bamboohr.com/*',
    'https://*.recruitee.com/*',
    'https://*.jazzhr.com/*',
    'https://*.lever.co/*',
    'https://*.ashbyhq.com/*',
    'https://*.successfactors.com/*',
    'https://*.brassring.com/*',
    'https://*.adp.com/*',
    'https://*.csod.com/*',
    'https://*.ukg.com/*',
    'https://*.ultipro.com/*',
    'https://*.ukg.net/*',
    'https://*.eightfold.ai/*',
    'https://*.clearcompany.com/*',
    'https://*.hrmdirect.com/*',
    'https://*.paylocity.com/*',
    'https://*.zohorecruit.com/*',
    'https://*.personio.com/*',
    'https://*.metacareers.com/*',
    'https://*.careerplug.com/*',
    'https://*.amazon.jobs/*',
    'https://*.netflix.net/*',
    // career sub-paths on major employers
    'https://*.google.com/about/careers/*',
    'https://*.meta.com/careers/*',
    'https://*.amazon.com/jobs/*',
    'https://*.microsoft.com/en-us/jobs/*',
    'https://*.apple.com/careers/*',
    'https://*.salesforce.com/company/careers/*',
    'https://*.stripe.com/jobs/*',
    'https://*.stripe.com/careers/*',
    'https://*.tiktok.com/careers/*',
    // Generic apply-page heuristic: many ATS embed under /apply or /job paths.
    // We can't safely match these without overmatching, so keep the host list
    // explicit instead.
  ];
  // Sites that look like job aggregators and that the vendor MUST NOT load
  // on (heavy SPAs, no application forms, or the vendor's own product).
  const EXCLUDE_MATCHES = [
    'https://hiring.cafe/*',
    'https://*.hiring.cafe/*',
    'https://*.linkedin.com/*',
    'https://*.indeed.com/*',
    'https://*.glassdoor.com/*',
    'https://*.levels.fyi/*',
    'https://*.teamblind.com/*',
    'https://*.otta.com/*',
    'https://*.welcometothejungle.com/*',
    'https://*.angel.co/*',
    'https://*.wellfound.com/*',
    'https://*.jobright.ai/*',
    'https://*.google.com/search*',
    'https://*.bing.com/search*',
    'https://chat.openai.com/*',
    'https://chatgpt.com/*',
    'https://claude.ai/*',
  ];

  const scriptDef = {
    id: AUTOFILL_SCRIPT_ID,
    js: AUTOFILL_VENDOR_FILES,
    css: AUTOFILL_VENDOR_CSS,
    matches: ATS_MATCHES,
    excludeMatches: EXCLUDE_MATCHES,
    runAt: 'document_idle',
    allFrames: true,
    persistAcrossSessions: true,
  };

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [AUTOFILL_SCRIPT_ID],
    });
    if (existing && existing.length) {
      await chrome.scripting.updateContentScripts([scriptDef]);
    } else {
      await chrome.scripting.registerContentScripts([scriptDef]);
    }
    console.log('[JG-Autofill] Vendor content scripts registered');
  } catch (e) {
    console.warn('[JG-Autofill] register failed:', e.message);
  }
}

async function unregisterAutofillContentScripts() {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [AUTOFILL_SCRIPT_ID] });
    console.log('[JG-Autofill] Vendor content scripts unregistered');
  } catch (e) {
    // Ignore: already not registered.
  }
}

// ===================================================================
// Native Indeed autofill (lightweight, separate from the heavy vendor).
// Indeed is denylisted for the 7.5 MB vendor bundle because it crashes
// Indeed's SPA -- so we register a small dedicated filler there instead,
// gated on the SAME `autofill_enabled` toggle. It self-checks the toggle
// at runtime too, so it can never fire while the toggle is off.
// ===================================================================
const INDEED_SCRIPT_ID = 'jg-indeed-autofill';
const LINKEDIN_SCRIPT_ID = 'jg-linkedin-autofill';

// Both site fillers share autofill-core.js (field intelligence) and must
// load it FIRST -- content-script file order is guaranteed by Chrome.
async function _registerSiteFiller(id, files, matches, allFrames) {
  const scriptDef = {
    id,
    js: ['lazyapply-sync.js', 'audit-log.js', 'autofill-core.js'].concat(files.filter((f) => f !== 'lazyapply-sync.js' && f !== 'autofill-core.js')),
    matches,
    runAt: 'document_idle',
    allFrames: !!allFrames,
    persistAcrossSessions: true,
  };
  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
    if (existing && existing.length) await chrome.scripting.updateContentScripts([scriptDef]);
    else await chrome.scripting.registerContentScripts([scriptDef]);
    console.log('[JG-Autofill] registered:', id);
  } catch (e) {
    console.warn('[JG-Autofill] register failed for ' + id + ':', e.message);
  }
}

async function _unregisterSiteFiller(id) {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
    console.log('[JG-Autofill] unregistered:', id);
  } catch (e) {
    // Ignore: already not registered.
  }
}

/**
 * registerContentScripts only affects pages loaded AFTER registration, so
 * flipping a toggle while the target site is already open used to do
 * nothing until a manual reload -- which reads as "the toggle doesn't
 * work". Inject into matching tabs that are already open.
 */
async function _injectIntoOpenTabs(files, urlPatterns, allFrames) {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: urlPatterns });
  } catch (e) {
    return;
  }
  for (const tab of tabs) {
    if (!tab.id) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: !!allFrames },
        files,
      });
      console.log('[JG-Autofill] injected into open tab', tab.id, tab.url && tab.url.slice(0, 60));
    } catch (e) {
      // Restricted or discarded tab -- skip quietly.
    }
  }
}

const INDEED_FILES = ['lazyapply-sync.js', 'autofill-core.js', 'indeed-autofill.js'];
const INDEED_MATCHES = ['https://*.indeed.com/*', 'https://smartapply.indeed.com/*'];
const LINKEDIN_FILES = ['lazyapply-sync.js', 'autofill-core.js', 'written-answers.js', 'linkedin-autofill.js'];
const LINKEDIN_MATCHES = ['https://*.linkedin.com/*'];

// Indeed rides the MASTER autofill toggle.
const registerIndeedAutofill = async () => {
  await _registerSiteFiller(
    INDEED_SCRIPT_ID, ['indeed-autofill.js'], INDEED_MATCHES,
    true                     // apply form renders inside an iframe
  );
  await _injectIntoOpenTabs(INDEED_FILES, INDEED_MATCHES, true);
};
const unregisterIndeedAutofill = () => _unregisterSiteFiller(INDEED_SCRIPT_ID);

// LinkedIn Easy Apply has its OWN dedicated toggle, so it can run without
// pulling in the heavy vendor engine (which is denylisted on linkedin.com
// because it crashes the SPA).
// allFrames: LinkedIn wraps some employers' forms (Broadbean and similar)
// in an iframe inside the Easy Apply modal, so the top frame alone is not
// enough. Each frame self-gates on actually finding the modal.
const registerLinkedInAutofill = async () => {
  await _registerSiteFiller(
    LINKEDIN_SCRIPT_ID, ['written-answers.js', 'linkedin-autofill.js'], LINKEDIN_MATCHES,
    true
  );
  await _injectIntoOpenTabs(LINKEDIN_FILES, LINKEDIN_MATCHES, true);
};
const unregisterLinkedInAutofill = () => _unregisterSiteFiller(LINKEDIN_SCRIPT_ID);

// ===================================================================
// SINGLE-AUTHORITY TOGGLE SYNC (the fix for "the toggle messes up").
// -------------------------------------------------------------------
// register/unregister are async. Firing them directly from rapid
// storage.onChanged events raced: on->off->on could apply out of order
// and leave the engine registered while the toggle reads OFF (or the
// reverse). We now funnel EVERY trigger through one promise-chained lock
// that, each turn, reads the LIVE toggle value and drives the registered
// state to match it. Last write always wins; state can never desync.
// ===================================================================
let _syncChain = Promise.resolve();
let _syncPending = false;

function syncAutofillRegistrationFromStorage() {
  // Coalesce bursts: if a sync is already queued behind the running one,
  // don't stack more -- the queued run will read the latest value anyway.
  if (_syncPending) return _syncChain;
  _syncPending = true;
  _syncChain = _syncChain.then(async () => {
    _syncPending = false;
    let enabled = false;
    let linkedinEnabled = false;
    try {
      const r = await new Promise((resolve) =>
        chrome.storage.local.get(['autofill_enabled', 'linkedin_autofill_enabled'], resolve)
      );
      enabled = r && r.autofill_enabled === true;
      // Opt-in: the Easy Apply filler is not registered at all until the
      // user switches it on, so nothing of ours reaches linkedin.com
      // before that.
      linkedinEnabled = !!r && r.linkedin_autofill_enabled === true;
    } catch (e) {}
    try {
      // Master toggle: vendor engine + Indeed filler.
      if (enabled) {
        await registerAutofillContentScripts();
        await registerIndeedAutofill();
      } else {
        await unregisterAutofillContentScripts();
        await unregisterIndeedAutofill();
      }
      // LinkedIn Easy Apply: independent toggle.
      if (linkedinEnabled) await registerLinkedInAutofill();
      else await unregisterLinkedInAutofill();

      console.log('[JG-Autofill] Toggle sync applied: autofill =', enabled, '| linkedin =', linkedinEnabled);
    } catch (e) {
      console.warn('[JG-Autofill] Toggle sync error:', e && e.message);
    }
  }).catch(() => { _syncPending = false; });
  return _syncChain;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (!changes.autofill_enabled && !changes.linkedin_autofill_enabled) return;
  // Always re-derive from live state -- never trust the event's newValue
  // in isolation (it can arrive out of order under rapid toggling).
  syncAutofillRegistrationFromStorage();
});

chrome.runtime.onStartup.addListener(syncAutofillRegistrationFromStorage);
chrome.runtime.onInstalled.addListener(syncAutofillRegistrationFromStorage);

// Also sync at service-worker load so manual Chrome reloads pick up the state.
syncAutofillRegistrationFromStorage();


// ===================================================================
// PUBLISHED RECRUITING ADDRESS LOOKUP
// -------------------------------------------------------------------
// Fallback for the follow-up email when a posting carries no contact:
// find a candidate-facing mailbox the employer published on its own
// site (careers@, talent@, recruiting@...). Only ever returns an address
// that appears on a public page of the company's own domain -- nothing is
// guessed, constructed, or looked up in a contact database.
// ===================================================================
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // A content script cannot see its own tab id, and that id is what ties
  // a careers page to the ATS it hands off to when the two sit on
  // different domains -- the one case where matching on URL alone cannot
  // work. Only the sender's own id is ever returned.
  if (message && message.action === 'JG_MY_TAB_ID') {
    sendResponse({ tabId: (sender && sender.tab && sender.tab.id) || null });
    return true;
  }

  if (!message || message.action !== 'JG_FIND_CAREERS_EMAIL') return;
  (async () => {
    try {
      if (typeof CareersAddressFinder === 'undefined') {
        sendResponse({ ok: false, error: 'finder-unavailable' });
        return;
      }
      const r = await CareersAddressFinder.find({
        companyName: message.companyName || '',
        jdUrl: message.jdUrl || '',
        orgUrl: message.orgUrl || '',
        maxPages: 8,
      });
      console.log('[JG-Careers] lookup:', message.companyName, '->', r.email || '(none)');
      sendResponse({ ok: true, ...r });
    } catch (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true;   // async response
});

// A NAMED PERSON'S ADDRESS FROM THE EMPLOYER'S OWN FORMAT. Free, no key.
// Runs here because it reads the employer's pages and search snippets
// cross-origin. The learned format is kept per domain for a month, so the
// next application to the same employer needs no requests at all; a miss
// is kept for a day, so a company with nothing published is not re-read
// on every application.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== 'JG_FIND_EMAIL_FORMAT') return;
  (async () => {
    try {
      if (typeof EmailFormatFinder === 'undefined') {
        sendResponse({ ok: false, error: 'finder-unavailable' });
        return;
      }
      let domain = String(message.domain || '').toLowerCase().replace(/^www\./, '');
      // On an ATS page the employer's site is declared in the posting's
      // JSON-LD, never guessed from the company name.
      if (!domain && message.jdUrl && typeof CareersAddressFinder !== 'undefined') {
        try {
          const r = await fetch(message.jdUrl, { credentials: 'omit' });
          const html = r.ok ? await r.text() : '';
          const u = CareersAddressFinder.employerUrls(html)[0];
          if (u) domain = new URL(u).hostname.replace(/^(www|jobs|careers|apply)\./i, '').toLowerCase();
        } catch (e) {}
      }
      if (!domain) { sendResponse({ ok: true, email: '', status: 'no-domain' }); return; }

      const KEY = 'email_format_cache';
      const store = await new Promise((r) => chrome.storage.local.get([KEY], (x) => r((x && x[KEY]) || {})));
      const hit = store[domain];
      const people = Array.isArray(message.people) ? message.people : [];
      const who = people.find((p) => p && EmailFormatFinder.splitName(p.name));
      if (hit && hit.format && Date.now() - hit.at < 30 * 86400000 && who) {
        sendResponse({ ok: true, email: EmailFormatFinder.buildAddress(hit.format, who.name, domain),
          name: who.name, title: who.title || '', tier: who.tier || '', format: hit.format,
          evidence: hit.evidence || [], status: 'format-matched', verification: 'format-matched',
          requiresReview: true, cached: true, domain });
        return;
      }
      if (hit && !hit.format && Date.now() - hit.at < 86400000) {
        sendResponse({ ok: true, email: '', status: hit.status || 'no-format-evidence', cached: true, domain });
        return;
      }
      const r = await EmailFormatFinder.find({ domain, people, budgetMs: 20000 });
      if (r.status !== 'no-person') {
        // One person's Gravatar is not the company's format: only a format
        // two published addresses agreed on is kept for the next person.
        store[domain] = { at: Date.now(), format: r.email && r.status === 'format-matched' ? r.format : '', evidence: r.evidence || [], status: r.status };
        try { await chrome.storage.local.set({ [KEY]: store }); } catch (e) {}
      }
      sendResponse({ ok: true, domain, ...r });
    } catch (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true;
});

