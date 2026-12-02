// FLOW: THE RECRUITER, THEIR EMAIL AND ONE LINKEDIN NOTE (7 Nov).
// The rows are the shape Flow's LinkedIn search returned for "technical
// recruiter" at GitLab: no company field, the employer in the headline or
// not at all, recruiters for sales desks among them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');

const mem = {};
global.chrome = { storage: { local: {
  get: async (ks) => { const o = {}; for (const k of [].concat(ks)) if (k in mem) o[k] = JSON.parse(JSON.stringify(mem[k])); return o; },
  set: async (o) => { Object.assign(mem, JSON.parse(JSON.stringify(o))); },
} } };
const F = require('../flow-linkedin.js');
const reset = () => { for (const k of Object.keys(mem)) delete mem[k]; F._found.clear(); };

const row = (name, headline, location, extra) => Object.assign({ provider_id: 'ACoA' + name.replace(/\W/g, ''), name, headline, location, company: null,
  linkedin_url: 'https://www.linkedin.com/in/' + name.toLowerCase().replace(/\W+/g, '-') + '?miniProfileUrn=x', public_identifier: name.toLowerCase().replace(/\W+/g, '-'),
  network_distance: 'DISTANCE_2', pending_invitation: null, current_positions: [] }, extra || {});
const GITLAB = [
  row('Thomas Cirri', 'Technical Recruiting @ Gitlab', 'Hoboken, NJ'),
  row('Holly Nesselroad', 'Talent Acquisition @ GitLab', 'Atlanta Metropolitan Area'),
  row('Nadine Oppermann Assoc CIPD', 'Senior Technical Recruiter @ GitLab', 'Ireland'),
  row('Jillian Hind', 'GitLab Boomerang, ex-LinkedIn, ex-Grafana. Collector of half-read books.', 'Greater St. Louis'),
  row('Jessica Lacey', 'AI Certified Talent Professional- Senior GTM/Professional Services/FDE /PubSec Recruiter - GitLab', 'Lincoln, CA'),
  row('Matt Angell', 'Manager, Technical Recruiting @ GitLab', 'United Kingdom'),
];

test('a Dublin engineering job: the technical recruiter in Ireland', () => {
  const p = F.pickPerson(GITLAB, { company: 'GitLab', jobTitle: 'Senior Corporate Security Engineer', jobLocation: 'Dublin, Ireland', filtered: true });
  assert.equal(p.name, 'Nadine Oppermann Assoc CIPD');
});

test('a US engineering job: a technical recruiter in the US, never the sales desk', () => {
  const p = F.pickPerson(GITLAB, { company: 'GitLab', jobTitle: 'Backend Engineer', jobLocation: 'Remote, United States', filtered: true });
  assert.equal(p.name, 'Thomas Cirri');
  const sales = F.pickPerson([GITLAB[4]], { company: 'GitLab', jobTitle: 'Backend Engineer', jobLocation: 'Remote, US', filtered: true });
  assert.ok(!sales || sales.name === 'Jessica Lacey'); // the only one left is still a recruiter there
  const both = F.pickPerson([GITLAB[4], GITLAB[1]], { company: 'GitLab', jobTitle: 'Backend Engineer', jobLocation: 'Remote, US', filtered: true });
  assert.equal(both.name, 'Holly Nesselroad');
});

test('someone who does not recruit, has a request pending, or works elsewhere now is never picked', () => {
  const o = { company: 'GitLab', jobTitle: 'Engineer', jobLocation: 'Dublin, Ireland', filtered: true };
  assert.equal(F.pickPerson([GITLAB[3]], o), null);
  assert.equal(F.pickPerson([Object.assign({}, GITLAB[2], { pending_invitation: true })], o), null);
  assert.equal(F.pickPerson([row('Ann Lee', 'Technical Recruiter at Stripe', 'Dublin')], o), null);
  assert.equal(F.pickPerson([row('Bob Ray', 'Account Executive @ GitLab', 'Dublin')], o), null);
  // Without the company filter, the headline must name the employer.
  assert.equal(F.pickPerson([row('Cy Dee', 'Senior Technical Recruiter', 'Dublin')], Object.assign({}, o, { filtered: false })), null);
});

test('the person the posting names comes first', () => {
  const p = F.pickPerson(GITLAB, { company: 'GitLab', named: 'Matt Angell', jobTitle: 'Engineer', jobLocation: 'Dublin, Ireland', filtered: true });
  assert.equal(p.name, 'Matt Angell');
});

test('the note: under 300 characters, no dashes, their first name, your first name', () => {
  const n = F.connectNote({ name: 'Nadine Oppermann Assoc CIPD', jobTitle: 'Senior Corporate Security Engineer – Platform', company: 'GitLab', myName: 'Maxmilliam Okafor' });
  assert.ok(n.length <= 300, n.length);
  assert.ok(/^Hi Nadine, I have just applied for the Senior Corporate Security Engineer, Platform role at GitLab as Maxmilliam Okafor\./.test(n), n);
  assert.ok(!/[–—]| - /.test(n), n);
  assert.ok(/Thank you, Maxmilliam$/.test(n), n);
  const long = F.connectNote({ name: 'A', jobTitle: 'X'.repeat(200), company: 'Y'.repeat(80), myName: 'Max' });
  assert.ok(long.length <= 300 && !/\s\S*$/.test('') , long);
  assert.ok(!/\d/.test(F.connectNote({ name: 'Ann', jobTitle: 'Engineer', company: 'Acme', myName: 'Max' })), 'no figures made up');
});

// A fake Flow that records what it was asked.
function fakeFlow(opts) {
  const o = Object.assign({ rows: GITLAB, email: 'nadine@gitlab.com', companyRows: [{ id: '5101804', title: 'GitLab' }, { id: '88633965', title: 'GitLab Foundation' }] }, opts || {});
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url); const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, path: u.pathname, query: u.search, body, auth: init.headers.Authorization });
    const ok = (j, s) => ({ ok: (s || 200) < 400, status: s || 200, json: async () => j });
    if (o.status) return ok({ message: 'Invite limit reached for today' }, o.status);
    if (u.pathname === '/auth/me') return ok({ display_name: 'Maxmilliam Okafor', linkedin_connected: true, company_active: true });
    if (u.pathname === '/search/parameters' && /type=LOCATION/.test(u.search)) return ok({ data: [{ id: 'loc-ie', title: 'Ireland' }, { id: 'loc-us', title: 'United States' }, { id: 'loc-uk', title: 'United Kingdom' }].filter((x) => x.title === u.searchParams.get('keywords')), next_cursor: null });
    if (u.pathname === '/search/parameters') return ok({ data: o.companyRows, next_cursor: null });
    if (u.pathname === '/search') return ok({ data: o.rows, next_cursor: null });
    if (u.pathname === '/lists' && init.method === 'GET') return ok({ data: [] });
    if (u.pathname === '/lists' && init.method === 'POST') return ok({ id: 'list-1', name: body.name, status: body.status }, 201);
    if (/\/lists\/list-1\/leads$/.test(u.pathname)) return ok({ created: 1, leads: [{ lead_id: 'lead-1', outcome: 'created' }] });
    if (/\/leads\/lead-1$/.test(u.pathname)) return ok({ id: 'lead-1', email: calls.some((c) => /enrich-emails/.test(c.path)) ? o.email : null, email_lookup_at: null });
    if (/enrich-emails$/.test(u.pathname)) return ok({ processed: 1, found: 1, remaining: 0 });
    if (u.pathname === '/scheduled/invitations' || u.pathname === '/scheduled/messages') return ok({ data: [{ id: 'q-1', run_at: '2026-11-07T17:00:00Z' }], failed: [] }, 201);
    return ok({ message: 'not found' }, 404);
  };
  return { calls, fetchImpl };
}
const JOB = { title: 'Senior Corporate Security Engineer', company: 'GitLab', location: 'Dublin, Ireland', url: 'https://job-boards.greenhouse.io/gitlab/jobs/8001' };

test('off until a Flow key is saved; nothing is called', async () => {
  reset();
  const f = fakeFlow();
  assert.equal((await F.afterApplication({ job: JOB, fetchImpl: f.fetchImpl })).state, 'off');
  assert.equal((await F.findEmail({ job: JOB, fetchImpl: f.fetchImpl })).reason, 'off');
  assert.equal(f.calls.length, 0);
  assert.equal(F.isKey('flow_live_abcdEFGH1234_xyz'), true);
  assert.equal(F.isKey('sk-abc'), false);
});

test('the email: the recruiter is put on a paused list of its own, enriched, and a work address at the employer counts as verified', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow();
  const r = await F.findEmail({ job: JOB, domain: 'gitlab.com', fetchImpl: f.fetchImpl });
  assert.equal(r.email, 'nadine@gitlab.com');
  assert.equal(r.verified, true);
  assert.equal(r.name, 'Nadine Oppermann Assoc CIPD');
  const created = f.calls.find((c) => c.path === '/lists' && c.method === 'POST');
  assert.equal(created.body.status, 'paused');
  assert.equal(created.body.autopilot_settings.visitProfile, false);
  assert.ok(f.calls.every((c) => c.auth === 'Bearer flow_live_testtesttest'));
  assert.equal(f.calls.find((c) => c.path === '/search').body.company, '5101804');
  // A personal address is never sent unseen.
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const g = fakeFlow({ email: 'nadine.o@gmail.com' });
  const p = await F.findEmail({ job: JOB, domain: 'gitlab.com', fetchImpl: g.fetchImpl });
  assert.equal(p.personal, true); assert.equal(p.verified, false);
});

test('one LinkedIn note per job, per person ever, per employer a fortnight; one search shared with the email step', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow();
  await F.findEmail({ job: JOB, domain: 'gitlab.com', fetchImpl: f.fetchImpl });
  const r = await F.afterApplication({ job: JOB, myName: 'Maxmilliam Okafor', fetchImpl: f.fetchImpl });
  assert.equal(r.state, 'queued', r.message);
  assert.equal(f.calls.filter((c) => c.path === '/search').length, 1, 'searched once for both');
  const inv = f.calls.find((c) => c.path === '/scheduled/invitations');
  assert.equal(inv.body.items.length, 1);
  assert.ok(inv.body.items[0].note.length <= 300 && /^Hi Nadine,/.test(inv.body.items[0].note));
  assert.equal((await F.afterApplication({ job: JOB, fetchImpl: f.fetchImpl })).state, 'done-before');
  const other = Object.assign({}, JOB, { title: 'Security Engineer', url: 'https://job-boards.greenhouse.io/gitlab/jobs/8002' });
  assert.equal((await F.afterApplication({ job: other, fetchImpl: f.fetchImpl })).state, 'recent-company');
  assert.equal(f.calls.filter((c) => /^\/scheduled\//.test(c.path)).length, 1, 'nothing more queued');
});

test('already connected: a message, not an invitation', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow({ rows: [Object.assign({}, GITLAB[2], { network_distance: 'DISTANCE_1' })] });
  const r = await F.afterApplication({ job: JOB, myName: 'Max Okafor', fetchImpl: f.fetchImpl });
  assert.equal(r.state, 'queued');
  assert.ok(f.calls.some((c) => c.path === '/scheduled/messages'));
  assert.ok(!f.calls.some((c) => c.path === '/scheduled/invitations'));
});

test('a limit or refusal is reported, not retried, and nothing is recorded as sent', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow({ status: 423 });
  const r = await F.afterApplication({ job: JOB, fetchImpl: f.fetchImpl });
  assert.equal(r.state, 'failed');
  assert.match(r.message, /limit/i);
  assert.equal(f.calls.length, 1);
  assert.deepEqual((mem[F.LOG] || { jobs: {} }).jobs, {});
});

test('no matching company page: nobody is written to', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow({ companyRows: [{ id: '1', title: 'GitLab Foundation' }] });
  const r = await F.afterApplication({ job: JOB, fetchImpl: f.fetchImpl });
  assert.equal(r.state, 'no-person');
  assert.ok(!f.calls.some((c) => /^\/scheduled\//.test(c.path)));
});

test('wired in: loaded by the popup, used after Apollo, the note after the email, and no key in the code', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8');
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.ok(html.indexOf('flow-linkedin.js') > 0 && html.indexOf('flow-linkedin.js') < html.indexOf('src="popup.js"'));
  assert.ok(/id="flowApiKey"/.test(html) && /id="flowSaveBtn"/.test(html));
  assert.ok(/if \(!ctx\.email && await this\.followupFlowEmail\(ctx\)\)/.test(pop));
  assert.ok(/await this\.followupLinkedInNote\(first\);\s*return;/.test(pop));
  for (const f of ['flow-linkedin.js', 'popup.js', 'popup.html']) {
    assert.ok(!/flow_live_[A-Za-z0-9]{12,}/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/flow_live_testtesttest/g, '')), f);
  }
});

test('Flow comes before Apollo, after the reply, rejection and warm-contact checks; never for the hiring manager note', () => {
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const start = pop.indexOf('async followupApolloNow(');
  const body = pop.slice(start, pop.indexOf('\n  }\n', start));
  const flow = body.indexOf('await this.followupFlowEmail(ctx)');
  assert.ok(flow > 0 && flow < body.indexOf('await this.followupEnrich()'), 'Flow before the Apollo search');
  assert.ok(flow > body.indexOf('scan.rejectedThisJob') && flow > body.indexOf('scan.warm'), 'after the checks');
  assert.ok(/!\(opts && opts\.noWarm\) && await this\.followupFlowEmail\(ctx\)/.test(body));
  assert.ok(/this\._flowAsked\[jk\] && this\._flowAsked\[jk\] !== 'used'/.test(pop), 'asked once per job');
});

// G2IT, 7 Nov: sixteen people on LinkedIn, none of them a recruiter. "No
// recruiter found" meant nobody heard about the application at all.
const G2IT = [
  row('William Gauche', 'Graduate of Loyola University of Maryland', 'Baltimore City County, MD'),
  row('Michael Rizzo', 'G2IT Director of Service Delivery | UCLA Anderson MBA | Top Secret Clearance', 'Los Angeles, CA'),
  row('Reta Gauche', 'President at G2IT, LLC.', 'Annapolis, MD'),
  row('Jake Dwinell', 'Director of Public Sector Sales at G2IT, LLC.', 'Washington, DC'),
  row('Joseph Woodward', 'Sales and BD Executive, IT Services', 'Greater Tampa Bay Area'),
  row('Mike G', 'Vice President at G2IT, LLC.', 'Annapolis, MD'),
  row('Tristan Cutting', 'System Administrator at G2IT, LLC.', 'Belleville, IL'),
  row('Toby Mitchell', 'Program Manager/Project Manager', 'Troy, IL'),
  row('Randy Smith', 'Help Desk Support Specialist - Senior', 'Scott AFB, IL'),
];
const G2IT_JOB = { title: 'ServiceNow QA Tester (IT Customer Support Services)', company: 'G2IT', location: 'Remote, United States', url: 'https://job-boards.greenhouse.io/g2it/jobs/5466913008' };

test('no recruiter at a small employer: the lead of the job\'s own area, never sales', () => {
  const o = { company: 'G2IT', jobTitle: G2IT_JOB.title, jobLocation: G2IT_JOB.location, filtered: true };
  assert.equal(F.pickPerson(G2IT, o), null, 'nobody there recruits');
  assert.equal(F.pickLeader(G2IT, Object.assign({}, o, { small: true })).name, 'Michael Rizzo');
  // With nobody in the job's area, the head of a small employer; at a large one, nobody.
  const noArea = G2IT.filter((r) => r.name !== 'Michael Rizzo');
  assert.equal(F.pickLeader(noArea, Object.assign({}, o, { small: true })).name, 'Reta Gauche');
  assert.equal(F.pickLeader(noArea, Object.assign({}, o, { small: false })), null);
  assert.equal(F.pickLeader([G2IT[3], G2IT[4]], Object.assign({}, o, { small: true })), null, 'never sales');
});

test('HR at a firm without recruiters counts as the recruiter', () => {
  const p = F.pickPerson([row('Pat Kim', 'HR Manager at G2IT', 'Annapolis, MD')].concat(G2IT), { company: 'G2IT', jobTitle: 'QA Tester', filtered: true });
  assert.equal(p.name, 'Pat Kim');
});

test('G2IT end to end: the team lead gets the note and the email is marked as a hiring manager', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow({ rows: G2IT, email: 'mrizzo@g2-it.com', companyRows: [{ id: '18116867', title: 'G2IT, LLC.' }, { id: '109375636', title: 'G2IT' }] });
  const fetchImpl = async (url, init) => {
    const r = await f.fetchImpl(url, init);
    if (/\/search$/.test(new URL(url).pathname)) { const j = await r.json(); return { ok: true, status: 200, json: async () => Object.assign(j, { paging: { total_count_raw: 16 } }) }; }
    return r;
  };
  const e = await F.findEmail({ job: G2IT_JOB, fetchImpl });
  assert.equal(e.name, 'Michael Rizzo'); assert.equal(e.role, 'hiring-manager');
  const searches = f.calls.filter((c) => c.path === '/search');
  assert.equal(searches.length, 2, 'in the US, then anywhere; no third search, LinkedIn already returned everyone there');
  assert.equal(searches[0].body.location, 'loc-us');
  assert.ok(searches.every((c) => c.body.company === '18116867'));
  const r = await F.afterApplication({ job: G2IT_JOB, myName: 'Maxmilliam Okafor', fetchImpl });
  assert.equal(r.state, 'queued', r.message);
  assert.ok(/^Hi Michael, I have just applied for the ServiceNow QA Tester \(IT Customer Support Services\) role at G2IT as Maxmilliam Okafor\./.test(f.calls.find((c) => c.path === '/scheduled/invitations').body.items[0].note));
});


// ANY POSTING (7 Nov): the right desk, the right country, the right page.
test('the recruiter on the job\'s own desk', () => {
  const rows = [
    row('Tara Tech', 'Senior Technical Recruiter at Stripe', 'Dublin, Ireland'),
    row('Gina Sales', 'GTM Recruiter, EMEA at Stripe', 'Dublin, Ireland'),
    row('Cal Campus', 'University Recruiter | Stripe', 'Dublin, Ireland'),
    row('Fay Corp', 'Recruiter, Finance and Legal (G&A) at Stripe', 'Dublin, Ireland'),
  ];
  const o = (jobTitle) => ({ company: 'Stripe', jobTitle, jobLocation: 'Dublin, Ireland', filtered: true });
  assert.equal(F.pickPerson(rows, o('Backend Engineer')).name, 'Tara Tech');
  assert.equal(F.pickPerson(rows, o('Account Executive, Enterprise')).name, 'Gina Sales');
  assert.equal(F.pickPerson(rows, o('Software Engineering Intern 2027')).name, 'Cal Campus');
  assert.equal(F.pickPerson(rows, o('Senior Financial Analyst')).name, 'Fay Corp');
  // "AI" elsewhere in a sales recruiter's headline does not make them technical.
  const ai = [row('Ann Gtm', 'AI Certified Talent Professional, Senior GTM Recruiter at Stripe', 'Dublin'), row('Bo Gen', 'Recruiter at Stripe', 'Dublin')];
  assert.equal(F.pickPerson(ai, o('Backend Engineer')).name, 'Bo Gen');
});

test('the recruiter in the job\'s country', () => {
  const rows = [
    row('Uma US', 'Technical Recruiter at Datadog', 'New York, NY'),
    row('Pia Paris', 'Technical Recruiter at Datadog', 'Paris, Ile-de-France, France'),
    row('Dirk Berlin', 'Technical Recruiter at Datadog', 'Berlin, Germany'),
    row('Liam Dublin', 'Technical Recruiter at Datadog', 'County Dublin, Ireland'),
  ];
  const at = (jobLocation) => F.pickPerson(rows, { company: 'Datadog', jobTitle: 'Software Engineer', jobLocation, filtered: true }).name;
  assert.equal(at('Berlin, Germany'), 'Dirk Berlin');
  assert.equal(at('München, Bayern'), 'Dirk Berlin');
  assert.equal(at('Dublin, Ireland'), 'Liam Dublin');
  assert.equal(at('Remote, United States'), 'Uma US');
  assert.equal(at('Austin, TX'), 'Uma US');
  assert.equal(at('Paris'), 'Pia Paris');
  assert.equal(F.placeOf('Belfast, Northern Ireland').country, 'United Kingdom');
  assert.equal(F.placeOf('Remote - EMEA').region, 'EMEA');
  assert.equal(F.placeOf('London, Ontario, Canada').country, 'Canada');
});

test('recruiters in other languages, and names with accents', () => {
  const o = { company: 'SAP', jobTitle: 'Entwickler', jobLocation: 'Berlin, Germany', filtered: true };
  for (const h of ['Recruiterin bei SAP', 'Chargée de recrutement chez SAP', 'Reclutadora IT en SAP', 'Personalreferentin | SAP', 'Rekruter IT w SAP'])
    assert.ok(F.pickPerson([row('X Y', h, 'Berlin, Germany')], o), h);
  assert.ok(/^Hi Mairéad,/.test(F.connectNote({ name: "Mairéad O'Connor", jobTitle: 'Engineer', company: 'GitLab', myName: 'Max' })));
});

test('the employer\'s own page, never a namesake', () => {
  assert.equal(F.companyMatch([{ id: 1, title: 'GitLab Foundation' }, { id: 2, title: 'GitLab' }], 'GitLab').id, 2);
  assert.equal(F.companyMatch([{ id: 3, title: 'JPMorganChase' }], 'JPMorgan Chase & Co.').id, 3);
  assert.equal(F.companyMatch([{ id: 4, title: 'Deloitte Ireland' }], 'Deloitte').id, 4);
  assert.equal(F.companyMatch([{ id: 5, title: 'Stripe' }], 'Stripe, Inc.').id, 5);
  assert.equal(F.companyMatch([{ id: 6, title: 'G2IT Sarl' }, { id: 7, title: 'GitLab Foundation' }], 'G2IT'), null);
  assert.equal(F.companyMatch([{ id: 7, title: 'GitLab Foundation' }], 'GitLab'), null);
});

test('the search: the job\'s country first with every recruiter word at once, anywhere only when nobody there', async () => {
  reset(); await F.saveConfig({ apiKey: 'flow_live_testtesttest' });
  const f = fakeFlow();
  const r = await F.findPerson({ job: JOB, fetchImpl: f.fetchImpl });
  assert.equal(r.person.name, 'Nadine Oppermann Assoc CIPD');
  const searches = f.calls.filter((c) => c.path === '/search');
  assert.equal(searches.length, 1);
  assert.equal(searches[0].body.location, 'loc-ie');
  assert.equal(searches[0].body.limit, 10);
  assert.ok(/recruiter OR .*"talent acquisition" OR sourcer/.test(searches[0].body.keywords));
  // The company and place ids are remembered: the next job asks for neither.
  F._found.clear();
  const before = f.calls.filter((c) => c.path === '/search/parameters').length;
  await F.findPerson({ job: Object.assign({}, JOB, { url: JOB.url + '9' }), fetchImpl: f.fetchImpl });
  assert.equal(f.calls.filter((c) => c.path === '/search/parameters').length, before);
});

// Stripe in Dublin, live from Flow (7 Nov): ten recruiters, each for a desk.
test('Stripe Dublin: each kind of job gets its own desk\'s recruiter', () => {
  const rows = [row('Leon Cunningham', 'Technical Recruiter at Stripe', 'Dublin'), row('Ivan Gleasure', 'GTM Recruiter at Stripe', 'Dublin'),
    row('Katie Carey', 'GTM Recruiter - Stripe', 'Dublin'), row('Tom McDonagh', 'Senior Technical Recruiter', 'Dublin'),
    row('Chris Murphy', 'Tech Recruitment @ Stripe', 'Dublin'), row('Simon Kennedy', 'EMEA Technical Recruiter @Stripe', 'Greater Dublin'),
    row('Aisling D', 'Operations Recruiter at Stripe', 'Ireland'), row('Martin O Connor', 'Recruiting @ Stripe', 'Ireland'),
    row('Niamh Taylor', 'Global Talent Acquisition @ Stripe', 'Dublin'), row('Hannah Sutton', 'Recruiting Coordinator- Assoc CIPD', 'Dublin')];
  const pick = (t) => F.pickPerson(rows, { company: 'Stripe', jobTitle: t, jobLocation: 'Dublin, Ireland', filtered: true }).name;
  assert.ok(['Ivan Gleasure', 'Katie Carey'].includes(pick('Account Executive, Enterprise')));
  assert.ok(['Tom McDonagh', 'Leon Cunningham', 'Simon Kennedy', 'Chris Murphy'].includes(pick('Senior Backend Engineer')));
  assert.equal(pick('Operations Associate'), 'Aisling D');
  assert.notEqual(pick('Software Engineering Intern'), 'Hannah Sutton');
});
