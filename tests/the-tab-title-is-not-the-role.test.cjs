// THE TAB TITLE IS NOT THE ROLE, ON THE PAGE AS WELL AS IN THE POPUP (13 Nov).
//
// The website's Documents list showed roles saved as "Job Application for
// Account Executive, Product (Global Payouts - Hunter) at Stripe" on 13 Nov,
// a day after the popup learned to unwrap that. The tailoring that runs on
// the page itself read the tab title raw (and cut it at the first "-"),
// and the popup's own pattern cut a role holding " - " in half. One rule
// now, in job-key.js, with the popup's injected copy held to it.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const K = require(path.join(DIR, 'job-key.js'));

const CASES = [
  ['Job Application for Account Executive, Product (Global Payouts - Hunter) at Stripe', 'Account Executive, Product (Global Payouts - Hunter)', 'Stripe'],
  ['Job Application for Account Executive, Platforms Hunter (German fluency) at Stripe', 'Account Executive, Platforms Hunter (German fluency)', 'Stripe'],
  ['Job Application for Senior Solutions Architect', 'Senior Solutions Architect', ''],
  ['Job Application for Intake Specialist at The Advocates - Greenhouse', 'Intake Specialist', 'The Advocates'],
  ['Job Application for Data Analyst at Acme | Greenhouse', 'Data Analyst', 'Acme'],
  ['Application for the Front-End Engineer at Acme', 'Front-End Engineer', 'Acme'],
];
for (const [raw, role, employer] of CASES) {
  const r = K.unwrapTitle(raw);
  t('unwraps: ' + raw, r && r.title === role && r.company === employer, JSON.stringify(r));
}
t('a plain role is left alone', K.unwrapTitle('Senior Engineer') === null, JSON.stringify(K.unwrapTitle('Senior Engineer')));
t('a role that merely mentions an application is left alone', K.unwrapTitle('Application Support Engineer') === null, JSON.stringify(K.unwrapTitle('Application Support Engineer')));

// The popup runs its copy injected into pages that may not load job-key.js.
const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const src = (P.match(/const unwrapTabTitle = (\(raw\) => \{[\s\S]*?\n      \});/) || [])[1];
t('the popup has its copy', !!src, 'missing');
if (src) {
  const fn = eval('(' + src + ')');
  for (const [raw] of CASES.concat([['Senior Engineer'], ['Application Support Engineer']])) {
    t('...and it agrees: ' + raw, JSON.stringify(fn(raw)) === JSON.stringify(K.unwrapTitle(raw)), JSON.stringify([fn(raw), K.unwrapTitle(raw)]));
  }
}
t('the popup\'s old pattern is gone', !/\(\?:\\s\+at\\s\+\(\.\+\?\)\)\?\(\?:\\s\+\[\|–—-\]\\s\+\.\*\)\?/.test(P), 'still there');

// The page script.
const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
const ex = C.slice(C.indexOf('  function extractJobInfo()'), C.indexOf('// ============ BASIC KEYWORD EXTRACTION'));
t('the page reads a wrapped tab title whole, not cut at the first "-"', /application\\s\+for\\s\/i\.test\(tab\) \? tab :/.test(ex), 'missing');
t('the page unwraps it with job-key.js', /window\.JobKey\.unwrapTitle\(title\)/.test(ex), 'missing');
t('the employer from the tab is used when the page names none', /\|\| companyFromTab;/.test(ex), 'missing');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
