// LEADOCEAN: THE RIGHT PERSON, THEIR WORK EMAIL, AND THE SAME PERSON ON LINKEDIN.
// LeadOcean finds who to write to at the employer and their checked work
// email; the follow-up email goes to them, and Flow's LinkedIn note goes to
// that same person. Checked against LeadOcean's real response shape (a live
// search on 10 Nov), with the network replaced by a recorder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mem = {};
global.window = global;
global.chrome = { storage: { local: { get: async (ks) => Object.fromEntries(ks.map((k) => [k, mem[k]])), set: async (o) => { Object.assign(mem, o); } } } };
const F = require('../flow-linkedin.js');
const L = require('../leadocean.js');
const KEY = 'lo_live_' + 'x'.repeat(32);

const rec = (o) => ({
  profile_data: { profile_url: 'https://www.linkedin.com/in/' + o.id, profile_full_name: o.name, profile_headline: o.headline || '',
    profile_address: { city: o.city || 'Dublin', country_code: o.cc || 'IE' } },
  contact_data: { contact_current_experiences: [{ company_name: o.company || 'Stripe', company_domain: o.domain || 'stripe.com', job_title: o.title, current: true }],
    has_email: o.has_email !== false, email_status: o.status || 'verified', email_type: 'work' },
  meta: { source_ids: { person_id: o.pid } },
});
function net(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, q: u.searchParams, key: init.headers['x-api-key'] });
    const body = routes(u.pathname, u.searchParams, calls.length);
    const status = (body && body.__status) || 200;
    return { ok: status === 200, status, json: async () => body };
  };
  return { calls, fetchImpl };
}
const reset = async () => { for (const k of Object.keys(mem)) delete mem[k]; L._found.clear(); F._found.clear(); await L.saveConfig({ apiKey: KEY }); };
const JOB = { title: 'Senior Software Engineer', company: 'Stripe', location: 'Dublin, Ireland', url: 'https://stripe.com/jobs/listing/1' };

test('off until a key is saved, and only a LeadOcean key is one', async () => {
  for (const k of Object.keys(mem)) delete mem[k];
  assert.equal(await L.isOn(), false);
  assert.equal((await L.findEmail({ job: JOB })).reason, 'off');
  assert.ok(L.isKey(KEY));
  assert.ok(!L.isKey('flow_live_abcdefghijklmnopqrstuvwxyz'));
  assert.ok(!L.isKey(''));
});

test('the country is sent as two letters', () => {
  assert.equal(L.countryCode('Dublin, Ireland'), 'IE');
  assert.equal(L.countryCode('London, United Kingdom'), 'GB');
  assert.equal(L.countryCode('San Francisco, CA, United States'), 'US');
  assert.equal(L.countryCode('Remote'), '');
});

test("a record becomes a row with the person's title, place and LinkedIn id", () => {
  const r = L.toRow(rec({ id: 'kevin-o-rourke-77817390', name: 'Kevin Orourke', title: 'Recruiter', headline: 'Recruitment & People Operations', pid: '301145261' }));
  assert.equal(r.public_identifier, 'kevin-o-rourke-77817390');
  assert.equal(r.linkedin_url, 'https://www.linkedin.com/in/kevin-o-rourke-77817390');
  assert.equal(r.headline, 'Recruiter at Stripe | Recruitment & People Operations');
  assert.equal(r.location, 'Dublin, Ireland');
  assert.equal(r.person_id, '301145261');
  assert.equal(r.domain, 'stripe.com');
});

test('the recruiter for that kind of job in that country, by the employer domain, and their checked email', async () => {
  await reset();
  const n = net((p, q) => {
    if (p === '/v1/people/search') return { success: true, data: [
      rec({ id: 'sales-rec', name: 'Sam Sales', title: 'Sales Recruiter', pid: '1' }),
      rec({ id: 'tech-rec', name: 'Tara Tech', title: 'Technical Recruiter', pid: '2' }),
      rec({ id: 'coord', name: 'Cora Coord', title: 'Recruiting Coordinator', pid: '3' })] };
    if (p === '/v2/people/email/work') return { success: true, data: { email: 'Tara@Stripe.com', status: 'verified' } };
  });
  const r = await L.findEmail({ job: JOB, domain: 'https://www.stripe.com/', fetchImpl: n.fetchImpl });
  assert.equal(r.name, 'Tara Tech');
  assert.equal(r.email, 'tara@stripe.com');
  assert.equal(r.verified, true);
  assert.equal(r.role, 'recruiter');
  const s = n.calls[0];
  assert.equal(s.path, '/v1/people/search');
  assert.equal(s.key, KEY);
  assert.equal(s.q.get('domain'), 'stripe.com');
  assert.equal(s.q.get('country'), 'IE');
  assert.ok(s.q.getAll('title').includes('recruiter'));
  assert.equal(n.calls[1].q.get('contact_id'), '2');
  assert.equal(n.calls.length, 2, 'one search and one email lookup');
});

test('no domain: the employer by its exact name, never a phrase', async () => {
  await reset();
  const n = net((p) => (p === '/v1/people/search' ? { success: true, data: [] } : { success: true, data: null }));
  await L.findPerson({ job: { title: 'Lead Accountant', company: 'Meta', location: 'Dublin, Ireland', url: 'https://x.test/1' }, fetchImpl: n.fetchImpl });
  assert.equal(n.calls[0].q.get('companyName'), '[Meta]');
  assert.equal(n.calls[0].q.get('domain'), null);
});

test("an address at another employer's domain is never used; the next recruiter is asked", async () => {
  await reset();
  const n = net((p, q) => {
    if (p === '/v1/people/search') return { success: true, data: [
      rec({ id: 'niamh', name: 'Niamh Taylor', title: 'Senior Technical Recruiter', pid: '10' }),
      rec({ id: 'jeremy', name: 'Jeremy Pigott', title: 'Technical Recruiter', pid: '11' })] };
    if (p === '/v2/people/email/work') return { success: true, data: q.get('contact_id') === '10' ? { email: 'niamh@nab.com.au', status: 'catch_all' } : { email: 'jeremy@stripe.com', status: 'catch_all' } };
  });
  const r = await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl: n.fetchImpl });
  assert.equal(r.email, 'jeremy@stripe.com');
  assert.equal(r.name, 'Jeremy Pigott');
  // A plain catch-all cannot be checked, so it is shown to you first.
  assert.equal(r.verified, false);
  assert.equal((await L.personFor(JOB)).name, 'Jeremy Pigott');
});

test('nobody with a usable address: no email, a plain reason, and the first choice kept for LinkedIn', async () => {
  await reset();
  const n = net((p) => {
    if (p === '/v1/people/search') return { success: true, data: [rec({ id: 'niamh', name: 'Niamh Taylor', title: 'Technical Recruiter', pid: '10' })] };
    return { success: true, data: { email: 'niamh@nab.com.au', status: 'verified' } };
  });
  const r = await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl: n.fetchImpl });
  assert.equal(r.email, '');
  assert.match(r.reason, /at another employer \(nab\.com\.au\)/);
  const p = await L.personFor(JOB);
  assert.equal(p.public_identifier, 'niamh');
  assert.equal(p.emailed, '');
});

test('nobody recruits there: the lead of the job area', async () => {
  await reset();
  let search = 0;
  const n = net((p, q) => {
    if (p !== '/v1/people/search') return { success: true, data: null };
    search++;
    if (q.getAll('title').includes('recruiter')) return { success: true, data: [] };
    return { success: true, data: [rec({ id: 'cfo', name: 'Fiona Finance', title: 'Finance Director', pid: '5', company: 'Acme', domain: 'acme.com' }),
      rec({ id: 'em', name: 'Evan Eng', title: 'Engineering Manager', pid: '6', company: 'Acme', domain: 'acme.com' })] };
  });
  const r = await L.findPerson({ job: { title: 'Software Engineer', company: 'Acme', location: 'Dublin, Ireland', url: 'https://acme.test/1' }, domain: 'acme.com', fetchImpl: n.fetchImpl });
  assert.equal(r.person.name, 'Evan Eng');
  assert.equal(r.role, 'hiring-manager');
  assert.equal(search, 3, 'recruiters in the country, recruiters anywhere, then leads');
});

test('a refused key and a slow-down are said plainly, and nothing throws', async () => {
  await reset();
  const bad = net(() => ({ __status: 401, success: false, error: { message: 'Invalid API key' } }));
  assert.match((await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl: bad.fetchImpl })).reason, /did not accept the API key/);
  await reset();
  const slow = net(() => ({ __status: 429, success: false, error: { message: 'Too many requests' } }));
  assert.match((await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl: slow.fetchImpl })).reason, /slow down/);
});

test("Flow's LinkedIn note goes to the person LeadOcean found, without a Flow search", async () => {
  await reset();
  const n = net((p) => (p === '/v1/people/search'
    ? { success: true, data: [rec({ id: 'jeremypigott', name: 'Jeremy Pigott', title: 'Technical Recruiter', pid: '11' })] }
    : { success: true, data: { email: 'jeremy@stripe.com', status: 'verified' } }));
  await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl: n.fetchImpl });
  await F.saveConfig({ apiKey: 'flow_live_' + 'a'.repeat(32) });
  const flowCalls = [];
  const flowFetch = async (url, init) => {
    flowCalls.push({ path: new URL(url).pathname, body: init.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, json: async () => ({ data: [{ id: 'q1', run_at: '2026-11-10T10:00:00Z' }] }) };
  };
  const r = await F.afterApplication({ job: Object.assign({}, JOB, { jobId: 'R-104523' }), myName: 'Maxmilliam Okafor', emailed: true, fetchImpl: flowFetch });
  assert.equal(r.state, 'queued', r.message);
  assert.ok(!flowCalls.some((c) => c.path === '/search'), 'no Flow search spent');
  const inv = flowCalls.find((c) => c.path === '/scheduled/invitations').body.items[0];
  assert.equal(inv.identifier, 'jeremypigott');
  assert.equal(inv.note, 'Hi Jeremy, I have just applied for the Senior Software Engineer role at Stripe (job ID R-104523), as Maxmilliam Okafor. I have also emailed you my CV and cover letter. Happy to share anything that helps. Thank you, Maxmilliam');
  assert.ok(inv.note.length <= 300);
});

test('the note says "emailed" only when the email went, and stays under 300', () => {
  const plain = F.connectNote({ name: 'Ann', jobTitle: 'Engineer', company: 'Acme', myName: 'Max Okafor', jobId: '77' });
  assert.match(plain, /^Hi Ann, I have just applied for the Engineer role at Acme \(job ID 77\), as Max Okafor\./);
  assert.ok(!/emailed/.test(plain));
  const long = F.connectNote({ name: 'Ann', jobTitle: 'X'.repeat(180), company: 'Y'.repeat(60), myName: 'Maxmilliam Okafor', jobId: 'R-1', emailed: true });
  assert.ok(long.length <= 300, long.length);
  // A first name only is not a name to search an applicant list for.
  assert.ok(!/ as Max\b/.test(F.connectNote({ name: 'Ann', jobTitle: 'Engineer', company: 'Acme', myName: 'Max' })));
});

test('the popup asks LeadOcean first, has its settings card, and no key is in the repository', () => {
  const root = path.join(__dirname, '..');
  const js = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
  assert.ok(js.indexOf('LeadOcean.findEmail(') < js.indexOf('FlowLinkedIn.findEmail('), 'LeadOcean before Flow');
  const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
  for (const id of ['leadOceanApiKey', 'leadOceanSaveBtn', 'leadOceanClearBtn', 'leadOceanEnabledToggle', 'leadOceanStatus']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(html.indexOf('flow-linkedin.js') < html.indexOf('leadocean.js'));
  for (const f of ['leadocean.js', 'popup.js', 'popup.html', 'flow-linkedin.js', 'tests/leadocean.test.cjs']) {
    assert.ok(!/lo_live_[A-Za-z0-9]{20,}/.test(fs.readFileSync(path.join(root, f), 'utf8').replace(/'lo_live_' \+ 'x'\.repeat\(32\)/, '')), f);
  }
});

test('every application gets a person, also when the email went to the posting address, and it is logged', async () => {
  await reset();
  const { calls, fetchImpl } = net((p) => p === '/v1/people/search'
    ? { data: [rec({ id: 'jeremy-r', name: 'Jeremy Reid', title: 'Technical Recruiter', headline: 'Technical Recruiter at Stripe', pid: 'p1' })] } : {});
  const got = await L.ensurePerson({ job: JOB, domain: 'stripe.com', fetchImpl });
  assert.equal(got.person && got.person.name, 'Jeremy Reid');
  assert.ok(calls.every((c) => c.path === '/v1/people/search'), 'no email record is spent for the person alone');
  const same = await L.personFor(JOB);
  assert.equal(same && same.public_identifier, 'jeremy-r');
  // Asked once per job: the second call spends nothing.
  const before = calls.length;
  await L.ensurePerson({ job: JOB, domain: 'stripe.com', fetchImpl });
  assert.equal(calls.length, before);
  const log = await L.activity();
  assert.equal(log.length, 1);
  assert.equal(log[0].company, 'Stripe');
  assert.match(log[0].message, /^Found Jeremy Reid .*for the LinkedIn note\.$/);
  assert.equal(log[0].ok, true);
});

test('a search that finds nobody is logged with its reason, and switched off logs nothing', async () => {
  await reset();
  const { fetchImpl } = net(() => ({ data: [] }));
  const r = await L.findEmail({ job: JOB, domain: 'stripe.com', fetchImpl });
  assert.equal(r.email, '');
  const log = await L.activity();
  assert.equal(log.length, 1);
  assert.equal(log[0].ok, false);
  assert.ok(log[0].message.length > 5);
  await L.saveConfig({ enabled: false });
  await L.findEmail({ job: Object.assign({}, JOB, { url: 'https://stripe.com/jobs/listing/2' }), fetchImpl });
  assert.equal((await L.activity()).length, 1);
  const js = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.ok(js.indexOf('LeadOcean.ensurePerson(') > 0 && js.indexOf('LeadOcean.ensurePerson(') < js.indexOf('FlowLinkedIn.afterApplication('), 'the person is found before the LinkedIn note');
});
