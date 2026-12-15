// EMBL, 15 DEC 2026. Job Genie read the job while Cloudflare showed its
// check page, so the follow-up was filed under the title "Just a moment...".
// A bot-check title is now replaced by the title in the posting address.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
const body = /\n  guardJobText\(\) \{([\s\S]*?)\n  \}\n/.exec(src)[1];
const guard = new Function('ATSTailor', 'return function(){' + body + '}')({ sanitiseJobText: (x) => ({ text: x, removed: [] }) });
const run = (title, url) => { const o = { currentJob: { title, url, description: 'x' }, showToast() {} }; guard.call(o); return o.currentJob.title; };
console.log('A BOT-CHECK PAGE IS NOT THE JOB TITLE');
const e = run('Just a moment...', 'https://embl.wd103.myworkdayjobs.com/en-US/EMBL/job/Heidelberg/Light-Microscopy-Specialist---Automation-and-AI_JR4992');
t('EMBL gets its title from the address', e === 'Light Microscopy Specialist - Automation and AI', e);
t('"Attention Required!" is replaced too', run('Attention Required! | Cloudflare', 'https://x.wd1.myworkdayjobs.com/en-US/ext/job/Warsaw/FP-A-Senior-Analyst_JR-165246') === 'FP A Senior Analyst', run('Attention Required! | Cloudflare', 'https://x.wd1.myworkdayjobs.com/en-US/ext/job/Warsaw/FP-A-Senior-Analyst_JR-165246'));
t('a real title is left alone', run('Product Manager', 'https://a.b/job/x/Other_JR1') === 'Product Manager');
t('a numeric address leaves the title empty, never the check text', run('Just a moment...', 'https://boards.greenhouse.io/acme/jobs/4567890') === '');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
