// THE SUMMARY NAMES TOOLS, NOT TRAITS.
//
// An Engineering Manager, Observability CV opened "Software Engineer
// working across Communication, Grafana and Prometheus". Communication
// was a posting keyword and the bullets did mention it, so it was
// listed as a system worked on. The scope clause is for what the work
// was done ON; soft skills are left to the bullets that show them.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'keyword-taxonomy.js'));
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const CV = (summary) => ['Maxmilliam Okafor', 'Engineering Manager, Observability',
  'Dublin, Ireland | max@example.invalid', '',
  'PROFESSIONAL SUMMARY', summary, '',
  'PROFESSIONAL EXPERIENCE',
  'Meta January 2023 - Present', 'Software Engineer',
  '•  Built Grafana dashboards over Prometheus metrics for 47 services, cutting alert '
    + 'triage from forty minutes to eight.',
  '•  Kept clear communication with three product teams during the migration.',
  '•  Mentored two junior engineers and an intern.',
  'Citigroup August 2017 - March 2021', 'Data Analyst',
  '•  Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting '
    + 'the month-end cycle from nine working days to three.', '',
  'TECHNICAL SKILLS', 'Observability: Grafana, Prometheus'].join('\n');

// A summary the repair pass rebuilds (it dangles on "end-to-end").
const BROKEN = 'Software Engineer working across observability and end-to-end. Dashboards, '
  + 'cutting triage from forty minutes to eight.';
const summaryOf = (text) => {
  const lines = text.split('\n');
  return lines[lines.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '';
};

for (const kws of [
  ['Communication', 'Grafana', 'Prometheus'],
  ['communication', 'mentoring', 'Grafana', 'Prometheus'],
  ['Stakeholder Management', 'Grafana', 'Prometheus', 'Collaboration'],
]) {
  const r = RA.repairSummary(CV(BROKEN), { jdTitle: 'Engineering Manager, Observability', jobKeywords: kws });
  const s = summaryOf(r.text);
  console.log('\nKEYWORDS ' + JSON.stringify(kws));
  t('  it was rebuilt', r.rebuilt === true, JSON.stringify(r.reason));
  t('  no soft skill in the scope clause',
    !/working across[^.]*\b(communication|mentoring|stakeholder|collaboration)\b/i.test(s), s);
  t('  ...and the real tools are still named', /Grafana/.test(s) && /Prometheus/.test(s), s);
}

console.log('\nONLY SOFT SKILLS ASKED FOR -> NO SCOPE CLAUSE AT ALL');
{
  const r = RA.repairSummary(CV(BROKEN), { jdTitle: 'Engineering Manager', jobKeywords: ['Communication', 'Leadership'] });
  const s = summaryOf(r.text);
  t('  no "working across" built from traits', !/working across/i.test(s), s);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
