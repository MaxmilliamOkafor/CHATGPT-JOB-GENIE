// EURO TOP TECH IN DAILY JOB SEARCH, BULK APPLY AND THE MORNING FETCH.
// Your website keeps the newest postings from your Euro Top Tech board and
// holds the API key; the extension reads them with your Job Genie sign-in,
// never the key, and asks for an apply link only when you send a job on.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

const calls = [];
let store = { ats_session: { access_token: 'tok', user: { id: 'u1' } } };
global.chrome = { storage: { local: { get: async (keys) => { const o = {}; for (const k of keys) o[k] = store[k]; return o; } } } };
const ROWS = [
  { job_id: 2515915, title: 'Technical Solutions Consultant', company: 'Meta', location: 'Dublin, Ireland', workplace: 'onsite', posted_date: '2026-11-02T00:00:00Z', pay: 'Estimate: about €154,560 total', job_page: 'https://www.eurotoptech.com/jobs/preview/x-2515915' },
  { job_id: 7, title: 'Data Engineer', company: 'Stripe', location: 'Remote, Europe', workplace: 'remote_anywhere', posted_date: '2026-11-04T00:00:00Z', job_page: 'https://evil.example/7' },
];
let applyAnswer = { url: 'https://job-boards.greenhouse.io/meta/jobs/1' };
global.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  if (/functions\/v1\/eurotoptech-jobs/.test(url)) {
    const b = JSON.parse(init.body);
    if (b.action === 'sync') return { ok: true, status: 200, json: async () => ({ kept: 2, fresh: 1 }) };
    if (b.action === 'apply') return b.jobId === 7 ? { ok: false, status: 429, json: async () => ({ message: 'Euro Top Tech limit reached, try again in 10 minutes.' }) } : { ok: true, status: 200, json: async () => applyAnswer };
  }
  if (/rest\/v1\/ett_postings/.test(url)) return { ok: true, status: 200, json: async () => ROWS };
  return { ok: false, status: 404, json: async () => ({}) };
};
const E = require(path.join(DIR, 'euro-top-tech.js'));

(async () => {
  console.log('READING WHAT YOUR WEBSITE KEEPS');
  const got = await E.fetchJobs({ days: 3 });
  t('it refreshes through your website first, then reads', /eurotoptech-jobs/.test(calls[0].url) && JSON.parse(calls[0].init.body).action === 'sync' && JSON.parse(calls[0].init.body).days === 3 && /ett_postings/.test(calls[1].url), JSON.stringify(calls.map((c) => c.url)));
  t('...with your Job Genie sign-in, never a Euro Top Tech key', calls.every((c) => /Bearer tok$/.test(c.init.headers.Authorization)) && !calls.some((c) => /eurotoptech\.com\/api/.test(c.url)) && !/eurotoptech\.com\/api|EUROTOPTECH_API_KEY/.test(read('euro-top-tech.js')));
  t('...only the past 3 days when you ask for 3', /posted_date=gte\.\d{4}-\d{2}-\d{2}/.test(calls[1].url));
  t('postings become Daily Job Search jobs', got.jobs.length === 2 && got.jobs[0].board === 'Euro Top Tech' && got.jobs[0].title === 'Technical Solutions Consultant' && got.jobs[0].ettJobId === 2515915, JSON.stringify(got.jobs[0]));
  t('...linking to the Euro Top Tech page, never another site', got.jobs[0].url === 'https://www.eurotoptech.com/jobs/preview/x-2515915' && got.jobs[1].url === 'https://www.eurotoptech.com/jobs?jobId=7', got.jobs[1].url);
  t('...and remote roles are marked remote', got.jobs[1].remote === true && got.jobs[0].remote === false);
  t('the Daily Job Search time filter picks 3 or 7 days', E.daysFor('24hours') === 3 && E.daysFor('72hours') === 3 && E.daysFor('week') === 7 && E.daysFor('all') === 7);

  console.log('\nSIGNED OUT, OR THE SIGN-IN HAS EXPIRED');
  store = {};
  const out = await E.fetchJobs({ days: 7 });
  t('signed out: nothing, and it says to sign in', out.jobs.length === 0 && /sign in/.test(out.error), JSON.stringify(out));
  store = { ats_session: { access_token: 'tok', user: { id: 'u1' } } };

  console.log('\nAPPLY LINKS ONLY WHEN YOU SEND A JOB ON');
  calls.length = 0;
  const r = await E.resolveForBulk([{ url: 'https://boards.greenhouse.io/x/jobs/1', title: 'Board job' }, got.jobs[0], got.jobs[1]]);
  t('a board job goes on as it is, with no Euro Top Tech call', r.rows[0].url === 'https://boards.greenhouse.io/x/jobs/1');
  t('a Euro Top Tech job goes on with the employer\'s application page', r.rows[1].url === 'https://job-boards.greenhouse.io/meta/jobs/1', JSON.stringify(r.rows));
  t('...one apply link per job, two jobs, two calls', calls.filter((c) => /"action":"apply"/.test(c.init.body)).length === 2);
  t('a job whose link Euro Top Tech refuses is left out and named', r.rows.length === 2 && /Data Engineer \(Euro Top Tech limit reached/.test(r.failed[0]), JSON.stringify(r.failed));
  applyAnswer = { url: 'javascript:alert(1)' };
  let bad = '';
  try { await E.applyLink(1); } catch (e) { bad = e.message; }
  t('only an https link is ever used', /no apply link/.test(bad), bad);

  console.log('\nWIRED IN');
  const djs = read('daily-job-search.js');
  t('Daily Job Search adds them to the same filters as every board', /window\.EuroTopTech\.fetchJobs\(\{ days: window\.EuroTopTech\.daysFor\(form\.time\) \}\);\s*all\.push\.apply\(all, ett\.jobs\);/.test(djs));
  t('Send to Bulk Apply fetches their links first', /window\.EuroTopTech\.resolveForBulk\(rows\)/.test(djs) && djs.indexOf('resolveForBulk(rows)') < djs.indexOf("action: 'JG_BULK_ADD'") && /items: ett\.rows\.map/.test(djs));
  t('the page loads the module', /<script src="euro-top-tech\.js"><\/script>/.test(read('daily-job-search.html')));
  t('the morning fetch includes them, even with no companies followed', /root\.EuroTopTech\.fetchJobs/.test(read('daily-job-auto.js')) && /if \(!companies\.length && !root\.EuroTopTech\)/.test(read('daily-job-auto.js')));
  t('...and the background worker loads the module before it', /'daily-job-fetch\.js', 'euro-top-tech\.js', 'daily-job-auto\.js'/.test(read('background.js')));

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
