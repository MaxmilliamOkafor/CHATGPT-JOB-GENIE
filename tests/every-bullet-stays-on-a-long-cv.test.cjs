// Five live ads, 25 Dec 2026: 2 to 6 of 25 bullets were cut for length while
// Skills held a hundred ad phrases, and a CV whose Skills are one plain list
// never got the new summary. Made-up person.
global.window = global;
const path = require('path'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const P = globalThis.CvPolish;
const AD = 'We need a Data Engineer with Python, SQL and Airflow. You will go above and beyond on monitoring. ' + 'You own release controls, enterprise operations and data pipelines for the reporting team. '.repeat(4);
const jobs = [['Acme', 'Software Engineer', '01/2023 – Present', 8], ['Globex', 'Solutions Architect', '04/2021 – 07/2022', 8], ['Initech', 'Data Analyst', '05/2017 – 03/2021', 8]];
const bul = (c, k) => `- Rebuilt the Python and SQL pipeline number ${k} at ${c} for the finance group in Airflow on AWS, cutting its overnight run from ${k + 4} hours to ${k + 1} so that the figures were ready each morning before the regional teams had started their working day.`;
const cv = ['JANE DOE', 'Data Engineer', '', 'PROFESSIONAL SUMMARY', 'Data Engineer with 7+ years of experience at Acme and Globex, working with SQL.', '', 'PROFESSIONAL EXPERIENCE',
  ...jobs.flatMap(([c, t, d, n]) => [`${t} | ${c}  ${d}`, ...Array.from({ length: n }, (x, k) => bul(c, k + 1)), '']),
  'SKILLS', 'Python, SQL, Airflow, AWS, Go, Monitoring, Release controls, Enterprise operations, Fortran, Basket weaving'].join('\n');
const n = (t) => t.split('\n').filter((l) => /^- /.test(l)).length;
const opts = { posting: AD, jobTitle: 'Data Engineer', company: 'Umbrella' };
test('over the length rule every bullet stays, and Skills give way', () => {
  assert.ok(cv.split(/\s+/).length > 990);
  const r = P.jobscanFit(cv, { ...opts, keepBullets: true, ownSkills: 'Python, SQL, Go' }).text;
  assert.equal(n(r), 24);
  assert.ok(!/Fortran|Basket weaving/.test(r)); assert.match(r, /Python/);
});
test('both routes ask for it', () => {
  for (const f of ['popup.js', 'content.js']) {
    const calls = require('fs').readFileSync(path.join(R, f), 'utf8').match(/CvPolish\.jobscanFit\([^\n]*posting[^\n]*/g);
    assert.ok(calls.length && calls.every((c) => /keepBullets: true/.test(c)), f);
  }
});
test('Skills as one plain list still get the summary and keep their look', () => {
  const r = P.lastChecks(cv, '', { ...opts, maxWords: 1080 }).cv, L = r.split('\n');
  assert.match(L[L.indexOf('PROFESSIONAL SUMMARY') + 1], /^Developer with a strong background in/);
  assert.match(L[L.indexOf('SKILLS') + 1], /^(?!Skills list)[^:]+$/);
  assert.match(r, /\bGo\b/); assert.ok(!/, go,/.test(r));
  assert.equal(P.lastChecks(r, '', { ...opts, maxWords: 1080 }).cv, r);
});
