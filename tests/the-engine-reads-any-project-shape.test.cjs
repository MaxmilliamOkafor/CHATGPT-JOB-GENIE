// A project whose technologies were plain text stopped the tailoring engine
// ("join is not a function"); the backup route then cut bullets (25 Dec 2026).
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const { JSDOM } = require((process.env.D || path.join(R, 'node_modules')) + '/jsdom');
const test = require('node:test'), assert = require('node:assert');
const w = new JSDOM('', { runScripts: 'outside-only', url: 'https://x.test/' }).window;
for (const f of ['jd-keywords.js', 'aiapply-keywords.js', 'job-match.js', 'aiapply-engine.js']) if (fs.existsSync(path.join(R, f))) w.eval(fs.readFileSync(path.join(R, f), 'utf8'));
const bullets = ['Built Python services for 3 teams.', 'Ran Airflow data pipelines every night.', 'Wrote SQL reports for finance.', 'Mentored 2 junior engineers.'];
const cv = 'Jane Doe\nData Engineer\n\nPROFESSIONAL SUMMARY\nData engineer with 5 years of experience.\n\nPROFESSIONAL EXPERIENCE\nAcme\tDublin, Ireland\nData Engineer\nJanuary 2020 - Present\n' + bullets.map((b) => '- ' + b).join('\n') + '\n\nSKILLS\nPython, SQL, Airflow\n\nEDUCATION\nBSc Computer Science\nUniversity of Derby\n2019\n';
const jd = 'We need a data engineer. You will build data pipelines in Python, SQL and Airflow. Requirements: Python, SQL, Airflow, Kafka.';
const run = (relevant_projects) => w.AiApplyEngine.tailor(cv, jd, { title: 'Data Engineer', company: 'Beta', profile: { skills: ['Python', 'SQL', 'Airflow'], professional_experience: [{ title: 'Data Engineer', company: 'Acme', bullets }], relevant_projects } });
for (const [name, p] of Object.entries({
  'technologies as text': [{ name: 'S', technologies: 'Kafka, React', bullets: ['Streams news.'] }],
  'technologies as a list': [{ name: 'S', technologies: ['Kafka', 'React'], bullets: ['Streams news.'] }],
  'the website\'s own shape': [{ name: 'S', techStack: 'Kafka, React', skills: [], bullets: ['Streams news.'] }],
  'bullets as text, and an empty row': [{ name: 'S', bullets: 'Streams news.' }, null],
  'no projects': null,
})) test(name + ': the engine runs and every bullet stays', () => {
  const r = run(p);
  assert.ok(r && r.text);
  assert.equal((r.text.match(/^\s*[-•] .*(?:services|pipelines|reports|junior)/gm) || []).length, 4, r.text);
});
