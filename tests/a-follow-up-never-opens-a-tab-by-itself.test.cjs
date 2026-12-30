// A follow-up that cannot go in the background waits in the popup. It used to
// open a Gmail tab each time (30 Dec 2026: seven tabs, and again that evening).
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const t = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
const store = {}; let tabs = 0;
const copy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
global.chrome = { tabs: { create: () => { tabs++; } }, alarms: { create() {} }, runtime: { sendMessage() {} }, storage: { onChanged: { addListener() {} }, local: {
  get: (k, cb) => { const o = {}; [].concat(k).forEach((x) => { if (x in store) o[x] = copy(store[x]); }); if (cb) cb(o); return Promise.resolve(o); },
  set: (o, cb) => { Object.assign(store, copy(o)); if (cb) cb(); return Promise.resolve(); } } } };
const F = global.FollowupEmail = require('../followup-email.js') && global.FollowupEmail;
const J = require('../jd-contact-extractor.js');
let connected = false, sends = [], answer = null;
F.isConnected = async () => connected;
F.send = async (m) => { sends.push(m); if (answer) throw new Error(answer); return { ok: true, id: 'x' }; };
const O = require('../followup-outbox.js');
const P = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8').replace(/\r\n/g, '\n');
const method = (n) => { const i = P.indexOf('  async ' + n); return P.slice(i, P.indexOf('\n  }\n', i) + 4); };
const note = (o) => Object.assign({ reason: 'gmail', jobKey: 'https://acme.com/1|jane@acme.com', to: 'jane@acme.com', company: 'Acme', title: 'Analyst', subject: 'S',
  body: 'I applied for the Sr. Analyst role at Acme today and wanted to flag it.', files: [{ filename: 'CV.pdf', base64: 'QQ==' }] }, o);

(async () => {
  // followupCompose itself, run by the tailoring run.
  const compose = method('followupCompose({ auto = false');
  const els = { followupSubject: { value: 'Hello' }, followupBody: { value: 'I applied today' }, followupResult: { style: {} } };
  const App = new Function('document', 'return class {\n' + compose + '\n}')({ getElementById: (id) => els[id] || null });
  const app = new App();
  Object.assign(app, { followupToTaken: () => true, currentJob: { url: 'https://acme.com/9' }, jdContact: { email: 'tom@acme.com' }, followupContext: async () => ({ email: 'tom@acme.com', company: 'Acme9', title: 'Analyst' }), followupAttachments: () => [{ filename: 'CV.pdf', base64: 'QQ==' }] });
  const r = await app.followupCompose({ auto: true, why: 'gmail' });
  t('a run by itself opens no tab', tabs === 0 && r === 'held', [tabs, r]);
  t('the note waits with its documents', (await O.list()).length === 1 && store.followup_outbox[0].files[0].filename === 'CV.pdf' && store.followup_outbox[0].reason === 'gmail');
  await app.followupCompose({ auto: true, why: 'gmail' });
  t('the same note waits once', (await O.list()).length === 1);
  await app.followupCompose();
  t('"Open in Gmail instead", pressed by you, still opens it', tabs === 1);
  t('nothing in the automatic run opens Gmail', !/openCompose|Gmail is open/.test(method('autoSendFollowup() {') + method('followupHiringManagerToo(')));

  Object.keys(store).forEach((k) => delete store[k]);
  await O.add(note()); await O.add(note({ reason: 'check', jobKey: 'k2|bob@beta.com', to: 'bob@beta.com', company: 'Beta' }));
  await O.flush();
  t('Gmail not connected: nothing goes, nothing is lost', sends.length === 0 && (await O.list()).length === 2);
  connected = true;
  await Promise.all([O.flush(), O.flush()]);
  t('Gmail connected: the note goes by itself, once', sends.length === 1 && sends[0].to === 'jane@acme.com' && sends[0].attachments.length === 1, sends.length);
  t('it is logged as sent', !!store.followup_sent_log['https://acme.com/1|jane@acme.com'] && !store.followup_sent_log['https://acme.com/1|jane@acme.com'].pending);
  t('an unconfirmed address is not written to by itself', (await O.list()).length === 1 && (await O.list())[0].to === 'bob@beta.com');
  await O.send((await O.list())[0].id);
  t('...and goes when you press Send', sends.length === 2 && (await O.list()).length === 0);

  await O.add(note({ reason: 'check', jobKey: 'k3|al@gam.com', to: 'al@gam.com', company: 'Gam' }));
  await O.add(note({ reason: 'check', personal: true, jobKey: 'k4|al@gmail.com', to: 'al@gmail.com', company: 'Del' }));
  store.followup_send_unconfirmed = true;
  await O.flush();
  t('with the switch on it goes by itself, a private address never', sends.length === 3 && sends[2].to === 'al@gam.com' && (await O.list())[0].to === 'al@gmail.com');

  Object.keys(store).forEach((k) => delete store[k]); sends = [];
  await O.add(note()); answer = 'Failed to fetch';
  await O.flush(); answer = null; await O.flush();
  t('no answer from Gmail: never sent a second time by itself', sends.length === 1 && (await O.list())[0].reason === 'check', (await O.list()).length);
  Object.keys(store).forEach((k) => delete store[k]); sends = [];
  await O.add(note()); answer = 'Gmail send failed (401): expired';
  await O.flush(); answer = null; await O.flush();
  t('refused while signed out: it goes the next time', sends.length === 2 && (await O.list()).length === 0);
  Object.keys(store).forEach((k) => delete store[k]); sends = [];
  store.followup_enabled = false; await O.add(note()); await O.flush();
  t('follow-ups switched off: nothing goes', sends.length === 0);
  t('a week old: it waits for you', O.mayGo(note({ at: Date.now() - 8 * 864e5 }), true, Date.now()) === false);
  const d = Date.UTC(2026, 11, 30, 12);
  t('sent a day later it names the day', O.dated(note().body, d, d + 864e5) === 'I applied for the Sr. Analyst role at Acme on 30 December and wanted to flag it.', O.dated(note().body, d, d + 864e5));
  t('sent the same day it says today', O.dated(note().body, d, d + 1000) === note().body);

  t('the place ends where the sentence does', J.extractLocation('The role is based in Geneva, Switzerland. Our Work Experience is the combination of') === 'Geneva, Switzerland', J.extractLocation('The role is based in Geneva, Switzerland. Our Work Experience is the combination of'));
  t('St. Gallen stays whole', /^St\. Gallen/.test(J.extractLocation('Location: x\noffice: St. Gallen, Switzerland')));
  const html = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
  t('the list is loaded with the popup', html.indexOf('followup-outbox.js') > html.indexOf('followup-email.js') && /id="followupOutbox"/.test(html) && /id="followupUnconfirmedToggle" \/>/.test(html));
  t('it stands on the Follow-up tab', /move\(\$\('#followupOutbox'\), fu\);/.test(fs.readFileSync(path.join(__dirname, '../popup-navigation.js'), 'utf8')));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
