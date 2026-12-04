// Someone who rejected you or asked you to stop is never written to
// again, for any job. Someone at the employer who wrote to you about
// something else is used instead of a cold search, once, ever.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const mem = {};
globalThis.chrome = { storage: { local: {
  get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in mem) o[x] = JSON.parse(JSON.stringify(mem[x])); return o; },
  set: async (o) => { for (const [k, v] of Object.entries(o)) mem[k] = JSON.parse(JSON.stringify(v)); },
} } };
require('../shared-inboxes.js');
const W = require('../warm-contacts.js');
let inbox = [];
let on = true;
globalThis.MailboxCodes = { isOn: async () => on, searchMail: async (q) => ({ ok: true, messages: inbox.filter((m) => !/from:\(@/.test(q) || /@acme\.com/.test(m.from)) }) };
const D = Date.parse('2026-09-01');
(async () => {
  inbox = [
    { from: 'Sarah Kelly <sarah@acme.com>', subject: 'Your application', snippet: 'Unfortunately we have decided to move forward with other candidates.', at: D },
    { from: 'Tom Byrne <tom@acme.com>', subject: 'Interview for Data Analyst', snippet: 'Could we schedule a call next week?', at: D - 1000 },
    { from: 'Acme Careers <no-reply@acme.com>', subject: 'Thanks', snippet: 'Interview slots', at: D - 2000 },
    { from: 'Ann Lee <ann@acme.com>', subject: 'Re: hello', snippet: 'Please remove me from your list.', at: D - 3000 },
  ];
  let r = await W.scan({ domain: 'acme.com', company: 'Acme', title: 'Risk Analyst' });
  t('a rejecting person goes on the list', /rejection/.test(await W.blocked('sarah@acme.com')));
  t('someone who asked to stop goes on the list', /not to be contacted/.test(await W.blocked('ann@acme.com')));
  t('the list is kept for good, not 30 days', !!mem[W.KEY]['sarah@acme.com']);
  t('a person who invited you to interview is a warm contact', r.warm && r.warm.email === 'tom@acme.com', r.warm);
  t('a no-reply address is never a warm contact', r.warm.email !== 'no-reply@acme.com');
  t('a rejection for another job is not this one', r.rejectedThisJob === false);
  mem.followup_sent_log = { 'https://x/1|tom@acme.com': { to: 'tom@acme.com', at: '2026-09-02' } };
  r = await W.scan({ domain: 'acme.com', company: 'Acme', title: 'Risk Analyst' });
  t('a warm contact is used once, ever', r.warm === null, r.warm);
  inbox = [{ from: 'Acme <no-reply@greenhouse.io>', subject: 'Your application for Senior Risk Analyst', snippet: 'Unfortunately, we will not be moving forward.', at: D }];
  r = await W.scan({ domain: 'acme.com', company: 'Acme', title: 'Senior Risk Analyst' });
  t('a rejection naming this job ends it', r.rejectedThisJob === true);
  t('...and a no-reply sender is not put on the list', !(await W.blocked('no-reply@greenhouse.io')));
  on = false;
  r = await W.scan({ domain: 'acme.com', company: 'Acme', title: 'Risk Analyst' });
  t('with Gmail read access off, nothing is read', r.read === false && r.warm === null);
  t('...and the saved list still applies', !!(await W.blocked('sarah@acme.com')));
  t('rejection wording in other languages', W.isRejection('Leider müssen wir Ihnen mitteilen') && W.isRejection('Malheureusement, nous ne donnerons pas suite'));
  t('an interview invitation is not a rejection', !W.isRejection('We would love to invite you to an interview.'));
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  t('checked in the run, the Gmail window and the background send', (pop.match(/WarmContacts\.blocked\(ctx\.email\)/g) || []).length >= 3);
  t('the hiring-manager pass never uses a warm contact', /followupApolloNow\(ctx, \{ noWarm: true \}\)/.test(pop));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
