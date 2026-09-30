// THE FOLLOW-UP WAITS FOR THE SUBMISSION.
//
// Reported (Bulk Apply, Vercel): the application was refused ("Submit was
// pressed, but the form did not accept it") yet a follow-up was attempted.
// In the tailored path the note went out as the last step of tailoring,
// before the form was opened, so "I submitted my application" could reach
// a recruiter for an application that never went in.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const runner = read('bulk-runner.js'), pop = read('popup.js');

const hold = runner.indexOf('window.JG_HOLD_FOLLOWUP = true;');
const tailor = runner.indexOf("await app.tailorDocuments({ force: true });");
const apply = runner.indexOf('apply = await withTimeout(window.ApplyDriver.run(tabId, {');
const send = runner.indexOf('try { await withTimeout(app.autoSendFollowup(), 150000, null); } catch (e) {}');
t('the runner holds the follow-up before tailoring', hold > 0 && hold < tailor, 'not held');
t('tailoring does not send it while held', /if \(window\.JG_HOLD_FOLLOWUP\) this\._followupHeld = true;\s*else if \(!\(await this\.handOffFollowup\(\)\)\) await this\.autoSendFollowup\(\);/.test(pop), 'sends anyway');
t('...but still finds the contact meanwhile', /this\.contactDetection = /.test(pop), 'no detection');
t('it is sent after Apply for me, only when the site confirmed the submission',
  send > apply && /if \(apply && apply\.state === 'submitted'\) \{\s*step\('Sending your follow-up email\.\.\.'\);/.test(runner), 'sent regardless');
t('the uploaded-CV path already waited for the submission', /if \(applied && applied\.state === 'submitted' && typeof app\.followupWithUploadedCv === 'function'\)/.test(runner), 'changed');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
