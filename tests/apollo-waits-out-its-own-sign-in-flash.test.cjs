// APOLLO WAITS OUT ITS OWN SIGN-IN FLASH.
//
// 2 Nov: every follow-up said "Sign in to Apollo once" and no one was
// found. The lookup ended on the first sign of Apollo's sign-in page, and
// a freshly opened Apollo tab can pass through it while it restores your
// session. Now only a sign-in page still there after a few seconds means
// you are signed out.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'contact-enrichment.js'), 'utf8'));
const B = require('../apollo-browser.js');
const E = global.ContactEnrichment;
const ctx = { company: 'Acme', title: 'Platform Engineer', location: 'Dublin, Ireland', domain: 'acme.test', url: 'https://jobs.acme.test/123' };

function fakeChrome(answer) {
  const store = {};
  let url = '', calls = 0;
  global.chrome = {
    storage: { local: {
      get: (keys, cb) => { const r = typeof keys === 'string' ? { [keys]: store[keys] } : Object.fromEntries([].concat(keys).map((k) => [k, store[k]])); cb?.(r); return Promise.resolve(r); },
      set: (o, cb) => { Object.assign(store, o); cb?.(); return Promise.resolve(); },
    } },
    tabs: { create: async (p) => { url = p.url; return { id: 7 }; }, get: async () => ({ url, status: 'complete' }), update: async (_, p) => { url = p.url; }, remove: async () => {} },
    scripting: { executeScript: async ({ args }) => [{ result: answer(args, ++calls) }] },
  };
}
const person = { id: '#/people/1', name: 'Aoife Byrne', company: 'Acme', title: 'Technical Recruiter', location: 'Dublin, Ireland', email: 'aoife@acme.test', verified: true };

test('a sign-in page that clears after a moment does not stop the lookup', async () => {
  fakeChrome((args, n) => (n <= 2 ? { reason: 'apollo-login-required' } : { ready: true, rows: [person] }));
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  const r = await B.lookup({ ...ctx, jobId: 'flash' });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.results[0].email, 'aoife@acme.test');
});

test('a sign-in page that stays means you are signed out', async () => {
  fakeChrome(() => ({ reason: 'apollo-login-required' }));
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  const started = Date.now();
  const r = await B.lookup({ ...ctx, jobId: 'signed-out' });
  assert.equal(r.reason, 'apollo-login-required');
  assert.ok(Date.now() - started < 20000, 'gave up within the grace period and one poll');
});
