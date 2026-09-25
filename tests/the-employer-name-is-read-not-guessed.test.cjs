// THE EMPLOYER'S NAME IS READ, NOT SPELLED OUT OF THE LINK.
//
// Reported: job-boards.greenhouse.io/theadvocates/jobs/5434217008 gave
// the company "Theadvocates", so the LinkedIn search and Apollo looked
// for a firm that does not exist and no follow-up was sent. The page
// showed no logo; the job title has no "at"; the tab title did
// ("Job Application for ... at The Advocates - Driggs, Bills & Day") but
// was only read when the job title was empty. Reproduced in Chromium.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pop = read('popup.js'), bg = read('background.js');

t('the tab title is read for "at Company", not only the job title',
  /String\(result\.title \|\| ''\)\.match\(atRe\) \|\| String\(document\.title \|\| ''\)\.match\(atRe\)/.test(pop), 'job title only');
t('...then the page\'s own site name, never a job board\'s',
  /og:site_name[\s\S]{0,200}!\/greenhouse\|lever\|workday/.test(pop), 'missing');
t('with no name on the page, the job board is asked before anything is guessed',
  /action: 'JG_COMPANY_NAME'/.test(pop) && /'JG_COMPANY_NAME' && typeof PostingCheck/.test(bg)
  && pop.indexOf("action: 'JG_COMPANY_NAME'") < pop.indexOf('this.currentJob = reconciled;'), 'not asked');

(async () => {
  const PC = require('../posting-check.js');
  const seen = [];
  const fake = async (u) => { seen.push(u); return { ok: true, json: async () => ({ name: 'The Advocates - Driggs, Bills &amp; Day' }) }; };
  const r = await PC.company('https://job-boards.greenhouse.io/theadvocates/jobs/5434217008', [], fake);
  t('Greenhouse\'s board API gives the official name', r.name === 'The Advocates - Driggs, Bills & Day' && seen[0] === 'https://boards-api.greenhouse.io/v1/boards/theadvocates', JSON.stringify([r, seen]));
  const none = await PC.company('https://careers.acme.com/jobs/1', [], fake);
  t('...and nothing is asked for a site that is not a Greenhouse board', none.name === '' && seen.length === 1, JSON.stringify(none));

  global.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } } };
  require('../contact-enrichment.js');
  const B = require('../apollo-browser.js');
  const job = { company: 'The Advocates - Driggs, Bills & Day', title: 'Intake Specialist' };
  t('Apollo searches the brand, "The Advocates"', /qKeywords=The\+Advocates&/.test(B.searchUrls(job)[0]), B.searchUrls(job)[0]);
  const names = B.rank([{ company: 'The Advocates', title: 'Talent Acquisition Partner', name: 'A' },
    { company: 'Driggs, Bills & Day', title: 'Recruiter', name: 'C' }, { company: 'Advocates Inc', title: 'Recruiter', name: 'X' }], job).map((p) => p.name);
  t('...either part of the name is this employer; a look-alike is not', names.join() === 'A,C' || names.sort().join() === 'A,C', names.join());
  t('...and a single name still needs an exact match', B.rank([{ company: 'Stripe Partners', title: 'Recruiter', name: 'X' }], { company: 'Stripe', title: 'Engineer' }).length === 0, 'matched');
  const L = require('../linkedin-people-search.js');
  const u = L.searchUrls({ company: 'The Advocates - Driggs, Bills & Day', title: 'Intake Specialist', location: '' })[0].keywords;
  t('the LinkedIn search quotes the brand, not the whole legal name', /"The Advocates"/.test(u) && !/Driggs/.test(u), u);
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
