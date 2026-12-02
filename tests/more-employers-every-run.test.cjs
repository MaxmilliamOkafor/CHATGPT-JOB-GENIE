// More employers each run: every title searched in turn, known employers
// joined, European Greenhouse boards read, dead boards dropped.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
global.self = globalThis;
const store = {};
global.chrome = { storage: { local: {
  get: async (keys) => { const o = {}; for (const k of [].concat(keys)) if (k in store) o[k] = JSON.parse(JSON.stringify(store[k])); return o; },
  set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); },
} } };
require('../job-board-api.js');
const F = require('../daily-job-fetch.js');
const A = globalThis.JobBoardApi;
const L = require('../starter-companies.js');

(async () => {
  // European Greenhouse
  const eu = A.tokenFromUrl('https://job-boards.eu.greenhouse.io/acmeeu/jobs/4012345');
  t('a European Greenhouse posting gives its board', eu && eu.board === 'greenhouse' && eu.token === 'acmeeu' && eu.eu === true, JSON.stringify(eu));
  t('and is asked on the European address', A.apiUrlFor('greenhouse', 'acmeeu', true) === 'https://boards-api.eu.greenhouse.io/v1/boards/acmeeu/jobs?content=true');
  t('a US Greenhouse posting is unchanged', A.apiUrlFor('greenhouse', 'stripe', false) === 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs?content=true'
    && !A.tokenFromUrl('https://job-boards.greenhouse.io/stripe/jobs/1').eu);

  // The starter list
  const keys = L.map((x) => x.board + ':' + x.token.toLowerCase());
  t('the starter list has over 200 employers', L.length > 200, L.length);
  t('no employer is listed twice', new Set(keys).size === keys.length);
  t('it includes employers hiring for risk and compliance', ['greenhouse:onetrust', 'ashby:complyadvantage', 'greenhouse:gocardless', 'ashby:drata'].every((k) => keys.includes(k)));

  // Dead boards
  const list = [{ board: 'greenhouse', token: 'gone' }, { board: 'greenhouse', token: 'here' }, { board: 'lever', token: 'slow' }];
  const missing = [{ board: 'greenhouse', token: 'gone' }];
  const once = F.dropMissing(list, missing, {});
  t('one "not found" keeps the board', once.companies.length === 3 && once.misses['greenhouse:gone'] === 1);
  const twice = F.dropMissing(once.companies, missing, once.misses);
  t('two drop it', twice.companies.length === 2 && !twice.companies.some((c) => c.token === 'gone') && twice.dropped === 1);
  const back = F.dropMissing(list, [], { 'greenhouse:gone': 1 });
  t('a board that answers again starts from zero', back.companies.length === 3 && !back.misses['greenhouse:gone']);

  // The fetch reports which boards are not there; a timeout is not one.
  const r = await F.fetchCompanies([{ board: 'greenhouse', token: 'gone' }, { board: 'greenhouse', token: 'busy' }, { board: 'greenhouse', token: 'ok' }], {
    fetch: async (u) => /gone/.test(u) ? { ok: false, status: 404 } : /busy/.test(u) ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => ({ jobs: [] }) },
  });
  t('only a 404 counts as missing', r.missing.length === 1 && r.missing[0].token === 'gone', JSON.stringify(r.missing));
  store.dailyJobSearchCompanies = [{ board: 'greenhouse', token: 'gone' }, { board: 'greenhouse', token: 'ok' }];
  await F.forgetMissing(r.missing); await F.forgetMissing(r.missing);
  t('two runs and the stored list loses it', store.dailyJobSearchCompanies.length === 1 && store.dailyJobSearchCompanies[0].token === 'ok');

  // Every title gets its turn in discovery
  require('../daily-job-search-engine.js');
  const src = require('fs').readFileSync(__dirname + '/../autopilot.js', 'utf8');
  t('discovery runs more than three searches', /searches: 11/.test(src) && /discover\(form, c\.searches\)/.test(src));
  t('and picks up where the last run stopped', /discoverNext/.test(src));
  t('known employers join before the check', /F\.addKnownEmployers\(\)/.test(src));
  t('dead boards are dropped after the check', /F\.forgetMissing\(/.test(src));

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
