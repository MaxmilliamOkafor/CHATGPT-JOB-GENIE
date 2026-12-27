// YOUR BULLET, NOT A WEAKER COPY OF IT (24 Dec 2026, Vodafone run 5 on
// 3.13.82). The hosted writer still left:
//   - "Chaired architecture review boards, ensuring compliance with security
//     standards and best practices" -- your opening, then words you never
//     wrote (yours: "...the architecture review board across three client
//     accounts and mentored four consultants through AWS certification");
//   - "Rebuilt credit risk reporting systems..." without "£2.6bn" and "four
//     conflicting sources";
//   - a summary cut mid-list: "..., covering access control.";
//   - the letter's "Previously, at Accenture, I led..." and "At Accenture, I
//     chaired..." as two paragraphs;
//   - "Tools & technologies continued: NLP" and lower-case skills in the
//     text (the PDF already draws them joined and capitalised).
// Also: a restored bullet never swallows the next role's heading.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const FX = path.join(__dirname, 'fixtures', 'eightfold-vodafone');
const L24 = path.join(__dirname, 'fixtures', 'live-24dec');
global.window = global;
require(path.join(DIR, 'jd-requirements.js')); try { require(path.join(DIR, 'keyword-taxonomy.js')); } catch (e) {}
const P = require(path.join(DIR, 'cv-polish.js'));
const prof = fs.readFileSync(path.join(L24, 'base-cv.txt'), 'utf8') + ' ' + fs.readFileSync(path.join(L24, 'profile.json'), 'utf8');
const jd = fs.readFileSync(path.join(FX, 'vf-jd.txt'), 'utf8');
const r = P.lastChecks(fs.readFileSync(path.join(FX, 'vf5-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf5-letter.txt'), 'utf8'),
  { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
const cv = r.cv, L = r.letter;
console.log('THE CV');
t('  no invented "ensuring compliance with security standards"', !/ensuring compliance with security standards/i.test(cv), cv.match(/.*Chaired.*/));
t('  the review board bullet is yours, figures and all', /Chaired the architecture review board across 3 client accounts and mentored 4 consultants through AWS certification\./.test(cv), cv.match(/.*Chaired.*/));
t('  ...and stops there (no "Data Analyst · Citi" glued on)', !/certification\.? Data Analyst/i.test(cv) && !/·/.test(cv), cv.match(/.*Chaired.*/));
t('  the Citi bullet is yours again: 4 conflicting sources', /Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing 4 conflicting sources/.test(cv), cv.match(/.*credit risk.*/));
t('  ...and never the "£2.6bn" you took out (only your old uploaded CV has it)', !/£2\.6bn|£3\.2m/.test(cv + L), (cv + L).match(/.*£.*/));
t('  no "providing accurate exposure figures for risk management"', !/providing accurate exposure figures/.test(cv), '');
t('  the summary sentence is finished', /covering access control, credential rotation, network segmentation and encryption, and closed all but 3 gaps/.test(cv.split('PROFESSIONAL EXPERIENCE')[0]), cv.split('\n')[5]);
t('  no "continued" skills row', !/continued:/i.test(cv), '');
t('  NLP in the one tools row', /Tools & technologies: [^\n]*Machine Learning, NLP\n/.test(cv), cv.match(/Tools.*/));
t('  no blank line inside Skills', !/Security frameworks\n\nMethods/.test(cv), '');
const words = cv.split(/\s+/).filter(Boolean).length;
t('  still within 990 words', words <= 990, words);
console.log('THE LETTER');
t('  one Accenture paragraph, the second story as "I also"', /pre-audit\. I also chaired the architecture review board across 3 client accounts/.test(L), L);
t('  no "At Accenture, I chaired" paragraph', !/\n\nAt Accenture, I chaired/.test(L), '');
t('  the Citi sentence is yours too', /At Citi, I rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing 4 conflicting sources/.test(L), L.match(/.*Citi.*/));
t('  no invented compliance claim in the letter', !/ensuring compliance with security standards/.test(L), '');
console.log('RUN 6 ON 3.13.83 (the writer found new ways)');
{
  const r6 = P.lastChecks(fs.readFileSync(path.join(FX, 'vf6-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf6-letter.txt'), 'utf8'),
    { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  t('  "Directed ... addressing access control and encryption gaps" goes back to yours, 3 gaps and all', /- Led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, and closed all but 3 (?:of their ISO 27001 pre-audit gaps|gaps found in their ISO 27001 pre-audit)\./.test(r6.cv), r6.cv.match(/.*security architecture.*/));
  t('  ...the summary says it the same way', /At Accenture, led the security architecture[^\n]*closed all but 3/.test(r6.cv.split('PROFESSIONAL EXPERIENCE')[0]), r6.cv.split('\n')[5]);
  t('  the Citi bullet, already yours, stays as it is (no "£2.6bn" brought back)', /SQL and Python for a consumer lending portfolio, replacing 4 conflicting sources/.test(r6.cv) && !/£/.test(r6.cv + r6.letter), r6.cv.match(/.*credit risk.*/));
  t('  the letter tells the on-call story once', (r6.letter.match(/held primary on-call responsibility/g) || []).length === 1, r6.letter);
  t('  the letter tells the Accenture story with your 3 gaps', /closed all but 3 (?:of their|gaps found in their) ISO 27001/.test(r6.letter), r6.letter);
  t('  the letter keeps its sign-off', /Warm regards,\n\nMaxmilliam Okafor/.test(r6.letter), r6.letter.slice(-60));
}
console.log('RUN 7 ON 3.13.84');
{
  const r7 = P.lastChecks(fs.readFileSync(path.join(FX, 'vf7-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf7-letter.txt'), 'utf8'),
    { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  t('  "Directed ... ensuring compliance with ISO 27001 standards" goes (your bullet is already there; 27001 is a name, not a result)', !/Directed security architecture|critical vulnerabilities/.test(r7.cv), r7.cv.match(/.*security architecture.*/g));
  t('  your security bullet stays, once', (r7.cv.match(/Led the security architecture for a regulated financial services client/g) || []).length === 1, '');
  t('  the summary quotes your bullet, not the copy', /At Accenture, led the security architecture for a regulated financial services client/.test(r7.cv.split('PROFESSIONAL EXPERIENCE')[0]), r7.cv.split('\n')[5]);
  t('  the letter too', /Previously, at Accenture, I led the security architecture for a regulated financial services client/.test(r7.letter) && !/critical vulnerabilities/.test(r7.letter), r7.letter.match(/.*Accenture.*/));
  t('  no amount anywhere', !/£/.test(r7.cv + r7.letter), '');
}
console.log('RUN 8 ON 3.13.85: FIGURES OUT, PADDING IN');
{
  const r8 = P.lastChecks(fs.readFileSync(path.join(FX, 'vf8-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf8-letter.txt'), 'utf8'),
    { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  t('  "...improving operational resilience" goes back to your on-call bullet', /- Held primary on-call responsibility for 2 critical services, wrote the incident response documentation the team uses, and led the review that resolved a failure recurring monthly for over a year\./.test(r8.cv) && !/operational resilience/.test(r8.cv), r8.cv.match(/.*on-call.*/));
  t('  ...in one tense ("Held", not "Hold ... wrote")', !/Hold primary/.test(r8.cv + r8.letter), '');
  t('  "...optimising performance and reducing latency" gets "billions of requests daily" back', /serving billions of requests daily/.test(r8.cv) && !/optimising performance and reducing latency/.test(r8.cv), r8.cv.match(/.*backend services.*/));
  t('  straight apostrophes', !/[\u2018\u2019]/.test(r8.cv), '');
  t('  the letter tells both as you wrote them', /I held primary on-call responsibility for 2 critical services/.test(r8.letter) && /billions of requests daily/.test(r8.letter), r8.letter.match(/.*At Meta.*/));
  const w8 = r8.cv.split(/\s+/).filter(Boolean).length;
  t('  still within 990 words', w8 <= 990, w8);
}
console.log('RUN 9 ON 3.13.86: ONE PLACE PER EMPLOYER IN THE LETTER');
{
  const r9 = P.lastChecks(fs.readFileSync(path.join(FX, 'vf9-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf9-letter.txt'), 'utf8'),
    { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  t('  no second "At Accenture" paragraph after Citi', !/\n\nAt Accenture, I built/.test(r9.letter), r9.letter);
  t('  the retail move follows the Accenture security story', /pre-audit\. (?:I also|While there, I|I) built a UK retail client's move/.test(r9.letter), r9.letter);
  t('  ...before the Solim Health sentence, not after it', /(?:I also|While there, I|I) built a UK retail[^\n]*At Solim Health, I defined/.test(r9.letter), '');
  t('  the Citi paragraph is last before the close', /used daily by risk and finance\.\n\nAs an EU citizen/.test(r9.letter), r9.letter.slice(-400));
}
console.log('A FAIR TRIM IS LEFT ALONE');
{
  const base = fs.readFileSync(path.join(FX, 'vf5-cv.txt'), 'utf8');
  const trimmed = base.replace(/- Chaired architecture review boards[^\n]*/, '- Built a UK retail client\u2019s move from a legacy application to AWS microservices on EKS.');
  const r2 = P.lastChecks(trimmed, '', { posting: jd, company: 'Vodafone', profileText: prof, showCertifications: false });
  t('  a bullet already in your words stays as it is', /- Led the security architecture for a regulated financial services client, covering access control, credential rotation/.test(r2.cv), '');
  t('  an unrelated rewrite is not swapped', /Acted as technical lead on 5 pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs\./.test(r2.cv), r2.cv.match(/.*pre-sales.*/));
}
console.log('THE OTHER ADS');
{
  const ic = P.lastChecks(fs.readFileSync(path.join(L24, 'ic-cv.txt'), 'utf8'), '', { posting: fs.readFileSync(path.join(L24, 'ic-jd.txt'), 'utf8'), company: 'Intercom', profileText: prof, showCertifications: false });
  t('  Fin: the Citi bullet is yours, 4 conflicting sources, no amount', /for a consumer lending portfolio, replacing 4 conflicting sources/.test(ic.cv) && !/£2\.6bn/.test(ic.cv), ic.cv.match(/.*credit risk.*/));
  t('  Fin: no "continued" row', !/continued:/i.test(ic.cv), '');
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
