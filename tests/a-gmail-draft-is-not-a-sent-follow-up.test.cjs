// A follow-up opened in Gmail was logged as sent the moment the draft opened
// (16 Dec 2026: Kainos and Millerknoll drafts never sent, yet "one note per
// person, ever" would have blocked both recruiters for good).
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
let pass = 0, fail = 0;
const t = (n, ok) => { if (ok) pass++; else { fail++; console.log('FAIL', n); } };
const store = {};
global.chrome = { storage: { local: {
  get: (k, cb) => { const o = {}; [].concat(k).forEach((x) => { if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); }); if (cb) cb(o); return Promise.resolve(o); },
  set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); if (cb) cb(); return Promise.resolve(); },
}, onChanged: { addListener() {} } }, runtime: { sendMessage() {} } };
const F = require('../followup-email.js');
const P = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8');
t('compose path logs a draft, not a sent note', /via: 'compose', pending: true, subject \}/.test(P));
(async () => {
  const key = 'https://kainos.wd3.myworkdayjobs.com/x_JR_18924|jane@kainos.com';
  await F.markSent(key, { company: 'Kainos', to: 'jane@kainos.com', via: 'compose', pending: true, subject: 'Product Manager – Maxmilliam Okafor' });
  let p = await F.checkSendPolicy({ company: 'Kainos', email: 'jane@kainos.com', jobKey: key });
  t('a fresh draft still stops a second one', p.skip === true);
  // Two days on, never sent.
  store.followup_sent_log[key].at = new Date(Date.now() - 49 * 3600 * 1000).toISOString();
  p = await F.checkSendPolicy({ company: 'Kainos', email: 'jane@kainos.com', jobKey: key });
  t('an old unsent draft blocks nobody', p.skip === false);
  t('alreadySent is false for it', (await F.alreadySent(key)) === false);
  // Sent through Gmail.
  store.followup_sent_log[key].at = new Date().toISOString();
  const dom = new JSDOM(`<div role="dialog"><input name="subjectbox" value="Product Manager – Maxmilliam Okafor"><div g_editable="true" role="textbox" contenteditable="true"></div><div role="button" data-tooltip="Send ‪(Ctrl-Enter)‬" id="send"><span>Send</span></div></div>`, { url: 'https://mail.google.com/mail/u/0/' });
  global.window = dom.window; global.document = dom.window.document; global.location = dom.window.location;
  require('../gmail-compose-attach.js');
  document.querySelector('#send span').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const e = store.followup_sent_log[key];
  t('Send marks it sent', e.pending === undefined && !!e.sentAt);
  e.at = new Date(Date.now() - 49 * 3600 * 1000).toISOString();
  p = await F.checkSendPolicy({ company: 'Kainos', email: 'jane@kainos.com', jobKey: key });
  t('a sent note keeps blocking', p.skip === true);
  // Another draft with a different subject is untouched by that Send.
  await F.markSent('k2|bob@acme.com', { company: 'Acme', to: 'bob@acme.com', pending: true, subject: 'Other role' });
  document.querySelector('#send span').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  t('other drafts stay drafts', store.followup_sent_log['k2|bob@acme.com'].pending === true);
  // The subject was edited before Send: the address decides (23 Dec 2026).
  await F.markSent("k4|ann@acme.com", { company: "Acme", to: "ann@acme.com", pending: true, subject: "Data role" });
  document.querySelector("input[name=subjectbox]").value = "My own subject";
  const chip = document.createElement("span"); chip.setAttribute("email", "Ann@acme.com"); document.querySelector("[role=dialog]").appendChild(chip);
  document.querySelector("#send span").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  t("an edited subject still counts as sent, by address", store.followup_sent_log["k4|ann@acme.com"].pending === undefined);
  t("and only for that address", store.followup_sent_log["k2|bob@acme.com"].pending === true);
  // A send through the Gmail API is sent at once.
  await F.markSent('k3|x@y.com', { to: 'x@y.com' });
  t('API send has no pending flag', store.followup_sent_log['k3|x@y.com'].pending === undefined);
  const B = fs.readFileSync(path.join(__dirname, '../background.js'), 'utf8');
  t('the log says a draft is not sent', /Follow-up opened in Gmail, not sent yet/.test(B));
  const R = fs.readFileSync(path.join(__dirname, '../followup-resume.js'), 'utf8');
  t('a lost follow-up with only an old draft is picked up again', /!stale\(sent\[k\]\)/.test(R));
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
