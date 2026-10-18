// Workday's HiredScore: a B needs every basic (required) qualification,
// and Fit & Gap shows the recruiter where in the work history each one
// is evidenced. So the required ones are woven into bullets first, and
// the quality notes say which are shown only in the skills list or not
// at all.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const log = console.log; console.log = () => {};
const R = require('../recruiter-audit.js');
console.log = log;
const cv = 'Max\nRisk Analyst\n\nPROFESSIONAL EXPERIENCE\nCiti\tJan 2020 - Present\nAnalyst\tDublin\n•  Built credit risk models in Python and SQL.\n\nTECHNICAL SKILLS\nProgramming: Python, SQL, Tableau\n\nEDUCATION\nBSc';
const kw = { all: ['Python', 'SQL', 'Tableau', 'Salesforce', 'Excel'], highPriority: ['Python', 'SQL', 'Tableau', 'Salesforce'] };
const rq = R.requiredQualifications(cv, kw);
t('counts the required items shown in the work history', rq.total === 4 && rq.shown === 2, rq);
t('names the ones only in the skills list', rq.listedOnly.join() === 'Tableau');
t('names the ones not on the CV at all', rq.absent.join() === 'Salesforce');
for (const co of ['KPMG', 'ACME CORPORATION', 'IBM']) {
  const c2 = 'Max\n\nPROFESSIONAL EXPERIENCE\n' + co + '\nData Engineer\nJan 2022 - Present\n•  Built Python pipelines on Kubernetes.\n\nSkills\nProgramming: Python, SQL, Kubernetes';
  const r2 = R.requiredQualifications(c2, { all: [], highPriority: ['Python', 'Kubernetes', 'SQL'] });
  t('an employer in capitals (' + co + ') is not taken for the end of the work history', r2.shown === 2 && r2.listedOnly.join() === 'SQL', r2);
}
t('no required list, no note', R.requiredQualifications(cv, ['Python']) === null);
const audited = R.runRecruiterAudit({ cvText: cv, coverLetterText: '', jdText: 'Python, SQL, Tableau and Salesforce required.', jdTitle: 'Risk Analyst', jobKeywords: kw });
t('the audit reports it in the quality notes', audited.report.warnings.some((w) => w.kind === 'required-qualifications'));
const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
t('the popup recounts on the final CV, after the top-up', /RecruiterAudit\.requiredQualifications\(this\.generatedDocuments\.cv, this\.generatedDocuments\.keywords\)/.test(pop) && /'required-qualifications': \(w\) => 'Required by the ad: '/.test(pop));
const ra = fs.readFileSync(path.join(__dirname, '..', 'recruiter-audit.js'), 'utf8');
t('required items are woven into bullets before preferred ones', /required\.concat\(_flatKeywords\(jobKeywords\)\)/.test(ra));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
