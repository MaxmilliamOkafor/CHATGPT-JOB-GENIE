// DAILY JOB SEARCH FINDS EVERY JOB THAT FITS, AND ONLY THOSE.
//
// Board replies in their own shapes (Greenhouse, Lever, Ashby) against
// your own titles and places. The old filters found 18 of these 33
// relevant postings in a week: "Third-Party Risk" against "Third Party
// Risk", "Analyst, Third-Party Risk" in another order, "Governance, Risk
// and Compliance" for GRC, "Head of Risk" for Risk Manager, a posting in
// "Ireland" or "Germany" with no city, "EMEA", and the second and third
// locations a posting lists were all missed. The irrelevant ones stay out:
// another kind of job with the right words, Cambridge MA, Toronto, Remote US.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const A = require(path.join(ROOT, 'job-board-api.js'));
const D = require(path.join(ROOT, 'daily-job-search-engine.js'));
const ML = require(path.join(ROOT, 'my-search-list.js'));
const now = new Date('2026-10-03T09:00:00Z');
const ago = (h) => new Date(now.getTime() - h * 3600000).toISOString();
// [title, location, relevant?, extra]
const GH = [
  ['Risk Analyst', 'London, UK', 1], ['Senior Risk & Compliance Analyst', 'Dublin', 1], ['Analyst, Third-Party Risk', 'London', 1],
  ['Third-Party Risk Manager', 'United Kingdom', 1], ['GRC Analyst', 'Remote - Europe', 1], ['Governance, Risk and Compliance Lead', 'Berlin, Germany', 1],
  ['Manager, Operational Risk', 'Ireland', 1], ['Compliance Officer (DORA)', 'Amsterdam', 1], ['Software Engineer', 'London', 0],
  ['Account Executive', 'Dublin', 0], ['Risk Analyst', 'New York, NY', 0], ['Information Security Risk Analyst', 'Zurich, Switzerland', 1],
  ['AI Governance Lead', 'Remote', 1], ['Vendor Risk Analyst', 'Cork, Ireland', 0], ['Cyber Risk Manager', 'Germany', 1],
  ['Business Continuity Manager', 'EMEA', 1], ['Head of Compliance', 'Paris, France', 1], ['Product Designer', 'Remote - EMEA', 0],
  ['Engineering Manager, Risk Platform', 'London', 0], ['Risk Manager', 'Cambridge, MA', 0], ['Sales Manager, Compliance Solutions', 'Dublin', 0],
  ['Senior Product Designer', 'London', 0], ['Head of Marketing', 'London', 0], ['Data Analyst', 'London', 0], ['Compliance Analyst', 'Toronto, Canada', 0],
  ['Risk Analyst', 'Remote - US', 0], ['GRC Analyst', 'Remote', 1], ['Security Compliance Engineer', 'London', 1], ['Risk Lead', 'Remote - UK', 1],
  ['Head of Third Party Risk', 'Dublin, Ireland', 1], ['Software Engineer, Compliance Tooling', 'Berlin', 0], ['Recruiter, Risk & Compliance', 'London', 0],
].map(([t, l, r], i) => ({ id: 1000 + i, title: t, location: { name: l }, absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/' + (1000 + i), first_published: ago(i % 3 === 0 ? 30 : 100), updated_at: ago(2), content: '&lt;p&gt;' + t + ' role&lt;/p&gt;', offices: i === 2 ? [{ name: 'London' }, { name: 'Dublin' }] : [], _r: r }));
const LV = [
  ['Risk Manager', 'Berlin', 1, ['Berlin', 'London']], ['Senior GRC Specialist', 'Barcelona', 1], ['Compliance Analyst', 'Remote', 1, null, 'remote'],
  ['Analyst - Model Risk', 'Warsaw', 1], ['Model Risk Validation Manager', 'Kraków, Poland', 1], ['Backend Engineer', 'Lisbon', 0],
  ['Regulatory Compliance Manager', 'Spain', 1], ['Operational Resilience Lead', 'London', 1, ['Edinburgh', 'London']],
  ['ICT Risk Officer', 'Luxembourg', 1], ['Sales Manager', 'Munich', 0],
].map(([t, l, r, all, wp], i) => ({ id: 'lv-' + i + '-abcdef', text: t, hostedUrl: 'https://jobs.lever.co/beta/lv' + i + 'abcdef', createdAt: Date.parse(ago(i % 2 ? 20 : 120)), categories: { location: l, team: 'Risk', allLocations: all || [l] }, workplaceType: wp || 'onsite', descriptionPlain: t, _r: r }));
const AS = [
  ['Risk & Compliance Manager', 'London', 1, ['Dublin']], ['Senior Analyst, Responsible AI', 'United Kingdom', 1], ['AI Policy Manager', 'Remote', 1, null, true],
  ['Security Compliance Engineer', 'Netherlands', 1], ['Product Manager', 'London', 1], ['Information Security Governance Manager', 'Vienna', 1],
  ['TPRM Analyst', 'Stockholm', 1], ['Head of Risk', 'Copenhagen', 1],
].map(([t, l, r, sec, rem], i) => ({ id: 'as-' + i, title: t, location: l, secondaryLocations: (sec || []).map((x) => ({ location: x })), isRemote: !!rem, workplaceType: rem ? 'Remote' : 'OnSite', jobUrl: 'https://jobs.ashbyhq.com/gamma/as' + i + '-0000', publishedAt: ago(i % 2 ? 10 : 90), descriptionPlain: t, _r: r }));
const truth = new Map([...GH.map((x) => [x.absolute_url, x._r]), ...LV.map((x) => [x.hostedUrl, x._r]), ...AS.map((x) => [x.jobUrl, x._r])]);
const all = [...A.parseJobs('greenhouse', { jobs: GH }, 'acme').jobs, ...A.parseJobs('lever', LV, 'beta').jobs, ...A.parseJobs('ashby', { jobs: AS }, 'gamma').jobs];
const relevant = [...truth.values()].filter(Boolean).length;
function run(time) {
  const form = Object.assign({}, D.DEFAULTS, { keywords: ML.TITLES, extraLocations: ML.PLACES, scopes: ['remote', 'any'], time });
  const gen = D.generate(form, now);
  return A.dedupe(A.matchJobs(A.recentOnly(all, time, now), { titles: gen.titles, locations: gen.locations, remote: 'both', exclude: [], require: [] }));
}
test('every relevant posting of the past week is found', () => {
  const got = run('week');
  const missed = all.filter((j) => truth.get(j.url) && !got.includes(j)).map((j) => j.title + ' @ ' + j.location);
  assert.deepEqual(missed, []);
  assert.equal(got.filter((j) => truth.get(j.url)).length, relevant);
});
test('...and nothing irrelevant gets in', () => {
  assert.deepEqual(run('week').filter((j) => !truth.get(j.url)).map((j) => j.title + ' @ ' + j.location), []);
});
test('the default window is the past week, and 24 hours can still be chosen', () => {
  assert.equal(D.DEFAULTS.time, 'week');
  assert.ok(run('24hours').length < run('week').length);
});
test('European Lever accounts are asked on the EU address', () => {
  const hit = A.tokenFromUrl('https://jobs.eu.lever.co/acme/0f1e2d3c-aaaa-bbbb-cccc-111122223333');
  assert.deepEqual(hit, { board: 'lever', token: 'acme', eu: true });
  assert.equal(A.apiUrlFor(hit.board, hit.token, hit.eu), 'https://api.eu.lever.co/v0/postings/acme?mode=json');
  assert.equal(A.apiUrlFor('lever', 'acme'), 'https://api.lever.co/v0/postings/acme?mode=json');
});
test('every employer in Bulk Apply and your history becomes one to ask', () => {
  global.JobBoardApi = A;
  const F = require(path.join(ROOT, 'daily-job-fetch.js'));
  const got = F.employersFrom({ jg_bulk_v2: { jobs: [{ url: 'https://job-boards.greenhouse.io/alarmcom/jobs/8822832002' }, { url: 'https://jobs.ashbyhq.com/vercel/abc-123456' }] },
    ats_job_history: [{ url: 'https://jobs.eu.lever.co/acme/0f1e2d3c-aaaa' }, { url: 'https://example.com/careers/1' }] });
  assert.deepEqual(got.map((c) => c.board + ':' + c.token + (c.eu ? ':eu' : '')), ['greenhouse:alarmcom', 'ashby:vercel', 'lever:acme:eu']);
});
