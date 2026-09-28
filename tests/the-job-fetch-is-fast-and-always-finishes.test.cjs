// THE JOB FETCH IS FAST, AND ALWAYS FINISHES.
//
// Asked: it must be fast with a large keyword list. Measured: keywords
// are matched locally (1,000 keywords x 20,000 jobs in ~0.2s); the time is
// the downloads. In Chromium with every board answering in 0.8s, 149
// employers took 32s four at a time overall, and 17s four at a time per
// board. With one board that never answered, the fetch sat at
// "148 of 149" forever; with a 20s limit it finished and named it.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
require('../job-board-api.js');
require('../daily-job-search-engine.js');
const F = require('../daily-job-fetch.js');
const A = global.JobBoardApi;

(async () => {
  const companies = [];
  for (let i = 0; i < 12; i++) companies.push({ board: ['greenhouse', 'lever', 'ashby'][i % 3], token: 'c' + i });
  const inFlight = {}, peak = {};
  const slowFetch = async (url) => {
    const board = /greenhouse/.test(url) ? 'greenhouse' : /lever/.test(url) ? 'lever' : 'ashby';
    inFlight[board] = (inFlight[board] || 0) + 1; peak[board] = Math.max(peak[board] || 0, inFlight[board]);
    await new Promise((r) => setTimeout(r, 50));
    inFlight[board]--;
    return { ok: true, status: 200, json: async () => (board === 'lever' ? [] : { jobs: [] }) };
  };
  const t0 = Date.now();
  await F.fetchCompanies(companies, { fetch: slowFetch });
  const took = Date.now() - t0;
  t('each board is asked in parallel with the others', took < 150, took + 'ms');
  t('...but never more than four at a time per board', Object.values(peak).every((n) => n <= 4) && Object.keys(peak).length === 3, JSON.stringify(peak));

  const hang = (url) => (/c0\b|\/c0\//.test(url) ? new Promise(() => {}) : slowFetch(url));
  const t1 = Date.now();
  const r = await F.fetchCompanies(companies, { fetch: hang, timeoutMs: 300 });
  t('a board that never answers is given up on, and the rest finish', Date.now() - t1 < 1500 && r.failed.some((f) => /^c0 \(no answer\)$/.test(f)), JSON.stringify(r.failed));

  const words = ['Risk Analyst', 'Engineer', 'Manager'];
  const jobs = []; for (let i = 0; i < 20000; i++) jobs.push({ title: words[i % 3] + ' ' + i, location: 'Dublin, Ireland', text: 'x'.repeat(200) });
  const many = []; for (let i = 0; i < 1000; i++) many.push('Phrase ' + i);
  many.push('Risk Analyst');
  const t2 = Date.now();
  const hits = A.matchJobs(jobs, { titles: many, locations: ['Dublin'] });
  t('1,000 keywords against 20,000 jobs takes well under two seconds', Date.now() - t2 < 2000 && hits.length > 6000, (Date.now() - t2) + 'ms, ' + hits.length);
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
