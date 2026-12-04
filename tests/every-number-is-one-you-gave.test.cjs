// A figure in the CV or letter that you never gave ("a team of 12",
// "grew revenue by 40%") is the claim an interviewer asks about first.
// It goes back to your own bullet, or its sentence comes out, or it is
// named for you. Years, dates, phones, versions and the ad's own numbers
// are not claims.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const log = console.log; console.log = () => {};
const R = require('../recruiter-audit.js');
console.log = log;
const orig = ['EXPERIENCE', 'Citigroup | Risk Analyst | 2023 - Present',
  '•  Rebuilt the credit risk model in Python, cutting false positives by 32% across £3.2m of monthly exposure.',
  '•  Led a team of four analysts on the reporting rebuild.',
  '•  Automated reporting in Power BI, saving 12 hours a week.'].join('\n');
const run = (cv, cl, o) => R.inventedNumberAudit(cv, cl || '', Object.assign({ originalCV: orig, jdText: 'Risk Analyst, reference R-1234. ISO 27001 experience.' }, o || {}));

let r = run(['PROFESSIONAL EXPERIENCE', '•  Led a team of 12 analysts on the reporting rebuild.'].join('\n'));
t('"a team of 12" goes back to your "team of four"', /Led a team of four analysts/.test(r.cvText) && r.reverted.length === 1, r);
r = run('•  Automated reporting in Power BI, saving 12 hours a week and 50% of effort.');
t('an added "50%" goes back to your bullet', /saving 12 hours a week\.$/.test(r.cvText.trim()), r.cvText);
r = run('PROFESSIONAL SUMMARY\nRisk analyst. Cut false positives by 32%. Grew revenue by 40%.\n\nEXPERIENCE\n•  x');
t('a summary sentence with a figure from nowhere comes out', !/40%/.test(r.cvText) && /Cut false positives by 32%/.test(r.cvText));
r = run('', ['Max', '16 October 2026', '', 'Dear Sarah,', '', 'I applied today, reference R-1234. At Citi I cut false positives by 32%. I also grew revenue by 60%.', '', 'Kind regards,', 'Max'].join('\n'));
t('a letter sentence with a figure from nowhere comes out', !/60%/.test(r.coverText) && /32%/.test(r.coverText) && /R-1234/.test(r.coverText));
t('...and the date stays', /16 October 2026/.test(r.coverText));
r = run('•  Achieved ISO 27001 readiness across 3 regions.');
t('one with no safe fix is named, not changed', r.flagged.length === 1 && r.flagged[0].figures.join() === '3' && /3 regions/.test(r.cvText), r.flagged);
t('the ad\'s own number (ISO 27001) is not a claim', !r.flagged.some((f) => f.figures.includes('27001')));
r = run('•  Rebuilt the credit risk model in Python 3, cutting false positives by 32% across £3.2 million of monthly exposure.\n•  Led 4 analysts.\n•  Built SOC 2 controls on EC2.');
t('"£3.2 million" is your "£3.2m"; "4 analysts" is your "four analysts"; versions are not claims', !r.reverted.length && !r.removed.length && !r.flagged.length, r);
r = run('•  Led 12 analysts.', '', { sources: ['My story: I once led 12 analysts through a migration.'] });
t('a figure from your stories counts as yours', !r.reverted.length && !r.flagged.length);
r = R.inventedNumberAudit('•  Grew revenue by 40%.', '', { originalCV: '' });
t('with nothing of yours to compare, nothing is changed', r.cvText === '•  Grew revenue by 40%.' && !r.flagged.length);
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
