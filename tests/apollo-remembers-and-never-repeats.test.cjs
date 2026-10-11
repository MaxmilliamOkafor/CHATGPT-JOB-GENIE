// Apollo, three ways better:
//  1. one note per PERSON every 30 days, whatever the role,
//  2. a recruiter found at an employer is remembered 90 days and reused
//     for the next job there, with no search and no credit,
//  3. in big countries the job's city is searched first.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
let store = {};
global.chrome = { storage: { local: {
  get: (keys, cb) => { const ks = typeof keys === 'string' ? [keys] : keys; const r = Object.fromEntries(ks.map(k => [k, store[k]])); cb?.(r); return Promise.resolve(r); },
  set: (obj, cb) => { Object.assign(store, obj); cb?.(); return Promise.resolve(); },
} } };
vm.runInThisContext(fs.readFileSync(path.join(root, 'contact-enrichment.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'followup-email.js'), 'utf8'));
const B = require('../apollo-browser.js');
const E = global.ContactEnrichment;
const F = global.FollowupEmail;
const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();

test('the same person is never emailed twice in 30 days, for any role', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(3), to: 'jane@stripe.com', name: 'Jane Doe', title: 'Backend Engineer', company: 'Stripe' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'jane@stripe.com', jobKey: 'stripe-2|jane@stripe.com' });
  assert.equal(p.skip, true);
  assert.match(p.reasons[0], /^Already contacted Jane Doe for the Backend Engineer role on \d\d\/\d\d\/\d{4}/);
  assert.ok(Math.abs(p.nextEligibleAt - (Date.now() + 27 * DAY)) < DAY, 'eligible again 30 days after the last note');
});
test('...a note opened in Gmail counts too', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(1), email: 'jane@stripe.com', company: 'Stripe', via: 'compose' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'Jane@Stripe.com', jobKey: 'stripe-2|jane@stripe.com' });
  assert.equal(p.skip, true);
});
test('...after 30 days, or to someone else there, the company rules apply as before', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(31), to: 'jane@stripe.com', name: 'Jane Doe', title: 'Backend Engineer', company: 'Stripe' } } };
  assert.equal((await F.checkSendPolicy({ company: 'Stripe', email: 'jane@stripe.com', jobKey: 'stripe-2|jane@stripe.com' })).skip, false);
  store.followup_sent_log['stripe-1|jane@stripe.com'].at = ago(2);
  assert.equal((await F.checkSendPolicy({ company: 'Stripe', email: 'sam@stripe.com', jobKey: 'stripe-3|sam@stripe.com' })).skip, false);
});

const jane = { id: '#/people/jane', name: 'Jane Doe', title: 'Technical Recruiter', company: 'Stripe', location: 'Dublin, Ireland',
  email: 'jane@stripe.com', verified: true, verificationStatus: 'verified', sourceUrl: 'https://app.apollo.io/#/people/jane' };
const ctxA = { company: 'Stripe', title: 'Backend Engineer', location: 'Dublin, Ireland', domain: 'stripe.com', url: 'https://stripe.com/jobs/1' };
const ctxB = { company: 'Stripe', title: 'Senior Software Engineer', location: 'Dublin, Ireland', domain: 'stripe.com', url: 'https://stripe.com/jobs/2' };

test('a recruiter found at an employer is reused for the next job there, with no tab and no credit', async () => {
  store = {};
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  await B.rememberPeople(ctxA, [jane]);
  let tabs = 0;
  chrome.tabs = { create: async () => { tabs++; return { id: 1 }; }, get: async () => ({ url: 'https://app.apollo.io/#/people', status: 'complete' }), update: async () => {}, remove: async () => {} };
  chrome.scripting = { executeScript: async () => { throw new Error('should not search'); } };
  const r = await B.lookup(ctxB);
  assert.equal(tabs, 0, 'no Apollo tab opened');
  assert.equal(r.ok, true); assert.equal(r.remembered, true);
  assert.equal(r.results[0].email, 'jane@stripe.com');
  assert.match(r.trace[0], /^Used Jane Doe, found at Stripe on .* No search, no credit\./);
  assert.ok(r.results[0].matchReasons.some((m) => /no new search or credit/.test(m)));
});
test('...but only when they fit THIS job', async () => {
  store = {};
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  await B.rememberPeople(ctxA, [jane]);
  // A technical recruiter is not the contact for a sales role.
  assert.equal((await B.recallPeople({ ...ctxB, title: 'Enterprise Account Executive' })).length, 0);
  // Nor someone at another employer's domain.
  assert.equal((await B.recallPeople({ ...ctxB, domain: 'stripe-partners.com' })).length, 0);
  // Nor for a job in another country.
  assert.equal((await B.recallPeople({ ...ctxB, location: 'Tokyo, Japan' })).length, 0);
});
test('...and are forgotten after 90 days', async () => {
  store = {};
  await B.rememberPeople(ctxA, [jane]);
  const k = Object.keys(store.jg_apollo_company_contacts)[0];
  store.jg_apollo_company_contacts[k][0].at = Date.now() - 91 * DAY;
  assert.equal((await B.recallPeople(ctxB)).length, 0);
});
test('a person with no work email is never remembered', async () => {
  store = {};
  await B.rememberPeople(ctxA, [{ ...jane, email: '' }]);
  assert.equal(store.jg_apollo_company_contacts, undefined);
});

const places = (loc) => B.searchUrls({ company: 'Stripe', title: 'Senior Software Engineer', location: loc })
  .map((u) => decodeURIComponent(((u.match(/personLocations%5B%5D=([^&]*)/) || [, 'world'])[1])).replace(/\+/g, ' '));
test('in big countries the city is searched first, then the country, then everywhere', () => {
  assert.deepEqual([...new Set(places('New York, NY, United States'))], ['New York', 'United States', 'world']);
  assert.deepEqual([...new Set(places('London, England, United Kingdom'))], ['London', 'United Kingdom', 'world']);
  assert.deepEqual([...new Set(places('Berlin, Germany'))], ['Berlin', 'Germany', 'world']);
});
test('...and elsewhere, or when remote, nothing changes', () => {
  assert.deepEqual([...new Set(places('Dublin, Ireland'))], ['Ireland', 'world']);
  assert.deepEqual([...new Set(places('Remote - United States'))], ['United States', 'world']);
  assert.deepEqual([...new Set(places('United States'))], ['United States', 'world']);
});
