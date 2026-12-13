// A WORKDAY SKILL MUST BE YOUR SKILL.
//
// McKesson Workday (13 Dec 2026): the submitted application listed "FASTA"
// (a bioinformatics file format) for FastAPI and "SAP Frontend" for
// Frontend: Workday's skill search was matched by likeness, which also
// takes JavaScript for Java. Now a skill counts only as the same name, its
// bracketed short form, or your words with generic ones around them.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const w = new JSDOM('<body></body>', { runScripts: 'outside-only', url: 'https://mckesson.wd3.myworkdayjobs.com/' }).window;
for (const f of ['workday-engine.js', 'workday-steps.js']) w.eval(fs.readFileSync(path.join(DIR, f), 'utf8'));
const fit = w.JGWorkday.skillFits;
t('the strict test is there', typeof fit === 'function', 'missing');
if (typeof fit === 'function') {
  for (const [a, b] of [['Python', 'Python (Programming Language)'], ['AWS', 'Amazon Web Services (AWS)'], ['C++', 'C++ Programming Language'], ['React', 'React (Software)'],
    ['SQL', 'Structured Query Language (SQL)'], ['TypeScript', 'TypeScript'], ['Node.js', 'Node.js'], ['Java', 'Java (Programming Language)'], ['Amazon Web Services (AWS)', 'AWS']]) {
    t('takes ' + b + ' for ' + a, fit(a, b) === true, 'refused');
  }
  for (const [a, b] of [['FastAPI', 'FASTA'], ['Frontend', 'SAP Frontend'], ['Java', 'JavaScript'], ['Spark', 'SparkPost'], ['Kafka', 'Kafka Streams Analytics Suite'], ['Go', 'Google Ads']]) {
    t('refuses ' + b + ' for ' + a, fit(a, b) === false, 'taken');
  }
}
const steps = fs.readFileSync(path.join(DIR, 'workday-steps.js'), 'utf8');
t('the skills picker uses it, and takes out a loose pill an earlier run left', /accept: \(w, x\) => skillFits/.test(steps) && /me\.skills\.some\(\(s\) => skillFits\(s, x\)\)/.test(steps), 'missing');
const eng = fs.readFileSync(path.join(DIR, 'workday-engine.js'), 'utf8');
t('the picker chooses only among the options the test takes', /bestMatch\(only\(options\), wanted, min\)/.test(eng), 'missing');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
