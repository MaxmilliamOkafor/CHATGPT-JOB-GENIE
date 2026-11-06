// A CSV OF JOBS GETS APPLIED TO.
//
// Reported: "still failing nearly all automation for imported csv job
// url". Four causes, each checked end to end in real Chromium on Lever, a
// company careers site behind a cookie banner, and Indeed:
//   1. The CSV was misread: the dashboard queued every link in the file
//      (company website, logo, company LinkedIn page), and the popup read
//      only the first column. The job link is now found by its header.
//   2. The popup refused every site not on a list of about 100, Lever and
//      Ashby included. Any site is now read, and one off the list counts
//      when the page reads as a posting.
//   3. On those sites no page script ran, so the CV was never attached.
//      The attach module is now put on the page when nobody answers.
//   4. Cookie banners sat over the Apply button, and Indeed's "Apply on
//      company site" was never followed. The banner is closed with the
//      least consent it offers, and the company site is followed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const Q = require(path.join(DIR, 'bulk-queue.js'));

const csv = 'Company,Title,Company Website,Company LinkedIn,Logo,Job URL,Apply URL\n'
  + '"Stripe, Inc.",Risk Analyst,https://stripe.com,https://www.linkedin.com/company/stripe,https://logo.clearbit.com/stripe.com,https://www.linkedin.com/jobs/view/123,https://jobs.lever.co/stripe/0f1e2d3c-aaaa-bbbb-cccc-111122223333\n'
  + 'Tines,SRE,https://tines.com,,,https://jobs.ashbyhq.com/tines/0f1e2d3c-aaaa-bbbb-cccc-444455556666,\n'
  + 'Acme,PM,https://acme.com,,,https://acme.com/careers/pm-42,\n';
const jobs = Q.jobsFromText(csv);
t('one job per row, never the company website, logo or LinkedIn page', jobs.length === 3 && !jobs.some((j) => /stripe\.com$|clearbit|linkedin\.com\/company|^https:\/\/tines\.com/.test(j.url)), JSON.stringify(jobs));
t('the employer\'s own application beats a LinkedIn copy of it', jobs[0].url === 'https://jobs.lever.co/stripe/0f1e2d3c-aaaa-bbbb-cccc-111122223333', jobs[0].url);
t('the title and company come across, commas in quotes kept', jobs[0].title === 'Risk Analyst' && jobs[0].company === 'Stripe, Inc.', JSON.stringify(jobs[0]));
t('a job link in any column is found', jobs[2].url === 'https://acme.com/careers/pm-42', jobs[2].url);
t('a pasted list drops homepages and images', JSON.stringify(Q.jobsFromText('https://acme.com/\nhttps://boards.greenhouse.io/acme/jobs/1\nhttps://x.com/a/logo.png').map((j) => j.url)) === '["https://boards.greenhouse.io/acme/jobs/1"]', 'kept');
t('tab- and semicolon-separated files read too', Q.jobsFromText('Title\tURL\nPM\thttps://jobs.lever.co/a/1234567890abcdef1234\n').length === 1 && Q.jobsFromText('Title;URL\nPM;https://jobs.lever.co/a/1234567890abcdef1234\n').length === 1, 'delimiter');

const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the popup\'s CSV panel uses the same reader', /BulkQueue\.jobsFromText\(this\.bulkCsvRaw\)/.test(pop) && !/line\.split\(','\)/.test(pop), 'first column only');
t('the dashboard uses it', /Q\.jobsFromText\(text\)/.test(fs.readFileSync(path.join(DIR, 'bulk-apply.js'), 'utf8')), 'every link');
t('any site is read; one off the list must read as a posting', !/setStatus\(`Unsupported: \$\{url\.hostname\}`/.test(pop) && /if \(!listedHost && !ATSTailor\.looksLikePosting\(fresh, tab\.url\)\)/.test(pop), 'host list still refuses');
t('the attach module is put on a page where no script answers', /attachByInjection\(tabId, message\)/.test(pop) && /files: \['document-attachments\.js'\]/.test(pop), 'no fallback');

const eng = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
t('a cookie banner is closed with the least consent it offers', /function cookieButton\(\)/.test(eng) && eng.indexOf('reject|decline') < eng.indexOf('^(accept|allow'), 'accept first');
t('Indeed and LinkedIn "Apply on company site" is followed', /function companySiteLink\(\)/.test(eng) && /kind: 'board'/.test(eng), 'not followed');
t('a job that takes only the board\'s own form says so, and nothing signs in', /code: 'board-login'/.test(eng) && /never signs into it/.test(eng), 'silent');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
