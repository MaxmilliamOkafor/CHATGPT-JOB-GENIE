// THE CV LEADS WITH ONE TRACK, ON TWO PAGES, WITH A CLEAN TIMELINE.
//
// Advice on a real CV (12 Nov): pick one identity, keep the recent senior
// work in front, condense the earlier roles, and tidy the timeline. The
// BSc (2016-2020) and MSc (2020-2021) overlapped the Citigroup and
// Accenture roles on the page, which reads as two full-time commitments
// at once. Now:
//   - education shows the graduation year only, which ATS parsers read as
//     the education date, so the overlap is gone without changing a date;
//   - the latest role keeps every bullet, other roles keep four, and roles
//     that ended over five years ago or lasted under a year keep three,
//     dropping the bullets least related to the posting first;
//   - Settings > Career focus is sent with every tailoring and puts that
//     track's skills line first.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
global.self = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'cv-polish.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const P = global.CvPolish, RA = global.RecruiterAudit;
const today = new Date(2026, 10, 12);

const b = (s) => '• ' + s;
const cv = [
  'Max Okafor', 'Software Engineer', 'Dublin, Ireland  |  max@example.com', '',
  'PROFESSIONAL EXPERIENCE',
  'Meta January 2023 - Present', 'Software Engineer Dublin, Ireland',
  b('Cut response times on backend services by running downstream calls in parallel (Python, C++).'),
  b('Brought the overnight reporting run down from six hours to under one with PySpark.'),
  b('Rebuilt the campaign diagnostics tool in React and TypeScript.'),
  b('Resolved a production failure that had recurred monthly for over a year.'),
  b('Raised automated test coverage with pytest and added build checks.'),
  'SolimHealth August 2022 - December 2022', 'AI Product Manager Dallas, Texas, United States',
  b('Led AI and NLP development for a dementia detection product.'),
  b('Built a speech analysis pipeline for clinicians.'),
  b('Developed the clinician dashboard in React.'),
  b('Personalised each screening session with patient history.'),
  b('Shipped every release on the committed date.'),
  'Accenture April 2021 - July 2022', 'Solutions Architect London, United Kingdom',
  b('Architected a migration to 47 AWS microservices on EKS.'),
  b('Reduced environment provisioning to a single pipeline run with Terraform.'),
  b('Moved four teams to daily deployment with GitHub Actions.'),
  b('Established monitoring with Prometheus and Grafana.'),
  b('Closed all but three ISO 27001 pre-audit gaps.'),
  b('Served as technical lead on five pre-sales bids, presenting to client CTOs.'),
  'Citigroup August 2017 - March 2021', 'Data Analyst London, United Kingdom',
  b('Rebuilt the credit risk reporting suite in SQL and Python.'),
  b('Replaced a 40-tab Excel pack with Power BI dashboards.'),
  b('Redesigned anti-money laundering alert scoring in Python.'),
  b('Automated the daily regulatory data feed with Airflow.'),
  b('Led the IFRS 9 staging criteria review.'),
  '',
  'TECHNICAL SKILLS',
  'Programming: Python, TypeScript, C++, SQL',
  'Cloud & DevOps: AWS, Kubernetes, Terraform',
  'Data & ML: PySpark, Airflow, NLP, Machine Learning',
  'Languages: English (fluent), German (advanced)',
  '',
  'EDUCATION',
  'MSc Artificial Intelligence and Machine Learning',
  'Imperial College London August 2020 - June 2021',
  'BSc Computer Science',
  'University of Derby 2016 - 2020',
  'Trinity College Dublin September 2025 - Present',
].join('\n');

const run = (o) => P.polishCv(cv, Object.assign({ today }, o)).text;
const role = (text, name) => {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.startsWith(name));
  const out = [];
  for (let i = at + 2; i < lines.length && /^•/.test(lines[i]); i++) out.push(lines[i]);
  return out;
};

// ── Education ─────────────────────────────────────────────────────────
const out = run({ asked: ['Sales', 'Python'] });
t('a month-and-year range shows the graduation year', /^Imperial College London 2021$/m.test(out), (out.match(/^Imperial.*$/m) || [])[0]);
t('a year range shows the graduation year', /^University of Derby 2020$/m.test(out), (out.match(/^University of Derby.*$/m) || [])[0]);
t('a course still running keeps its range', /^Trinity College Dublin September 2025 - Present$/m.test(out), (out.match(/^Trinity.*$/m) || [])[0]);
t('work dates are untouched', /^Citigroup August 2017 - March 2021$/m.test(out) && /^Meta January 2023 - Present$/m.test(out), 'changed');

// The audit's own date restoring writes the year too.
const restored = RA.restoreEducationDates('EDUCATION\nBSc Computer Science\nUniversity of Derby\n',
  [{ institution: 'University of Derby', degree: 'BSc Computer Science', startDate: 'August 2016', endDate: 'July 2020' }]);
t('a date restored from the profile is the graduation year', /University of Derby\n2020\b/.test(restored.text) && !/2016/.test(restored.text), restored.text);

// ── Roles ─────────────────────────────────────────────────────────────
t('the latest role keeps every bullet', role(out, 'Meta').length === 5, role(out, 'Meta').length);
t('a role under a year keeps three', role(out, 'SolimHealth').length === 3, role(out, 'SolimHealth').length);
t('a recent role keeps four', role(out, 'Accenture').length === 4, role(out, 'Accenture').length);
t('a role that ended over five years ago keeps three', role(out, 'Citigroup').length === 3, role(out, 'Citigroup').length);
t('the bullet the posting cares about stays ("pre-sales" for Sales)', role(out, 'Accenture').some((l) => /pre-sales bids/.test(l)), role(out, 'Accenture').join(' / '));
t('running it again changes nothing', P.polishCv(out, { today, asked: ['Sales', 'Python'] }).text === out, 'second run differs');
const single = 'Max Okafor\nEngineer\nDublin, Ireland  |  max@example.com\n\nPROFESSIONAL EXPERIENCE\nAcme January 2010 - March 2012\nEngineer\n' + [1, 2, 3, 4, 5].map((n) => b('Did thing ' + n + ' well.')).join('\n') + '\n';
t('a CV with one role is left alone', P.polishCv(single, { today }).text.split('\n').filter((l) => /^•/.test(l)).length === 5, 'trimmed');

// ── Career focus ──────────────────────────────────────────────────────
const skills = (text) => { const l = text.split('\n'); const i = l.indexOf('TECHNICAL SKILLS'); return l[i + 1]; };
t('with no focus the skills order is unchanged', /^Programming:/.test(skills(out)), skills(out));
t('"Machine Learning Engineer" leads with Data & ML', /^Data & ML:/.test(skills(run({ careerFocus: 'Machine Learning Engineer' }))), skills(run({ careerFocus: 'Machine Learning Engineer' })));
t('"Solutions Architect" leads with Cloud & DevOps', /^Cloud & DevOps:/.test(skills(run({ careerFocus: 'Solutions Architect' }))), skills(run({ careerFocus: 'Solutions Architect' })));
t('a focus never moves Languages to the top', !/^Languages:/.test(skills(run({ careerFocus: 'Senior Software Engineer (backend)' }))), skills(run({ careerFocus: 'Senior Software Engineer (backend)' })));

const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
const popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('Settings has a Career focus field', /id="careerFocus"/.test(html), 'missing');
t('it is kept on this device', /jg_career_focus/.test(popup) && /jg_career_focus/.test(content), 'not saved');
t('it is sent with every tailoring, from the popup and the page', /careerFocus: this\._careerFocus \|\| undefined/.test(popup) && /careerFocus: careerFocus \|\| undefined/.test(content), 'not sent');
t('and reaches the polish on both paths', /careerFocus: this\._careerFocus/.test(popup) && /polishCv\(cvTextOut, \{ careerFocus,/.test(content), 'not passed');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
