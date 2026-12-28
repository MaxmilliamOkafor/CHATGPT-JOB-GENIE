// Fin on Greenhouse, 28 Dec 2026, live: the tailored CV went in before the page
// had loaded its uploader. The box kept the file, the form said "Resume/CV is
// required. Cannot read properties of undefined (reading 'uploadFile')", and
// Job Genie counted the CV as attached.
const test = require('node:test'); const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const A = require('../document-attachments.js');
const page = (readyAfter) => {
  const w = new JSDOM(`<form><div role="group" class="file-upload"><div class="upload-label upload-label--error">Resume/CV<span>*</span></div>
    <input type="file" id="resume" data-jg-attach-ok="1"><p id="resume-error" class="helper-text helper-text--error">Resume/CV is required. Cannot read properties of undefined (reading 'uploadFile')</p></div></form>`).window;
  const d = w.document, i = d.getElementById('resume'); let tries = 0;
  Object.defineProperty(i, 'files', { value: [{ name: 'My_CV.pdf', size: 1 }] });
  i.addEventListener('change', () => { if (++tries >= readyAfter) { d.getElementById('resume-error').remove(); i.insertAdjacentHTML('afterend', '<p class="file-upload__filename">My_CV.pdf</p>'); } });
  return { d, i, tries: () => tries };
};
test('a refused CV is sent again until the form takes it, then left alone', () => {
  const p = page(2);
  assert.equal(A.refused(p.i), true);
  assert.equal(A.resendRefused(p.d), 1);
  assert.equal(A.resendRefused(p.d), 1);
  assert.equal(A.refused(p.i), false);
  assert.equal(A.resendRefused(p.d), 0);
  assert.equal(p.tries(), 2);
});
test('a form that keeps refusing is not asked more than six times', () => {
  const p = page(99); for (let k = 0; k < 10; k++) A.resendRefused(p.d);
  assert.equal(p.tries(), 6);
});
test('a file you chose yourself, or one with no complaint, is not touched', () => {
  const p = page(1); delete p.i.dataset.jgAttachOk; assert.equal(A.resendRefused(p.d), 0);
  const q = page(1); q.d.getElementById('resume-error').remove(); assert.equal(A.refused(q.i), false);
});
