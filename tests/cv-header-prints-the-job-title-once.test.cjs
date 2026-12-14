// 14 DEC 2026 (Wrike Localization Program Manager, Greenhouse 4762029005):
// the tailored CV text held the job title on its own line and again first on
// the contact line, so the PDF header printed it twice.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const A = require('../aiapply-format.js');

const text = (title, contactTitle) => `Maxmilliam Okafor
${title}
${contactTitle} | Dublin, Ireland | +353 87 426 1508 | maxokafordev@gmail.com | linkedin.com/in/maxokafor

SUMMARY
Software engineer with 9+ years of experience.

EXPERIENCE
Software Engineer | Meta\tJan 2023 – Present
- Built and own Python services.
`;
const count = (bytes, s) => (Buffer.from(bytes.bytes || bytes).toString('latin1').match(new RegExp(s, 'g')) || []).length;

test('parseCv keeps the title as headline only', () => {
  const cv = A.parseCv(text('Localisation Program Manager', 'Localisation Program Manager'));
  assert.equal(cv.headline, 'Localisation Program Manager');
  assert.deepEqual(cv.contact, ['Dublin, Ireland', '+353 87 426 1508', 'maxokafordev@gmail.com', 'linkedin.com/in/maxokafor']);
  assert.ok(cv.contactLines.flat().every((s) => s !== 'Localisation Program Manager'));
});

test('-ise and -ize spellings count as the same title', () => {
  const cv = A.parseCv(text('Localisation Program Manager', 'Localization Program Manager'));
  assert.equal(cv.contact.filter((s) => /locali/i.test(s)).length, 0);
});

for (const style of ['aa', 'blue', 'classic']) {
  test('PDF header prints the title once: ' + style, () => {
    const pdf = A.buildCv(text('Localisation Program Manager', 'Localisation Program Manager'), style === 'aa' ? {} : { style });
    assert.equal(count(pdf, 'Localisation Program Manager'), 1);
  });
}

test('a repeated contact item is printed once', () => {
  const cv = A.parseCv(`Maxmilliam Okafor
Data Engineer
Dublin, Ireland | maxokafordev@gmail.com
maxokafordev@gmail.com | linkedin.com/in/maxokafor

SUMMARY
x
`);
  assert.deepEqual(cv.contact, ['Dublin, Ireland', 'maxokafordev@gmail.com', 'linkedin.com/in/maxokafor']);
});
