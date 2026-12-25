// Citi Workday live test, 25 Dec 2026: "How Did You Hear About Us?" came
// back as "104 Job Board (Taiwan)". Looking for LinkedIn, the folder walk
// took that row for the "Job Board" folder; its click ticked it and it
// counted as done.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
function page() {
  const dom = new JSDOM(`<!doctype html><body><div data-automation-id="formField-source"><label>How Did You Hear About Us?*</label>
    <div><input data-automation-id="searchBox" id="s"></div><ul id="chips"></ul></div><div id="list" role="listbox"></div></body>`,
    { url: 'https://citi.wd5.myworkdayjobs.com/en-US/2/job/Dublin/X_1/apply/applyManually', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.document.elementFromPoint = () => null;
  w.chrome = { storage: { local: { get: (k, cb) => { if (cb) cb({}); return Promise.resolve({}); }, set: async () => {} } }, runtime: {} };
  for (const f of ['autofill-core.js', 'workday-engine.js', 'workday-steps.js']) w.eval(read(f));
  const d = w.document, list = d.getElementById('list'), chips = d.getElementById('chips'), s = d.getElementById('s');
  const pick = (label) => { if (![...chips.children].some((li) => li.textContent === label)) chips.insertAdjacentHTML('beforeend', '<li data-automation-id="selectedItem"><span>' + label + '</span><button data-automation-id="DELETE_charm" aria-label="remove"></button></li>'); };
  chips.addEventListener('click', (e) => { if (e.target.matches('button')) e.target.closest('li').remove(); });
  const row = (label, leaf, onPick) => {
    const li = d.createElement('div');
    li.setAttribute('role', 'option');
    li.innerHTML = (leaf ? '<input type="checkbox">' : '') + '<div data-automation-id="promptOption">' + label + '</div>';
    li.addEventListener('click', () => (leaf ? pick(label) : onPick()));
    return li;
  };
  const show = (rows) => { list.innerHTML = ''; rows.forEach((r) => list.appendChild(r)); };
  const ALL = ['104 Job Board (Taiwan)', 'Citi Jobs Career Site', 'Employee Referral', 'Facebook'];
  const top = () => show(ALL.map((l) => row(l, true)));
  // Workday's search: the rows holding every word typed.
  s.addEventListener('input', () => {
    if (!s.value) return top();
    const words = s.value.toLowerCase().split(/\s+/).filter(Boolean);
    show(ALL.filter((l) => words.every((x) => l.toLowerCase().includes(x))).map((l) => row(l, true)));
  });
  s.addEventListener('click', () => { if (!s.value) top(); });
  return { w, c: d.querySelector('[data-automation-id="formField-source"]') };
}
const elsewhere = (x) => /\((?!.*(?:global|ireland))[^)]+\)\s*$/i.test(x);
test('looking for LinkedIn through the folders ticks no other board', async () => {
  const { w, c } = page();
  const D = w.JGWorkdayDom;
  const ok = await D.multiselectPick(c, 'LinkedIn', { min: 0.7, via: ['Social Media', 'Job Board'] });
  assert.strictEqual(ok, false);
  assert.strictEqual([...D.selectedItems(c)].length, 0, [...D.selectedItems(c)].join(','));
});
test('the careers site is taken, and a foreign job board never is', async () => {
  const { w, c } = page();
  const D = w.JGWorkdayDom;
  const accept = (want, x) => D.similarity(want, x) >= 0.7 && !elsewhere(x);
  assert.strictEqual(await D.multiselectPick(c, 'Job Board', { min: 0.7, accept }), false);
  assert.strictEqual(await D.multiselectPick(c, 'Career Site', { min: 0.7, accept }), true);
  assert.strictEqual([...D.selectedItems(c)].join('|'), 'Citi Jobs Career Site');
});
test('the first-choice fallback skips a foreign job board', async () => {
  const { w, c } = page();
  const D = w.JGWorkdayDom;
  assert.strictEqual(await D.multiselectPick(c, '', { min: 1.1, fallbackFirst: true, avoid: elsewhere }), true);
  assert.ok(![...D.selectedItems(c)].includes('104 Job Board (Taiwan)'));
});
