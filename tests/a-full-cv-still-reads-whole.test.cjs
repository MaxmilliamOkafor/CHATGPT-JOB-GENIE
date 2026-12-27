// Six real CVs read as a recruiter reads them (26 Dec 2026): a project ended
// "..., then retrains.", a degree was "Artificial Intelligence and ML", Skills
// opened on "Testing", a full CV had no result in its summary, and the letter
// for an AI agent job never told the language model project.
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const R = process.env.JG_DIR || path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'letter-story.js', 'cv-polish.js']) require(path.join(R, f));
const CP = globalThis.CvPolish;
const words = (t) => t.split(/\s+/).filter((x) => /[A-Za-z0-9]/.test(x)).length;
// Long bullets, each about something else (two alike are rightly made one).
const SY = ['ba', 'ko', 'ri', 'tu', 'me', 'lo', 'sa', 'vi', 'no', 'pe'];
const word = (n) => SY[n % 10] + SY[Math.floor(n / 10) % 10] + SY[Math.floor(n / 100) % 10] + 'r';
const LONG = (i) => 'Moved the ' + Array(24).fill(0).map((_, k) => word(i * 24 + k)).join(' ') + ' service to a new home';
const cv = (o) => `Sam Lee
${o.title}
Dublin, Ireland | sam@example.com

PROFESSIONAL SUMMARY
Developer with a strong background in data, cloud and AI, and 7+ years at Acme and Bank. Skilled in data analysis and reporting dashboards, with Python, SQL and Tableau.

PROFESSIONAL EXPERIENCE
Acme	Dublin, Ireland
Software Engineer
January 2020 - Present
- Build and own Python backend services for the ads platform, serving billions of requests daily.
- Mentored 2 junior engineers and an intern who converted to a permanent role.
- Rebuilt the PySpark pipeline behind impression reporting, cutting the overnight run from 6 hours to under one.
${Array(o.fill || 0).fill(0).map((_, i) => '- ' + LONG(i) + '.').join('\n')}

Bank	London, United Kingdom
Data Analyst
May 2016 - December 2019
- Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting the month-end cycle from 9 working days to 3.
- Rebuilt the credit risk reporting suite in SQL and Python, replacing 4 conflicting sources with a single agreed set of figures.

PROJECTS

NewsDesk
Python, LLMs (RAG), AWS
- Streams live financial news through an LLM that extracts ticker-level sentiment${o.short ? '' : ', citing the source line behind every signal'}.

DriftWatch
Python, Docker
- Framework that detects data and concept drift in a deployed model, then retrains.

EDUCATION
MSc Artificial Intelligence and ML
Imperial College London 2021

SKILLS
Testing, Java, Python, SQL, Tableau, Power BI, Docker, AWS, Access Control
Tools & technologies: Excel, Dashboards, N8n
Methods & professional skills: Collaboration, Machine Learning, Attention to detail

LANGUAGES
English (Native)`.replace(/\n\n\nBank/, '\n\nBank');
const PROFILE = JSON.stringify({ skills: ['Java', 'Python', 'SQL', 'Tableau', 'Power BI', 'Docker', 'AWS', 'Machine Learning', 'Excel'], projects: [
  { name: 'NewsDesk', bullets: ['Streams live financial news through an LLM that extracts ticker-level sentiment, citing the source line behind every signal.'] },
  { name: 'DriftWatch', bullets: ['Framework that detects data and concept drift in a deployed model, then retrains, validates and deploys the replacement without human intervention.'] }] });
const AD = 'Data Analyst. You will build reporting dashboards in Tableau and Power BI, write SQL and Python, and analyse data for finance. Testing and access control matter. Machine learning is a plus. Collaboration, attention to detail. Excel, Docker, AWS, n8n and Java.';
const run = (o, ad, letter, more) => CP.lastChecks(cv(o), letter || '', Object.assign({ maxWords: 1080, posting: ad, company: 'Contoso', profileText: PROFILE }, more));
const skills = (t) => t.split('\nSKILLS\n')[1].split('\n');

test('a project line cut short gets your ending back, or stops cleanly', () => {
  assert.match(run({ title: 'Data Analyst' }, AD).cv, /then retrains, validates and deploys the replacement without human intervention\./);
  const bare = run({ title: 'Data Analyst' }, AD, '', { profileText: '' }).cv;
  assert.match(bare, /drift in a deployed model\.\n/); assert.doesNotMatch(bare, /then retrains\./);
});
test('the degree keeps its name; tools you have used open Skills', () => {
  const r = run({ title: 'Data Analyst' }, AD).cv, s = skills(r);
  assert.match(r, /MSc Artificial Intelligence and Machine Learning/);
  const row = s[0].split(', ');
  assert.equal(row[0], 'Python');
  for (const t of ['Java', 'Testing', 'Access Control', 'Machine Learning']) assert.ok(row.includes(t), t);
  assert.ok(row.indexOf('Java') > row.indexOf('AWS') && row.indexOf('Testing') > row.indexOf('Java'));
  assert.match(r, /, n8n\b/);
  assert.doesNotMatch(s.find((x) => /professional/.test(x)), /Machine Learning/);
});
test('the work comes before the mentoring, unless the job leads people', () => {
  const at = (t, w) => t.indexOf('- ' + w);
  const a = run({ title: 'Data Analyst' }, AD).cv, b = run({ title: 'Lead Data Analyst' }, AD + '\nYou will lead a team of analysts, with coaching and mentoring every week. Mentor new joiners, coach seniors.').cv;
  assert.ok(at(a, 'Mentored') > at(a, 'Rebuilt the PySpark')); assert.ok(at(b, 'Mentored') < at(b, 'Build and own')); assert.ok(at(b, 'Rebuilt the PySpark') < at(b, 'Mentored'), 'the reporting work the ad asks about still leads');
});
test('a full CV: under 1,000 words, every bullet, one result in the summary', () => {
  for (const fill of [4, 22, 23, 24, 25]) {
    const o = { title: 'Data Analyst', fill }, was = cv(o), r = run(o, AD).cv;
    const jobs = (t) => (t.split('\nPROJECTS')[0].match(/^- /gm) || []).length;
    assert.equal(jobs(r), jobs(was));
    if (words(was) < 1000) { assert.ok(words(r) <= 999, fill + ': ' + words(r)); assert.match(r.split('\n')[5], /\. At (?:Acme|Bank), [a-z]/, fill + ': ' + r.split('\n')[5]); }
  }
});
const LETTER = `Sam Lee

Dear Contoso team,

I am applying for the AI Engineer role at Contoso.

In my current role at Acme, I build and own Python backend services for the ads platform, serving billions of requests daily.

Previously, at Bank, I rebuilt the credit risk reporting suite in SQL and Python, replacing 4 conflicting sources with a single agreed set of figures.

At Bank, I also replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting the month-end cycle from 9 working days to 3.

As an EU citizen, I have the right to work in Ireland without visa sponsorship. I would welcome a conversation about how I can help.

Kind regards,
Sam Lee`;
test('a job about language models is told about yours; another job is not', () => {
  const ai = 'AI Engineer. Build LLM agents in Python. You know LLMs, RAG and prompt engineering. Agents act alone, with guardrails.';
  const l = run({ title: 'AI Engineer', short: true }, ai, LETTER).letter;
  assert.match(l, /My own project NewsDesk streams live financial news through an LLM that extracts ticker-level sentiment, citing the source line behind every signal\./);
  assert.match(l, /at Bank, I rebuilt the credit risk/);
  assert.doesNotMatch(run({ title: 'Data Analyst' }, AD, LETTER.replace('AI Engineer', 'Data Analyst')).letter, /NewsDesk/);
});
test('a tool the ad names and your profile lists is on the CV; one you do not list is not', () => {
  const list = [{ category: 'technical', name: 'Python' }, { category: 'tools', name: 'Azure' }, { category: 'tools', name: 'Snowflake' }, { category: 'soft', name: 'Team Building' }, 'Kafka'];
  const profileText = JSON.stringify(list) + ' ' + PROFILE + ' ["Microsoft Certified: Azure Solutions Architect Expert"]';
  const ad = AD + ' You run our Azure platform and Azure PaaS services with Kafka and Pulumi. Team Building.';
  const s = skills(run({ title: 'Data Analyst' }, ad, '', { profileText }).cv), all = s.join('\n'), row = s[0].split(', ');
  assert.ok(row.includes('Azure') && row.includes('Kafka'), s[0]);
  assert.ok(row.indexOf('Azure') < row.indexOf('Kafka'), 'certified comes first: ' + s[0]);
  assert.doesNotMatch(all, /Pulumi|Snowflake|Team Building/);
});
