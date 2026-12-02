// THE BEST-FITTING JOBS COME FIRST, AND THEY ARRIVE BY THEMSELVES.
//
// Daily Job Search returned every posting in the order the boards sent
// them, only when the page was open, with no way to act on them except a
// file export. Now each posting is scored against the profile with the
// same requirement reader the tailoring uses, the list sorts by it, the
// ticked ones go straight to Bulk Apply, and an optional morning fetch
// fills the list and counts what is new.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'jd-requirements.js'));
const M = require(path.join(DIR, 'job-match.js'));
const D = require(path.join(DIR, 'daily-job-search-engine.js'));
const A = require(path.join(DIR, 'job-board-api.js'));
const F = require(path.join(DIR, 'daily-job-fetch.js'));
const jd = (f) => fs.readFileSync(path.join(DIR, 'tests', 'fixtures', 'jds', f), 'utf8');

const profile = {
  city: 'Dublin', country: 'Ireland',
  skills: ['SQL', 'Python', 'Power BI', 'Tableau', 'Looker', 'Stakeholder Management', 'Project Management'],
  professional_experience: [
    { title: 'Senior Technical Business Analyst (Contract)', bullets: ['Led KPI reporting for 5 markets; clear communication with executives.'] },
    { title: 'Data Analyst | Payments', bullets: ['Built Snowflake models'] },
    { title: 'Data Analyst' },
  ],
};
const corpus = M.profileText(profile);

// ---- the fit score
const analyst = M.score(jd('data_analyst.txt'), corpus);
const grafana = M.score(jd('grafana_em.txt'), corpus);
t('a posting the profile covers scores well above one it does not', analyst.score > grafana.score + 25,
  analyst.score + ' vs ' + grafana.score);
t('the requirements it finds are the ones the posting asks for', analyst.matched.includes('SQL') && analyst.matched.includes('Power BI'),
  analyst.matched.join(', '));
t('what is missing is named, required first', grafana.missing[0] === 'Grafana', grafana.missing.slice(0, 5).join(', '));
t('no requirements to read is no score, not zero', M.score('Run the office.', corpus) === null, JSON.stringify(M.score('Run the office.', corpus)));
t('no profile is no score', M.score(jd('data_analyst.txt'), '') === null, 'scored without a profile');

// ---- search keywords from the profile
t('past titles become search keywords, without asides or duplicates',
  JSON.stringify(M.profileTitles(profile)) === JSON.stringify(['Senior Technical Business Analyst', 'Data Analyst']),
  JSON.stringify(M.profileTitles(profile)));

// ---- the morning fetch
const now = new Date(2026, 8, 23, 7, 30);
t('the morning fetch is set for the next time the clock reads the hour',
  F.nextAt(8, now) === new Date(2026, 8, 23, 8, 0).getTime() && F.nextAt(7, now) === new Date(2026, 8, 24, 7, 0).getTime(),
  new Date(F.nextAt(8, now)).toString());

const iso = now.toISOString();
const fresh = [
  { board: 'Greenhouse', company: 'acme', title: 'Risk Analyst', url: 'https://job-boards.greenhouse.io/acme/jobs/1', postedAt: iso, id: '1', location: 'Dublin', text: 'x' },
  { board: 'Greenhouse', company: 'acme', title: 'Office Manager', url: 'https://job-boards.greenhouse.io/acme/jobs/3', postedAt: iso, id: '3', location: 'Dublin', text: 'x' },
];
const matched = F.filterForForm(fresh, { keywords: 'Risk Analyst', scopes: ['remote', 'any'], time: '24hours', countriesAsLocations: false }, now);
t('the morning fetch applies the page\'s own filters', matched.length === 1 && matched[0].title === 'Risk Analyst', JSON.stringify(matched.map((j) => j.title)));
const previous = [
  { url: 'https://job-boards.greenhouse.io/acme/jobs/9', postedAt: '', id: '', company: 'acme' },           // picked up from a results page
  { url: 'https://job-boards.greenhouse.io/acme/jobs/8', postedAt: iso, id: '8', company: 'acme' },        // a board posting now closed
];
const m = F.merge(previous, matched, {});
t('a picked-up posting is kept and a closed board posting is dropped',
  m.jobs.some((j) => /jobs\/9$/.test(j.url)) && !m.jobs.some((j) => /jobs\/8$/.test(j.url)), JSON.stringify(m.jobs.map((j) => j.url)));
t('new means not seen before and not already exported', m.newCount === 1
  && F.merge(previous, matched, A.markExported({}, [matched[0].url], now)).newCount === 0, String(m.newCount));
t('remote and on-site read the same as on the page', F.remoteMode({ scopes: ['remote'] }) === 'remote'
  && F.remoteMode({ scopes: ['any'], strictOnsite: true }) === 'onsite' && F.remoteMode({ scopes: ['remote', 'any'] }) === 'both', 'remote mode');

// ---- only the four boards
t('the boards are Greenhouse, Lever, Ashby, Rippling and Workday only',
  JSON.stringify(Object.keys(D.PLATFORMS)) === JSON.stringify(['greenhouse', 'lever', 'ashby', 'rippling', 'workday']), Object.keys(D.PLATFORMS).join(','));

// ---- the page uses all of it
const html = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');
for (const f of ['daily-job-fetch.js', 'keyword-taxonomy.js', 'jd-requirements.js', 'job-match.js']) {
  t('  the page loads ' + f + ' before its controller', html.indexOf(f) > 0 && html.indexOf(f) < html.indexOf('daily-job-search.js"'), f);
}
for (const id of ['sendToBulk', 'tickTop', 'tickAll', 'sortJobs', 'fillFromProfile', 'autoFetch', 'autoFetchHour']) {
  t('  #' + id + ' exists and is wired', html.includes('id="' + id + '"') && new RegExp("\\$\\('" + id + "'\\)\\.addEventListener").test(js), id);
}
t('  the advanced settings are folded away', /<details class="field advanced">\s*<summary>More options<\/summary>[\s\S]*id="engine"[\s\S]*name="mode"[\s\S]*id="maxWords"[\s\S]*<\/details>/.test(html), 'not folded');
t('  a first visit starts from the profile', /if \(!savedSettings && !\$\('keywords'\)\.value\.trim\(\)\) fillFromProfile\(true\)/.test(js), 'no first-run fill');
const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
t('  the worker loads the morning fetch', /importScripts\('daily-job-search-engine\.js', 'job-board-api\.js', 'daily-job-fetch\.js', (?:'euro-top-tech\.js', )?'daily-job-auto\.js'[,)]/.test(bg), 'not imported');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
