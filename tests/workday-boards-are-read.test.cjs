// Most large employers post on Workday. Their careers sites are read the
// way a person searches them: once with no words (which says which
// countries they hire in), then by the words your titles share, in your
// countries only; descriptions are read for the postings that match.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
require('../daily-job-search-engine.js');
const A = require('../job-board-api.js');
const F = require('../daily-job-fetch.js');
const D = globalThis.DailyJobSearch;
const N = require('../named-employers.js');

const tok = A.tokenFromUrl('https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/UK-Reading/Risk-Analyst_JR1');
t('a Workday posting names its careers site', tok && tok.board === 'workday' && tok.token === 'nvidia.wd5.myworkdayjobs.com/nvidia/NVIDIAExternalCareerSite', tok);
t('...on myworkdaysite.com too', A.tokenFromUrl('https://wd3.myworkdaysite.com/en-US/recruiting/acme/Careers/job/Dublin/X_R1').token === 'wd3.myworkdaysite.com/acme/Careers');
t('a Workday job link is a posting, its careers page is not', A.isPostingUrl('https://corpay.wd103.myworkdayjobs.com/de-CH/Ext_001/job/Application-Support-Specialist_R09504') && !A.isPostingUrl('https://salesforce.wd12.myworkdayjobs.com/External_Career_Site'));
t('its list is asked at /wday/cxs', A.apiUrlFor('workday', tok.token) === 'https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs');
const now = Date.parse('2026-10-19T12:00:00Z');
t('"Posted 3 Days Ago" is a date', A.workdayPosted('Posted 3 Days Ago', now) === '2026-10-16T12:00:00.000Z' && A.workdayPosted('Posted Today', now) === '2026-10-19T12:00:00.000Z' && A.workdayPosted('Posted 30+ Days Ago', now) === '2026-09-18T12:00:00.000Z');

const LIST = { total: 3, jobPostings: [
  { title: 'Senior Risk Analyst', externalPath: '/job/Dublin/Senior-Risk-Analyst_JR1', locationsText: 'Dublin, Ireland', postedOn: 'Posted Today', bulletFields: ['JR1'] },
  { title: 'GRC Analyst', externalPath: '/job/London/GRC-Analyst_JR2', locationsText: '2 Locations', postedOn: 'Posted 2 Days Ago', bulletFields: ['JR2'] },
  { title: 'Chef', externalPath: '/job/Austin/Chef_JR3', locationsText: 'Austin, TX', postedOn: 'Posted Today' },
], facets: [{ facetParameter: 'locationMainGroup', values: [{ facetParameter: 'locationCountry', values: [
  { descriptor: 'United States of America', id: 'us', count: 900 }, { descriptor: 'Ireland', id: 'ie', count: 12 }, { descriptor: 'United Kingdom', id: 'gb', count: 30 }] }] }] };
const DETAIL = { jobPostingInfo: { title: 'GRC Analyst', location: 'London', additionalLocations: ['Dublin'], country: { descriptor: 'United Kingdom' }, startDate: '2026-10-17',
  jobDescription: '<p>Own ISO 27001 and SOC 2 controls. Must have the right to work in the UK.</p>', timeType: 'Full time' }, hiringOrganization: { name: 'NVIDIA' } };

const asked = [];
const fakeFetch = async (url, init) => {
  asked.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
  if (/\/jobs$/.test(url)) return { ok: true, status: 200, json: async () => LIST };
  if (/\/job\/London\/GRC-Analyst_JR2$/.test(url)) return { ok: true, status: 200, json: async () => DETAIL };
  return { ok: false, status: 404, json: async () => ({}) };
};
(async () => {
  const form = { keywords: 'Risk Analyst, GRC Analyst, Compliance Analyst', extraLocations: 'Dublin, London', scopes: ['any'], time: 'week' };
  const opts = F.workdayOpts(form);
  t('it searches by the words your titles share', JSON.stringify(opts.searchTerms) === '["risk","grc","compliance"]', opts.searchTerms);
  const got = await F.fetchCompanies([{ board: 'workday', token: tok.token, name: 'NVIDIA' }], Object.assign({ fetch: fakeFetch, now }, opts));
  const posts = asked.filter((a) => a.body);
  t('first once with no words and nothing narrowed', posts[0].body.searchText === '' && JSON.stringify(posts[0].body.appliedFacets) === '{}' && posts[0].body.limit === 20);
  t('then in your countries only', posts.slice(1).every((a) => JSON.stringify(a.body.appliedFacets) === '{"locationCountry":["ie","gb"]}'), posts.map((a) => a.body));
  t('...by each word', posts.slice(1).map((a) => a.body.searchText).join(',') === ',risk,grc,compliance');
  t('each posting once, with its link and employer', got.all.length === 3 && got.all[0].url === 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/Dublin/Senior-Risk-Analyst_JR1' && got.all[0].company === 'NVIDIA', got.all.map((j) => j.url));
  t('"2 Locations" is placed in the countries asked for', JSON.stringify(got.all[1].locations) === '["Ireland","United Kingdom"]');
  let m = F.filterForForm(got.all, form, new Date(now));
  t('your titles and places pick the matches', m.map((j) => j.title).sort().join('|') === 'GRC Analyst|Senior Risk Analyst', m.map((j) => j.title));
  m = await F.fillWorkday(m, { fetch: fakeFetch });
  const grc = m.find((j) => j.title === 'GRC Analyst');
  t('a match gets its description', grc.described && /ISO 27001/.test(grc.text) && grc.location === 'London' && grc.postedAt.startsWith('2026-10-17'), grc);

  asked.length = 0;
  const none = await F.fetchCompanies([{ board: 'workday', token: tok.token }], { fetch: async (u, i) => { asked.push(u); return { ok: true, status: 200, json: async () => ({ jobPostings: [], facets: [{ facetParameter: 'locationCountry', values: [{ descriptor: 'India', id: 'in' }] }] }) }; }, searchTerms: ['risk'], places: ['Dublin'] });
  t('an employer with nothing in your countries is asked once', asked.length === 1 && none.all.length === 0);
  const gone = await F.fetchCompanies([{ board: 'workday', token: tok.token }], { fetch: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
  t('a careers site that is not there is counted missing', gone.missing.length === 1);

  t('Daily Job Search searches Workday too', D.PLATFORMS.workday && D.PLATFORMS.workday.sites[0] === 'myworkdayjobs.com' && D.DEFAULTS.platforms.includes('workday'));
  const L = fs.readFileSync(path.join(__dirname, '..', 'my-search-list.js'), 'utf8');
  t('...added once to your saved search', /workdaySetV1/.test(L) && /pl\.push\('workday'\)/.test(L));
  const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  t('Autopilot, the page and the morning fetch read Workday descriptions', ['autopilot.js', 'daily-job-search.js', 'daily-job-auto.js'].every((f) => /fillWorkday\(/.test(src(f)) && /workdayOpts/.test(src(f))));
  t('the employers you listed are looked up, Workday included', ['NVIDIA', 'Mastercard', 'Salesforce', 'Citco', 'Jane Street', 'Avanade'].every((n) => N.LIST.some((e) => e.name === n))
    && N.matches(N.LIST.find((e) => e.name === 'Warner Bros. Discovery'), 'warnerbros.wd5.myworkdayjobs.com/warnerbros/global')
    && !N.matches(N.LIST.find((e) => e.name === 'Mastercard'), 'visa.wd5.myworkdayjobs.com/visa/Jobs'));
  t('...first, before the earlier list', N.LIST[0].name === 'Microsoft');
  t('a Greenhouse board with the employer\'s name is asked before a search', /greenhouseBoard\(e\)/.test(src('autopilot.js')));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
