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
// Lever puts the company first, Ashby after "@", Workable after " - ";
// SmartRecruiters runs it into the job title. The part whose letters
// spell the account in the link is the company. Checked in Chromium.
t('the tab-title part that spells the link\'s account is the company, on every site',
  /const slugs = \[u\.pathname\.split\('\/'\)\.filter\(Boolean\)\[0\] \|\| '', u\.hostname\.split\('\.'\)\[0\]\]/.test(pop)
  && /split\(\/\\s\+\[-\|\\u2013\\u2014@\]\\s\+\|\\s\+at\\s\+/.test(pop), 'missing');
t('...with the job title taken out of a part that carries both',
  /x\.toLowerCase\(\)\.endsWith\(jobTitle\.toLowerCase\(\)\) \? x\.slice\(0, -jobTitle\.length\)/.test(pop), 'title kept');
t('...and it only ever uses text the page shows',
  pop.indexOf("const hit = bits.find(") > 0 && /if \(hit && hit\.length < 80\) result\.company = hit;/.test(pop), 'uses the link');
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

  // The job's country first: page one of a worldwide search at a large
  // employer is often all head office.
  const E = global.ContactEnrichment;
  const urls = B.searchUrls({ company: 'Stripe', title: 'Risk Analyst', location: 'Dublin, Ireland' });
  t('Apollo asks for the job\'s country before the whole company', /personLocations%5B%5D=Ireland/.test(urls[0]) && !/personLocations/.test(urls[urls.length - 1]), urls.join('\n'));
  t('...and a remote job is searched worldwide', !B.searchUrls({ company: 'Stripe', title: 'Risk Analyst', location: 'Remote' }).some((u) => /personLocations/.test(u)), 'scoped');
  const where = (l) => E.countryOf(l);
  t('American locations are read as the US', where('Austin, TX') === 'united states' && where('Salt Lake City, Utah') === 'united states' && where('Dublin, OH') === 'united states', [where('Austin, TX'), where('Salt Lake City, Utah'), where('Dublin, OH')].join());
  t('..."San Francisco, CA" is never Canada, "Berlin, DE" never Delaware', where('San Francisco, CA') === '' && where('Berlin, DE') === '' && where('Berlin, Germany') === 'germany' && where('Dublin, Ireland') === 'ireland', [where('San Francisco, CA'), where('Berlin, DE')].join());

  // One firm under three spellings is still one inbox history.
  const mem = {};
  global.chrome = { storage: { local: { get: (k, cb) => { const o = {}; [].concat(k).forEach((x) => { if (x in mem) o[x] = mem[x]; }); cb(o); }, set: (o, cb) => { Object.assign(mem, o); cb && cb(); } } } };
  const F = require('../followup-email.js');
  const logKey = (read('followup-email.js').match(/const KEY_SENT_LOG = '([^']+)'/) || [])[1];
  const now = new Date().toISOString();
  mem[logKey] = { a: { at: now, to: 'careers@theadvocates.com', company: 'Theadvocates' }, b: { at: now, to: 'x@theadvocates.com', company: 'Theadvocates' }, c: { at: now, to: 'y@theadvocates.com', company: 'Theadvocates' } };
  const same = await F.checkSendPolicy({ company: 'The Advocates - Driggs, Bills & Day', email: 'aoife.byrne@theadvocates.com', jobKey: 'j9' });
  t('the spam guard counts "Theadvocates" and "The Advocates - Driggs, Bills & Day" as one firm', same.history.length === 3 && same.allowed === false, JSON.stringify(same.history.length));
  const other = await F.checkSendPolicy({ company: 'Stripe', email: 'r@stripe.com', jobKey: 'j10' });
  t('...another firm is not held back', other.history.length === 0 && other.allowed === true, JSON.stringify(other));
  const gm = await F.checkSendPolicy({ company: 'Other Co', email: 'jobs@gmail.com', jobKey: 'j11' });
  t('...and a gmail inbox is not "the same employer" as every other gmail', gm.history.length === 0, 'matched');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
