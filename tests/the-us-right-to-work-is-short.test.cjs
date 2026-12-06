// "EU work authorised" in the CV header; for a US job, "US work authorised"
// when the profile says so, and one short sentence in the letter. Never a
// US claim the profile does not make.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const path = require('path');
const DIR = path.join(__dirname, '..');
const log = console.log; console.log = () => {};
global.window = global;
require(path.join(DIR, 'autofill-core.js'));
const P = require(path.join(DIR, 'cv-polish.js'));
const D = require(path.join(DIR, 'docx-generator.js'));
console.log = log;
const A = globalThis.AutofillCore;
const af = (prof) => { const np = A.normaliseProfile(prof); return (s) => A.authorisedForQuestion(s, np); };
const withUS = af({ citizenship: 'Irish', work_authorized_countries: ['IE', 'US'] });
const noUS = af({ citizenship: 'Irish', work_authorized_countries: ['IE'] });
const cv = 'Maxmilliam Okafor\nFull Stack Engineer\nDublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com  |  EU citizen, no visa sponsorship needed\n\nPROFESSIONAL SUMMARY\nx';
const header = (o) => P.polishCv(cv, o).text.split('\n')[2];
t('a US job, US in the profile: "US work authorised"', /\|  US work authorised$/.test(header({ usJob: true, authorisedFor: withUS })), header({ usJob: true, authorisedFor: withUS }));
t('a US job, no US in the profile: no US claim, "EU work authorised" stays', /\|  EU work authorised$/.test(header({ usJob: true, authorisedFor: noUS })));
t('an EU job: "EU work authorised"', /\|  EU work authorised$/.test(header({ usJob: false, authorisedFor: withUS })));
t('no profile check at all: no US claim', /\|  EU work authorised$/.test(header({ usJob: true })));

const letter = 'Dear Team,\nI built things.\nI have the right to work in the United States without visa sponsorship. My notice period is 1 month.\nSincerely,\nMax';
const yes = P.polishLetter(letter, { usStyle: true, jobLocation: 'Seattle, WA', authorisedFor: withUS });
const no = P.polishLetter(letter, { usStyle: true, jobLocation: 'Seattle, WA', authorisedFor: noUS });
t('the letter says it in one short line', /\nI am authorised to work in the US\. My notice period is 1 month\./.test(yes), yes);
t('...and never without the profile saying so', !/United States|authorised to work in the US/.test(no) && /My notice period is 1 month\./.test(no), no);
t('"join us" is not the US', /visa sponsorship to join us/.test(P.polishLetter('Dear Team,\nI would need no visa sponsorship to join us.\nSincerely,\nMax', { usStyle: true, jobLocation: 'Dublin, Ireland', authorisedFor: withUS })));

t('the DOCX reads "US work authorised" as the right-to-work item', /work authori\[sz\]ed/.test(require('fs').readFileSync(path.join(DIR, 'docx-generator.js'), 'utf8')));
t('no em dashes', !/—/.test(yes + header({ usJob: true, authorisedFor: withUS })));

console.log(`the-us-right-to-work-is-short: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
