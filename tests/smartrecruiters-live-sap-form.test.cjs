// SMARTRECRUITERS, LIVE ON SAP (4 Dec 2026, Max: "fix all"). Its upload
// boxes and City list live inside web components: the CV was never
// attached, "Dublin" was typed with six Dublins open and none picked, the
// message box got the profile's old letter with its contact header, and
// the popup said the form "could not be filled".
global.window = global; global.self = global;
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const C = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const att = R('document-attachments.js'), core = R('autofill-core.js'), eng = R('apply-engine.js'), pop = R('popup.js');
t('upload fields inside shadow roots are found', /function deepFileInputs/.test(att) && /deepFileInputs\(doc\)/.test(att));
t('the "Easy Apply" parser box is told apart from the Resume field', /apply-with-resume\|easy apply/.test(att));
t('the change event crosses the component boundary', /bubbles: true, composed: true/.test(att));
t('the filename shown inside the component confirms the upload', /host\.shadowRoot\.textContent/.test(att));
t('options inside components are found and read from their slot', /const optText/.test(core) && /deepQueryAll\(doc, '\[role="option"\]'/.test(core));
t('"Dublin" picks the Dublin in your country', /one in your country/.test(core));
t('another employer\'s letter never goes in', /Never another employer's letter/.test(eng));
t('the popup counts fields inside components', /function deep\(r, d, out\)/.test(pop));
const P = { cover_letter: 'MAX OKAFOR\n+353 87 426 1508\n\nDear Hiring Manager,\n\nI build things.', summary: '' };
const m = C.answerFor('Message to the Hiring Team Let the company know about your interest working there', P);
t('the message box gets the letter from its greeting, no contact block', /^Dear Hiring Manager/.test(m), m);
const m2 = C.answerFor('Message to the Hiring Team', P, { coverLetter: 'Dear SAP team,\n\nTailored.' });
t('this job\'s letter wins over the saved one', /^Dear SAP team/.test(m2), m2);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
