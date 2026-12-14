// ELASTIC, 14 DEC 2026. The follow-up for "Software Engineer II - Platform
// Observability & Analytics" (Greenhouse 8477762) went to a Senior
// Technical Recruiter who answered: "I'm actually not the recruiter
// assigned to this role". The recipient was a ranking of every recruiter
// at the employer, sent as if it were the job's owner.
// Now: the job site's own fields and LinkedIn's public job page are asked
// who owns the job first; the job's team steers the ranking; and a ranked
// pick is asked to pass the note on instead of being told it is theirs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const mem = {};
global.window = global;
const pick = (ks) => (ks == null ? Object.assign({}, mem) : typeof ks === 'object' && !Array.isArray(ks) ? Object.fromEntries(Object.keys(ks).map((k) => [k, k in mem ? mem[k] : ks[k]])) : Object.fromEntries([].concat(ks).map((k) => [k, mem[k]])));
global.chrome = { runtime: {}, storage: { local: {
  get: (ks, cb) => { const r = pick(ks); if (cb) cb(r); return Promise.resolve(r); },
  set: (o, cb) => { Object.assign(mem, o); if (cb) cb(); return Promise.resolve(); },
  remove: (k, cb) => { [].concat(k).forEach((x) => delete mem[x]); if (cb) cb(); return Promise.resolve(); } } } };
const Fl = require('../flow-linkedin.js');
const L = require('../leadocean.js');
require('../recruiter-owner.js');
const O = global.RecruiterOwner;
const FE = require('../followup-email.js');
const I = O._internal;
const KEY = 'lo_live_' + 'x'.repeat(32);

// Elastic's real Greenhouse answer for 8477762 (boards-api, 14 Dec 2026), trimmed.
const ELASTIC_GH = {
  id: 8477762, title: 'Software Engineer II - Platform Observability & Analytics', requisition_id: 'R12776',
  metadata: [
    { id: 32131013, name: 'Requisition open date', value: '2026-11-23', value_type: 'date' },
    { id: 33574685, name: 'Types of Hiring', value: null, value_type: 'single_select' },
    { id: 30595384, name: 'Seniority', value: 'Mid-Senior Level', value_type: 'single_select' },
  ],
  departments: [{ id: 53788, name: 'Platform - SRE' }],
};
const JOB = { title: 'Software Engineer II - Platform Observability & Analytics', company: 'Elastic', location: 'Ireland',
  url: 'https://jobs.elastic.co/jobs/engineering/ireland/software-engineer-ii?gh_jid=8477762' };

test('Elastic publishes no owner: nobody is named, and the team is Platform / SRE', () => {
  const r = I.fromGreenhouse(ELASTIC_GH);
  assert.equal(r.person, null);
  assert.deepEqual(r.team, ['Platform', 'SRE']);
});

test('a Greenhouse field that names the recruiter or the hiring manager is the owner', () => {
  const rec = I.fromGreenhouse({ metadata: [{ name: 'Recruiter', value: 'Aoife Byrne' }], departments: [] });
  assert.equal(rec.person.name, 'Aoife Byrne');
  assert.equal(rec.person.role, 'recruiter');
  assert.match(rec.person.why, /Recruiter on Greenhouse/);
  const hm = I.fromGreenhouse({ metadata: [{ name: 'Hiring Manager', value: { name: 'Tomás Ó Briain' } }] });
  assert.equal(hm.person.name, 'Tomás Ó Briain');
  assert.equal(hm.person.role, 'hiring-manager');
  for (const v of ['TBD', 'Talent Team', 'jane@x.com', 'Engineering', '', null, 'R12776'])
    assert.equal(I.fromGreenhouse({ metadata: [{ name: 'Recruiter', value: v }] }).person, null, String(v));
  // A field that is not about people never names one.
  assert.equal(I.fromGreenhouse({ metadata: [{ name: 'Cost Centre Owner', value: 'Mary Smith' }] }).person, null);
});

test('SmartRecruiters: the posting creator is the owner; Primark (blank creator) names nobody', () => {
  const sr = I.fromSmartRecruiters({ creator: { name: 'Ciara Walsh' }, department: { label: 'Data Platform' } });
  assert.equal(sr.person.name, 'Ciara Walsh');
  assert.deepEqual(sr.team, ['Data Platform']);
  const primark = I.fromSmartRecruiters({ creator: { name: '', avatarUrl: '' },
    customField: [{ fieldLabel: 'Primark Function', valueLabel: 'Technology' }, { fieldLabel: 'Country/Region', valueLabel: 'Ireland' }] });
  assert.equal(primark.person, null);
  assert.deepEqual(primark.team, [], 'a generic "Technology" says nothing about the desk');
});

test('a careers site with ?gh_jid= asks Greenhouse, and a guessed board must hold the same job', async () => {
  const reqs = I.atsRequests(JOB);
  assert.equal(reqs[0].url, 'https://boards-api.greenhouse.io/v1/boards/elastic/jobs/8477762');
  const seen = [];
  const fetchImpl = async (url) => { seen.push(url); return { ok: true, status: 200, json: async () => (/\/elastic\//.test(url) ? ELASTIC_GH : { id: 1 }) }; };
  const r = await O.fromAts(JOB, fetchImpl);
  assert.deepEqual(r.team, ['Platform', 'SRE']);
  const wrong = await O.fromAts(JOB, async () => ({ ok: true, status: 200, json: async () => ({ id: 999, metadata: [{ name: 'Recruiter', value: 'Wrong Person' }] }) }));
  assert.equal(wrong.person, null, 'another job on a guessed board never names the owner');
  assert.equal(I.atsRequests({ url: 'https://job-boards.greenhouse.io/abbyy/jobs/5055289101' })[0].url, 'https://boards-api.greenhouse.io/v1/boards/abbyy/jobs/5055289101');
  assert.match(I.atsRequests({ url: 'https://jobs.lever.co/acme/0b1a2c3d-1111-2222-3333-444455556666' })[0].url, /api\.lever\.co\/v0\/postings\/acme\//);
});

// LinkedIn's guest pages, in the shape they are served.
const card = (id, title, company) => '<li><div class="base-card" data-entity-urn="urn:li:jobPosting:' + id + '"><a href="https://ie.linkedin.com/jobs/view/x-' + id + '?position=1"></a>'
  + '<h3 class="base-search-card__title">\n  ' + title + '\n</h3><h4 class="base-search-card__subtitle"><a>' + company + '</a></h4></div></li>';
const SEARCH = '<ul>' + card('4500000001', 'Software Engineer II Platform Observability and Analytics', 'Twilio')
  + card('4501574935', 'Software Engineer II Platform Observability and Analytics', 'Elastic')
  + card('4500000002', 'Principal Software Engineer - Performance Tuning', 'Elastic') + '</ul>';
const POSTER = '<section class="core-section-container"><div class="message-the-recruiter"><h2>Meet the hiring team</h2>'
  + '<div class="base-card"><a class="base-card__full-link" href="https://ie.linkedin.com/in/sinead-kelly-12ab?trk=public_jobs_job-poster"></a>'
  + '<h3 class="base-main-card__title">Sinéad Kelly</h3><h4 class="base-main-card__subtitle">Technical Recruiter, Platform &amp; SRE at Elastic</h4></div></div></section>';

test("LinkedIn's public job page: the same employer's same job, and its poster", async () => {
  const cards = I.parseSearchCards(SEARCH);
  assert.equal(cards.length, 3);
  assert.equal(cards[1].company, 'Elastic');
  const p = I.parsePoster(POSTER);
  assert.equal(p.name, 'Sinéad Kelly');
  assert.equal(p.public_identifier, 'sinead-kelly-12ab');
  assert.equal(I.parsePoster('<div>no poster here</div>'), null);
  I.liCache.clear(); I.LI.used = 0; I.LI.blocked = false;
  const seen = [];
  const fetchImpl = async (url) => { seen.push(url); return { ok: true, status: 200, text: async () => (/search/.test(url) ? SEARCH : POSTER) }; };
  const got = await O.fromLinkedIn(JOB, fetchImpl);
  assert.equal(got.name, 'Sinéad Kelly');
  assert.equal(got.role, 'recruiter');
  assert.equal(got.linkedinJobId, '4501574935', 'the Elastic card, not Twilio’s identical title');
  assert.ok(seen.every((u) => /^https:\/\/www\.linkedin\.com\/jobs-guest\//.test(u)), 'public pages only, never the signed-in account');
  assert.equal(seen.length, 2);
  await O.fromLinkedIn(JOB, fetchImpl);
  assert.equal(seen.length, 2, 'asked once per job');
});

test('LinkedIn: no matching job, or "slow down", names nobody and stops asking', async () => {
  I.liCache.clear(); I.LI.used = 0; I.LI.blocked = false;
  const none = await O.fromLinkedIn(Object.assign({}, JOB, { company: 'Grafana Labs' }), async () => ({ ok: true, status: 200, text: async () => SEARCH }));
  assert.equal(none, null);
  let n = 0;
  const slow = async () => { n++; return { ok: false, status: 429, text: async () => '' }; };
  assert.equal(await O.fromLinkedIn(Object.assign({}, JOB, { title: 'Data Engineer' }), slow), null);
  assert.equal(await O.fromLinkedIn(Object.assign({}, JOB, { title: 'SRE' }), slow), null);
  assert.equal(n, 1, 'one 429 ends LinkedIn lookups for the session');
  I.LI.blocked = false;
});

const rec = (o) => ({
  profile_data: { profile_url: 'https://www.linkedin.com/in/' + o.id, profile_full_name: o.name, profile_headline: o.headline || '',
    profile_address: { city: o.city || '', country_code: o.cc || 'IE' } },
  contact_data: { contact_current_experiences: [{ company_name: 'Elastic', company_domain: 'elastic.co', job_title: o.title, current: true }],
    has_email: true, email_status: 'verified', email_type: 'work' },
  meta: { source_ids: { person_id: o.pid } },
});
// Elastic's recruiters as LeadOcean holds them (14 Dec), plus one who names the team.
const TEAM = [
  rec({ id: 'alessandro-steidel', name: 'Alessandro Steidel', title: 'Senior Technical Recruiter', headline: 'Senior Technical Recruiter at Elastic | EMEA, US & Canada', cc: 'DE', city: 'Berlin', pid: '1' }),
  rec({ id: 'rachel-graham', name: 'Rachel Graham', title: 'Senior Technical Recruiter', headline: 'Senior Technical Recruiter at Elastic', cc: 'GB', city: 'London', pid: '2' }),
  rec({ id: 'tomas-janca', name: 'Tomas Janca', title: 'Technical Recruiter', headline: 'Technical Recruiter at Elastic | Hiring for Platform & SRE', cc: 'BE', pid: '3' }),
];

test('the job’s team outranks a recruiter who only covers the region', () => {
  const brief = L.briefOf(Object.assign({}, JOB, { team: ['Platform', 'SRE'] }));
  const ranked = L.rankRecruiters(TEAM.map(L.toRow), brief);
  assert.equal(ranked[0].row.name, 'Tomas Janca');
  assert.ok(ranked[0].why.some((w) => /Platform team/.test(w)), ranked[0].why.join('; '));
  // No team known: nothing changes for anyone.
  const plain = L.rankRecruiters(TEAM.map(L.toRow), L.briefOf(JOB));
  assert.ok(!plain.some((x) => x.why.some((w) => /team$/.test(w) && /hires for/.test(w))));
});

function net(handler) {
  return async (url) => { const u = new URL(url); const body = handler(u.pathname, u.searchParams); return { ok: true, status: 200, json: async () => body }; };
}
const reset = async () => { for (const k of Object.keys(mem)) delete mem[k]; L._found && L._found.clear(); Fl._found && Fl._found.clear(); await L.saveConfig({ apiKey: KEY }); };

test('a named owner is confirmed; a ranked pick is a best match', async () => {
  await reset();
  const fetchImpl = net((p, q) => {
    if (p === '/v1/people/search') {
      if (q.get('count')) return { data: [], meta: { total: TEAM.length } };
      if (q.get('q') === 'Rachel Graham') return { data: [TEAM[1]] };
      return { data: TEAM };
    }
    if (p === '/v2/people/email/work') return { data: { email: 'person@elastic.co', status: 'verified' } };
    return {};
  });
  const named = await L.findPerson({ job: JOB, contact: { contactName: 'Rachel Graham', ownerWhy: 'the job’s Recruiter on Greenhouse' }, domain: 'elastic.co', fetchImpl });
  assert.equal(named.person.name, 'Rachel Graham');
  assert.equal(named.confirmed, true);
  assert.deepEqual(named.why, ['the job’s Recruiter on Greenhouse']);
  await reset();
  const ranked = await L.findEmail({ job: Object.assign({}, JOB, { title: JOB.title + ' ' }), contact: {}, domain: 'elastic.co', fetchImpl });
  assert.equal(ranked.confirmed, false);
  assert.ok(ranked.email);
});

const CTX = { email: 'alessandro.steidel@elastic.co', contactName: 'Alessandro Steidel', contactEmail: 'alessandro.steidel@elastic.co',
  title: 'Software Engineer II - Platform Observability & Analytics', company: 'Elastic', jobId: '8477762', myName: 'Maxmilliam Okafor',
  myEmail: 'maxokafordev@gmail.com', contactRole: 'recruiter', referenceBlock: 'Job ID: 8477762' };

test('a best match is asked to pass the note on, just above the sign-off', async () => {
  for (const k of Object.keys(mem)) delete mem[k];
  const m = await FE.compose(Object.assign({ contactConfirmed: false }, CTX));
  const line = 'If another recruiter looks after this role, I would be grateful if you could pass this on to them.';
  assert.ok(m.body.includes(line), m.body);
  assert.ok(m.body.indexOf(line) < m.body.indexOf('Kind regards,'), 'before the sign-off');
  assert.equal(m.body.split(line).length, 2, 'once');
  assert.deepEqual(FE.findUnfilledTokens(m.body), []);
  const owner = await FE.compose(Object.assign({ contactConfirmed: true }, CTX));
  assert.ok(!/pass this on/.test(owner.body), 'never to the owner the job names');
  const published = await FE.compose(Object.assign({}, CTX));
  assert.ok(!/pass this on/.test(published.body), 'never to the posting’s own address');
  const named = await FE.compose(Object.assign({ contactConfirmed: false, contactOwnerName: 'Rachel Graham' }, CTX));
  assert.ok(named.body.includes('I understand Rachel Graham may be looking after this role'), named.body);
  const hm = FE.buildTokens(Object.assign({ contactConfirmed: false }, CTX, { contactRole: 'hiring-manager' }));
  assert.match(hm.routing_line, /If someone else is hiring for this role/);
});

test('"I am not the recruiter assigned to this role" is read as not the owner', () => {
  const alessandro = "Hi Maxmilliam, Thank you for your interest in Elastic and for reaching out. I'm actually not the recruiter assigned to this role, but you should hear back from the hiring team soon with an update on your application. Good luck with the process! Best,";
  assert.deepEqual(O.ownerReply(alessandro), { notOwner: true, redirect: '' });
  const r = O.ownerReply('This role is handled by my colleague Sarah Kelly, I have forwarded your note.');
  assert.equal(r.notOwner, true);
  assert.equal(r.redirect, 'Sarah Kelly');
  assert.equal(O.ownerReply('Thanks, I will review your application and come back to you this week.').notOwner, false);
});
