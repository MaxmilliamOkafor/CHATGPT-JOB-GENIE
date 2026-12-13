// FENERGO ON WORKABLE, 13 DEC 2026 (live): Workable sends the file to its
// server and only then shows its name. Job Genie gave it 2.5 s, reported
// "Upload did not confirm the new file", and the page banner said the CV
// was not attached while it was arriving.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const attachments = require('../document-attachments.js');

function slowField(showAfterMs, refuse) {
  const file = {name: 'Maxmilliam_Okafor_Technical_Solution_Consultant_CV.pdf', size: 23411, lastModified: 42, type: 'application/pdf'};
  let error = null;
  const scope = {
    tagName: 'DIV', className: 'upload', textContent: 'Choose file or drag and drop here',
    parentElement: {tagName: 'FORM'},
    querySelector(sel) { if (/alert|error/.test(sel)) return error; return sel === 'label' ? {} : null; },
    querySelectorAll(sel) { return sel === 'input[type="file"]' ? [input] : []; },
  };
  const input = {
    accept: '.pdf,.doc,.docx', files: [], dataset: {}, parentElement: scope, disabled: false,
    getAttribute() { return null; }, removeAttribute() {},
    // The site empties the input and names the file only once its upload is done.
    dispatchEvent() {
      setTimeout(() => { input.files = []; }, 0);
      setTimeout(() => {
        if (refuse) error = {textContent: 'File type not allowed'};
        else scope.textContent = file.name + ' Replace file';
      }, showAfterMs);
    },
  };
  const doc = {
    querySelectorAll: () => [input],
    defaultView: {
      Event: class { constructor(type) { this.type = type; } },
      DataTransfer: class { constructor() { this.files = []; this.items = {add: f => this.files.push(f)}; } },
    },
  };
  return {file, doc};
}

test('a file the site names after 6 s is attached, not reported missing', async () => {
  const f = slowField(6000);
  const r = await attachments.replace({doc: f.doc, file: f.file, kind: 'cv', matches: () => true});
  assert.equal(r.success, true, r.message);
  assert.equal(r.confirmation, 'filename');
});

test('a refusal still ends the wait at once', async () => {
  const f = slowField(500, true);
  const t0 = Date.now();
  const r = await attachments.replace({doc: f.doc, file: f.file, kind: 'cv', matches: () => true});
  assert.equal(r.success, false);
  assert.ok(Date.now() - t0 < 3000, 'waited ' + (Date.now() - t0) + ' ms');
});
