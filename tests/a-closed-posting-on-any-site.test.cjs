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
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  t('the popup asks before tailoring a closed posting', /PostingCheck\.closedWording\(/.test(pop) && /looks closed[\s\S]{0,80}Tailor anyway/.test(pop));
  t('Bulk Apply passes the page text', /postingCheck\(app\.currentJob\.url \|\| '', app\.currentJob\.description/.test(fs.readFileSync(path.join(__dirname, '..', 'bulk-runner.js'), 'utf8')));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
