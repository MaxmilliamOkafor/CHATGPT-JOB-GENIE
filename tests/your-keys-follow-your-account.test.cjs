// YOUR LEADOCEAN AND FLOW KEYS FOLLOW YOUR ACCOUNT.
// A key saved while signed in is kept against the account (one row per
// service, readable only by that account), and a fresh install that signs
// in gets it back without pasting. The network is replaced by a recorder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mem = {};
global.window = global;
global.chrome = { storage: { local: { get: async (ks) => Object.fromEntries(ks.map((k) => [k, mem[k]])), set: async (o) => { Object.assign(mem, o); } } } };
require('../flow-linkedin.js');
require('../leadocean.js');
const K = require('../key-sync.js');

const LO = 'lo_live_' + 'x'.repeat(32);
const LO2 = 'lo_live_' + 'y'.repeat(32);
const FLOW = 'flow_live_' + 'a'.repeat(32);
const SESSION = { access_token: 'tok', user: { id: 'user-1' } };

/** A stand-in for the table: rows by provider, and every call recorded. */
function table(opts = {}) {
  const rows = Object.assign({}, opts.rows);
  const calls = [];
  K._setFetch(async (url, init) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, url, path: u.pathname, q: u.searchParams, body, auth: init.headers.Authorization });
    if (opts.status) return { ok: false, status: opts.status, json: async () => ({}) };
    if (init.method === 'GET') return { ok: true, status: 200, json: async () => Object.entries(rows).map(([provider, api_key]) => ({ provider, api_key })) };
    if (init.method === 'POST') { rows[body.provider] = body.api_key; return { ok: true, status: 201, json: async () => null }; }
    if (init.method === 'DELETE') { delete rows[u.searchParams.get('provider').replace('eq.', '')]; return { ok: true, status: 204, json: async () => null }; }
    return { ok: false, status: 400, json: async () => ({}) };
  });
  return { rows, calls };
}
const reset = (extra) => { for (const k of Object.keys(mem)) delete mem[k]; Object.assign(mem, extra || {}); };

test('a fresh install that signs in gets both keys back without pasting', async () => {
  reset({ ats_session: SESSION });
  const t = table({ rows: { leadocean: LO, flow: FLOW } });
  const r = await K.pull();
  assert.deepEqual(r.restored.sort(), ['flow', 'leadocean']);
  assert.equal(mem.leadocean.apiKey, LO);
  assert.equal(mem.flow_linkedin.apiKey, FLOW);
  assert.equal(mem.leadocean.enabled, true);
  assert.deepEqual(await K.state(), { leadocean: 'account', flow: 'account' });
  assert.ok(t.calls.every((c) => c.method === 'GET'), 'nothing is written when the account already has them');
});

test('a key already on this device is saved to the account, and is never replaced by the account copy', async () => {
  reset({ ats_session: SESSION, leadocean: { apiKey: LO2, enabled: false } });
  const t = table({ rows: { leadocean: LO } });
  await K.pull();
  assert.equal(mem.leadocean.apiKey, LO2, 'the key typed here stays');
  assert.equal(mem.leadocean.enabled, false, 'and so does its switch');
  assert.equal(t.rows.leadocean, LO2, 'the account now holds the same one');
  const post = t.calls.find((c) => c.method === 'POST');
  assert.equal(post.body.user_id, 'user-1');
  assert.equal(post.q.get('on_conflict'), 'user_id,provider');
  assert.equal(post.auth, 'Bearer tok');
});

test('the key is never in a URL, and only your own rows are asked for', async () => {
  reset({ ats_session: SESSION, leadocean: { apiKey: LO }, flow_linkedin: { apiKey: FLOW } });
  const t = table();
  await K.pull();
  await K.remove('flow');
  for (const c of t.calls) {
    assert.ok(!c.url.includes(LO) && !c.url.includes(FLOW), c.url);
    assert.ok(c.path.endsWith('/rest/v1/user_integration_keys'));
    if (c.method !== 'POST') assert.equal(c.q.get('user_id'), 'eq.user-1');
  }
  assert.ok(!('flow' in t.rows), 'Clear removes the account copy');
});

test('signed out: nothing is sent, and it says the key is on this device only', async () => {
  reset({ leadocean: { apiKey: LO } });
  const t = table();
  const r = await K.pull();
  assert.equal(r.ok, false);
  assert.equal(await K.push('leadocean'), false);
  assert.equal(t.calls.length, 0);
  assert.equal((await K.state()).leadocean, 'signed-out');
  assert.equal(mem.leadocean.apiKey, LO);
});

test('the website has no table yet: the key stays on this device and nothing throws', async () => {
  reset({ ats_session: SESSION, leadocean: { apiKey: LO } });
  table({ status: 404 });
  const r = await K.pull();
  assert.deepEqual(r, { ok: false, reason: 'no-table' });
  assert.equal(await K.push('leadocean'), false);
  assert.equal(mem.leadocean.apiKey, LO);
  assert.equal((await K.state()).leadocean, 'device');
});

test('something in the table that is not a key is not saved as one', async () => {
  reset({ ats_session: SESSION });
  table({ rows: { leadocean: 'not a key', flow: '', other: LO } });
  const r = await K.pull();
  assert.deepEqual(r.restored, []);
  assert.equal(mem.leadocean, undefined);
  assert.equal(mem.flow_linkedin, undefined);
});

test('wired in: loaded after both services, signing out never deletes the account copy, no key in the code', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
  assert.ok(html.indexOf('src="leadocean.js"') < html.indexOf('src="key-sync.js"'));
  assert.ok(html.indexOf('src="flow-linkedin.js"') < html.indexOf('src="key-sync.js"'));
  const src = fs.readFileSync(path.join(root, 'key-sync.js'), 'utf8');
  // The account copy is deleted in one place only: the Clear button.
  assert.equal((src.match(/remove\(p\)/g) || []).length, 1);
  assert.match(src, /clear\.addEventListener\('click', \(\) => \{ remove\(p\)/);
  assert.ok(!/console\.(log|warn|error)/.test(src), 'nothing is logged from this file');
  assert.ok(!/(?:lo|flow)_live_[A-Za-z0-9]{16,}/.test(src));
});
