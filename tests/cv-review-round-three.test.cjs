// CV and letter review, third pass (Appian, 8 Dec 2026): ongoing duties of
// the current role in the present, a contract role labelled from Max's own
// bullet, skills in one column, a role split over pages named again, contact
// on one line when it fits, the letter left-aligned with room to breathe, no
// phone repeated under the signature, the tools shown with what was done.
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
global.AiApplyFormat = A; try { require(path.join(__dirname, '..', 'aiapply-engine.js')); } catch (e) {}
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) { PASS++; console.log('  ok    ' + name); } else { FAIL++; console.log('  FAIL  ' + name + (info !== undefined ? '\n           >> ' + info : '')); } };
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const JD = rd('fixtures-appian-asc-jd.txt'), CV = rd('fixtures-appian-tailored-cv.txt'), BASE = rd('fixtures-appian-base-cv-excerpt.txt');
const S = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8), baseCv: BASE }).text;
const bin = (x) => typeof x === 'string' ? x : Buffer.from(x).toString('binary');

// Tense: ongoing duty present, finished work past, a mixed sentence untouched.
const tidy = (cv) => A.summary(cv, { jobDescription: JD, jobTitle: 'Solutions Consultant', now: new Date(2026, 11, 8) }).text;
const mk = (bul) => 'Max Test\nEngineer\nmax@x.com\n\nPROFESSIONAL EXPERIENCE\nAcme\tDublin, Ireland\nEngineer\nJanuary 2023 - Present\n' + bul.map((b) => '- ' + b).join('\n') + '\n\nEDUCATION\nBSc Computer Science | Uni 2015\n';
const T1 = tidy(mk(['Built and owned the billing service used by 40 teams, and cut its cost by a third.', 'Rebuilt the reporting pipeline so the run finished in one hour instead of six.', 'Held on-call for two services, wrote the runbook, and led the review that fixed a monthly outage.']));
t('"Built and owned" in the current role reads "Build and own"', /- Build and own the billing service/.test(T1), T1);
t('finished work stays past', /- Rebuilt the reporting pipeline/.test(T1));
t('a duty followed by finished acts keeps one tense in the sentence', /- Held on-call for two services, wrote the runbook/.test(T1));
const T2 = tidy(mk(['Maintained the payments API for 12 markets.']).replace('January 2023 - Present', 'January 2020 - March 2022'));
t('a past role never turns present', /- Maintained the payments API/.test(T2), T2);

// Contract label, only when his own bullet says contract and the role is short.
t('the five-month Solim role carries (Contract)', /\nAI Product Manager \(Contract\)\n/.test(S), S.slice(S.indexOf('Solim'), S.indexOf('Solim') + 120));
t('no other role gets the label', (S.match(/\(Contract\)/g) || []).length === 1);
const T3 = tidy(mk(['Delivered a contract renewal tool for 30 sales staff.']).replace('January 2023 - Present', 'January 2018 - December 2021'));
t('a long role mentioning a contract is not labelled', !/\(Contract\)/.test(T3), T3);

// PDF layout.
const pdf = bin(A.buildCv(S, { style: 'blue' }));
t('contact on one line when it fits a touch smaller', /\(\+353 87 426 1508 . maxokafordev@gmail\.com . linkedin\.com\/in\/maxokafor . github\.com\/MaxmilliamOkafor . maxmilliamlabs-ai\.web\.app\) Tj/.test(pdf), '');
const xs = []; const re = /\((?:Programming languages|Frameworks & APIs|Cloud & DevOps|Data & AI): \) Tj ET\nBT [\d. ]+ rg \/F1 [\d.]+ Tf [\d.]+ Tw [\d.]+ Tc ([\d.]+) ([\d.]+) Td/g; let m;
while ((m = re.exec(pdf))) xs.push(+m[1]);
t('every skills list starts in the same column', xs.length === 4 && xs.every((x) => Math.abs(x - xs[0]) < 0.01), xs.join(','));
t('a role split over two pages is named again', /\\\(continued\\\)/.test(pdf) && !/continued\s*:/.test(pdf));

// Letter.
const LET = 'Maxmilliam Okafor\nP: +353 87 426 1508\nE: maxokafordev@gmail.com\nDecember 8, 2026\n\nDear Hiring Team,\n\nx.\n\nAs an EU citizen, I have the right to work in Spain without visa sponsorship.\n';
const L = A.letter(LET, { cv: S, jobTitle: 'Associate Solutions Consultant', company: 'Appian Corporation', jobDescription: JD, name: 'Maxmilliam Okafor', needs: ['AI', 'Python', 'SQL', 'REST APIs'] }).text;
t('the right to work and the close share one paragraph', /visa sponsorship\. I would welcome the opportunity/.test(L), L);
t('no bare "used at Meta and Citi" line', !/I have used at/.test(L), L);
t('no ranking models as proof for pre-sales', !/ranking model/.test(L));
const lp = bin(A.buildLetter(L, { name: 'Maxmilliam Okafor', date: new Date(2026, 11, 8) }));
t('the letter is not justified (no word spacing)', !/(?:[1-9]\d*|0\.\d*[1-9])\d* Tw/.test(lp));
t('the phone is not repeated under the signature', (lp.match(/426 1508/g) || []).length === 1);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
