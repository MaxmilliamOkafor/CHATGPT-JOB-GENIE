// The signs of AI writing (Wikipedia's "Signs of AI writing", the
// claude-resume-kit fingerprint list): the safe ones are fixed in the CV,
// the letter and the email; the ones only a person can rewrite are named
// in the quality notes. A job keyword is never touched.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const log = console.log; console.log = () => {};
const PW = require('../plain-wording.js');
const R = require('../recruiter-audit.js');
console.log = log;
const c = (s, k, keep) => PW.clean(s, k || 'letter', keep);

// Fixed automatically
t('a tail praising the writer goes, the result stays', c('• Rebuilt the risk model, highlighting my ability to deliver value.', 'cv') === '• Rebuilt the risk model.');
t('"ensuring alignment with business goals" goes', c('I rebuilt the model, ensuring alignment with business goals.') === 'I rebuilt the model.');
t('a tail with a number in it stays', /highlighting my ability to cut 30%/.test(c('I rebuilt it, highlighting my ability to cut 30% of costs.')));
t('"serves as a" is "is a" in a letter', c('My background serves as a strong foundation.') === 'My background is a strong foundation.');
t('...but a CV bullet keeps "Served as"', /^Served as the point of contact/.test(c('Served as the point of contact for 12 clients.', 'cv')));
t('"boasts" is "has"', c('My CV boasts five years of Python.') === 'My CV has five years of Python.');
t('lead-ins go', c("Here's the thing: I like hard problems. At its core, I build.") === 'I like hard problems. I build.', c("Here's the thing: I like hard problems. At its core, I build."));
t('chatbot leftovers go', c('Thanks. I hope this helps. Certainly! Kind regards', 'email') === 'Thanks. Kind regards', c('Thanks. I hope this helps. Certainly! Kind regards', 'email'));
t('"Here is your tailored cover letter:" goes', !/Here is/.test(c('Here is your tailored cover letter:\nDear Sarah,')));
for (const [a, b] of [['garnered', 'gained'], ['bolstered', 'strengthened'], ['harnessed', 'used'], ['embarked on', 'started'], ['subsequently', 'later'], ['well-versed in', 'experienced in'], ['multifaceted', 'varied']]) {
  t(a + ' -> ' + b, c('I ' + a + ' it.').toLowerCase() === ('i ' + b + ' it.'), c('I ' + a + ' it.'));
}
t('"is a testament to" is "shows"', c('This is a testament to my work.') === 'This shows my work.');
t('"thereby" goes, the result stays', c('I cut costs, thereby saving 20%.', 'cv') === 'I cut costs, saving 20%.');
t('"It is worth noting that" goes', c('It is worth noting that I led it.') === 'I led it.');
t('a test harness is not "harnessed"', /test harness/.test(c('Wrote a test harness, harnessed by CI.', 'cv')) );
t('a job keyword is never touched', c('I bring a holistic view.', 'letter', ['holistic']) === 'I bring a holistic view.');
t('no em dash introduced', !/—/.test(c('I led it, highlighting my ability to lead.')));

// Named in the quality notes
const L = (paras) => ['Max', '', 'Dear Sarah,', '', ...paras.flatMap((p) => [p, '']), 'Kind regards,', 'Max'].join('\n');
const labels = (cv, letter, kw) => R.aiPatternAudit(cv, letter, kw || []).map((f) => f.label);
const l1 = labels('', L(['This role is not just a job for me, it is a chance to grow. I admire Acme\'s renowned commitment to excellence.', 'My experience covers Python, SQL and Spark. I built pipelines, models and dashboards. I like curiosity, creativity and commitment.', 'My work rebuilt the model. That is what I bring.']));
t('"not just X, but Y" is named', l1.includes('"not just X, but Y"'), l1);
t('flattering the company is named', l1.includes('flattering the company'));
t('more than two "X, Y and Z" lists are named', l1.includes('more than two "X, Y and Z" lists'));
t('paragraphs starting the same way are named', l1.some((x) => /paragraphs that start the same way \("My/.test(x)), l1);
t('a short restating closer is named', l1.includes('a short closing line that only restates'));
const l2 = labels('', L(['I rebuilt the credit risk model for the retail lending team at Citi. I automated the monthly reporting for the finance team at Accenture. I moved the old data warehouse to the new cloud platform last year.']));
t('three sentences of the same length are named', l2.includes('three sentences in a row of the same length'), l2);
t('a CV bullet ending on a vague -ing phrase is named', labels('•  Built the detection product, enabling early intervention for clinicians.', '').some((x) => /-ing/.test(x)));
t('...but not one ending on a number', !labels('•  Built the detection product, enabling 40% faster diagnosis.', '').some((x) => /-ing/.test(x)));
t('a word models overuse is named, unless the job asks for it', labels('', L(['I did comprehensive testing.'])).some((x) => /comprehensive/.test(x)) && !labels('', L(['I did comprehensive testing.']), ['comprehensive testing']).some((x) => /comprehensive/.test(x)));
t('a plain letter has nothing named', labels('', L(['I applied for the Risk Analyst role today, reference R-1.', 'At Citigroup I rebuilt the credit risk model in Python, which cut false positives by 32%. I would bring the same work to your lending book.', 'I am happy to talk whenever suits you.'])).length === 0);
t('paragraphs that start with "I" are not a tell on their own', !labels('', L(['I applied today.', 'I built the model at Citi.', 'I would like to talk.'])).some((x) => /paragraphs/.test(x)));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
