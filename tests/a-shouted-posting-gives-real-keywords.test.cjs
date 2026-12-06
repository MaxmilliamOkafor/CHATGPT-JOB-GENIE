// A POSTING WRITTEN IN CAPITALS STILL GIVES REAL KEYWORDS.
//
// A SpaceX Starlink posting produced COUNTR, EXPERI, OPERAT, PREFER,
// QUALIF, REQUIR, RESPON, STARLI, STEM, Mars, Washington State and
// Compensation as requirements, and they went onto the CV's skills line;
// "MANAGE" was written into a real bullet. Chopped heading words, places,
// the mission statement, degree subjects and the pay notice are not
// skills. Tested on the posting as written and as a scrape delivers it,
// with the headings and bullets run inline.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'keyword-exclusions.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const J = global.JDRequirements, RA = global.RecruiterAudit;
const src = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const lift = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i + a.length)); };
global.ATSTailor = { dropExcluded: (l) => (Array.isArray(l) ? l : []) };
const self = eval('({' + lift('  sweepKnownRequirements(jobDescription, keywords) {', '  extractKeywordsOptimized(jobDescription) {').replace(/^  /, '') + '})');
const quiet = console.log; console.log = (...a) => { if (!/^\[ATS Tailor\]/.test(String(a[0]))) quiet(...a); };

const RAW = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'spacex_starlink.txt'), 'utf8');
const INLINE = RAW.replace(/\n+/g, ' ').replace(/(RESPONSIBILITIES:|BASIC QUALIFICATIONS:|PREFERRED SKILLS AND EXPERIENCE:|ADDITIONAL REQUIREMENTS:|COMPENSATION AND BENEFITS:|ITAR REQUIREMENTS:)/g, '\n$1');
// What the AI extractor returned for this posting, junk included.
const AI = ['business operations', 'Project Management', 'analytical', 'Microsoft Office', 'SQL', 'data visualization',
  'KPI', 'Compliance', 'Decision Making', 'Leadership', 'Tableau', 'Power BI', 'Looker', 'COUNTR', 'EXPERI', 'Mars',
  'OPERAT', 'QUALIF', 'STARLI', 'STEM', 'Compensation', 'Washington State', 'Total Rewards', 'Accessibility'];
const JUNK = /^(?:COUNTR|EXPERI|LAUNCH|OPERAT|PREFER|QUALIF|REQUIR|RESPON|STARLI|STARLINK|STEM|MANAGE|Mars|Washington State|Compensation|Total Rewards|Accessibility|SpaceX|Redmond)$/;
const WANT = ['Project Management', 'SQL', 'Tableau', 'Power BI', 'Looker', 'Microsoft Office', 'KPI', 'Compliance', 'Decision Making', 'Leadership'];

for (const [name, jd] of [['AS WRITTEN', RAW], ['HEADINGS AND BULLETS INLINE', INLINE]]) {
  console.log(name);
  const local = self.sweepKnownRequirements(jd, { all: [], highPriority: [], mediumPriority: [], lowPriority: [] }).all;
  t('  local extraction has no junk', !local.some((k) => JUNK.test(k)), JSON.stringify(local.filter((k) => JUNK.test(k))));
  const withAi = self.sweepKnownRequirements(jd, { all: AI.slice(), highPriority: [], mediumPriority: AI.slice(), lowPriority: [] }).all;
  t('  the AI list is cleaned of it too', !withAi.some((k) => JUNK.test(k)), JSON.stringify(withAi.filter((k) => JUNK.test(k))));
  const miss = WANT.filter((w) => !withAi.some((k) => k.toLowerCase() === w.toLowerCase()));
  t('  and every real requirement survives', miss.length === 0, 'missing ' + JSON.stringify(miss));
  t('  "business operations" and "data visualization" from the AI are kept',
    withAi.includes('business operations') && withAi.includes('data visualization'), JSON.stringify(withAi));
}

console.log('\nTHE INLINE HEADINGS ARE READ AS HEADINGS');
{
  const sec = J.segment(INLINE);
  const find = (s) => sec.find((x) => x.text.startsWith(s));
  t('  responsibilities', (find('Lead the launch') || {}).section === 'responsibility', JSON.stringify(find('Lead the launch')));
  t('  qualifications are required', (find("Bachelor's degree") || {}).section === 'required', '');
  t('  preferred', (find('Proficiency with Microsoft Office') || {}).section === 'preferred', '');
  t('  the pay notice is benefits', !sec.some((x) => /pay range/i.test(x.text) && x.section !== 'benefits'), '');
}

console.log('\nA CAPITALISED WORD IS NEVER WOVEN INTO A BULLET');
{
  const cv = ['PROFESSIONAL EXPERIENCE', 'Citigroup', 'Data Analyst', 'August 2017 - March 2021',
    '•  Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio.'].join('\n');
  const r = RA.weaveToolsIntoBullets(cv, ['MANAGE'], 'Experience with SQL, MANAGE and Python.', { evidence: cv + ' MANAGE' });
  t('  "MANAGE" stays out of "SQL and Python"', !/MANAGE/.test(r.text), r.text);
}

console.log = quiet;
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
