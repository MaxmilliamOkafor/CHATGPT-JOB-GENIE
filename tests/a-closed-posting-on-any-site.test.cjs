// A posting that says it is closed, on any site and in six languages, is
// not tailored or applied to. Page chrome that merely says "no longer"
// never closes a job.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const P = require('../posting-check.js');
for (const s of ['We are no longer accepting applications for this role.', 'This position has been filled.', 'Sorry, the job you are looking for is no longer available.',
  'Applications are now closed.', 'This job has expired.', "Cette offre n'est plus disponible.", 'Le poste a été pourvu.', 'Diese Stelle ist bereits besetzt.',
  'Die Stellenanzeige ist nicht mehr verfügbar.', 'Esta oferta ya no está disponible.', 'Questa offerta non è più disponibile.', 'Deze vacature is gesloten.', 'Esta vaga foi encerrada.'])
  t('closed: ' + s, !!P.closedWording(s));
for (const s of ['This browser is no longer supported.', 'Applications will be reviewed on a rolling basis.', 'We closed our Series B in 2023.',
  'Apply now: the position is open to candidates anywhere in the EU.', 'Our legacy product is no longer available.'])
  t('open: ' + s, !P.closedWording(s), P.closedWording(s));
(async () => {
  const page = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, text: async () => body });
  t('any site: the text read from the tab', (await P.check('https://careers.acme.com/jobs/123', null, { text: 'Sorry, this job has been filled.' })).live === false);
  t('any site: the page says so', (await P.check('https://careers.acme.com/jobs/123', page(200, '<h1>This position is no longer available</h1>'))).live === false);
  t('any site: a page that is gone (404)', (await P.check('https://careers.acme.com/jobs/123', page(404, ''))).live === false);
  t('any site: an open page is "unknown", never closed', (await P.check('https://careers.acme.com/jobs/123', page(200, '<h1>Risk Analyst</h1><p>Apply now</p>'))).live === null);
  t('any site: an error is "unknown"', (await P.check('https://careers.acme.com/jobs/123', page(500, ''))).live === null);
  // Each site's own signal, measured on real open and closed postings. Only
  // a clear sign of closed counts; a block, a 429 or anything odd is unknown.
  const at = (status, body, url) => async () => ({ status, ok: status >= 200 && status < 300, url, text: async () => body });
  const WD = 'https://acme.wd1.myworkdayjobs.com/en-US/External/job/London/Engineer_R123';
  t('Workday: 403 with S22 is closed', (await P.check(WD + '/apply', at(403, '{"errorCode":"S22"}'))).live === false);
  t('Workday: the job JSON is open', (await P.check(WD, at(200, '{"jobPostingInfo":{"title":"Engineer"}}'))).live === true);
  t('Workday: another 403 or a 429 is unknown', (await P.check(WD, at(403, '{"errorCode":"S9"}'))).live === null && (await P.check(WD, at(429, ''))).live === null);
  let asked = '';
  await P.check(WD + '/apply', async (u) => { asked = u; return { status: 500, ok: false, text: async () => '' }; });
  t('Workday: the JSON asked is the job\'s own', asked === 'https://acme.wd1.myworkdayjobs.com/wday/cxs/acme/External/job/London/Engineer_R123', asked);
  t('Workable: the oops page is closed', (await P.check('https://apply.workable.com/acme/j/ABC123/', at(200, '', 'https://apply.workable.com/oops'))).live === false);
  t('Workable: the job page is open', (await P.check('https://apply.workable.com/acme/j/ABC123/', at(200, '', 'https://apply.workable.com/acme/j/ABC123/'))).live === true);
  t('BambooHR: 404 or the jobs list is closed', (await P.check('https://acme.bamboohr.com/careers/77', at(404, ''))).live === false
    && (await P.check('https://acme.bamboohr.com/careers/77', at(200, '<html>', 'https://acme.bamboohr.com/careers'))).live === false);
  t('BambooHR: the job JSON is open', (await P.check('https://acme.bamboohr.com/careers/77', at(200, '{"result":{"jobOpening":{}}}', 'https://acme.bamboohr.com/careers/77/detail'))).live === true);
  t('Paylocity: Job Not Found is closed', (await P.check('https://recruiting.paylocity.com/Recruiting/Jobs/Details/123', at(200, '', 'https://recruiting.paylocity.com/Recruiting/Jobs/JobNotFound'))).live === false);
  t('Greenhouse: sent back to the board with error=true is closed', (await P.check('https://job-boards.greenhouse.io/acme?error=true')).live === false);
  t('a failed request on these sites is unknown', (await P.check(WD, async () => { throw new Error('offline'); })).live === null);
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  t('the popup asks before tailoring a closed posting', /PostingCheck\.closedWording\(/.test(pop) && /looks closed[\s\S]{0,80}Tailor anyway/.test(pop));
  t('Bulk Apply passes the page text', /postingCheck\(app\.currentJob\.url \|\| '', app\.currentJob\.description/.test(fs.readFileSync(path.join(__dirname, '..', 'bulk-runner.js'), 'utf8')));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
