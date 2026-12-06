// NO EVIDENCE, NOTHING ADDED (4 Dec 2026).
// Opening the panel re-ran the last document pass before the profile had
// loaded. With an empty profile the "requirements stay on the CV" top-up
// put every gap back: the last Paddle CV gained Okta, Google Workspace,
// Slack, SIEM and EDR in memory, and the gauge read 89% for a CV that
// matched 40%. "What changed" said "0% in your own CV", measured against
// an empty profile.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const a = src.indexOf('  prepareDocumentText() {');
const body = src.slice(a, src.indexOf('\n  buildDocxArtifact() {', a));
t('an empty profile counts as no evidence ("[] [] []" is not a profile)', /const meaningful = \(x\) =>/.test(body) && /meaningful\(fromProfile\)/.test(body));
t('the uploaded CV is evidence when the profile has not loaded', /meaningful\(ownCv\) \? ownCv/.test(body));
t('with no evidence, nothing is asked of the CV', /if \(noEvidence\) asked = \[\];/.test(body));
t('the requirement top-up only runs on asked terms', /if \(g\.cv && asked\.length\) \{\s*try \{\s*const after = this\.calculateMatchScore/.test(body));
t('keywords at work only runs on asked terms', /if \(g\.cv && asked\.length && CvPolish\.keywordsAtWork\)/.test(body));
t('the "before" is your own CV, never an empty profile', /this\._ownCvText = [^;]*meaningful\(ownCv\) \? ownCv/.test(body));
// The meaningful() rule on the exact text the empty profile produced.
const meaningful = (x) => String(x || '').replace(/[\[\]{}"',:\s]|null|undefined/g, '').length > 200;
t('"    [] [] [] [] [" + JSON of empty lists is not meaningful', !meaningful('    [] [] [] [] [] [] ' + JSON.stringify([]) + ' ' + JSON.stringify({})));
t('a real CV is meaningful', meaningful('Maxmilliam Okafor Staff Security Engineer '.repeat(10)));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
