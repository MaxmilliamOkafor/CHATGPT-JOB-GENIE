// FIN, 13 DEC 2026: the follow-up to the recruiter went out without its
// "Details to locate my application" block (role, job ID, place, link):
// popup.followupContext never passed referenceBlock to the template.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const F = require('../followup-email.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const i = src.indexOf('  async followupContext()');
const body = src.slice(i, src.indexOf('\n  }\n', i));
t('followupContext hands the template a referenceBlock', /referenceBlock:/.test(body));
const url = 'https://job-boards.greenhouse.io/intercom/jobs/7556413';
const id = (/(?:\/jobs?\/|[?&](?:gh_jid|jobId|job_id|jid)=|_(?=(?:JR|R|REQ)?[-_]?\d{4,}))((?:JR|REQ|R)?[-_]?\d{4,})/i.exec(url) || [])[1];
t('the job ID is read from a Greenhouse address', id === '7556413', id);
const wd = (/(?:\/jobs?\/|[?&](?:gh_jid|jobId|job_id|jid)=|_(?=(?:JR|R|REQ)?[-_]?\d{4,}))((?:JR|REQ|R)?[-_]?\d{4,})/i.exec('https://mckesson.wd3.myworkdayjobs.com/External_Careers/job/Cork/Senior-Data-Platform-Engineer_JR0156682') || [])[1];
t('the job ID is read from a Workday address', wd === 'JR0156682', wd);
const tok = F.buildTokens({ title: 'Senior Forward Deployed Engineer', company: 'Fin', referenceBlock: 'Role: Senior Forward Deployed Engineer\nJob ID: 7556413\nPosting: ' + url, contactRole: 'recruiter', contactName: 'Gareth Brannigan', myName: 'Maxmilliam Okafor' });
const out = F.render(F.DEFAULT_TEMPLATE.body || '', tok);
t('the note carries the job ID and the link', /Job ID: 7556413/.test(out) && out.includes(url), out.slice(0, 400));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
