// THE FOLLOW-UP IS FINISHED EVEN AFTER THE POPUP CLOSES.
//
// A job tailored by hand sent its follow-up from the popup, and finding the
// right person through Apollo can take up to two minutes; a popup closes the
// moment you click elsewhere. The popup now hands the follow-up to a copy
// of itself in a background tab, which finds the contact on the job's page,
// sends under the same rules, and closes itself. Checked in Chromium: the
// popup was closed 10s in, and the follow-up still went out (to a published
// address, and to an Apollo contact), with both documents, and the tab closed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pop = read('popup.js'), run = read('followup-runner.js'), html = read('popup.html');

t('by hand, the popup hands the follow-up over instead of sending it', /else await this\.handOffFollowup\(\);/.test(pop), 'sent in the popup');
t('...but a runner sends it itself, unless it hands over a job it could not submit', /if \(\(window\.JG_BULK_RUNNER && !o\.fromRunner\) \|\| window\.JG_FOLLOWUP_RUNNER\) return false;/.test(pop), 'loops');
t('...and with follow-ups switched off nothing is handed over', /if \(cfg\.followup_enabled === false\) return false;/.test(pop), 'handed over');
t('...if the tab cannot be opened, nothing is sent unconfirmed', /follow-up handoff failed, nothing sent/.test(pop) && /catch \(e\) \{[\s\S]{0,200}return false;/.test(pop.slice(pop.indexOf('async handOffFollowup('))), 'sent unconfirmed');
t('the handoff carries the job, the documents and an address you typed', /all\[id\] = \{ at: Date\.now\(\), tab: tab\.id, fromRunner: !!o\.fromRunner, job: this\.currentJob, docs: g, typedTo,/.test(pop), 'missing');
t('the runner loads before popup.js, so the job\'s tab is its "active tab"', html.indexOf('followup-runner.js') > 0 && html.indexOf('followup-runner.js') < html.indexOf('src="popup.js"'), 'order');
t('the runner finds the contact on the job page and sends under the same rules', /app\.followupDetectContact\(\)/.test(run) && /await app\.autoSendFollowup\(\);/.test(run), 'own rules');
t('...keeps an address you typed as the recipient', /if \(to && h\.typedTo\) \{ to\.value = h\.typedTo;/.test(run), 'overridden');
t('...never starts tailoring again', /JG_BULK_RUNNER \|\| window\.JG_FOLLOWUP_RUNNER(?: \|\| window\.JG_TAILOR_RUNNER)?\) return false;/.test(pop) && /if \(window\.JG_BULK_RUNNER \|\| window\.JG_FOLLOWUP_RUNNER\) return;/.test(pop), 'retailors');
t('...and cleans up and closes its tab, with a ceiling (lookup, a 30-minute wait and the 10-minute Gmail backup)', /delete all\[handoffId\]/.test(run) && /chrome\.tabs\.remove\(me\.id\)/.test(run) && /withTimeout\(run\(\), 46 \* 60 \* 1000/.test(run), 'left open');
t('the manifest-checked page loads it', /<script src="followup-runner\.js"><\/script>/.test(html), 'missing');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
