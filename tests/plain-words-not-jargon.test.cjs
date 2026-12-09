// "PARALLELISING" IS JARGON FOR "RUNNING IN PARALLEL".
//
// Your bullet says "by running downstream calls in parallel rather than in
// sequence", and the AI rewrote it as "by parallelising downstream calls":
// the same fact in a word a non-technical recruiter stumbles over. The
// plain form is put back, in the tense of the sentence.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const PW = require(path.join(__dirname, '..', 'plain-wording.js'));
const c = (s) => PW.clean(s, 'cv', []);
t('"by parallelising downstream calls" reads "by running downstream calls in parallel"',
  c('Cut response times by parallelising downstream calls.') === 'Cut response times by running downstream calls in parallel.', c('Cut response times by parallelising downstream calls.'));
t('past tense stays past', c('- Parallelised the integration tests, cutting the build to ten minutes.') === '- Ran the integration tests in parallel, cutting the build to ten minutes.', c('- Parallelised the integration tests, cutting the build to ten minutes.'));
t('American spelling too', /running database queries in parallel/.test(c('by parallelizing database queries')), c('by parallelizing database queries'));
t('without a plain object it is left alone', c('Parallelised the pipeline.') === 'Parallelised the pipeline.', c('Parallelised the pipeline.'));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
