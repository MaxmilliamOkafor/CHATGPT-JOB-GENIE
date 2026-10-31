// THE WORKDAY GUIDE OF 27 OCT 2026, AS BEHAVIOUR.
//
// Written from five live Workday applications (Autodesk, NVIDIA,
// Mastercard, Workday, Salesforce):
//   - the phone is entered without the trunk 0 ("874261508", Ireland +353);
//   - a date typed with its slash is refused ("Invalid Date: 12/"): digits
//     only, after clearing whatever the box held;
//   - "How did you hear" is sometimes a folder list: LinkedIn sits under
//     Social Media, and searching for it finds nothing;
//   - "Something went wrong. Please refresh the page and try again": refresh
//     and repeat.
const { test } = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP workday-guide: jsdom not installed'); process.exit(0); }
const fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function workdayPage(html) {
  const { VirtualConsole } = require('jsdom');
  const vc = new VirtualConsole();   // location.reload() is "not implemented" in jsdom
  const dom = new JSDOM('<!doctype html><html><body>' + html + '</body></html>',
    { url: 'https://acme.wd1.myworkdayjobs.com/en-US/acme/job/Dublin/Engineer_R-1234/apply/applyManually', runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.document.elementFromPoint = () => null;
  w.chrome = { storage: { local: { get: (k, cb) => { if (cb) cb({}); return Promise.resolve({}); }, set: async () => {} } }, runtime: {} };
  for (const f of ['autofill-core.js', 'workday-engine.js', 'workday-steps.js']) w.eval(read(f));
  return w;
}

test('the phone: digits, no trunk 0, and the 0 form as the fallback', () => {
  const w = workdayPage('');
  const P = w.JGWorkday.workdayPhone;
  assert.deepEqual({ ...P('0874261508', '353') }, { phone: '874261508', alt: '0874261508' });
  assert.deepEqual({ ...P('87 426 1508', '353') }, { phone: '874261508', alt: '0874261508' });
  // No trunk prefix where the country dials none.
  assert.deepEqual({ ...P('(202) 555-0100', '1') }, { phone: '2025550100', alt: '' });
});

test('a one-box MM/YYYY date is typed as digits after clearing "12/"; the slash is never typed', async () => {
  const w = workdayPage(`<div data-automation-id="formField-startDate"><label for="d">From*</label><input id="d" placeholder="MM/YYYY" value="12/"></div>`);
  const el = w.document.getElementById('d');
  const typed = [];
  // Workday's mask: takes digit keys, puts in the slash itself, refuses "/".
  el.addEventListener('keydown', (e) => {
    typed.push(e.key);
    if (!/^\d$/.test(e.key)) return;
    const digits = (el.value.replace(/\D/g, '') + e.key).slice(0, 6);
    el.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
  });
  const ok = await w.JGWorkdayDom.setDate(w.document.querySelector('[data-automation-id="formField-startDate"]'), '2023-01');
  assert.equal(ok, true);
  assert.equal(el.value, '01/2023');
  assert.ok(!typed.includes('/'), 'a slash was typed: ' + typed.join(''));
});

test('a month box holding a rejected value is cleared before the digits go in', async () => {
  const w = workdayPage(`<div data-automation-id="formField-startDate"><div data-automation-id="dateInputWrapper">
    <input id="m" data-automation-id="dateSectionMonth-input" value="1"><input id="y" data-automation-id="dateSectionYear-input"></div></div>`);
  const m = w.document.getElementById('m');
  let sawEmptyBeforeTyping = false;
  m.addEventListener('keydown', () => { if (m.value === '') sawEmptyBeforeTyping = true; });
  await w.JGWorkdayDom.setDate(w.document.querySelector('[data-automation-id="formField-startDate"]'), '2023-03');
  assert.equal(sawEmptyBeforeTyping, true);
  assert.equal(m.value.replace(/^0+/, ''), '3');
  assert.equal(w.document.getElementById('y').value, '2023');
});

test('"How did you hear": LinkedIn is found inside the Social Media folder, and no word is left in the box', async () => {
  const w = workdayPage(`<div data-automation-id="formField-source"><label>How Did You Hear About Us?*</label>
    <div><input data-automation-id="searchBox" id="s"></div><ul id="chips"></ul></div><div id="list" role="listbox"></div>`);
  const d = w.document, list = d.getElementById('list'), chips = d.getElementById('chips'), s = d.getElementById('s');
  const row = (label, box) => {
    const li = d.createElement('div');
    li.setAttribute('role', 'option');
    li.innerHTML = (box ? '<input type="checkbox">' : '') + '<div data-automation-id="promptOption">' + label + '</div>';
    return li;
  };
  const show = (rows) => { list.innerHTML = ''; rows.forEach((r) => list.appendChild(r)); };
  // Typing "LinkedIn" finds nothing on this tenant; an empty box opens the folders.
  s.addEventListener('input', () => { if (s.value) show([]); });
  s.addEventListener('click', () => {
    if (s.value) return;
    const social = row('Social Media'), board = row('Job Board');
    social.addEventListener('click', () => {
      const li = row('LinkedIn', true), fb = row('Facebook', true);
      li.querySelector('input').addEventListener('change', () => { chips.innerHTML = '<li data-automation-id="selectedItem">LinkedIn</li>'; show([]); });
      show([li, fb]);
    });
    show([board, social]);
  });
  const c = d.querySelector('[data-automation-id="formField-source"]');
  const ok = await w.JGWorkdayDom.multiselectPick(c, 'LinkedIn', { min: 0.7, via: ['Social Media', 'Job Board'] });
  assert.equal(ok, true);
  assert.deepEqual([...w.JGWorkdayDom.selectedItems(c)], ['LinkedIn']);
  assert.equal(s.value, '');
});

// Skills as in the screenshot of 31 Oct: type, Enter searches, Enter again
// adds the highlighted result as a chip; a click on its tick box is ignored.
function skillsWidget(w) {
  const d = w.document;
  const c = d.querySelector('[data-automation-id="formField-skills"]');
  const s = c.querySelector('[data-automation-id="searchBox"]'), list = d.getElementById('list'), chips = c.querySelector('ul');
  const catalogue = ['Python', 'Python (Programming Language)', 'Amazon Web Services (AWS)', 'AWS Lambda', 'Kubernetes'];
  let results = [], hi = 0, enters = 0;
  const render = () => {
    list.innerHTML = '';
    for (const r of results) {
      const li = d.createElement('div');
      li.setAttribute('role', 'option');
      li.innerHTML = '<input type="checkbox" onclick="return false"><div data-automation-id="promptOption">' + r + '</div>';
      list.appendChild(li);
    }
  };
  s.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { hi = Math.min(hi + 1, results.length - 1); return; }
    if (e.key !== 'Enter') return;
    enters++;
    const term = s.value.trim().toLowerCase();
    const found = catalogue.filter((x) => x.toLowerCase().indexOf(term) !== -1);
    if (results.length && results.join() === found.join()) {
      chips.insertAdjacentHTML('beforeend', '<li data-automation-id="selectedItem">' + results[hi] + '</li>');
    } else { results = found; hi = 0; render(); }
  });
  return { c, s, chips, enters: () => enters };
}
const SKILLS = `<div data-automation-id="formField-skills"><label>Type to Add Skills</label><ul></ul>
  <div><input data-automation-id="searchBox"></div></div><div id="list" role="listbox"></div>`;

test('a skill is searched, then added with Enter, when its tick box ignores the click', async () => {
  const w = workdayPage(SKILLS);
  const k = skillsWidget(w);
  assert.equal(await w.JGWorkdayDom.multiselectPick(k.c, 'Python', { min: 0.75 }), true);
  assert.deepEqual([...w.JGWorkdayDom.selectedItems(k.c)], ['Python']);
  assert.equal(k.enters(), 2, 'one Enter to search, one to add');
  assert.equal(k.s.value, '');
});

test('Down arrow moves to the closest result before Enter', async () => {
  const w = workdayPage(SKILLS);
  const k = skillsWidget(w);
  assert.equal(await w.JGWorkdayDom.multiselectPick(k.c, 'AWS', { min: 0.75 }), true);
  // "Amazon Web Services (AWS)" and "AWS Lambda" are both offered: AWS itself is the one meant.
  assert.deepEqual([...w.JGWorkdayDom.selectedItems(k.c)], ['Amazon Web Services (AWS)']);
});

test('"Something went wrong, refresh": reloaded twice, then left for you', () => {
  const w = workdayPage('<div role="alert">Something went wrong. Please refresh the page and try again.</div>');
  assert.equal(w.JGWorkday.recover().state, 'opening');
  assert.equal(w.JGWorkday.recover().state, 'opening');
  const third = w.JGWorkday.recover();
  assert.equal(third.state, 'needs-you');
  assert.equal(third.code, 'workday-error');
});

test('an ordinary Workday page is not mistaken for the error', () => {
  const w = workdayPage('<h2>My Information</h2><p>Please fill in every field marked with an asterisk.</p>');
  assert.equal(w.JGWorkday.recover(), null);
});

test('My Information follows the guide: Mobile first, a county from the city, the refused number retried', () => {
  const steps = read('workday-steps.js');
  assert.match(steps, /\[me\.phoneType, 'Mobile', 'Cell', 'Personal', 'Home'\]/);
  assert.match(steps, /d\.writeValue\(c, me\.city\)/);
  assert.match(steps, /d\.fieldErrors\(d\.containerOf\(pn\)\)/);
  assert.match(read('apply-engine.js'), /W\.recover\(\)/);
});
