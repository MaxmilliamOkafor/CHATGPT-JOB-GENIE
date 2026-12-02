// A HIDDEN ADDRESS IS STILL A PUBLISHED ADDRESS.
//
// Employers disguise their recruiting address from spam bots, and every
// disguise was a miss: "jobs [at] acme [dot] com", "(at)", "&#64;", and
// above all Cloudflare's email protection, on by default for sites behind
// Cloudflare, which shows the address to a person and "[email protected]"
// to anything reading the HTML. Only the disguise is reversed; nothing is
// guessed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const R = require(path.join(__dirname, '..', 'email-reveal.js'));
require(path.join(__dirname, '..', 'jd-contact-extractor.js'));
const CAF = require(path.join(__dirname, '..', 'careers-address-finder.js'));
const X = global.JDContactExtractor;

// Cloudflare's own encoding, built the way its edge builds it.
const cf = (email, key = 0x5a) => key.toString(16).padStart(2, '0')
  + [...email].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');

console.log('CLOUDFLARE');
t('  data-cfemail decodes', R.decodeCf(cf('careers@acme.com')) === 'careers@acme.com', R.decodeCf(cf('careers@acme.com')));
t('  ...with any key', R.decodeCf(cf('talent.team@acme.co.uk', 0xc3)) === 'talent.team@acme.co.uk', '');
t('  junk is not an address', R.decodeCf('zz') === '' && R.decodeCf('5a0102') === '', '');
{
  const html = '<p>Questions? Email <a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="'
    + cf('careers@acme.com') + '">[email&#160;protected]</a></p>'
    + '<p>Or <a href="/cdn-cgi/l/email-protection#' + cf('talent@acme.com') + '">write to the team</a></p>';
  const out = R.revealHtml(html);
  t('  the protected text comes back', /careers@acme\.com/.test(out), out);
  t('  the protected link becomes a mailto', /href="mailto:talent@acme\.com"/.test(out), out);
  const got = CAF.harvest(html, 'acme.com', 'https://acme.com/careers');
  t('  the careers-page finder now sees both',
    got.some((c) => c.email === 'careers@acme.com') && got.some((c) => c.email === 'talent@acme.com'),
    JSON.stringify(got.map((c) => c.email)));
}

console.log('\nSPELLED-OUT DISGUISES');
for (const [src, want] of [
  ['Send your CV to jobs [at] acme [dot] com today', 'jobs@acme.com'],
  ['Send your CV to jobs(at)acme(dot)com', 'jobs@acme.com'],
  ['Contact: careers {at} acme {dot} co {dot} uk', 'careers@acme.co.uk'],
  ['Email aoife.byrne [at] acme.ie with questions', 'aoife.byrne@acme.ie'],
  ['Email recruiting AT acme DOT com', 'recruiting@acme.com'],
  ['Write to jobs&#64;acme.com', 'jobs@acme.com'],
  ['Write to jobs&commat;acme.com', 'jobs@acme.com'],
  ['mailto:jobs%40acme.com', 'jobs@acme.com'],
]) {
  t('  ' + JSON.stringify(src).slice(0, 52), R.revealText(src).includes(want), R.revealText(src));
}

console.log('\nORDINARY PROSE IS LEFT ALONE');
for (const s of ['Meet the team at Acme and grow with us.', 'We are at the forefront of AI.',
  'Based at our Dublin office.', 'Apply at acme.com/careers']) {
  t('  ' + JSON.stringify(s), R.revealText(s) === s, R.revealText(s));
}

console.log('\nTHE POSTING EXTRACTOR USES IT');
{
  const r = X.extract({ jdText: 'About the role...\nTo apply, send your CV to talent [at] acme [dot] com quoting REQ-1234.',
    url: 'https://acme.com/jobs/1', company: 'Acme', pageSources: { emails: [], names: [] } });
  t('  a disguised recruiting address is found in the posting', r.email === 'talent@acme.com', JSON.stringify(r.email));
  t('  ...and counts as published', r.hasPublishedEmail === true, JSON.stringify(r.hasPublishedEmail));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
