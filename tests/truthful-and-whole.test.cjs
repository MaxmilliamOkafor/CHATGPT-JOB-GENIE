// TRUTHFUL AND WHOLE (3 Dec), from two ATS-writing briefs the user shared.
//
// 1. A related skill is not the same skill: Scrum Master, Product Owner,
//    UAT, test cases, backlog ownership, Scrum ceremonies, executive
//    leadership and line management stay only where the profile names them.
// 2. A bullet ends as a sentence: no "...the workflow by", no empty bullet.
// 3. The letter is in your voice ("I can", never "Maxmilliam can") and
//    never points at a gap ("not listed on my resume").
// 4. A built PDF never splits a keyword at a line wrap.
// 5. The fit is said honestly: must-haves only, and "consider skipping"
//    under 40%.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const C = require(path.join(DIR, 'cv-polish.js'));

const PROFILE = ('Software Engineer at Meta: built Kafka and Airflow pipelines into Snowflake and dashboards for QA teams, using Jira and Confluence. '
  + 'Data Analyst at Citi: requirements gathering, data validation, SQL, Python, Power BI. Solutions Architect at Accenture: Azure, Google Cloud, Azure DevOps. ').repeat(2);

// ---- 1. adjacent is not the same
const bad = (s) => C.unbackedAdjacent(s, PROFILE).map((a) => a.name);
t('Scrum Master is not proved by Agile or Jira', bad('Served as Scrum Master for two teams').includes('Scrum Master'));
t('UAT is not proved by quality assurance', bad('Coordinated UAT with business users').includes('UAT'));
t('backlog ownership is not proved by Jira', bad('Owned the product backlog in Jira').includes('backlog ownership'));
t('executive leadership is not proved by stakeholders', bad('Presented to the C-suite').includes('executive leadership'));
t('...but a profile that names it keeps it', C.unbackedAdjacent('Served as Scrum Master', PROFILE + ' Scrum Master for the payments squad.').length === 0);
t('with no profile to check against, nothing is judged', C.unbackedAdjacent('Served as Scrum Master', '').length === 0);

const CV = ['Max Okafor', 'Software Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL SUMMARY',
  'Software engineer with Agile delivery, Scrum Master, Jira and stakeholder management experience.', '',
  'PROFESSIONAL EXPERIENCE', 'Meta', 'Software Engineer | Dublin', 'January 2023 - Present',
  '- Rebuilt QA reporting with Apache Kafka and Apache Airflow, automating the workflow by',
  '- Built dashboards for six QA teams, supporting UAT and release readiness.',
  '- ',
  '- Built pipelines into Snowflake for the reporting team.', '',
  'TECHNICAL SKILLS', 'Delivery: UAT, Jira, Confluence', '', 'EDUCATION', 'MSc AI'].join('\n');
const out = C.polishCv(CV, { profileText: PROFILE }).text;
t('the summary loses the unproved Scrum Master', /Agile delivery, Jira and stakeholder management/.test(out) && !/Scrum Master/.test(out), out.split('\n')[5]);
t('a bullet loses the trailing UAT clause, keeping its work', /- Built dashboards for six QA teams\.$/m.test(out), out);
t('the skills row loses UAT', /Delivery: Jira, Confluence/.test(out), out);
const rows = C.polishCv(['Max Okafor', 'Data Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL EXPERIENCE', 'Meta', 'Engineer', '2023 - Present', '- Built pipelines in SQL and Python.', '',
  'TECHNICAL SKILLS', 'Delivery: UAT, Jira, Confluence', 'Testing: UAT', 'Data: SQL, Power BI', '', 'EDUCATION', 'MSc'].join('\n'), { profileText: PROFILE }).text;
t('a skills row keeps its label when its first item goes', /Delivery: Jira, Confluence/.test(rows), rows);
t('...and a row left with nothing goes', !/Testing:/.test(rows) && /Data: SQL, Power BI/.test(rows), rows);
t('a bullet with nothing unproved is untouched', /- Built pipelines into Snowflake for the reporting team\./.test(out));

// ---- 2. a bullet ends as a sentence
t('a bullet cut off mid-phrase ends on what it said', /- Rebuilt QA reporting with Apache Kafka and Apache Airflow, automating the workflow\.$/m.test(out), out);
t('an empty bullet goes', !/^-\s*$/m.test(out), out);
const kept = C.noCutOffBullets(['- Shipped it by', '- Led the team.'], []);
t('a fragment too short to stand is left for you, never mangled', kept[0] === '- Shipped it by' && kept[1] === '- Led the team.', JSON.stringify(kept));

// ---- 3. the letter's voice
const LETTER = ['Maxmilliam Okafor', 'Dublin, Ireland  |  max@example.com', '', '2 December 2026', '', 'Re: Scrum Master', '', 'Dear Hiring Manager,', '',
  'At Meta, I built Kafka and Airflow pipelines into Snowflake and dashboards for six global quality-assurance teams.', '',
  'This background would enable me to contribute to Scrum ceremonies, backlog refinement and UAT as required. I bring hands-on familiarity with Jira and Confluence. '
  + 'My current IT-II/Tier 3 clearance status is not listed on my resume, and I would be pleased to discuss eligibility.', '',
  'Maxmilliam can help improve delivery transparency through disciplined analysis. Maxmilliam\'s background fits the team.', '', 'Kind regards', 'Maxmilliam Okafor'].join('\n');
const L = C.polishLetter(LETTER, { name: 'Maxmilliam Okafor', profileText: PROFILE });
t('never "Maxmilliam can": it is "I can"', /\bI can help improve delivery transparency/.test(L) && !/Maxmilliam can/.test(L), L);
t('never "Maxmilliam\'s": it is "My"', /My background fits the team/.test(L), L);
t('the sign-off keeps your name', /Kind regards\nMaxmilliam Okafor\s*$/.test(L), L.slice(-60));
t('a sentence pointing at what the CV lacks goes', !/not listed on my resume/i.test(L), L);
t('a sentence claiming unproved Scrum ceremonies, backlog refinement and UAT goes', !/Scrum ceremonies|UAT/.test(L), L);
t('...and the proved sentence beside it stays', /I bring hands-on familiarity with Jira and Confluence\./.test(L), L);
for (const s of ['Although it is not on my CV, I have used Kubernetes.', 'My resume does not show my Python work.', 'I do not yet hold the AWS certification.'])
  t('gone: ' + s, !C.polishLetter(['Dear Hiring Manager,', '', 'I built the pipeline at Meta. ' + s, '', 'Kind regards', 'Max'].join('\n'), { name: 'Max Okafor' }).includes(s.slice(0, 20)));

// ---- 4. a built PDF never splits a keyword at a wrap
const T = require(path.join(DIR, 'text-pdf.js'));
const long = 'Designed an event-driven, cloud-native platform with end-to-end CI/CD and real-time monitoring across '.repeat(4);
const lines = T.wrap(long);
t('a long line wraps on spaces', lines.length > 1, lines.length);
t('...never inside a hyphenated keyword', lines.every((l) => !/-$/.test(l.trim())) && lines.join(' ').split(/\s+/).join(' ') === long.trim().split(/\s+/).join(' '),
  lines.find((l) => /-$/.test(l.trim())));

// ---- 5. the fit, honestly
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the fit is measured on the must-haves only', /jobFit\(cvText, must\)/.test(pop) && /this\.jobFit\(this\.generatedDocuments\.cv \|\| '', canonical && canonical\.highPriority\)/.test(pop), 'fit');
t('...with four honest levels', /pct >= 80 \? 'Strong' : pct >= 60 \? 'Moderate' : pct >= 40 \? 'Partial' : 'Low'/.test(pop), 'levels');
t('...and a low fit says consider skipping', /Consider skipping, or apply with a letter that addresses the gaps\./.test(pop), 'skip');
t('the popup shows it under the coverage gauge', /id="jobFitLine"/.test(fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8')), 'element');
t('the letter is checked against your profile, not only the CV', /profileText: profileText\.length > 200 \? profileText : '',\n\s+jobDescription/.test(pop), 'letter evidence');

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
