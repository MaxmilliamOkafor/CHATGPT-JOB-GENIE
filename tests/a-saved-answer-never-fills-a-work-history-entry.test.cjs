// Fidelity Workday live test, 25 Dec 2026: every Work Experience "Job Title"
// read "Principal Product Manager" and Solim Health's dates read 04/2019,
// because the shared answer bank (afc_bank) held "job title", "month" and
// "year" typed on another form weeks earlier, and the coordinator swapped
// Job Genie's own values for them. Since Jobright v17.93 the shared file
// keeps no answers at all (the bank could hold card numbers); Job Genie and
// OptimHire now carry the same file, and the old bank is deleted on load.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(DIR, 'autofill-coordinator.js'), 'utf8');
const PAGE = 'https://fmr.wd1.myworkdayjobs.com/en-US/targeted/job/Dublin/Principal-Software-Engineer_2138409/apply/applyManually';
const HTML = `<body>
 <div role="group" aria-labelledby="Work-Experience-2-panel"><h4 id="Work-Experience-2-panel">Work Experience 2</h4>
  <div data-automation-id="formField-jobTitle"><label for="workExperience-19--jobTitle">Job Title*</label><input id="workExperience-19--jobTitle" type="text"></div>
  <div data-automation-id="formField-companyName"><label for="workExperience-19--companyName">Company*</label><input id="workExperience-19--companyName" type="text"></div>
  <div id="hiddenDateValueId-workExperience-19--startDate"><input id="m1" aria-label="Month" type="text"><input id="y1" aria-label="Year" type="text"></div>
 </div>
 <div><label for="m2">Month</label><input id="m2" type="text"></div>
 <div><label for="pref">Preferred first name</label><input id="pref" type="text"></div>
 <div><label for="auth">Are you authorised to work in the country in which this role is located?</label><input id="auth" type="text"></div>
 <div><label for="notice">What is your notice period?</label><input id="notice" type="text"></div>
</body>`;
const OLD_BANK = {
  'job title': { v: 'Principal Product Manager', by: 'you', t: 1 },
  'jobtitle': { v: 'Principal Product Manager', by: 'jobgenie', t: 1 },
  'company': { v: 'Citi', by: 'you', t: 1 },
  'month': { v: '04', by: 'you', t: 1 },
  'year': { v: '2019', by: 'you', t: 1 },
  'preferred first name': { v: 'Max', by: 'you', t: 1 },
  'are you authorised to work in the country in which this role is located': { v: 'No', by: 'you', t: 1 },
  'cards 46bf994f a9a2 4257 field0': { v: 'Yes', by: 'you', t: 1 },
};
async function page(bank) {
  const dom = new JSDOM(HTML, { url: PAGE, runScripts: 'outside-only' });
  const w = dom.window;
  const store = { afc_bank: JSON.parse(JSON.stringify(bank)) };
  w.chrome = { runtime: { getManifest: () => ({ name: 'Job Genie - Smart CV' }), lastError: null },
    storage: { local: { get: (k, cb) => cb({ [k]: store[k] }), set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); cb && cb(); }, remove: (k, cb) => { delete store[k]; cb && cb(); } }, onChanged: { addListener() {} } } };
  if (!('innerText' in w.HTMLElement.prototype)) Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  w.eval(SRC);
  await new Promise((r) => setTimeout(r, 50));
  return { w, d: w.document, store };
}
const put = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; return el.value; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('a Work Experience title keeps the title Job Genie types', async () => {
  const { w } = await page(OLD_BANK);
  assert.strictEqual(put(w, 'workExperience-19--jobTitle', 'AI Product Manager'), 'AI Product Manager');
  assert.strictEqual(put(w, 'workExperience-19--companyName', 'Solim Health'), 'Solim Health');
  w.close();
});
test('the entry dates keep the real month and year', async () => {
  const { w } = await page(OLD_BANK);
  assert.strictEqual(put(w, 'm1', '08'), '08');
  assert.strictEqual(put(w, 'y1', '2022'), '2022');
  assert.strictEqual(put(w, 'm2', '12'), '12', 'a bare "Month" anywhere is never one answer');
  w.close();
});
test('an answer typed on another site is never typed here', async () => {
  const { w } = await page(OLD_BANK);
  assert.strictEqual(put(w, 'pref', 'Maxmilliam'), 'Maxmilliam');
  assert.strictEqual(put(w, 'auth', 'Yes'), 'Yes');
  w.close();
});
test('the old saved bank is deleted', async () => {
  const { w, store } = await page(OLD_BANK);
  await wait(50);
  assert.strictEqual(store.afc_bank, undefined);
  w.close();
});
test('typing saves nothing', async () => {
  const { w, store } = await page({});
  put(w, 'notice', '1 month');
  w.document.getElementById('notice').dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(2000);
  assert.strictEqual(store.afc_bank, undefined);
  assert.ok(!String(w.document.documentElement.getAttribute('data-afc-msg') || '').includes('1 month'));
  w.close();
});
test('the three tools carry the same rules', () => {
  assert.ok(!/afc_bank", ?\{|function remember\(|function consistent\(/.test(SRC));
});
