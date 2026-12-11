// Max's review of the Appian "Associate Solutions Consultant" CV and letter
// (8 Dec 2026): skills split into "continued" lines, summary repeating whole
// bullets, wrong years, the website leading the contact line, the year run
// into the school, and a letter about "AI" and ranking models for a pre-sales job.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
const JD = fs.readFileSync(path.join(__dirname, 'fixtures-appian-asc-jd.txt'), 'utf8');
const CV = [
 'Maxmilliam Okafor','Associate Solutions Consultant','maxmilliamlabs-ai.web.app','+353 87 426 1508 | maxokafordev@gmail.com | www.linkedin.com/in/maxokafor | github.com/MaxmilliamOkafor','',
 'PROFESSIONAL SUMMARY','Solutions Architect working across Python and SQL.','',
 'PROFESSIONAL EXPERIENCE',
 'Meta\tDublin, Ireland','Software Engineer','January 2023 - Present',
 '- Deliver ranking model improvements in Python and PyTorch, including new inputs derived from advertiser bid history, which produced a revenue increase that held across a four-week live test.',
 '- Rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL. It had been slow enough that sales engineers raised tickets rather than use it, and the rewrite cleared most of that queue.','',
 'Accenture\tLondon, United Kingdom','Solutions Architect','April 2021 - July 2022',
 '- Acted as technical lead on five pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs.',
 '- Set up monitoring and alerting in Prometheus, Grafana and Datadog with formal reliability targets, so the platform detected production issues before customers reported them.','',
 'Citi\tLondon, United Kingdom','Junior Analyst','August 2017 - April 2019',
 '- Collected requirements from nine stakeholder groups for a data warehouse migration, authored the specification and test scripts, and led acceptance testing across three releases that went live without a defect.',
 '- Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting the month-end reporting cycle from nine working days to three.','',
 'TECHNICAL SKILLS','Tools & technologies: Python, SQL, TypeScript, C++, Node.js, React, AWS, Azure, Google Cloud Platform','Tools & technologies continued: Kubernetes, Docker, Terraform, CI/CD, Apache Spark, Airflow, Kafka, Machine Learning, Deep Learning, NLP','Tools & technologies continued: Power BI','',
 'EDUCATION','Master of Science (MSc) in Artificial Intelligence and Machine Learning | Imperial College London 2021','Bachelor of Science (BSc) in Computer Science | University of Derby 2020'].join('\n');
const S = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8) }).text;
const sum = S.split('\n')[6];
t('years come from the earliest date shown (Aug 2017)', /9\+ years/.test(sum), sum);
t('a tool name keeps its capital', /across Python/.test(sum) && !/python/.test(sum), sum);
t('the summary does not repeat a bullet word for word', !/authoring the architecture sections/.test(sum), sum);
const LET = 'Maxmilliam Okafor\nP: +353 87 426 1508\n\nDear Hiring Team,\n\nx.\n\nAs an EU citizen, I have the right to work in Spain without visa sponsorship.\n';
const L = A.letter(LET, { cv: S, jobTitle: 'Associate Solutions Consultant', company: 'Appian Corporation', jobDescription: JD, name: 'Maxmilliam Okafor', needs: ['AI', 'Python', 'SQL'] }).text;
t('greeting without the legal form', /Dear Appian team,/.test(L), L.slice(0, 200));
t('a pre-sales job centres on pre-sales work, not "AI"', /centres on pre-sales/.test(L) && !/centres on (?:ai|AI)\b/.test(L), L);
t('the pre-sales bids are the proof', /five pre-sales bids/.test(L), L);
t('ranking models are not the proof for pre-sales', !/ranking model/.test(L), L);
t('the right to work line is kept', /right to work in Spain/.test(L));
const raw = A.buildCv(S, { style: 'blue' }); const pdf = typeof raw === 'string' ? raw : Buffer.from(raw).toString('binary');
t('no "continued" skills line', !/continued\s*:/.test(pdf));
t('skills grouped by kind', /languages: /i.test(pdf) && /Cloud & DevOps: /.test(pdf));
t('a tool the experience names joins Skills (Tableau)', /Tableau/.test(pdf.slice(pdf.indexOf('Data & AI'))));
t('the school stands apart from its year', !/Imperial College London 2021/.test(pdf) && /Imperial College London/.test(pdf));
const hdr = pdf.slice(0, pdf.indexOf('PROFILE') > 0 ? pdf.indexOf('PROFILE') : 4000);
t('the phone comes before the portfolio site', hdr.indexOf('426 1508') < hdr.indexOf('web.app'), '');
{ const lp = A.buildLetter(L, { name: 'Maxmilliam Okafor', date: new Date(2026, 11, 8) }); const ls = typeof lp === 'string' ? lp : Buffer.from(lp).toString('binary'); t('the letter is dated the European way', /8 December 2026/.test(ls) && !/December 8, 2026/.test(ls)); }
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
