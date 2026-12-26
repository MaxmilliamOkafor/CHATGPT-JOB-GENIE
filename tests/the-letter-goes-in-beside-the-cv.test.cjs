// Personio (26 Dec 2026, live): one box for "any documents", taking several
// files. The CV went in and the cover letter was left out: "This form has no
// cover letter field".
const test = require('node:test'), assert = require('node:assert');
const path = require('path');
const { JSDOM } = require('jsdom');
const dir = process.env.JG_DIR || path.join(__dirname, '..');

function page(opts) {
  const o = Object.assign({ words: 'Please upload any documents that you want to include with your application (e.g. CV) as PDF.', multiple: true, extra: '' }, opts);
  const dom = new JSDOM(`<form><fieldset><div><label for="e">Email</label><input id="e" type="email"></div>${o.extra}
    <div class="section"><div><h3>Documents</h3><div>${o.words}</div></div>
    <div role="group" aria-labelledby="l"><div id="l">CV<span> (Optional)</span></div><div class="document-input-wrapper">
    <div role="list"></div><button type="button">Add file</button><input id="doc-input-cv" ${o.multiple ? 'multiple' : ''} type="file" name="documents.cv" accept=".pdf,.docx" aria-label="Upload CV"></div></div></div>
    </fieldset></form>`, { url: 'https://personio.jobs.personio.de/job/2927676/apply' });
  const w = dom.window, d = w.document;
  w.DataTransfer = class { constructor() { this.f = []; this.items = { add: (x) => this.f.push(x) }; } get files() { return this.f; } };
  const input = d.getElementById('doc-input-cv'), list = d.querySelector('[role=list]');
  let held = [];
  Object.defineProperty(input, 'files', { get: () => held, set: (v) => { held = Array.from(v); } });
  // As Personio's form does it: each change adds to the list, then the box empties.
  input.addEventListener('change', () => {
    for (const f of held) {
      const row = d.createElement('div'); row.setAttribute('role', 'listitem');
      row.innerHTML = '<span></span><button type="button">×</button>';
      row.firstChild.textContent = f.name; row.lastChild.setAttribute('aria-label', 'Remove ' + f.name);
      row.lastChild.addEventListener('click', () => row.remove());
      list.appendChild(row);
    }
    held = [];
  });
  const file = path.join(dir, 'document-attachments.js');
  global.Event = w.Event;
  delete require.cache[require.resolve(file)];
  const A = require(file);
  const f = (name) => ({ name, size: 10, type: 'application/pdf', lastModified: 1 });
  const cvField = (el) => el === input;
  const put = (kind, name) => A.replace({ doc: d, file: f(name), kind, matches: kind === 'cv' ? cvField : () => false, timeout: 300 });
  const names = () => Array.from(list.querySelectorAll('span')).map((x) => x.textContent);
  return { put, names, close: () => w.close() };
}

test('CV and letter both go in, and a second run leaves one of each', async () => {
  const p = page();
  assert.strictEqual((await p.put('cv', 'Max_Engineer_CV.pdf')).success, true);
  assert.strictEqual((await p.put('cover', 'Max_Engineer_Cover_Letter.pdf')).success, true);
  assert.deepStrictEqual(p.names(), ['Max_Engineer_CV.pdf', 'Max_Engineer_Cover_Letter.pdf']);
  await p.put('cv', 'Max_Engineer_CV.pdf'); await p.put('cover', 'Max_Engineer_Cover_Letter.pdf');
  assert.deepStrictEqual(p.names().sort(), ['Max_Engineer_CV.pdf', 'Max_Engineer_Cover_Letter.pdf']);
  p.close();
});

test('a box for the CV alone never gets the letter', async () => {
  for (const o of [{ words: 'Upload your CV.' }, { multiple: false }, { extra: '<div><label for="c">Cover letter</label><textarea id="c"></textarea></div>' }]) {
    const p = page(o);
    await p.put('cv', 'Max_Engineer_CV.pdf');
    const r = await p.put('cover', 'Max_Engineer_Cover_Letter.pdf');
    assert.strictEqual(r.success, false, JSON.stringify(o));
    assert.strictEqual(r.skipped, true);
    assert.deepStrictEqual(p.names(), ['Max_Engineer_CV.pdf']);
    p.close();
  }
});

test('the popup knows the job on its form page, and Submit waiting for the robot box is said plainly', () => {
  const fs = require('fs');
  const popup = fs.readFileSync(path.join(dir, 'popup.js'), 'utf8'), eng = fs.readFileSync(path.join(dir, 'apply-engine.js'), 'utf8');
  assert.match(popup, /JDContext\.recall\(tab\.url, \{ tabId: tab\.id, isApplicationPage: true, fresh \}\)/);
  assert.match(popup, /personio\\\.\(\?:de\|com\)\)\$\/i\.test\(url\.hostname\)/);
  assert.match(eng, /Tick the "Verify you are human" box, then press Submit/);
});
