// EVERY COVER LETTER IS CHECKED AFTER IT IS WRITTEN, AND FIXED.
//
// Two real letters from the same day: one pinned "from nine working days
// to three" on the credit risk suite (on the CV it belongs to the Power
// BI replacement), both carried stock lines ("resonates with my
// passion", "I believe my background ... will allow me", "well-prepared
// to contribute"), and the Engineering Manager one was 120 words with
// nothing about the people he has led. Each is repaired with the
// candidate's own words, never flagged and left.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const CV=['Maxmilliam Okafor','','PROFESSIONAL EXPERIENCE',
'Meta\tJanuary 2023 - Present','Software Engineer',
'•  Build and own backend services written in Python and C++ for Meta\'s ads delivery platform, which serves billions of requests daily and cut response times by running downstream calls in parallel rather than in sequence.',
'•  Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one so the data is ready before the reporting team\'s deadline rather than after it.',
'•  Mentor two junior engineers and an intern who converted to a permanent role and author the design documents for cross team changes, including consolidating three duplicated services behind one interface.',
'Accenture\tMarch 2021 - July 2022','Solutions Architect',
'•  Architected a UK retail client\'s migration from a legacy application to AWS microservices on EKS, delivering all 47 services in 11 months and cutting annual infrastructure cost through right sizing and reserved instances.',
'•  Chaired the architecture review board across three client accounts and mentored four consultants through AWS certification.',
'Citigroup\tAugust 2017 - March 2021','Data Analyst',
'•  Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, cutting the month end reporting cycle from nine working days to three and removing the manual rebuild entirely.',
'•  Rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn consumer lending portfolio, replacing four conflicting sources with a single agreed set of exposure figures used daily by risk and finance.',
'•  Trained 24 analysts across the London and Belfast offices in SQL and Power BI, reducing turnaround on routine data requests to same day.',
'','EDUCATION','Imperial College London'].join('\n');
const CL1=`Maxmilliam Okafor
Dublin, Ireland  |  Email: maxokafordev@gmail.com  |  +353 087 426 1508
Date: September 22, 2026
Re: Application for Customer Advocacy & Customer Marketing Graduated Internship (12 months)
Dear Hiring Manager,
My recent work involved rebuilding a credit risk reporting suite that streamlined processes, achieving a significant reduction of the reporting cycle from nine working days to three.
In my previous role, I replaced a complex Excel reporting pack with a Power BI and Tableau suite, which enhanced data accessibility and accuracy for stakeholders. This experience aligns well with your need for someone who can manage data effectively and support marketing asset development to showcase customer success.
The emphasis on making processes work for people and the planet resonates with my passion for using technology to drive positive change. I believe my background in AI and project management will allow me to effectively support your initiatives in customer advocacy.
I look forward to the opportunity to discuss how my skills can contribute to the success of Celonis. Thank you for considering my application.
Sincerely,
Maxmilliam Okafor`;
const CL2=`Maxmilliam Okafor
Date: September 22, 2026
Re: Application for Engineering Manager
Dear Hiring Manager,
With a solid background in software engineering and a focus on observability, I am well-prepared to contribute to Grafana Labs as an Engineering Manager. My experience in building scalable backend services and implementing monitoring solutions aligns closely with your need for effective observability tools.
At Meta, I led the rebuilding of a critical data pipeline, reducing processing time from six hours to under one hour. This improvement not only enhanced data availability but also significantly improved the reporting team's efficiency.
The emphasis on AI-assisted development resonates with my experience in integrating AI tools to enhance productivity and streamline workflows.
I look forward to discussing how my background and skills can support the work at Grafana Labs.
Sincerely,
Maxmilliam Okafor`;

const EM = 'Engineering Manager';
const CA = 'Customer Advocacy & Customer Marketing Graduated Internship (12 months)';
const r1 = RA.repairCoverLetter(CV, CL1, { jdTitle: CA, jobKeywords: ['Excel', 'Power BI', 'customer'] });
const r2 = RA.repairCoverLetter(CV, CL2, { jdTitle: EM, jobKeywords: ['observability', 'Grafana'] });
const body = (x) => RA.coverLetterBody(x).join(' ');

console.log('A FIGURE STAYS ON THE ACHIEVEMENT IT BELONGS TO');
t('  "nine working days to three" is off the credit risk sentence',
  !/credit risk[^.]*nine working days/i.test(r1.text), body(r1.text));
t('  ...the sentence itself survives, true', /rebuilding a credit risk reporting suite/.test(r1.text), body(r1.text));
t('  ...and the fix is named', r1.fixes.some((f) => f.kind === 'figure-on-wrong-achievement'), JSON.stringify(r1.fixes));
t('  a figure on the right achievement is left alone',
  /At Meta, I led the rebuilding of a critical data pipeline, reducing processing time from six hours to under one hour\./.test(r2.text),
  body(r2.text));
{
  const made = CL2.replace('from six hours to under one hour', 'from six hours to 12 minutes');
  const r = RA.repairCoverLetter(CV, made, { jdTitle: EM });
  t('  a figure that is on no CV bullet is cut', !/12 minutes/.test(r.text), body(r.text));
}

console.log('\nSTOCK LINES GO');
for (const [re, r] of [[/resonates/i, r1], [/I believe my/i, r1], [/well-prepared/i, r2], [/resonates/i, r2]]) {
  t('  no ' + re, !re.test(r.text), body(r.text));
}
t('  the closing paragraph is kept', /I look forward to/.test(r1.text) && /I look forward to/.test(r2.text), '');

console.log('\nA SHORT BODY IS MADE WHOLE WITH THE CV\'S OWN WORK');
for (const [name, r] of [['customer advocacy', r1], ['engineering manager', r2]]) {
  const w = RA.coverLetterHealth(r.text).bodyWords;
  // At most two CV lines are added (5 Nov): a letter is not the CV read out.
  t('  ' + name + ': body at least 100 words', w >= 100, w);
  t('  ' + name + ': and under 350', RA.coverLetterHealth(r.text).wordCount <= 350, RA.coverLetterHealth(r.text).wordCount);
}
t('  the management letter now talks about the people',
  /mentor/i.test(body(r2.text)), body(r2.text));
t('  every added sentence is a CV bullet, word for word after "I"',
  r2.text.split('\n').filter((l) => /^At (?:Meta|Accenture|Citigroup), I /.test(l)).every((l) =>
    l.split(/(?<=\.)\s+(?=At |I also )/).every((sent) => {
      const core = sent.replace(/^(?:At [A-Za-z]+, I |I also )/, '').replace(/\.$/, '').toLowerCase();
      return CV.toLowerCase().includes(core) || /led the rebuilding/.test(sent);
    })), body(r2.text));
t('  nothing already in the letter is added again',
  (r2.text.match(/six hours/g) || []).length === 1, body(r2.text));
t('  no em dashes', !/[\u2013\u2014]/.test(r1.text + r2.text), '');

console.log('\nA GOOD LETTER IS NOT TOUCHED');
{
  const good = ['Dear Hiring Manager,',
    'I am applying for the Data Analyst role because your team is replacing spreadsheet reporting with a governed Power BI estate, which is the work I have done for the last four years.',
    'At Citigroup I replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, cutting the month end reporting cycle from nine working days to three. I also trained 24 analysts across the London and Belfast offices in SQL and Power BI, so routine data requests were turned around the same day.',
    'Before that I rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn consumer lending portfolio, replacing four conflicting sources with a single agreed set of exposure figures used daily by risk and finance teams across the bank.',
    'I would welcome the chance to talk through how that experience maps to the reporting roadmap you describe, and what the first ninety days in the role would need to deliver.',
    'Sincerely,', 'Maxmilliam Okafor'].join('\n');
  const r = RA.repairCoverLetter(CV, good, { jdTitle: 'Data Analyst' });
  t('  no fixes on a letter that is already right', r.fixes.length === 0 && r.text === good, JSON.stringify(r.fixes));
}

console.log('\nTHE FULL AUDIT RUNS IT');
{
  const out = RA.runRecruiterAudit({ cvText: CV, coverLetterText: CL2, jdText: 'Engineering manager for observability.',
    jdTitle: EM, candidateName: 'Maxmilliam Okafor' });
  t('  the letter that comes out is the repaired one', !/well-prepared/.test(out.coverLetterText)
    && RA.coverLetterHealth(out.coverLetterText).bodyWords >= 100, out.coverLetterText);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
