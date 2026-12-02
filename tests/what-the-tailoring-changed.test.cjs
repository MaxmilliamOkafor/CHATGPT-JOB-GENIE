// WHAT THE TAILORING CHANGED. A tailored CV used to arrive with only a
// coverage gauge; checking it meant reading it line by line against your
// own. The popup now says in at most five lines what changed: coverage
// before and after, the job's words it now uses, what the last pass took
// out, and what was left out because your CV does not show it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
require('../keyword-taxonomy.js');
const P = require('../cv-polish.js');
const T = require('../tailor-changes.js');

const root = path.join(__dirname, '..');
const OWN = 'Software Engineer at Meta. Built data pipelines in Python and SQL on AWS. Ran Airflow jobs for reporting.';
const TAILORED = ['Maxmilliam Okafor', 'Data Engineer', '',
  'PROFESSIONAL EXPERIENCE', 'Meta', '•  Built ETL data pipelines in Python and SQL on AWS, orchestrated with Airflow.',
  'SKILLS', 'Python, SQL, AWS, Airflow, ETL'].join('\n');
const KEYWORDS = ['Python', 'SQL', 'AWS', 'Airflow', 'ETL', 'Snowflake', 'dbt'];

test('coverage before and after, in plain numbers', () => {
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: KEYWORDS });
  assert.equal(r.before, 57);
  assert.equal(r.after, 71);
  assert.match(r.lines[0], /57% in your own CV, 71% now \(5 of 7\)/);
});

test("names the job's words the CV now uses that your own did not", () => {
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: KEYWORDS });
  assert.deepEqual(r.added, ['ETL']);
  assert.ok(r.lines.some((l) => /in the job's own words: ETL\./.test(l)));
});

test('says what was left out, and that nothing unbacked was added', () => {
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: KEYWORDS });
  assert.deepEqual(r.missing, ['Snowflake', 'dbt']);
  const last = r.lines[r.lines.length - 1];
  assert.match(last, /Not added, because your CV does not show them: Snowflake, dbt\./);
});

test("the last pass's removals get a sentence; cosmetic ones do not", () => {
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: KEYWORDS, polishChanges: ['bullet', 'skills', 'unbacked skill', 'headline claim'] });
  assert.ok(r.lines.some((l) => /Removed skills your CV does not show/.test(l)));
  assert.ok(r.lines.some((l) => /Cut the headline back/.test(l)));
  assert.ok(!r.lines.some((l) => /bullet/i.test(l) && !/bullets to the Skills/.test(l)));
});

test('never more than five lines, and the "not added" line keeps its place', () => {
  const all = T.POLISH_LINES.map(([tag]) => tag);
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: KEYWORDS, polishChanges: all });
  assert.ok(r.lines.length <= 5);
  assert.match(r.lines[r.lines.length - 1], /^Not added/);
});

test('same coverage is said plainly, and an empty CV says nothing', () => {
  const same = T.summarise({ before: TAILORED, after: TAILORED, keywords: KEYWORDS });
  assert.match(same.lines[0], /71% \(5 of 7\), the same as your own CV/);
  assert.equal(same.added.length, 0);
  assert.deepEqual(T.summarise({ before: OWN, after: '', keywords: KEYWORDS }).lines, []);
});

test('long keyword lists are cut to six names and a count', () => {
  const many = ['Kafka', 'Spark', 'Flink', 'Hive', 'Presto', 'Trino', 'Beam', 'Kinesis'];
  const r = T.summarise({ before: OWN, after: TAILORED, keywords: many });
  assert.ok(r.lines.some((l) => /Kafka, Spark, Flink, Hive, Presto, Trino and 2 more\./.test(l)));
});

test('polishCv tags feed it: an unbacked skill is reported', () => {
  const cv = ['Maxmilliam Okafor', 'Software Engineer', '', 'PROFESSIONAL EXPERIENCE', 'Meta',
    '•  Built data pipelines in Python and SQL on AWS for the reporting team every night.',
    'SKILLS', 'Data & Cloud: Python, SQL, AWS, Snowflake'].join('\n');
  const polished = P.polishCv(cv, { profileText: OWN + ' '.repeat(200) });
  const r = T.summarise({ before: OWN, after: polished.text, keywords: ['Python', 'Snowflake'], polishChanges: polished.changes });
  assert.ok(polished.changes.includes('unbacked skill'));
  assert.ok(!/Snowflake/.test(polished.text));
  assert.ok(r.lines.some((l) => /Removed skills/.test(l)));
  assert.ok(r.lines.some((l) => /Not added, because your CV does not show them: Snowflake/.test(l)));
});

test('the popup loads it and has the box', () => {
  const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
  assert.ok(html.indexOf('tailor-changes.js') > html.indexOf('keyword-taxonomy.js'));
  assert.ok(html.indexOf('tailor-changes.js') < html.indexOf('src="popup.js"'));
  assert.match(html, /id="tailorChanges"/);
  assert.match(html, /id="tailorChangesList"/);
  const js = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
  assert.match(js, /renderTailorChanges\(/);
  assert.match(js, /TailorChanges\.summarise\(/);
  // Lines go in as text, never as HTML.
  assert.match(js, /li\.textContent = line/);
});
