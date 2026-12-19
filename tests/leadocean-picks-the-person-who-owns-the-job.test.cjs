// LEADOCEAN PICKS THE PERSON WHO OWNS THE JOB (live LeadOcean records, 19 Dec 2026).
// Klaviyo: a GTM talent partner whose title bracket listed "Sales Engineering",
// and a "Senior Gtm Recruiter" whose bio said "Building AI Recruiting Tools",
// tied with the general Senior Recruiter and won on list order.
// Terzo: both Directors of Engineering wrote "ex-Freshworks" and were taken
// for people who had left Terzo, so a data director got the note; and the
// work emails Terzo uses (terzocloud.com) were refused as another employer.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const mem = {};
global.window = global;
global.chrome = { storage: { local: { get: async (ks) => Object.fromEntries([].concat(ks).map((k) => [k, mem[k]])), set: async (o) => { Object.assign(mem, o); } } } };
const F = require('../flow-linkedin.js');
const L = require('../leadocean.js');
const KEY = 'lo_live_' + 'x'.repeat(32);

let pid = 0;
const rec = (o) => ({
  profile_data: { profile_url: 'https://www.linkedin.com/in/' + o.name.toLowerCase().replace(/\W+/g, '-'), profile_full_name: o.name, profile_headline: o.headline || '',
    profile_address: { city: o.city || '', country_code: o.cc || '' } },
  contact_data: { contact_current_experiences: [{ company_name: o.company, company_domain: o.domain, job_title: o.title, current: true }],
    has_email: o.status !== 'none', email_status: o.status, email_type: o.status === 'none' ? 'none' : 'work' },
  meta: { source_ids: { person_id: 'p' + (++pid) + '-' + o.name } },
});

const KLAVIYO = [
  { name: 'Jess Westwood', title: 'Senior Talent Partner, Emea (Sales + Marketing + Partnerships + Sales Engineering)', headline: 'Senior Talent Partner, Emea (Sales + Marketing + Partnerships + Sales Engineering) at Klaviyo | Building GTM teams at Klaviyo - join the journey!', city: 'London', cc: 'GB', status: 'catch_all' },
  { name: 'Michael Entwistle', title: 'Senior Recruiter', headline: 'Senior Talent Partner at Klaviyo', city: 'London', cc: 'GB', status: 'catch_all' },
  { name: 'Andrew Matlock', title: 'Senior Gtm Recruiter, Emea', headline: 'Senior GTM Recruiter | EMEA Sales Specialist | Google · Meta · Klaviyo | Building AI Recruiting Tools', city: 'London', cc: 'GB', status: 'catch_all' },
  { name: 'Kate Harty', title: 'Recruiting Operations Specialist', headline: 'Recruiting Operations Specialist at Klaviyo', city: 'London', cc: 'GB', status: 'catch_all' },
].map((o) => rec(Object.assign({ company: 'Klaviyo', domain: 'klaviyo.com' }, o)));

const TERZO_LEADS = [
  { name: 'Vasanth Pandian', title: 'Director of Engineering', headline: 'Director of Engineering @ Terzo Technologies | Ex-Freshworks', status: 'untested' },
  { name: 'Ragavendren R', title: 'Director of Engineering', headline: 'Director of Engineering - Platforms. Site Head @ Terzo, ex-Freshworks', status: 'catch_all' },
  { name: 'Pradeep Thangavel', title: 'Chief Product Officer & Head Of Engineering', headline: 'Co-Founder & Chief Customer Technology Officer (CCTO)', status: 'untested' },
  { name: 'Griffin Rutstein', title: 'Director, Head Of Data Intelligence | Data Strategy & Operations', headline: 'Director, Data Intelligence @ Terzo', status: 'verified' },
  { name: 'Brandon Card', title: 'Founder and Chief Executive Officer', headline: 'Founder and CEO', status: 'none' },
].map((o) => rec(Object.assign({ company: 'Terzo', domain: 'terzo.ai', cc: 'US' }, o)));

function net(byPath) {
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, q: u.searchParams });
    const body = byPath(u.pathname, u.searchParams);
    return { ok: true, status: 200, json: async () => body };
  };
  return { calls, fetchImpl };
}
const reset = async () => { for (const k of Object.keys(mem)) delete mem[k]; L._found.clear(); if (F._found) F._found.clear(); await L.saveConfig({ apiKey: KEY, enabled: true }); };
const isRecruiterSearch = (q) => q.getAll('title').includes('recruiter');

test('Klaviyo software engineer: the general recruiter in London, not a GTM talent partner', async () => {
  await reset();
  const { fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: KLAVIYO.length } };
    if (p === '/v1/people/search') return { data: KLAVIYO };
    if (p === '/v2/people/email/work') return { data: { email: q.get('contact_id').replace(/^p\d+-/, '').split(' ')[0].toLowerCase() + '@klaviyo.com', status: 'catch_all' } };
    return { data: [] };
  });
  const job = { company: 'Klaviyo', title: 'Software Engineer II - SMS International', location: 'London, United Kingdom' };
  const r = await L.findEmail({ job, domain: 'klaviyo.com', fetchImpl });
  assert.equal(r.person && r.person.name, 'Michael Entwistle');
  assert.equal(r.email, 'michael@klaviyo.com');
  const brief = L.briefOf(job);
  const rows = KLAVIYO.map(L.toRow);
  const s = (n) => L.scoreRecruiter(rows.find((x) => x.name === n), brief).score;
  assert.ok(s('Michael Entwistle') > s('Jess Westwood'), 'GTM talent partner ranks below the general recruiter');
  assert.ok(s('Michael Entwistle') > s('Andrew Matlock'), 'GTM recruiter ranks below the general recruiter');
  assert.ok(s('Jess Westwood') < 0 && s('Andrew Matlock') < 0, 'a GTM desk scores below zero for an engineering job');
});

test('what a recruiter hires for: the title names the desk', () => {
  const row = (title, headline) => ({ title, headline: title + ' at X | ' + (headline || '') });
  assert.deepEqual(L.recruitsFor(row('Senior Talent Partner, Emea (Sales + Marketing + Partnerships + Sales Engineering)')).areas, ['gtm']);
  assert.deepEqual(L.recruitsFor(row('Senior Gtm Recruiter, Emea', 'Building AI Recruiting Tools')).areas, ['gtm']);
  assert.deepEqual(L.recruitsFor(row('Technical Recruiter')).areas, ['engineering']);
  assert.deepEqual(L.recruitsFor(row('Recruiter, Solutions Engineering')).areas, ['gtm']);
  // A title with no desk still reads the headline.
  assert.ok(L.recruitsFor(row('Senior Recruiter', 'Currently hiring Engineering')).areas.includes('engineering'));
});

test('Terzo agent platform engineer: the Director of Engineering for Platforms, not the data director', async () => {
  await reset();
  const { calls, fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: isRecruiterSearch(q) ? 0 : TERZO_LEADS.length } };
    if (p === '/v1/people/search' && isRecruiterSearch(q)) return { data: [] };
    if (p === '/v1/people/search') return { data: TERZO_LEADS };
    if (p === '/v2/people/email/work') return { data: { email: q.get('contact_id').replace(/^p\d+-/, '').split(' ')[0].toLowerCase() + '@terzocloud.com', status: 'catch_all' } };
    return { data: [] };
  });
  const job = { company: 'Terzo', title: 'Senior/Staff Software Engineer, Agent Platform', location: 'Remote' };
  const r = await L.findEmail({ job, domain: 'terzo.ai', fetchImpl });
  assert.equal(r.person && r.person.name, 'Ragavendren R');
  assert.equal(r.role, 'hiring-manager');
  // Terzo mails from its older domain: kept, but always shown first.
  assert.equal(r.email, 'ragavendren@terzocloud.com');
  assert.equal(r.verified, false);
  assert.ok(calls.some((c) => c.path === '/v2/people/email/work'));
});

test('an address at another company is still refused', async () => {
  await reset();
  const { fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: isRecruiterSearch(q) ? 0 : 1 } };
    if (p === '/v1/people/search' && isRecruiterSearch(q)) return { data: [] };
    if (p === '/v1/people/search') return { data: [TERZO_LEADS[1]] };
    if (p === '/v2/people/email/work') return { data: { email: 'ragav@freshworks.com', status: 'verified' } };
    return { data: [] };
  });
  const r = await L.findEmail({ job: { company: 'Terzo', title: 'Senior Software Engineer', location: 'Remote' }, domain: 'terzo.ai', fetchImpl });
  assert.equal(r.email, '');
  assert.match(r.reason, /another employer \(freshworks\.com\)/);
  // A short brand name never stretches to another company's domain.
  await reset();
  const n2 = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: 1 } };
    if (p === '/v1/people/search') return { data: [rec({ name: 'Ann Lee', title: 'Technical Recruiter', company: 'Meta', domain: 'meta.com', status: 'verified', cc: 'IE', city: 'Dublin' })] };
    if (p === '/v2/people/email/work') return { data: { email: 'ann@metabase.com', status: 'verified' } };
    return { data: [] };
  });
  const r2 = await L.findEmail({ job: { company: 'Meta', title: 'Software Engineer', location: 'Dublin, Ireland' }, domain: 'meta.com', fetchImpl: n2.fetchImpl });
  assert.equal(r2.email, '');
});

test('someone who really left is still skipped', () => {
  const o = { company: 'Terzo', jobTitle: 'Senior Software Engineer', filtered: true };
  const row = (headline) => ({ public_identifier: headline.slice(0, 8), headline });
  assert.equal(F.pickLeader([row('Former Director of Engineering at Terzo | VP Engineering at Acme')], o), null);
  assert.equal(F.pickLeader([row('Director of Engineering | Open to work')], o), null);
  assert.ok(F.pickLeader([row('Director of Engineering @ Terzo | ex-Freshworks')], o));
});

test('a leader with no address on record: the next leader of the same area gets the email', async () => {
  await reset();
  const { fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: isRecruiterSearch(q) ? 0 : TERZO_LEADS.length } };
    if (p === '/v1/people/search' && isRecruiterSearch(q)) return { data: [] };
    if (p === '/v1/people/search') return { data: TERZO_LEADS };
    if (p === '/v2/people/email/work') return /Ragavendren/.test(q.get('contact_id')) ? { data: {} } : { data: { email: q.get('contact_id').replace(/^p\d+-/, '').split(' ')[0].toLowerCase() + '@terzo.ai', status: 'catch_all' } };
    return { data: [] };
  });
  const r = await L.findEmail({ job: { company: 'Terzo', title: 'Senior/Staff Software Engineer, Agent Platform', location: 'Remote' }, domain: 'terzo.ai', fetchImpl });
  // Another engineering leader, never the data director with the checked address.
  assert.ok(['Vasanth Pandian', 'Pradeep Thangavel'].includes(r.person && r.person.name), r.person && r.person.name);
  assert.equal(r.email, r.person.name.split(' ')[0].toLowerCase() + '@terzo.ai');
});

test('nobody under the domain: the exact company name is searched', async () => {
  await reset();
  const { calls, fetchImpl } = net((p, q) => {
    const byName = q.get('companyName') === '[Fivetran]';
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: byName && isRecruiterSearch(q) ? 1 : 0 } };
    if (p === '/v1/people/search' && byName && isRecruiterSearch(q)) return { data: [rec({ name: 'Veronica Iordachescu', title: 'Technical Recruiter', company: 'Fivetran', domain: 'fivetran.com', status: 'verified', city: 'Dublin', cc: 'IE' })] };
    if (p === '/v1/people/search') return { data: [] };
    if (p === '/v2/people/email/work') return { data: { email: 'veronica@fivetran.com', status: 'verified' } };
    return { data: [] };
  });
  const r = await L.findEmail({ job: { company: 'Fivetran', title: 'Senior Sales Engineer, Enterprise', location: 'Remote, Germany, EMEA' }, domain: 'fivetran.com', fetchImpl });
  assert.ok(calls.some((c) => c.q.get('domain') === 'fivetran.com'), 'the domain first');
  assert.equal(r.person && r.person.name, 'Veronica Iordachescu');
  assert.equal(r.email, 'veronica@fivetran.com');
});

test('a business recruiter is not the one for a software engineer', () => {
  const brief = L.briefOf({ title: 'Senior Software Engineer II, London', location: 'London, England, United Kingdom' });
  const row = (title, headline) => ({ title, headline: title + ' at Carta | ' + headline, location: 'London, United Kingdom', has_email: true, email_status: 'catch_all', email_type: 'work' });
  const biz = L.scoreRecruiter(row('Senior Business Recruiter International', ''), brief).score;
  const gen = L.scoreRecruiter(row('Talent Acquisition', 'Talent Acquisition @ Carta'), brief).score;
  assert.ok(gen > biz, gen + ' > ' + biz);
});

test('no engineering leader has an address: nobody else is emailed, and the note stays with the right person', async () => {
  await reset();
  const asked = [];
  const { fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: isRecruiterSearch(q) ? 0 : TERZO_LEADS.length } };
    if (p === '/v1/people/search' && isRecruiterSearch(q)) return { data: [] };
    if (p === '/v1/people/search') return { data: TERZO_LEADS };
    if (p === '/v2/people/email/work') { asked.push(q.get('contact_id')); return /Griffin/.test(q.get('contact_id')) ? { data: { email: 'griffin@terzocloud.com', status: 'verified' } } : { data: {} }; }
    return { data: [] };
  });
  const job = { company: 'Terzo', title: 'Senior/Staff Software Engineer, Agent Platform', location: 'Remote' };
  const r = await L.findEmail({ job, domain: 'terzo.ai', fetchImpl });
  assert.equal(r.email, '');
  assert.ok(!asked.some((x) => /Griffin/.test(x)), 'the data director is never looked up');
  assert.equal((await L.personFor(job)).name, 'Ragavendren R');
});

test('the walk to the next recruiter never reaches one for another desk', async () => {
  await reset();
  const CARTA = [
    { name: 'Rebekah Rankine', title: 'Talent Acquisition', headline: 'Talent Acquisition @ Carta', status: 'catch_all' },
    { name: 'Nina Thompson-sargoni', title: 'Senior Business Recruiter International', headline: '', status: 'catch_all' },
  ].map((o) => rec(Object.assign({ company: 'Carta', domain: 'carta.com', city: 'London', cc: 'GB' }, o)));
  const { fetchImpl } = net((p, q) => {
    if (p === '/v1/people/search' && q.get('count')) return { data: [], meta: { total: CARTA.length } };
    if (p === '/v1/people/search') return { data: CARTA };
    if (p === '/v2/people/email/work') return /Nina/.test(q.get('contact_id')) ? { data: { email: 'nina@carta.com', status: 'catch_all' } } : { data: {} };
    return { data: [] };
  });
  const job = { company: 'Carta', title: 'Senior Software Engineer II, London', location: 'London, England, United Kingdom' };
  const r = await L.findEmail({ job, domain: 'carta.com', fetchImpl });
  assert.equal(r.email, '');
  assert.equal(r.person.name, 'Rebekah Rankine');
});

test('a technical recruiter can take a sales engineer job; a sales recruiter cannot take a software one', () => {
  const se = L.briefOf({ title: 'Senior Sales Engineer, Enterprise', location: 'Remote, Germany, EMEA' });
  const swe = L.briefOf({ title: 'Senior Software Engineer', location: 'London, United Kingdom' });
  const tech = { title: 'Technical Recruiter', headline: 'Technical Recruiter at Fivetran', location: 'Novi Sad, Serbia', has_email: true, email_status: 'catch_all', email_type: 'work' };
  const sales = { title: 'Senior Sales Recruiter', headline: 'Senior Sales Recruiter at Fivetran', location: 'London, United Kingdom', has_email: true, email_status: 'catch_all', email_type: 'work' };
  assert.equal(L.scoreRecruiter(tech, se).offDesk, false);
  assert.equal(L.scoreRecruiter(sales, swe).offDesk, true);
});
