// A note that bounces is noticed: that address is never used again,
// Apollo forgets it, it no longer counts towards the employer's limits,
// and the status line says so. The Gmail draft opens in the account you
// applied with, so the employer's hiring system files it on your
// application.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const mem = {};
const local = {
  get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in mem) o[x] = JSON.parse(JSON.stringify(mem[x])); if (cb) { cb(o); return; } return Promise.resolve(o); },
  set: (o, cb) => { for (const [k, v] of Object.entries(o)) mem[k] = JSON.parse(JSON.stringify(v)); if (cb) { cb(); return; } return Promise.resolve(); },
};
globalThis.chrome = { storage: { local } };
require('../shared-inboxes.js');
const W = require('../warm-contacts.js');
const F = require('../followup-email.js');
const B = require('../bounces.js');
let inbox = [];
let on = true;
let asked = '';
globalThis.MailboxCodes = { isOn: async () => on, searchMail: async (q) => { asked = q; return { ok: true, messages: inbox }; } };
const SENT = Date.parse('2026-10-10T09:00:00Z');
(async () => {
  mem.followup_sent_log = {
    'https://acme.com/jobs/1|jane.doe@acme.com': { at: new Date(SENT).toISOString(), to: 'jane.doe@acme.com', name: 'Jane Doe', title: 'Risk Analyst', company: 'Acme' },
    'https://acme.com/jobs/2|tom@acme.com': { at: new Date(SENT).toISOString(), to: 'tom@acme.com', name: 'Tom', title: 'Data Analyst', company: 'Acme' },
  };
  mem.jg_apollo_company_contacts = { acme: [{ email: 'jane.doe@acme.com', name: 'Jane Doe', at: SENT }, { email: 'ann@acme.com', name: 'Ann', at: SENT }] };
  inbox = [
    { from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', subject: 'Delivery Status Notification (Failure)',
      snippet: "Address not found Your message wasn't delivered to jane.doe@acme.com because the address couldn't be found, or is unable to receive mail.", at: SENT + 120000 },
    { from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', subject: 'Delivery Status Notification (Delay)',
      snippet: "Message not delivered yet. There was a temporary problem delivering your message to tom@acme.com. Gmail will retry for 47 more hours.", at: SENT + 120000 },
  ];
  const got = await B.check();
  t('a bounce of a sent note is found', got.length === 1 && got[0] === 'jane.doe@acme.com', got);
  t('only delivery-failure mail is read, the last 14 days', /mailer-daemon/.test(asked) && /newer_than:14d/.test(asked));
  t('a delay notice is not a bounce', !mem.followup_sent_log['https://acme.com/jobs/2|tom@acme.com'].bounced);
  t('the address is never used again', /bounced on .* does not exist/.test(await W.blocked('jane.doe@acme.com')), await W.blocked('jane.doe@acme.com'));
  t('Apollo forgets it, and keeps the others', mem.jg_apollo_company_contacts.acme.length === 1 && mem.jg_apollo_company_contacts.acme[0].email === 'ann@acme.com');
  t('the note is marked bounced in the log', !!mem.followup_sent_log['https://acme.com/jobs/1|jane.doe@acme.com'].bounced);
  t('the status line says so', mem.followup_last_outcome.state === 'bounced' && /^Bounced: jane\.doe@acme\.com does not exist, so it is never used again\.$/.test(mem.followup_last_outcome.message), mem.followup_last_outcome);
  const again = await B.check();
  t('a bounce is acted on once', again.length === 0);
  const policy = await F.checkSendPolicy({ company: 'Acme', email: 'j.doe@acme.com', jobKey: 'https://acme.com/jobs/3|j.doe@acme.com' });
  t('a bounced note does not count towards the employer', !policy.people.includes('jane.doe@acme.com'), policy.people);
  mem.followup_sent_log['https://beta.io/jobs/9|sam@beta.io'] = { at: new Date(SENT + 3600000).toISOString(), to: 'sam@beta.io', title: 'Analyst', company: 'Beta' };
  inbox = [{ from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', subject: 'Delivery Status Notification (Failure)', snippet: 'Address not found ... sam@beta.io ...', at: SENT }];
  t('a bounce from before the note was sent is not this note', (await B.check()).length === 0);
  on = false;
  inbox = [{ from: 'mailer-daemon@googlemail.com', subject: 'Delivery Status Notification (Failure)', snippet: 'sam@beta.io', at: SENT + 7200000 }];
  t('with Gmail read access off, nothing is read', (await B.check()).length === 0);

  mem.ats_profile = { email: 'max.okafor@gmail.com' };
  let a = await F.senderAccount();
  t('the draft opens in the Gmail account you applied with', a.account === 'max.okafor@gmail.com');
  t('...named in the link', /[?&]authuser=max\.okafor%40gmail\.com/.test(F.buildComposeUrl({ to: 'jane@acme.com', subject: 's', body: 'b', account: a.account })));
  mem.ats_profile = { email: 'max@okafor.ie' };
  a = await F.senderAccount();
  t('an address that is not Gmail is not forced on Gmail', a.account === '' && !/authuser/.test(F.buildComposeUrl({ to: 'jane@acme.com', subject: 's', body: 'b', account: a.account })));
  mem.followup_gmail_account = 'max.okafor@gmail.com';
  t('...the mailbox you linked is used instead', (await F.senderAccount()).account === 'max.okafor@gmail.com');

  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const bg = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8');
  t('checked before each follow-up', /Bounces\.check\(\)/.test(pop.slice(pop.indexOf('if (!this._followupInner)'), pop.indexOf('if (!this._followupInner)') + 400)));
  t('...and once, a few minutes after a send', (pop.match(/chrome\.alarms\.create\('jg_bounce_check'/g) || []).length === 2 && /al\.name === 'jg_bounce_check'/.test(bg));
  t('the draft is opened with your account', /openCompose\(\{ to: ctx\.email, subject, body, account: from\.account \}\)/.test(pop));
  t('loaded in the popup and the worker', /<script src="bounces\.js"><\/script>/.test(html) && /'bounces\.js'/.test(bg));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
