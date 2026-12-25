// Fidelity Workday live test, 25 Dec 2026: every Work Experience "Job Title"
// read "Principal Product Manager" and Solim Health's dates read 04/2019,
// because the shared answer bank (afc_bank) held "job title", "month" and
// "year" typed on another form weeks earlier, and the coordinator swapped
// Job Genie's own values for them. Entry fields and bare date/title labels
// are never shared; answers that depend on the job are shared on that page only.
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
    storage: { local: { get: (k, cb) => cb({ [k]: store[k] }), set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); cb && cb(); } }, onChanged: { addListener() {} } } };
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
test('a profile answer you gave is still used everywhere', async () => {
  const { w } = await page(OLD_BANK);
  assert.strictEqual(put(w, 'pref', 'Maxmilliam'), 'Max');
  w.close();
});
test('an answer about one job is not carried to another job', async () => {
  const { w } = await page(OLD_BANK);
  assert.strictEqual(put(w, 'auth', 'Yes'), 'Yes');
  w.close();
});
test('an answer about this job from a higher-ranked tool on this page is shared', async () => {
  const { w, d } = await page({});
  const send = (o) => { d.documentElement.setAttribute('data-afc-msg', JSON.stringify(o)); w.dispatchEvent(new w.Event('afc:answer')); };
  send({ key: 'what is your notice period', v: '1 month', by: 'jobright', h: 'fmr.wd1.myworkdayjobs.com' + new w.URL(PAGE).pathname });
  assert.strictEqual(put(w, 'notice', '4 weeks'), '1 month');
  w.close();
  const p2 = await page({});
  p2.d.documentElement.setAttribute('data-afc-msg', JSON.stringify({ key: 'what is your notice period', v: '1 month', by: 'jobright', h: 'other.example/job/1' }));
  p2.w.dispatchEvent(new p2.w.Event('afc:answer'));
  assert.strictEqual(put(p2.w, 'notice', '4 weeks'), '4 weeks');
  p2.w.close();
});
test('old entry and job answers are cleared from the saved bank', async () => {
  const { w, store } = await page(OLD_BANK);
  await wait(1700);
  const k = Object.keys(store.afc_bank);
  for (const bad of ['job title', 'jobtitle', 'company', 'month', 'year', 'are you authorised to work in the country in which this role is located', 'cards 46bf994f a9a2 4257 field0']) assert.ok(!k.includes(bad), bad + ' still saved');
  assert.ok(k.includes('preferred first name'));
  w.close();
});
test('typing in an entry saves nothing to the bank', async () => {
  const { w, store } = await page({});
  put(w, 'workExperience-19--jobTitle', 'Software Engineer');
  put(w, 'm1', '01');
  put(w, 'pref', 'Maxmilliam');
  await wait(2400);
  const k = Object.keys(store.afc_bank || {});
  assert.ok(!k.includes('job title') && !k.includes('month'), k.join(','));
  assert.ok(k.includes('preferred first name'), k.join(','));
  w.close();
});
