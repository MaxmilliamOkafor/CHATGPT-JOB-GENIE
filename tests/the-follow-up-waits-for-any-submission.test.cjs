// THE FOLLOW-UP WAITS FOR THE SITE'S CONFIRMATION, WHOEVER SUBMITS.
//
// Asked: applications are often submitted by another tool (LazyApply)
// while Job Genie tailors and sends the follow-up. The note must not say
// "I submitted my application" before anything was submitted. Checked in
// Chromium: after tailoring by hand and closing the popup, nothing was
// sent for 15s; when the page then showed "Thank you for applying!", the
// follow-up went out with both documents.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const run = read('followup-runner.js'), pop = read('popup.js'), runner = read('bulk-runner.js');

// The note says "I applied", so it waits for the site to confirm it (the
// owner's choice), and Apollo is asked only then.
t('a handed-over follow-up waits for the submission by default', /waitForSubmit: o\.waitForSubmit !== false/.test(pop), 'sends at once');
t('...the runner waits, and sends only once the site confirms', /if \(h\.waitForSubmit\) \{[\s\S]{0,400}let got = await waitForConfirmation\(tabId, WAIT_MS, h\);[\s\S]{0,900}if \(got !== 'confirmed'\) \{[\s\S]{0,900}return;\s*\}\s*\}\s*await app\.autoSendFollowup\(\);/.test(run), 'sends anyway');
t('...the contact is found while it waits', run.indexOf('app.contactDetection = app.followupDetectContact()') < run.indexOf('if (h.waitForSubmit)'), 'found late');
t('confirmation is read from the address and the headings', /CONFIRM_URL = /.test(run) && /h1,h2,h3,\[role="heading"\],\[role="alert"\],\[role="status"\]/.test(run), 'missing');
t('...page wording already there at the start never counts', /if \(first\) \{ bodyAtStart = body;/.test(run) && /samePage \? !bodyAtStart : !advert/.test(run), 'any wording');
t('a closed tab means no confirmation, and nothing is sent', /try \{ tab = await chrome\.tabs\.get\(tid\); \} catch \(e\) \{ return seen \? 'confirmed' : 'closed'; \}/.test(run) && /got === 'closed'/.test(run), 'sends');
t('Bulk Apply hands over a job it could not submit, so a later submission still gets the note',
  /if \(apply && \/\^\(needs-you\|ready\)\$\/\.test\(apply\.state\) && typeof app\.handOffFollowup === 'function'\)/.test(runner)
  && /else if \(applied && \/\^\(needs-you\|ready\)\$\/\.test\(applied\.state\)/.test(runner), 'dropped');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
