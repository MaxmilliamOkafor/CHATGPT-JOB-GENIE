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
t('  the Citi bullet keeps £2.6bn and the 4 conflicting sources', /£2\.6bn consumer lending portfolio, replacing 4 conflicting sources/.test(cv), cv.match(/.*credit risk.*/));
t('  no "providing accurate exposure figures for risk management"', !/providing accurate exposure figures/.test(cv), '');
t('  the summary sentence is finished', /covering access control, credential rotation, network segmentation and encryption, and closed all but 3 gaps/.test(cv.split('PROFESSIONAL EXPERIENCE')[0]), cv.split('\n')[5]);
t('  no "continued" skills row', !/continued:/i.test(cv), '');
t('  NLP in the one tools row', /Tools & technologies: [^\n]*Machine Learning, NLP\n/.test(cv), cv.match(/Tools.*/));
t('  skills start with a capital', !/(?:skills|technologies): (?:[^\n]*, )?[a-z]/.test(cv), cv.match(/Job skills.*/));
t('  no blank line inside Skills', !/Security frameworks\n\nMethods/.test(cv), '');
const words = cv.split(/\s+/).filter(Boolean).length;
t('  still within 990 words', words <= 990, words);
console.log('THE LETTER');
t('  one Accenture paragraph, the second story as "I also"', /pre-audit\. I also chaired the architecture review board across 3 client accounts/.test(L), L);
t('  no "At Accenture, I chaired" paragraph', !/\n\nAt Accenture, I chaired/.test(L), '');
t('  the Citi sentence keeps its figures', /At Citi, I rebuilt the credit risk reporting suite in SQL and Python for a £2\.6bn/.test(L), L.match(/.*Citi.*/));
t('  no invented compliance claim in the letter', !/ensuring compliance with security standards/.test(L), '');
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
  t('  Fin: the Citi bullet keeps its figures too', /£2\.6bn consumer lending portfolio/.test(ic.cv), ic.cv.match(/.*credit risk.*/));
  t('  Fin: no "continued" row', !/continued:/i.test(ic.cv), '');
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
