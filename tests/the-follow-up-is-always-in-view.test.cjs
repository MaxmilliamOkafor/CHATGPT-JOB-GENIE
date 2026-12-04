// The follow-up runs in a background tab and waits for the site to
// confirm the application, so it looked like it did nothing. Its last
// result is under the main button, and "I submitted it: send the email
// now" sends one that is waiting, or one that gave up.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('popup.html'), pop = read('popup.js'), run = read('followup-runner.js');
t('the status line sits under the main button', html.indexOf('id="followupStatusLine"') > html.indexOf('id="tailorBtn"') && html.indexOf('id="followupStatusLine"') < html.indexOf('id="progressContainer"'));
t('it shows the last result and follows every change', /followup_last_outcome/.test(pop.slice(pop.indexOf('  followupStatusBind() {'), pop.indexOf('  followupStatusBind() {') + 3000)) && /chrome\.storage\.onChanged\.addListener\(\(changes, area\) => \{ if \(area === 'local' && changes\.followup_last_outcome\)/.test(pop));
// 6 Nov: no button to press. The email sends by itself once the CV is attached.
t('there is no send button to press: it stays hidden', /\/\/ No button to press \(6 Nov\)[\s\S]{0,200}btn\.classList\.add\('hidden'\);/.test(pop));
t('while waiting, the press counts as the confirmation', /jg_followup_send_now: \{ at: Date\.now\(\) \}/.test(pop) && /if \(await sendNowAsked\(h\)\) return 'confirmed';/.test(run));
t('...during the Gmail wait as well', /await mailConfirms\(h\) \|\| await sendNowAsked\(h\)/.test(run));
t('a follow-up that gave up is kept a day, to send without waiting', /jg_followup_missed/.test(run) && /waitForSubmit: false/.test(pop) && /\?followupTab=' \+ \(all\[id\]\.tab \|\| 0\) \+ '&handoff=' \+ id/.test(pop));
t('a press from before the handover never counts', /f\.at > \(h\.at \|\| 0\)/.test(run));
// The owner does not want to press anything: the messages say what
// happens next on its own.
t('the messages say what happens, without asking for a click', /once your tailored CV is attached, when the tab closes or moves on to the next job/.test(run)
  && /your tailored CV never reached an application form in that tab/.test(run) && !/press the button below/i.test(run));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
