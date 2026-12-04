// A BULLET ENDS WHERE THE WORK ENDS.
//
// The same bullet shipped plain on one CV and padded on the next:
// ", ensuring end-to-end efficiency", "through effective communication",
// ", enhancing frontend performance" (the work never touched frontend
// performance). A tail of nothing but a verb and abstract nouns is cut.
// A tail that names something real is not.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'keyword-taxonomy.js'));
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const B = '•  ';
const cvOf = (bullets, skills) => ['PROFESSIONAL EXPERIENCE', ...bullets.map((b) => B + b), '',
  'TECHNICAL SKILLS', 'Programming: Python, SQL', 'Core Competencies: ' + (skills || 'Agile')].join('\n');
const bulletOut = (b, kws) => RA.stripPaddingTails(cvOf([b]), kws || []).text.split('\n')[1].slice(B.length);

console.log('THE PADDING GOES');
for (const [padded, plain] of [
  ['Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one, ensuring end-to-end efficiency.',
   'Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one.'],
  ['Rewrote the campaign diagnostics tool in React and TypeScript, clearing the backlog of tickets raised by sales engineers through effective communication.',
   'Rewrote the campaign diagnostics tool in React and TypeScript, clearing the backlog of tickets raised by sales engineers.'],
  ['Mentored two junior engineers and an intern, consolidating three duplicated services behind one interface, enhancing frontend performance.',
   'Mentored two junior engineers and an intern, consolidating three duplicated services behind one interface.'],
  ['Automated the daily regulatory data feed using Airflow and SQL Server, driving operational excellence.',
   'Automated the daily regulatory data feed using Airflow and SQL Server.'],
  ['Replaced Jenkins with GitHub Actions across four delivery teams, resulting in improved efficiency and productivity.',
   'Replaced Jenkins with GitHub Actions across four delivery teams.'],
]) {
  const got = bulletOut(padded);
  t('  "...' + padded.slice(-38) + '"', got === plain, got);
}

console.log('\nA REAL OUTCOME STAYS');
for (const b of [
  'Established monitoring in Prometheus, Grafana and Datadog with formal reliability targets, ensuring production issues were detected by the platform rather than reported by customers.',
  'Redesigned alert scoring in Python, cutting false alerts without missing genuine cases, enabling the investigations team to clear a two-year backlog.',
  'Rebuilt the pricing service in Go, improving p99 latency by 40%.',
  'Introduced contract tests for the payments API, improving data accuracy for the finance team.',
  'Ran the migration with the client, driving revenue growth.',
  'Delivered ranking model improvements in Python and PyTorch, producing a revenue increase that held across a four-week live test.',
]) {
  t('  "...' + b.slice(-40) + '"', bulletOut(b) === b, bulletOut(b));
}

console.log('\nA SHORT BULLET IS NOT CUT TO NOTHING');
{
  const b = 'Led delivery, ensuring quality.';
  t('  under six words left -> kept whole', bulletOut(b) === b, bulletOut(b));
}

console.log('\nNO KEYWORD IS LOST TO THE FIX');
{
  const r = RA.stripPaddingTails(cvOf([
    'Rewrote the campaign diagnostics tool in React and TypeScript, clearing the ticket backlog through effective communication.',
    'Consolidated three duplicated services behind one interface for four teams, enhancing frontend performance.',
  ]), ['Communication', 'Frontend', 'Python']);
  const skills = r.text.split('\n').find((l) => l.startsWith('Core Competencies:'));
  t('  a keyword only the tail held goes on the skills line',
    /Communication/.test(skills) && /Frontend/.test(skills), skills);
  t('  ...and one stated elsewhere is not added twice',
    (r.text.match(/Python/g) || []).length === 1, r.text);
  t('  both tails were cut', r.cut === 2, JSON.stringify(r.samples));
}

console.log('\nONLY BULLETS ARE TOUCHED');
{
  const cv = ['PROFESSIONAL SUMMARY', 'Engineer building data platforms, ensuring quality.',
    'PROFESSIONAL EXPERIENCE', B + 'Built the ledger service in Java for the payments team.'].join('\n');
  t('  a summary line is left alone', RA.stripPaddingTails(cv).text === cv, RA.stripPaddingTails(cv).text);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
