// THE CV WENT INTO "AUTOFILL FROM RESUME", NOT INTO "RESUME".
//
// Ashby forms open with a resume parser box ("Autofill from resume.
// Upload your resume here to autofill key application fields.") above
// the real, required Resume field. Both are file inputs that accept a
// CV. The CV was written into the parser box, the Resume field stayed
// empty, the site refused the application, and the job came back as
// "Needs you". A parser box is now passed over whenever a real field
// exists; when it is the only upload on the page it is still used.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {pickTarget} = require('../document-attachments.js');

function field(text, name) {
  const box = {textContent: text, parentElement: {textContent: 'Apply for this job', parentElement: null, querySelectorAll: () => [1, 2]}, querySelectorAll: () => [1]};
  return {name, parentElement: box, files: [], disabled: false, getAttribute: () => null};
}

test('the Resume field wins over the autofill box above it', () => {
  const parser = field('Autofill from resume Upload your resume here to autofill key application fields. Upload file', 'parser');
  const resume = field('Resume * Upload File or drag and drop here', 'resume');
  assert.equal(pickTarget([parser, resume]).name, 'resume');
  assert.equal(pickTarget([resume, parser]).name, 'resume');
});

test('other parser wordings are recognised too', () => {
  for (const text of ['Apply with your resume', 'Import from your CV', 'Parse your resume to fill this form', 'Auto-fill with CV']) {
    assert.equal(pickTarget([field(text, 'parser'), field('CV / Resume', 'resume')]).name, 'resume', text);
  }
});

test('a parser box that is the only upload is still used', () => {
  assert.equal(pickTarget([field('Autofill from resume', 'parser')]).name, 'parser');
});

// Oracle (30 Dec 2026): "Import your profile from resume" stands beside
// "Upload Resume". The CV put in it drew the form anew.
test('Oracle: the profile import is passed over, by its text or by its own name', () => {
  assert.equal(pickTarget([field('Import your profile from resume', 'parser'), field('Upload Resume', 'resume')]).name, 'resume');
  const named = field('You can bring your details with you.', 'parser');
  named.getAttribute = (a) => (a === 'aria-label' ? 'Import your profile from resume' : null);
  assert.equal(pickTarget([named, field('Upload Resume', 'resume')]).name, 'resume');
  const label = field('Contact details', 'parser');
  label.labels = [{textContent: 'Import your profile from resume'}];
  assert.equal(pickTarget([label, field('Upload Resume', 'resume')]).name, 'resume');
});
