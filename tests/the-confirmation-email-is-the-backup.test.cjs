// When the page's "Thank you for applying" was not seen, the employer's
// confirmation email in Gmail (read-only) counts instead.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = globalThis;
const AC = require(path.join(DIR, 'application-confirmed.js'));
const M = require(path.join(DIR, 'mailbox-codes.js'));
const job = { company: 'Alarm.com', title: 'Senior Risk Analyst' };

(async () => {
  // Reading one email
  const yes = [
    { from: 'Alarm.com Recruiting <no-reply@us.greenhouse-mail.io>', subject: 'Thank you for applying to Alarm.com', snippet: 'We received your application for Risk Analyst.' },
    { from: 'no-reply@myworkday.com', subject: 'Application Received – Risk Analyst', snippet: 'Thank you for your interest in Alarm.com.' },
    { from: 'careers@alarm.com', subject: 'Your application is in!', snippet: '' },
    { from: 'Alarm.com Talent <talent@alarm.com>', subject: 'Acknowledgement of your application', snippet: '' },
  ];
  for (const m of yes) t('a confirmation email: ' + m.subject, !!M.confirmationIn(m, job));
  t('it names the job when it does', M.confirmationIn(yes[0], job).mentionsTitle === true && M.confirmationIn(yes[2], job).mentionsTitle === false);
  const no = [
    { from: 'Stripe <no-reply@stripe.com>', subject: 'Thank you for applying to Stripe', snippet: '' },
    { from: 'Alarm.com <news@alarm.com>', subject: 'Meet our new smart home range', snippet: '' },
    { from: 'Alarm.com Recruiting', subject: 'Complete your application for Risk Analyst', snippet: 'You started an application' },
  ];
  for (const m of no) t('not a confirmation of this one: ' + m.subject, !M.confirmationIn(m, job));

  // Searching Gmail: read-only, after you started, never your own mail
  const store = { jg_mail_ro_enabled: true };
  const sessionStore = { jg_mail_ro_token: { token: 'tok', exp: Date.now() + 3600000 } };
  global.chrome = { storage: {
    local: { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; return o; }, set: async (o) => Object.assign(store, o) },
    session: { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in sessionStore) o[x] = sessionStore[x]; return o; }, set: async (o) => Object.assign(sessionStore, o), remove: async () => {} },
  } };
  const since = Date.now() - 5 * 60000;
  const b64 = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  let query = '';
  const mails = {
    old: { internalDate: String(since - 3600000), snippet: 'Thank you for applying', payload: { headers: [{ name: 'Subject', value: 'Thank you for applying to Alarm.com' }, { name: 'From', value: 'careers@alarm.com' }] } },
    fresh: { internalDate: String(Date.now()), snippet: '', payload: { mimeType: 'text/plain', body: { data: b64('Hi Max, we have received your application for Risk Analyst at Alarm.com.') },
      headers: [{ name: 'Subject', value: 'Application confirmation' }, { name: 'From', value: 'Alarm.com <no-reply@greenhouse.io>' }] } },
  };
  global.fetch = async (url) => {
    if (/\/messages\?/.test(url)) { query = decodeURIComponent(url.split('q=')[1]); return { json: async () => ({ messages: [{ id: 'old' }, { id: 'fresh' }] }) }; }
    const id = url.split('/messages/')[1].split('?')[0];
    return { json: async () => mails[id] };
  };
  const r = await M.findConfirmation({ job, since });
  t('the confirmation email that arrived after you applied is found', r.ok === true && r.mentionsTitle === true, JSON.stringify(r));
  t('the search leaves out your own sent mail and names the employer', /-in:sent/.test(query) && /-from:me/.test(query) && /"Alarm\.com"/.test(query), query);
  delete mails.fresh;
  global.fetch = async (url) => /\/messages\?/.test(url) ? { json: async () => ({ messages: [{ id: 'old' }] }) } : { json: async () => mails.old };
  t('an older email from before you applied does not count', (await M.findConfirmation({ job, since })).ok === false);
  store.jg_mail_ro_enabled = false;
  t('nothing is read unless you connected it', (await M.findConfirmation({ job, since })).reason === 'not-connected');

  // The runner uses it
  const run = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
  t('while waiting, the email is checked once a minute', /if \(Date\.now\(\) - lastMail >= MAIL_EVERY_MS\) \{ lastMail = Date\.now\(\); if \(await mailConfirms\(h\)\) return 'confirmed'; \}/.test(run));
  t('and for ten minutes after the tab closed or moved on', /if \(got !== 'confirmed' && window\.MailboxCodes[\s\S]{0,500}while \(Date\.now\(\) < until\) \{\s*if \(await mailConfirms\(h\)(?: \|\| await sendNowAsked\(h\))?\) \{ got = 'confirmed'; break; \}/.test(run));
  t('an email not naming the job counts only when no other job there is waiting', /if \(r\.mentionsTitle\) return true;[\s\S]{0,400}all\[k\]\.job\.company/.test(run));
  t('Gmail loads before the runner', (() => { const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8'); return html.indexOf('mailbox-codes.js') < html.indexOf('followup-runner.js'); })());
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
