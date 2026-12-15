// AlphaSense (8 Dec 2026): popup opened on a job whose CV and letter were
// already tailored and attached, and showed "Tailoring... Step 2/3" again.
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const m = src.match(/  async alreadyDoneFor\(rawUrl\) \{[\s\S]*?\n  \}\n/);
assert(m, 'alreadyDoneFor exists');
let store = {};
global.chrome = { storage: { local: { get: async () => store } } };
const Cls = eval('(class { ' + m[0] + ' })');
const URL1 = 'https://job-boards.greenhouse.io/alphasense/jobs/8976035002';
let pass = 0;
(async () => {
  const p = new Cls(); p.generatedDocuments = {}; // popup just opened: nothing in memory
  store = { jg_last_tailored_for: { url: URL1, at: Date.now() - 60000 }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await p.alreadyDoneFor(URL1 + '#/'), 'tailored'); pass++;
  assert.strictEqual(await p.alreadyDoneFor(URL1 + '/apply?gh_src=1'), 'tailored'); pass++;
  store.jg_last_tailored_for.at = Date.now() - 31 * 60000;
  assert.strictEqual(await p.alreadyDoneFor(URL1), ''); pass++;
  store = { jg_submitted: { [URL1]: Date.now() } };
  assert.strictEqual(await p.alreadyDoneFor(URL1 + '#/'), 'submitted'); pass++;
  store = { jg_last_tailored_for: { url: 'https://job-boards.greenhouse.io/other/jobs/1', at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await p.alreadyDoneFor(URL1), ''); pass++;
  // Both trigger paths use it.
  assert((src.match(/alreadyDoneFor\(/g) || []).length >= 3); pass++;
  assert(/pending_extract_apply'\]\);\n(?:\s+const pendUrl = [^\n]+\n)?\s+const done = await this\.alreadyDoneFor/.test(src)); pass++;
  console.log('popup-no-retailor-after-done: ' + pass + '/7 passed');
})().catch((e) => { console.error(e); process.exit(1); });
