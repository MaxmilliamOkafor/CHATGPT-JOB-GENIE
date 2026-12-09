// ADP WAS LISTED, PERMITTED ON THE WRONG DOMAIN, AND KEYED ON ONE URL
// SHAPE OUT OF TWO.
//
// "Supported" meant an entry in ats-platforms.js. Three things were
// wrong underneath it, and each is invisible until someone applies.
//
//   THE PERMISSION WAS FOR THE EMPLOYEE PORTAL. host_permissions carried
//   myadp.com, which is where staff check payslips. Recruiting lives on
//   adp.com subdomains: workforcenow.adp.com and myjobs.adp.com. The
//   content scripts injected there, because a content_scripts match is
//   enough for that, and anything the extension tried to READ back from
//   the site was an ordinary cross-origin request and was refused.
//
//   TWENTY OTHER PLATFORMS WERE IN THE SAME STATE, so the check below is
//   general rather than about ADP.
//
//   AND THE REQUISITION ID PATTERN MATCHED ONE SHAPE. ADP publishes
//   under two, and the one an employer's careers page links to puts the
//   id in a query parameter, which the path-based pattern never saw.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const realConsole = console;
global.console = Object.assign({}, realConsole, { log() {}, warn() {} });
require(path.join(DIR, 'ats-platforms.js'));
global.console = realConsole;
const AP = global.AtsPlatforms || global.ATSPlatforms;
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));

console.log('BOTH ADP URL SHAPES YIELD A REQUISITION ID');
{
  t('  myjobs, path-based',
    AP.jobIdFromUrl('https://myjobs.adp.com/acme/cx/job/R12345') === 'R12345',
    AP.jobIdFromUrl('https://myjobs.adp.com/acme/cx/job/R12345'));
  const wfn = 'https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html'
    + '?cid=abc-123&ccId=19000101_000001&jobId=506789&lang=en_US';
  t('  workforcenow, query parameter', AP.jobIdFromUrl(wfn) === '506789', AP.jobIdFromUrl(wfn));
  t('  ...which is the one an employer careers page links to',
    /workforcenow/.test(wfn), 'fixture drifted');
}

console.log('\nAND NO OTHER PLATFORM LOST ITS ID TO THE CHANGE');
{
  for (const [url, want] of [
    ['https://boards.greenhouse.io/acme/jobs/1234567', '1234567'],
    ['https://acme.wd1.myworkdayjobs.com/en-US/careers/job/Dublin/Engineer_R-98765', 'R-98765'],
    ['https://jobs.smartrecruiters.com/Acme/743999123456', '743999123456'],
  ]) {
    t('  ' + url.split('/')[2].padEnd(30) + ' -> ' + want,
      AP.jobIdFromUrl(url) === want, AP.jobIdFromUrl(url));
  }
  t('  and an unknown host still yields nothing',
    AP.jobIdFromUrl('https://example.invalid/careers') === '', 'it invented an id');
}

console.log('\nTHE RECRUITING DOMAIN IS THE ONE PERMITTED');
{
  const hp = manifest.host_permissions || [];
  t('  adp.com is permitted', hp.includes('https://*.adp.com/*'), JSON.stringify(hp.filter((h) => /adp/.test(h))));
  t('  ...and detection recognises workforcenow',
    AP.detect('workforcenow.adp.com') === 'adp', String(AP.detect('workforcenow.adp.com')));
  t('  ...and myjobs', AP.detect('myjobs.adp.com') === 'adp', String(AP.detect('myjobs.adp.com')));
}

console.log('\nAND EVERY SITE THE EXTENSION RUNS ON, IT IS PERMITTED ON');
{
  const hostOf = (v) => String(v).replace(/^https?:\/\//, '').split('/')[0];
  const covers = (perm, match) => {
    const p = hostOf(perm); const m = hostOf(match);
    if (p === '*' || p === m) return true;
    return p.startsWith('*.') && (m === p.slice(2) || m.endsWith('.' + p.slice(2)));
  };
  const granted = manifest.host_permissions || [];
  // LinkedIn is deliberately absent: a host permission there carries
  // cookie access to a signed-in session, and that is a decision the
  // owner makes, not a gap to close quietly.
  const EXEMPT = [/linkedin\.com/];
  const gaps = [];
  for (const group of manifest.content_scripts || []) {
    for (const match of group.matches || []) {
      if (!/^https?:/.test(match)) continue;
      if (EXEMPT.some((re) => re.test(match))) continue;
      if (!granted.some((perm) => covers(perm, match))) gaps.push(match);
    }
  }
  t('  no content script runs on an unpermitted host', gaps.length === 0, gaps.join(', '));
  t('  ...and LinkedIn is still left out on purpose',
    !granted.some((p) => /linkedin\.com/.test(p)),
    'a host permission there reaches a signed-in session');

  const check = fs.readFileSync(path.join(DIR, 'scripts', 'check-release.cjs'), 'utf8');
  t('  and the release check enforces it',
    /no host_permissions entry covering it/.test(check), 'the gap can come back silently');
}

console.log('\nAND WHAT IS NOT VERIFIED SAYS SO');
{
  // Every entry in this file that has been checked against a live
  // posting carries a "Verified live" note. ADP's selectors have not
  // been, and the entry must not read as though they had.
  const src = fs.readFileSync(path.join(DIR, 'ats-platforms.js'), 'utf8');
  const adp = (/    adp: \{[\s\S]*?\n    \},/m.exec(src) || [''])[0];
  t('  the ADP entry was found', adp.length > 200, String(adp.length));
  t('  ...and admits its selectors are unverified',
    /UNVERIFIED against a live ADP posting/.test(adp), 'it would read as checked');
  t('  ...and claims no live verification',
    !/Verified live/.test(adp), 'it claims a check that never happened');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
