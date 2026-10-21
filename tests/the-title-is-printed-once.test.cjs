// THE TITLE IS PRINTED ONCE.
//
// A Customer Advocacy CV went out reading
//
//   Maxmilliam Okafor
//   Customer Advocacy & Customer Marketing Graduated Internship (12 months)
//   Customer Advocacy & Customer Marketing Graduated Internship
//
// The model wrote the title with "(12 months)" trimmed; the extension
// inserted the posting's own above it. The echo check only fired on
// lines holding a word like "engineer" or "manager", and "Internship" is
// not one, so both shipped.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;
const ensureHeadline = RA.ensureHeadline;

const T = 'Customer Advocacy & Customer Marketing Graduated Internship (12 months)';
const SHORT = 'Customer Advocacy & Customer Marketing Graduated Internship';
const body = ['Dublin, IE  |  +353 87 000 0000  |  Email: a@example.invalid',
  'PROFESSIONAL SUMMARY', 'Background.', 'PROFESSIONAL EXPERIENCE',
  'Meta', 'Software Engineer', '- Built things.'];
const cv = (...top) => ['Maxmilliam Okafor', ...top, ...body].join('\n');
const head = (text, title) => ensureHeadline(text, title || T, 'Intercom').text.split('\n').slice(0, 3);
const count = (lines, re) => lines.filter((l) => re.test(l)).length;
const ADV = /^Customer Advocacy/;

console.log('THE REAL CASE');
{
  const a = head(cv(T, SHORT));
  t('  both copies present -> one left', count(a, ADV) === 1, JSON.stringify(a));
  t('  ...and the contact line follows it', /\|/.test(a[2]), JSON.stringify(a));
  const b = head(cv(SHORT));
  t('  only the trimmed copy -> not doubled', count(b, ADV) === 1, JSON.stringify(b));
  const c = head(cv(SHORT, T));
  t('  the other order -> one left', count(c, ADV) === 1, JSON.stringify(c));
}

console.log('\nA FULL AUDIT RUN SHOWS IT ONCE');
{
  const r = RA.runRecruiterAudit({ cvText: cv(T, SHORT), coverLetterText: '', jdText: 'We need Python.',
    jdTitle: T, candidateName: 'Maxmilliam Okafor', profileLocation: 'Dublin, IE' });
  const top = r.cvText.split('\n').slice(0, 4);
  t('  one title line under the name', count(top, ADV) === 1, JSON.stringify(top));
}

console.log('\nA DIFFERENT LINE IS NOT MISTAKEN FOR ONE');
{
  // Two words in common is a coincidence; it is left alone.
  const a = head(cv('Engineering Manager', 'Engineering Lead, Platform'), 'Engineering Manager');
  t('  a short shared start is not a restatement', a[2] === 'Engineering Lead, Platform', JSON.stringify(a));
  // "Customer Advocacy Lead" is where "Customer Advocacy Leadership
  // Programme" starts only mid-word, which is a different role.
  const b = head(cv('Customer Advocacy Lead', 'Customer Advocacy Leadership Programme'), 'Customer Advocacy Lead');
  t('  a mid-word match is not a restatement', b[2] === 'Customer Advocacy Leadership Programme', JSON.stringify(b));
}

console.log('\nAN OLD HEADLINE WITH NO TITLE WORD IS STILL THE HEADLINE');
{
  // "Desktop Support" has no Engineer or Manager in it, and the new
  // title went in above it: two headlines under the name.
  const cvText = 'Maxmilliam Okafor\nDesktop Support\nDublin, Ireland | +353 087 426 1508 | Email: maxokafordev@gmail.com\nPROFESSIONAL EXPERIENCE\nMeta January 2023 - Present\nSoftware Engineer\n- Built the thing.';
  const out = ensureHeadline(cvText, 'IT Support Specialist', 'Acme').text.split('\n');
  t('  the old line is replaced, not stacked under a new one', out[1] === 'IT Support Specialist' && /^Dublin/.test(out[2]), JSON.stringify(out.slice(0, 3)));
  const noHead = ensureHeadline('Maxmilliam Okafor\nDublin | maxokafordev@gmail.com\nPROFESSIONAL EXPERIENCE\nMeta January 2023 - Present\nSoftware Engineer\n- Built it.', 'IT Support Specialist', 'Acme').text.split('\n');
  t('  a contact line directly under the name is never taken for a headline', noHead[1] === 'IT Support Specialist' && /^Dublin/.test(noHead[2]), JSON.stringify(noHead.slice(0, 3)));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
