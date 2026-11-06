// "YOUR COVER LETTER STARTS WITH 'I AM WRITING TO APPLY'. SO DOES EVERYONE
// ELSE'S." (6 Nov). A letter whose opening is "I am applying for..." and
// that has a paragraph on the company opens with that paragraph instead.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
global.window = global;
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
const L = ['Max', '', 'Dear Hiring Team,', '', 'I am applying for the Senior Corporate Security Engineer role at GitLab. At Citigroup, I enabled the investigations team to clear a two-year backlog.', '',
  'At Meta, I resolved a production failure.', '', 'GitLab runs corporate security across thousands of remote laptops. Keeping a fleet audit-ready is the work I did at Accenture.', '',
  'I am available for a call whenever suits you.', '', 'Kind regards,', 'Max'].join('\n');
const out = P.openWithThem(L, { company: 'GitLab' });
const body = out.split('Dear Hiring Team,')[1].trim();
t('the company paragraph opens the letter', body.startsWith('GitLab runs corporate security'), out);
t('...followed by why you are applying, not "I am applying" first', /audit-ready is the work I did at Accenture\. That is why I am applying for the Senior Corporate Security Engineer role\./.test(out) && !/^I am applying/m.test(out), out);
t('the rest of the old opening stays, and nothing is lost', /At Citigroup, I enabled/.test(out) && /At Meta, I resolved/.test(out) && (out.match(/GitLab runs/g) || []).length === 1, out);
t('running it twice changes nothing', P.openWithThem(out, { company: 'GitLab' }) === out);
t('no company paragraph: left as it is', P.openWithThem(L.replace(/GitLab runs[^\n]*/, 'I led the review.'), { company: 'GitLab' }) === L.replace(/GitLab runs[^\n]*/, 'I led the review.'));
t('the popup runs it before the need-then-proof pass', /CvPolish\.openWithThem\(g\.coverLetter[\s\S]{0,200}CvPolish\.needThenProof\(g\.coverLetter/.test(fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8')));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
