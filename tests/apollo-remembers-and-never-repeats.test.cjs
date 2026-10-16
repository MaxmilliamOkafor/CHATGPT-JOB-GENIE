// Apollo, three ways better:
//  1. one note per PERSON, ever, whatever the role (a hiring inbox: one per 30 days),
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

test('the same person is never emailed twice, for any role, ever', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(3), to: 'jane@stripe.com', name: 'Jane Doe', title: 'Backend Engineer', company: 'Stripe' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'jane@stripe.com', jobKey: 'stripe-2|jane@stripe.com' });
  assert.equal(p.skip, true);
  assert.match(p.reasons[0], /^Already contacted Jane Doe for the Backend Engineer role on \d\d\/\d\d\/\d{4} - one note per person, ever/);
  store.followup_sent_log['stripe-1|jane@stripe.com'].at = ago(400);
  assert.equal((await F.checkSendPolicy({ company: 'Stripe', email: 'jane@stripe.com', jobKey: 'stripe-3|jane@stripe.com' })).skip, true, 'a year later is still twice');
});
test('...a note opened in Gmail counts too', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(1), email: 'jane@stripe.com', company: 'Stripe', via: 'compose' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'Jane@Stripe.com', jobKey: 'stripe-2|jane@stripe.com' });
  assert.equal(p.skip, true);
});
test('...a hiring inbox (careers@) may hear about a new role after 30 days', async () => {
  store = { followup_sent_log: { 'stripe-1|careers@stripe.com': { at: ago(3), to: 'careers@stripe.com', title: 'Backend Engineer', company: 'Stripe' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'careers@stripe.com', jobKey: 'stripe-2|careers@stripe.com' });
  assert.equal(p.skip, true);
  assert.ok(Math.abs(p.nextEligibleAt - (Date.now() + 27 * DAY)) < DAY, 'eligible again 30 days after the last note');
  store.followup_sent_log['stripe-1|careers@stripe.com'].at = ago(31);
  assert.equal((await F.checkSendPolicy({ company: 'Stripe', email: 'careers@stripe.com', jobKey: 'stripe-2|careers@stripe.com' })).skip, false);
});
test('...someone else there: the company rules apply as before, and everyone written to is listed', async () => {
  store = { followup_sent_log: { 'stripe-1|jane@stripe.com': { at: ago(2), to: 'jane@stripe.com', name: 'Jane Doe', title: 'Backend Engineer', company: 'Stripe' } } };
  const p = await F.checkSendPolicy({ company: 'Stripe', email: 'sam@stripe.com', jobKey: 'stripe-3|sam@stripe.com' });
  assert.equal(p.skip, false);
  assert.deepEqual(p.people, ['jane@stripe.com']);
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

// ---- someone written to with no reply is not tried again --------------
test('a remembered person written to before is not reused: someone else is found', async () => {
  store = {};
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  await B.rememberPeople(ctxA, [jane]);
  assert.equal((await B.recallPeople({ ...ctxB, avoid: ['jane@stripe.com'] })).length, 0);
  let tabs = 0, revealed = [], url = '';
  const sam = { id: '#/people/sam', name: 'Sam Kelly', title: 'Technical Recruiter', company: 'Stripe', location: 'Dublin, Ireland', canReveal: true };
  const rows = [{ ...jane, email: '', canReveal: true }, sam];
  chrome.tabs = { create: async (p) => { tabs++; url = p.url; return { id: 7 }; }, get: async () => ({ url, status: 'complete' }), update: async (_, p) => { url = p.url; }, remove: async () => {} };
  chrome.scripting = { executeScript: async ({ args }) => {
    if (args[0] === 'reveal') { revealed.push(args[1].id); return [{ result: { clicked: true } }]; }
    if (args[0] === 'hover') return [{ result: {} }];
    return [{ result: { ready: true, rows: rows.map((p) => ({ ...p, email: revealed.includes(p.id) ? p.id.split('/').pop() + '@stripe.com' : '', verified: true })) } }];
  } };
  const r = await B.lookup({ ...ctxB, avoid: ['jane@stripe.com'] });
  assert.equal(tabs, 1, 'a fresh search');
  assert.deepEqual(revealed, ['#/people/sam'], 'no credit on Jane, one on Sam');
  assert.equal(r.results[0].email, 'sam@stripe.com');
  assert.ok(r.trace.some((x) => /Not choosing jane@stripe\.com: written to before with no reply/.test(x)));
});

const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('the follow-up passes who was written to, and stops when one of them replied', () => {
  const pop = src('popup.js');
  assert.match(pop, /MailboxCodes\.repliedSince\(\{ email: to, since: h\.at \}\)/);
  assert.match(pop, /replied to you on '[\s\S]{0,120}so you are already in touch\. Mention this role in that conversation instead\. Apollo was not used\./);
  assert.match(pop, /avoid: \(this\._apolloAvoid \|\| \[\]\)\.slice\(0, 20\)/);
  assert.match(src('background.js'), /ctx\.avoid = \(Array\.isArray\(message\.context\?\.avoid\)/);
});

test('a reply is a real reply: an out-of-office is not', async () => {
  const sess = {};
  global.chrome = { storage: { local: { get: async (k) => ({ jg_mail_ro_enabled: true }), set: async () => {} },
    session: { get: async () => ({ jg_mail_ro_token: { token: 't', exp: Date.now() + 3600000 } }), set: async () => {}, remove: async () => {} } } };
  delete require.cache[require.resolve('../mailbox-codes.js')];
  const M = require('../mailbox-codes.js');
  const msgs = { a: { internalDate: String(Date.now()), snippet: 'I am out of the office until Monday', payload: { headers: [{ name: 'Subject', value: 'Automatic reply: Application' }] } },
    b: { internalDate: String(Date.now()), snippet: 'Thanks Max, happy to chat', payload: { headers: [{ name: 'Subject', value: 'Re: Backend Engineer' }] } } };
  let asked = '';
  global.fetch = async (u) => ({ json: async () => {
    if (/\/messages\?/.test(u)) { asked = decodeURIComponent(u); return { messages: list.map((id) => ({ id })) }; }
    return msgs[u.match(/messages\/(\w+)/)[1]];
  } });
  let list = ['a'];
  let r = await M.repliedSince({ email: 'jane@stripe.com', since: ago(3) });
  assert.equal(r.replied, false, 'an out-of-office is not a reply');
  assert.match(asked, /q=from:jane@stripe\.com -in:sent after:\d+/);
  list = ['a', 'b'];
  r = await M.repliedSince({ email: 'jane@stripe.com', since: ago(3) });
  assert.equal(r.replied, true);
  global.chrome.storage.local.get = async () => ({ jg_mail_ro_enabled: false });
  assert.equal((await M.repliedSince({ email: 'jane@stripe.com', since: ago(3) })).reason, 'not-connected');
});

// ---- the employer's website first ------------------------------------
test('with the employer website known, Apollo searches by it first', () => {
  const u = B.searchUrls({ company: 'Stripe', title: 'Senior Software Engineer', location: 'Dublin, Ireland', domain: 'https://careers.stripe.com/jobs' });
  const byDomain = u.filter((x) => /qOrganizationDomainsList%5B%5D=stripe\.com/.test(x)).length;
  assert.ok(byDomain >= 2, 'searched by the website');
  assert.ok(u.slice(0, byDomain).every((x) => /qOrganizationDomainsList/.test(x)), 'the website searches come first');
  assert.doesNotMatch(u[byDomain], /qOrganizationDomainsList/);
  // The hiring manager's titles are asked for first, not after the recruiters.
  assert.doesNotMatch(decodeURIComponent(u[0]), /recruit|talent/i);
  assert.match(decodeURIComponent(u[1]), /recruit/i);
  assert.equal(B.employerDomain('job-boards.greenhouse.io'), '', 'a job board is never the employer');
  assert.equal(B.searchUrls({ company: 'Stripe', title: 'Engineer', location: 'Dublin, Ireland', domain: 'jobs.lever.co' }).some((x) => /Domains/.test(x)), false);
});
test('...and if Apollo drops that search, it falls back to the name at once and for a week', async () => {
  store = {};
  global.chrome = { storage: { local: {
    get: (keys, cb) => { const ks = typeof keys === 'string' ? [keys] : keys; const r = Object.fromEntries(ks.map(k => [k, store[k]])); cb?.(r); return Promise.resolve(r); },
    set: (obj, cb) => { Object.assign(store, obj); cb?.(); return Promise.resolve(); },
  } } };
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  let url = '', domainVisits = 0;
  const sam = { id: '#/people/sam', name: 'Sam Kelly', title: 'Technical Recruiter', company: 'Stripe', location: 'Dublin, Ireland', email: 'sam@stripe.com', verified: true };
  chrome.tabs = { create: async (p) => ({ id: 3 }), get: async () => ({ url: url || 'https://app.apollo.io/#/people', status: 'complete' }), update: async (_, p) => { url = p.url; }, remove: async () => {} };
  chrome.scripting = { executeScript: async ({ args }) => {
    if (/Domains/.test(url)) { domainVisits++; return [{ result: { rows: [], ready: false, mismatch: true } }]; }
    if (args[0] === 'hover') return [{ result: {} }];
    return [{ result: { ready: true, rows: [sam] } }];
  } };
  const r = await B.lookup({ ...ctxB, url: 'https://stripe.com/jobs/9' });
  assert.equal(r.results[0].email, 'sam@stripe.com');
  assert.ok(r.trace.some((x) => /does not search by website here; searched by name/.test(x)), JSON.stringify(r.trace));
  assert.ok(store[B.DOMAIN_OFF] > 0, 'remembered for a week');
  const visits = domainVisits;
  store[B.PEOPLE] = {};   // a real search this time, not the remembered recruiter
  let searched = 0;
  const realStep = chrome.scripting.executeScript;
  chrome.scripting.executeScript = async (a) => { searched++; return realStep(a); };
  await B.lookup({ ...ctxB, url: 'https://stripe.com/jobs/10', title: 'Staff Software Engineer' });
  assert.ok(searched > 0, 'it searched');
  assert.equal(domainVisits, visits, 'not tried again');
});
