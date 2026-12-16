// Max's own CV (16 Dec 2026) has its summary straight under the contact line
// with no SUMMARY heading. The AI Apply layout read those sentences as contact
// items and printed them past the right edge of the page.
const F = require('../aiapply-format.js'), R = require('../pdf-readback.js');
let pass = 0, fail = 0;
const t = (n, ok) => { if (ok) pass++; else { fail++; console.log('FAIL', n); } };
const cv = [
  'Maxmilliam Okafor', 'Software Engineer',
  '+353 87 426 1508  |  maxokafordev@gmail.com  |  Dublin, Ireland  |  linkedin.com/in/maxokafor',
  'Senior technology professional with 9+ years of experience leading data, engineering, and product initiatives',
  'across financial services, healthcare AI, and social media platforms. Proven expertise in building scalable systems.',
  'EXPERIENCE', 'Software Engineer · Meta', '01/2023 – Present',
  '•  Build and own Python and C++ backend services for the ads delivery platform, serving billions of requests daily.',
  '', 'Data Analyst · Citi', '05/2019 – 03/2021',
  '•  Built SQL and Python reporting pipelines that cut month-end reporting time for the treasury operations team.',
  'EDUCATION', 'MSc Artificial Intelligence and Machine Learning · Imperial College London',
  'SKILLS', 'Python, SQL, C++, AWS'].join('\n');
const p = F.parseCv(cv);
t('summary sentences are not contact items', !p.contact.some((s) => /Senior technology/.test(s)));
t('they become the summary', /SUMMARY/.test(p.sections[0].title) && /Senior technology/.test(p.sections[0].lines.join(' ')));
t('contact items kept', p.contact.some((s) => /@/.test(s)) && p.contact.some((s) => /linkedin/.test(s)));
const r = R.check(F.buildCv(cv), { kind: 'cv', source: cv, name: 'Maxmilliam Okafor', email: 'maxokafordev@gmail.com', phone: '+353 87 426 1508' });
t('nothing off the page', !r.problems.some((q) => q.code === 'off-page'));
t('reads clean', r.ok);
const headed = cv.replace('Senior technology', 'SUMMARY\nSenior technology');
t('a headed summary is unchanged', F.parseCv(headed).sections.filter((s) => /SUMMARY/.test(s.title)).length === 1);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
