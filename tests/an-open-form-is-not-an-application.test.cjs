// AN OPEN FORM IS NOT AN APPLICATION (3 Dec).
//
// A Lever form was filled, your CV attached, and left open for your OK
// behind an hCaptcha. After 30 minutes the runner took it as submitted
// and Flow queued "Hi Avi, I have just applied ... (job ID
// de2432ad-e1de-4485-a893-)" to the recruiter. Now a form still open
// after the wait sends nothing, and a job ID is whole or left out.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const run = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');

(async () => {
  // formStillOpen, against what readTab returns.
  const src = run.slice(run.indexOf('  async function formStillOpen(tid) {'), run.indexOf('  async function waitForConfirmation('));
  let frames = [];
  const formStillOpen = new Function('readTab', src + '\nreturn formStillOpen;')(async () => frames);
  frames = [{ fields: 6, advert: true, fileHeld: true, headStrong: false, bodyStrong: false }];
  t('a filled form with its Submit button, CV held: still open', await formStillOpen(1) === true);
  frames = [{ fields: 0, advert: false, fileHeld: false, headStrong: true, bodyStrong: true }];
  t('a thank-you page: not open', await formStillOpen(1) === false);
  frames = [{ fields: 8, advert: true, fileHeld: true, headStrong: false, bodyStrong: true }];
  t('confirmation wording on the page wins over leftover fields', await formStillOpen(1) === false);
  frames = [];
  t('a tab that cannot be read (closed) is not taken as open', await formStillOpen(1) === false);
  frames = [{ fields: 1, advert: false, fileHeld: false }];
  t('a page with one search box is not an application form', await formStillOpen(1) === false);

  t('the runner checks the open form on a timeout before the CV rule',
    /if \(got === 'timeout' && await formStillOpen\(tabId\)\) \{[\s\S]{0,500}keepMissed\(h\)[\s\S]{0,500}return;\s*\}\s*(?:\/\/[^\n]*\n\s*)*if \(got !== 'confirmed' && got !== 'moved-on' && await cvReachedForm\(h\)\)/.test(run));

  // The note's job ID.
  global.window = global;
  global.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } } };
  require(path.join(DIR, 'flow-linkedin.js'));
  const F = global.FlowLinkedIn;
  const w = { name: 'Avi Landau', jobTitle: 'Staff Security Engineer', company: 'Jobgether', myName: 'Maxmilliam Okafor' };
  const uuid = F.connectNote(Object.assign({ jobId: 'de2432ad-e1de-4485-a893-f51cead33754' }, w));
  t('a posting UUID is left out, not cut', !/job ID/.test(uuid) && !/de2432ad/.test(uuid), uuid);
  const gh = F.connectNote(Object.assign({ jobId: '4758936005' }, w));
  t('a real reference stays whole', /\(job ID 4758936005\)/.test(gh), gh);
  const longId = F.connectNote(Object.assign({ jobId: 'REQ-2026-0000000000000000000001' }, w));
  t('a reference longer than the note allows is dropped, never cut', !/job ID/.test(longId), longId);
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
