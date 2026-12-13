// FIN, 13 DEC: the posting says "Fin" and links fin.ai and intercom.com/careers.
// LeadOcean's first pick had no email record (404) and the whole lookup stopped,
// so no follow-up went out although six Intercom recruiters had emails.
// Now: a 404 moves on to the next person, and every domain the posting links
// as the employer's is tried, the email accepted at any of them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mem = {};
global.window = global;
global.chrome = { storage: { local: { get: async (ks) => Object.fromEntries(ks.map((k) => [k, mem[k]])), set: async (o) => { Object.assign(mem, o); } } } };
const F = require('../flow-linkedin.js');
const L = require('../leadocean.js');
const KEY = 'lo_live_' + 'x'.repeat(32);
const rec = (o) => ({
  profile_data: { profile_url: 'https://www.linkedin.com/in/' + o.id, profile_full_name: o.name, profile_headline: o.title + ' at ' + o.company,
    profile_address: { city: o.city || 'Dublin', country_code: o.cc || 'IE' } },
  contact_data: { contact_current_experiences: [{ company_name: o.company, company_domain: o.domain, job_title: o.title, current: true }],
    has_email: true, email_status: o.status || 'catch_all', email_type: 'work' },
  meta: { source_ids: { person_id: o.pid } },
});
const FIN = [rec({ id: 'dp', name: 'Darshana Panchal', title: 'Lead Technical Recruiter', company: 'Fin', domain: 'fin.ai', pid: '241214632', city: 'Milton Keynes', cc: 'GB', status: 'verified' })];
const IC = [rec({ id: 'cc', name: 'Caoimhe Cooney', title: 'Technical Recruiter', company: 'Intercom', domain: 'intercom.com', pid: '105952114' }),
  rec({ id: 'rm', name: 'Rosie Maguire', title: 'Technical Recruiter', company: 'Intercom', domain: 'intercom.com', pid: '466910481' })];
function net() {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url); let body = init && init.body ? JSON.parse(init.body) : {};
    for (const [k, v] of u.searchParams) body[k] = body[k] || v;
    calls.push({ path: u.pathname, body });
    let out;
    if (/people\/search/.test(u.pathname)) {
      const dom = JSON.stringify(body.domain || '');
      const rows = /intercom/.test(dom) ? IC : /fin\.ai/.test(dom) ? FIN : [];
      out = body.count ? { data: [], meta: { total: rows.length } } : { data: rows, meta: {} };
    } else if (/email\/work/.test(u.pathname)) {
      const id = String(body.contact_id);
      if (id === '241214632') return { ok: false, status: 404, json: async () => ({ error: { message: 'We hold no contact record for person_id 241214632' } }), text: async () => '' };
      out = { data: { email: id === '105952114' ? 'caoimhe.cooney@intercom.io' === '' ? '' : 'caoimhe@intercom.com' : 'rosie@intercom.com', status: 'catch_all' } };
    } else out = { data: [] };
    return { ok: true, status: 200, json: async () => out, text: async () => JSON.stringify(out) };
  };
  return { calls, fetchImpl };
}
const JOB = { title: 'Senior Forward Deployed Engineer', company: 'Fin', location: 'Dublin, Ireland; London, England', url: 'https://job-boards.greenhouse.io/intercom/jobs/7556413' };
test('a 404 on the first pick moves on, and the old domain finds the recruiter', async () => {
  for (const k of Object.keys(mem)) delete mem[k]; L._found.clear(); F._found.clear(); await L.saveConfig({ apiKey: KEY });
  const { calls, fetchImpl } = net();
  const r = await L.findEmail({ job: JOB, domain: 'fin.ai', domains: ['intercom.com'], fetchImpl });
  assert.equal(r.email, 'caoimhe@intercom.com', JSON.stringify(r).slice(0, 300));
  assert.equal(r.name, 'Caoimhe Cooney');
  assert.equal(r.verified, false, 'a catch-all address is shown to you first, never sent unseen');
  assert.ok(calls.some((c) => /email\/work/.test(c.path) && String(c.body.contact_id) === '241214632'), 'the first pick was tried');
});
test('with only the posting domain and a 404, nothing is invented', async () => {
  for (const k of Object.keys(mem)) delete mem[k]; L._found.clear(); F._found.clear(); await L.saveConfig({ apiKey: KEY });
  const { fetchImpl } = net();
  const r = await L.findEmail({ job: JOB, domain: 'fin.ai', fetchImpl });
  assert.equal(r.email, '');
  assert.equal(r.person && r.person.name, 'Darshana Panchal', 'the LinkedIn note still has its person');
});
test('an address at an employer not linked by the posting is refused', async () => {
  for (const k of Object.keys(mem)) delete mem[k]; L._found.clear(); F._found.clear(); await L.saveConfig({ apiKey: KEY });
  const { fetchImpl } = net();
  const r = await L.findEmail({ job: JOB, domain: 'intercom.com', domains: [], fetchImpl: async (u, i) => {
    const res = await fetchImpl(u, i); if (!/email\/work/.test(u)) return res;
    return { ok: true, status: 200, json: async () => ({ data: { email: 'someone@otherbank.com', status: 'verified' } }) };
  } });
  assert.equal(r.email, '');
});
