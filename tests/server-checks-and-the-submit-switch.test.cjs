// WHO MAY CALL, WHOSE ROW, AND THE SUBMIT SWITCH (3.13.74).
//
// extract-skills-evidence spent the model credit for anyone holding the
// public key; the two email functions marked an application as emailed by id
// alone; and "Submit for me" was read by the driver with no switch to set it.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const mod = require('node:module');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
const COPIES = ['website/supabase/functions', 'functions'];

// The function's own code, run with a stand-in for sign-in and the model.
function load(file) {
  const js = mod.stripTypeScriptTypes(read(file)).replace(/^import .*$/gm, '');
  let handler, modelCalls = 0;
  const env = { SUPABASE_URL: 'http://x', SUPABASE_ANON_KEY: 'public', OPENAI_API_KEY: 'k' };
  const createClient = () => ({ auth: { getUser: async (tok) => (tok === 'member'
    ? { data: { user: { id: 'u1' } }, error: null } : { data: { user: null }, error: { message: 'bad' } }) } });
  const fakeFetch = async () => { modelCalls++; return new Response(JSON.stringify({ choices: [{ message: { content: '{"skills":[]}' } }] })); };
  new Function('Deno', 'createClient', 'corsHeaders', 'EXTRACTION_SPEC', 'fetch', js)(
    { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, createClient, {}, 'spec', fakeFetch);
  const call = (token) => handler(new Request('http://x/', { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: JSON.stringify({ jobDescription: 'Data analyst. SQL and Python are required for this role in Dublin.' }) }));
  return { call, calls: () => modelCalls };
}

for (const root of COPIES) {
  test(root + ': skill extraction is for a signed-in person', { skip: !mod.stripTypeScriptTypes }, async () => {
    const f = load(root + '/extract-skills-evidence/index.ts');
    assert.equal((await f.call('')).status, 401);
    assert.equal((await f.call('public')).status, 401);
    assert.equal(f.calls(), 0, 'the model was paid for without a sign-in');
    assert.equal((await f.call('member')).status, 200);
    assert.equal(f.calls(), 1);
  });
  for (const fn of ['send-email-resend', 'process-email']) {
    test(root + '/' + fn + ': only your own application is marked as emailed', () => {
      assert.match(read(root + '/' + fn + '/index.ts'),
        /\.update\(\{ email_sent: true[^}]*\}\)\s*\.eq\("id", applicationId\)\s*\.eq\("user_id", userId\)/);
    });
  }
}

test('Submit for me: a switch, on until you turn it off, that the driver reads', () => {
  const ui = read('apply-for-me-ui.js');
  assert.match(ui, /sub\.id = 'jgAutoSubmit'/);
  assert.match(ui, /sub\.checked = \(await chrome\.storage\.local\.get\(\['jg_auto_submit'\]\)\)\.jg_auto_submit !== false/);
  assert.match(ui, /set\(\{ jg_auto_submit: sub\.checked \}\)/);
  assert.match(read('apply-driver.js'), /K_AUTO = 'jg_auto_submit'/);
});
