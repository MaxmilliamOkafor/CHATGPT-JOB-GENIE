// A FIGURE YOU REMOVED NEVER COMES BACK.
//
// "£2.6bn" and "£3.2m" were taken out of the work bullets and still came
// back: "Rebuilt SQL and Python credit risk reporting for a £2.6bn
// consumer lending portfolio" and "five pre-sales bids totalling £3.2m",
// on a real Web Integrations Support Engineer CV and its letter. The
// website's prompt shows the model "a GBP 2.6bn portfolio" as an example,
// the old figures were still in other fields of the profile, and anything
// anywhere in the profile counted. A money figure now has to be in the
// experience or project bullets, and the on-page tailoring checks too.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const exp = [
  { company: 'Accenture', title: 'Solutions Architect', bullets: ['Served as technical lead on five pre-sales bids, authoring the architecture sections and presenting solutions to client CTOs.'] },
  { company: 'Citigroup', title: 'Data Analyst', bullets: [
    'Gave risk and finance a single agreed set of daily exposure figures for a consumer lending portfolio by rebuilding the credit risk reporting suite in SQL and Python, replacing four conflicting sources.',
    'Trained 24 analysts across London and Belfast in SQL and Power BI, bringing routine data requests to same-day turnaround.'] },
];
const CV = ['Maxmilliam Okafor', 'Web Integrations Support Engineer', '', 'PROFESSIONAL SUMMARY',
  'Background in software engineering, with strengths in Python and React. Rebuilt SQL and Python credit risk reporting for a £2.6bn; processed from six hours to under one and delivering data. Bringing this experience to the Web Integrations Support Engineer role.',
  'PROFESSIONAL EXPERIENCE', 'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  '•  Directed architecture on five pre-sales bids totalling £3.2m, authoring architecture sections and presenting solutions to client CTOs.',
  'Citigroup \tAugust 2017 - March 2021', 'Data Analyst \tLondon, United Kingdom',
  '•  Rebuilt SQL and Python credit risk reporting for a £2.6bn consumer lending portfolio, replacing four conflicting sources with daily exposure figures agreed by risk and finance.',
  '•  Trained 24 analysts across London and Belfast in SQL and Power BI, bringing routine data requests to same-day turnaround.'].join('\n');
const CL = ['Maxmilliam Okafor', '', 'Dear Hiring Team,', '',
  'At Meta, I raised coverage and added build checks that blocked unsafe database queries. At Citigroup, I rebuilt SQL and Python credit risk reporting for a £2.6bn consumer lending portfolio, replacing four conflicting sources.', '',
  'Sincerely,', 'Maxmilliam Okafor'].join('\n');
// The old figures are still somewhere else in the profile.
const profile = { professional_experience: exp, cover_letter: 'I rebuilt reporting for a £2.6bn portfolio and led bids totalling £3.2m.', achievements: ['£2.6bn portfolio'] };

const r = RA.inventedNumberAudit(CV, CL, { originalCV: '', experience: exp, sources: [profile], jdText: 'Web Integrations Support Engineer' });
t('no £2.6bn or £3.2m anywhere in the CV or letter', !/£\s?2\.6bn|£\s?3\.2m/.test(r.cvText + r.coverText), (r.cvText + r.coverText).split('\n').filter((l) => /£/.test(l)).join(' | '));
t('the bullet goes back to your own new wording', /Gave risk and finance a single agreed set of daily exposure figures/.test(r.cvText) && /Served as technical lead on five pre-sales bids/.test(r.cvText), r.reverted.map((x) => x.to).join(' | '));
t('the summary sentence copied from the example comes out, the rest stays', !/for a £2\.6bn;/.test(r.cvText) && /Background in software engineering/.test(r.cvText), r.cvText.split('\n')[4]);
t('the letter sentence with the figure comes out, the other stays', /blocked unsafe database queries/.test(r.coverText) && !/£/.test(r.coverText), r.coverText);
t('a count in your bullets is not mistaken for a version number', !r.flagged.length && /Trained 24 analysts/.test(r.cvText), JSON.stringify(r.flagged));

// a real amount in your bullets stays
const real = [{ company: 'Acme', title: 'Analyst', bullets: ['Managed a £400k budget across three teams.'] }];
const kept = RA.inventedNumberAudit('PROFESSIONAL EXPERIENCE\nAcme \t2020 - 2022\n•  Managed a £400k budget across three teams.', '', { experience: real, sources: [{ professional_experience: real }] });
t('an amount your bullets state is kept', /£400k/.test(kept.cvText) && !kept.reverted.length, JSON.stringify(kept.reverted));

const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('the on-page tailoring runs the same check before the files are built', /RecruiterAudit\.inventedNumberAudit\(cvTextOut, coverTextOut/.test(content)
  && content.indexOf('RecruiterAudit.inventedNumberAudit(cvTextOut') < content.indexOf('DocxGenerator.fromCvText(cvTextOut'), 'missing or after the DOCX');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
