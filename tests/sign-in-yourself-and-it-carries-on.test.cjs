const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8').replace(/\r\n/g, '\n');
const at = src.indexOf('  async resumeAfterSignIn() {'), body = src.slice(at, src.indexOf('\n  }\n', at) + 4);
const run = async ({ mark, url = 'https://acme.wd1.myworkdayjobs.com/en-US/X/job/Dublin/Eng_R-1/apply', active = true, pw = false }) => {
  let filled = 0; const store = { jg_resume_apply: mark }; let moved = '';
  const chrome = { storage: { local: { get: async () => store, remove: async () => { delete store.jg_resume_apply; } } },
    tabs: { get: async () => ({ id: 7, active, url: moved || url, status: 'complete' }), update: async (_, o) => { moved = o.url; } },
    scripting: { executeScript: async () => [{ result: pw }] } };
  const o = new Function('chrome', 'return ({' + body.trim() + '})')(chrome);
  Object.assign(o, { session: {}, detectCurrentJob: async () => {}, fillFormAfterTailor: async () => { filled++; } });
  await o.resumeAfterSignIn(); await o.resumeAfterSignIn();
  return { filled, moved, left: !!store.jg_resume_apply };
};
const M = (o) => Object.assign({ tabId: 7, url: 'https://acme.wd1.myworkdayjobs.com/en-US/X/job/Dublin/Eng_R-1', at: Date.now() }, o);
test('signed in: it carries on, once', async () => assert.deepEqual(await run({ mark: M() }), { filled: 1, moved: '', left: false }));
test('left on Candidate Home: the job is opened first', async () => { const r = await run({ mark: M(), url: 'https://acme.wd1.myworkdayjobs.com/en-US/X/userHome' }); assert.equal(r.filled, 1); assert.equal(r.moved, M().url); });
test('still on the sign-in, or another site or tab: nothing starts', async () => {
  assert.equal((await run({ mark: M(), pw: true })).filled, 0);
  assert.equal((await run({ mark: M(), url: 'https://other.wd1.myworkdayjobs.com/en-US/X/job/a/b/apply' })).filled, 0);
  assert.equal((await run({ mark: M(), active: false })).filled, 0);
});
test('over an hour old, or nothing waiting: nothing starts', async () => {
  assert.equal((await run({ mark: M({ at: Date.now() - 2 * 3600000 }) })).filled, 0);
  assert.equal((await run({})).filled, 0);
});
