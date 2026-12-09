// MAX, 7 DEC 2026: "tailoring should fire when I enter a supported ATS job
// listing automatically", "it's saying 50% before even tailoring", "the
// popup lags a little to open". Plus the Ketch summary that claimed
// JavaScript and stakeholder management the CV shows nowhere.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
const popup = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
const html = fs.readFileSync(path.join(R, 'popup.html'), 'utf8');

const gate = content.slice(content.indexOf('async function autoRunAllowed'), content.indexOf('async function autoRunAllowed') + 1200);
t('opening a job tailors on the tailoring switch alone', /return autoTriggerEnabled !== false;/.test(gate) && !/autofill_enabled === true &&/.test(gate));
t('form filling keeps its own switch', /Manual autofill blocked: AI Page Autofill is OFF/.test(content));
t('the setting says it tailors automatically and never submits', /Tailor my CV and cover letter automatically/.test(html) && /never submits/i.test(html) && !/Only works when form filling is on/.test(html));
t('the tailoring switch is never greyed out', /Tailoring has its own switch now/.test(popup));

t('no score for a job that has not been tailored', /docsForThisJob\(\) \{/.test(popup) && /!this\.docsForThisJob\(\)\) \{\s*\['aiMatchAnalysis', 'tailorChanges'\]/.test(popup));
t('the job the documents belong to is remembered', (popup.match(/this\._docsForUrl = /g) || []).length >= 3);
t('finished text is not finished again on opening', /if \(this\._preparedSig && this\._preparedSig === sigOf\(\)\) return;/.test(popup) && /this\._preparedSig = '';/.test(popup));

global.window = global;
['keyword-taxonomy.js', 'jd-requirements.js', 'aiapply-engine.js'].forEach((f) => require(path.join(R, f)));
const F = require(path.join(R, 'aiapply-format.js'));
const cv = fs.readFileSync(path.join(R, 'tests/fixtures/ketch-cx-cv.txt'), 'utf8');
const s = (F.summary(cv, { jobDescription: '', jobTitle: 'CX Engineer' }).text.match(/SUMMARY\n([^\n]+)/) || [])[1] || '';
t('Ketch: no JavaScript claimed from Skills alone', !/JavaScript/.test(s), s);
t('Ketch: Kubernetes kept (EKS in the experience)', /experience in Kubernetes/.test(s), s);
t('Ketch: no stakeholder management from nowhere', !/stakeholder/i.test(s), s);
t('Ketch: Docker kept (projects show it)', /Docker/.test(s), s);
t('Ketch: summary still over 50 words', s.split(/\s+/).length >= 50, s.split(/\s+/).length);

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
