// "PLEASE INCLUDE LINKS TO THE AI PRODUCTS YOU HAVE BUILT" (Naphora, 5 Nov).
// The letter carried no link, with a portfolio and GitHub on the profile.
// For any posting that asks for links, work samples or code: your own
// links, once, before the closing paragraph. Nothing the profile does not
// hold, and nothing when the posting does not ask.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const P = require(path.join(__dirname, '..', 'cv-polish.js'));

const LETTER = ['Max Okafor', '', 'Dear Hiring Team,', '', 'I am applying for the Full Stack Engineer role at Naphora.', '',
  'At Meta, I cut response times on backend services by running downstream calls in parallel.', '',
  'I am available for a call whenever suits you.', '', 'Kind regards,', 'Max Okafor'].join('\n');
const ME = { portfolio: 'maxmilliamlabs-ai.web.app', github: 'https://github.com/MaxmilliamOkafor' };
const ASKS = 'How to apply: Please include links to the AI products you have built and tell us what you personally built.';

const out = P.linksWhenAsked(LETTER, Object.assign({ jobDescription: ASKS }, ME));
t('a posting that asks for links gets your portfolio and GitHub',
  /You can see my work at https:\/\/maxmilliamlabs-ai\.web\.app and my code at https:\/\/github\.com\/MaxmilliamOkafor\./.test(out), out);
t('...before the closing paragraph', out.indexOf('You can see my work') < out.indexOf('I am available for a call'), out);
t('...once, however often the letter is polished', P.linksWhenAsked(out, Object.assign({ jobDescription: ASKS }, ME)) === out);
for (const jd of ['A portfolio is required.', 'Share examples of your work with your application.', 'Send us a link to your GitHub.', 'Please provide code samples.']) {
  t('asked as "' + jd + '"', /You can see my work/.test(P.linksWhenAsked(LETTER, Object.assign({ jobDescription: jd }, ME))));
}
t('a posting that does not ask gets nothing', P.linksWhenAsked(LETTER, Object.assign({ jobDescription: 'Build backend services in Python. Links between teams matter.' }, ME)) === LETTER);
t('no links on the profile, nothing added', P.linksWhenAsked(LETTER, { jobDescription: ASKS }) === LETTER);
const linked = LETTER.replace('in parallel.', 'in parallel. My code is at github.com/MaxmilliamOkafor.');
t('a letter that already links is left alone', P.linksWhenAsked(linked, Object.assign({ jobDescription: ASKS }, ME)) === linked);
t('only a portfolio: one link', /You can see my work at https:\/\/maxmilliamlabs-ai\.web\.app\./.test(P.linksWhenAsked(LETTER, { jobDescription: ASKS, portfolio: ME.portfolio })));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
