const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let store = {}, calls = [], mode = 'normal';
global.chrome = { storage: { local: {
  get: (keys, cb) => cb(Object.fromEntries(keys.map(k => [k, store[k]]))),
  set: (obj, cb) => { Object.assign(store, obj); cb?.(); },
  remove: (keys, cb) => { keys.forEach(k => delete store[k]); cb?.(); }
} } };
vm.runInThisContext(fs.readFileSync(require('node:path').join(__dirname, '../contact-enrichment.js'), 'utf8'));
const E = global.ContactEnrichment;
const ctx = { company: 'Nortal', domain: 'nortal.com', title: 'Platform Engineer', location: 'Dublin, Ireland' };
const person = (id, title, country = 'Ireland') => ({ id, name: id, title, city: 'Dublin', country,
  organization: { name: 'Nortal', primary_domain: 'nortal.com' } });
global.fetch = async (url, init) => {
  const body = JSON.parse(init.body); calls.push({ url, body });
  if (mode === 'rate') return { ok: false, status: 429 };
  if (url.endsWith('/api_search')) return { ok: true, status: 200, json: async () => ({ people: [
    person('sales', 'Sales Recruiter'), person('tech', 'Technical Recruiter'),
    person('wrong-country', 'Technical Recruiter', 'United States'), person('manager', 'Engineering Manager')
  ] }) };
  let p = person(body.id, body.id === 'manager' ? 'Engineering Manager' : 'Technical Recruiter');
  if (mode === 'former') p.organization = { name: 'Another Company', primary_domain: 'other.com' };
  return { ok: true, status: 200, json: async () => ({ person: { ...p,
    email: mode === 'masked' ? 'email_not_unlocked@domain.com' : body.id + '@nortal.com', email_status: 'verified' } }) };
};
(async () => {
  await E.saveConfig({ enabled: true, provider: 'apollo' });
  await E.saveKey('apollo', { apiKey: 'test-key' });
  let r = await E.findContacts(ctx);
  assert.equal(r.results[0].email, 'tech@nortal.com');
  assert.equal(r.results[0].location, 'Dublin, Ireland');
  assert.equal(calls.filter(c => c.url.endsWith('/match')).length, 2);
  assert.deepEqual(calls.filter(c => c.url.endsWith('/match')).map(c => c.body.id), ['tech', 'manager']);
  assert(calls.every(c => !c.body.q_organization_name));
  assert(calls.filter(c => c.url.endsWith('/api_search')).every(c => c.body.q_organization_domains_list[0] === 'nortal.com'));
  assert(r.results.every(p => p.requiresReview && p.matchReasons.length));
  let count = calls.length;
  await E.findContacts(ctx); assert.equal(calls.length, count);
  await E.findContacts({ ...ctx, location: 'London, United Kingdom' }); assert(calls.length > count);
  count = calls.length;
  r = await E.findContacts({ ...ctx, domain: '' });
  assert.equal(r.reason, 'needs-employer-domain'); assert.equal(calls.length, count);
  mode = 'former'; r = await E.findContacts(ctx, { noCache: true }); assert.equal(r.results.length, 0);
  mode = 'masked'; r = await E.findContacts(ctx, { noCache: true }); assert.equal(r.results.length, 0);
  await E.clearCache(); mode = 'rate';
  r = await E.findContacts(ctx); assert.equal(r.reason, 'rate-limited');
  mode = 'normal'; r = await E.findContacts(ctx); assert(r.results.length);
  store.enrichment_cache = {};
  const original = E.PROVIDERS.apollo.parsePerson;
  E.PROVIDERS.apollo.parsePerson = json => original(json).filter(p => p.id === 'manager');
  const best = await E.bestEmail(ctx);
  assert.equal(best.email, 'manager@nortal.com'); assert.equal(best.requiresReview, true);
  console.log('Apollo regression tests passed: ranking, geography, credit cap, employment, placeholders, caching, retry, hiring managers.');
})().catch(e => { console.error(e); process.exitCode = 1; });
