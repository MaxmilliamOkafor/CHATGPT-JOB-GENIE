// APOLLO LOOKUP RUNS FROM BULK APPLY, AND WAITS FOR ITS PAGE TO LOAD.
//
// Found in the audit of the Apollo browser commits, and checked in real
// Chromium against a mocked Apollo page:
//   - the worker only accepted popup.html exactly, but Bulk Apply, Daily
//     Job Search and Apply for me run in popup.html?bulkTab=..., so every
//     lookup from them was refused as "unauthorized";
//   - right after navigating, the tab reads "loading, about:blank" with
//     the address in pendingUrl, which was read as "navigation changed"
//     and stopped every lookup before Apollo had loaded.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const bg = read('background.js'), ab = read('apollo-browser.js'), runner = read('bulk-runner.js');

const handler = bg.slice(bg.indexOf("'JG_APOLLO_BROWSER_LOOKUP'"), bg.indexOf("'JG_APOLLO_BROWSER_LOOKUP'") + 900);
t('a Bulk Apply runner page may start a lookup', /String\(sender\.url \|\| ''\)\.split\(\/\[\?#\]\/\)\[0\]/.test(handler)
  && /page !== chrome\.runtime\.getURL\('popup\.html'\)/.test(handler), 'query string refused');
t('...and no website or content script can', /sender\.id !== chrome\.runtime\.id/.test(handler) && !/sender\.url !== chrome\.runtime\.getURL/.test(handler), 'opened up');
t('a loading tab is waited on, not treated as moved', /current\.pendingUrl \|\| current\.url/.test(ab)
  && ab.indexOf("if (action === 'snapshot' && loading)") < ab.indexOf("if (!url.startsWith('https://app.apollo.io/')) throw"), 'stops while loading');
t('the uploaded-CV follow-up waits long enough for Apollo', /followupWithUploadedCv\(uploaded\), 240000/.test(runner), 'cut short');
t('no em dashes in what Apollo shows you', !/—/.test(read('contact-enrichment.js').match(/'apollo-browser': \{[\s\S]*?\n    \},/)[0]), 'em dash');

// Found running a CSV job whose page named no employer: the lookup got
// company "" and stopped, and the domain was careers.deltafin.com, so a
// real aoife.byrne@deltafin.com would have been rejected.
t('the employer and title from the queue fill what the page left out', /const qj = q && Array\.isArray\(q\.jobs\) \? q\.jobs\.find\(\(j\) => j\.id === jobId\)/.test(runner)
  && /if \(!app\.currentJob\.company && qj\.company\) app\.currentJob\.company = qj\.company;/.test(runner)
  && runner.indexOf('const qj = q') < runner.indexOf("step('Opening the application...')"), 'page only');
const pop = read('popup.js');
t('careers.acme.com is looked up as acme.com', /host\.replace\(\/\^\(\?:careers\?\|jobs\?\|apply/.test(pop), 'subdomain kept');
global.ContactEnrichment = { isRealEmail: (e) => /@/.test(e), isPersonalEmail: (e) => /@gmail\./.test(e) };
const B = require('../apollo-browser.js');
const who = { name: 'Aoife Byrne', title: 'Technical Recruiter', company: 'Delta Fin', email: 'aoife.byrne@deltafin.com', verificationStatus: 'verified' };
t('an address on the employer\'s own domain is accepted from a careers subdomain', !!B.resultFor(who, { domain: 'careers.deltafin.com' }), 'rejected');
t('...an address on another domain is not', !B.resultFor(Object.assign({}, who, { email: 'aoife@notdeltafin.com' }), { domain: 'deltafin.com' }), 'accepted');
t('...nor a look-alike that only ends the same way', !B.resultFor(Object.assign({}, who, { email: 'x@evildeltafin.com' }), { domain: 'deltafin.com' }), 'accepted');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
