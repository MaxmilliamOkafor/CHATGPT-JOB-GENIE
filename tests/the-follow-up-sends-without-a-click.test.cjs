// THE FOLLOW-UP SENDS WITHOUT A CLICK.
//
// The note waited for the site to say "application received". Many sites
// never say it in a way that can be read, or the tab moves on or is
// closed first, and then nothing was sent until "I submitted it: send the
// email now" was pressed. Now, once your tailored CV reached the form in
// that tab (attached after tailoring, or when its field appeared), a tab
// that closes, moves on or stays open 30 minutes sends the note. A CV that
// never reached a form means no application: nothing is sent.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
const fnSrc = src.slice(src.indexOf('  async function cvReachedForm(h) {'), src.indexOf('  async function waitForConfirmation('));
let store = {};
const chrome = { storage: { local: { get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])) } } };
const cvReachedForm = new Function('chrome', fnSrc + '\nreturn cvReachedForm;')(chrome);

(async () => {
  const now = Date.now();
  t('attached straight after tailoring: sends', await cvReachedForm({ attached: true, tab: 7, at: now }), 'no');
  store = { jg_pa_attached: { 7: { cv: now + 60000 } } };
  t('attached later, when the upload field appeared, even after the tab closed: sends', await cvReachedForm({ attached: false, waitingAttach: ['cv', 'cover'], tab: 7, at: now }), 'no');
  store = { jg_pending_attach: { 7: { docs: { cv: {}, cover: {} }, done: {} } } };
  t('still waiting for a field: nothing is sent', !(await cvReachedForm({ attached: false, waitingAttach: ['cv'], tab: 7, at: now })), 'sent');
  store = {};
  t('the waiting list gone because the tab closed, with no attach on record: nothing is sent', !(await cvReachedForm({ attached: false, waitingAttach: ['cv'], tab: 7, at: now })), 'sent');
  store = { jg_pa_attached: { 7: { cv: now - 3 * 3600000 } } };
  t('an attach from an older job in the same tab does not count', !(await cvReachedForm({ attached: false, waitingAttach: ['cv'], tab: 7, at: now })), 'sent');
  t('never attached and nothing waiting: nothing is sent', !(await cvReachedForm({ attached: false, waitingAttach: [], tab: 7, at: now })), 'sent');

  t('the runner sends when the CV reached the form and the tab closed or timed out, never when it only moved on to the next job', /if \(got !== 'confirmed' && got !== 'moved-on' && await cvReachedForm\(h\)\)[\s\S]{0,600}got = 'confirmed';/.test(src), 'missing');
  t('...and no longer asks you to press a button', !/press the button below/i.test(src), 'still asks');
  const popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('the popup hands over whether the CV attached in the job\'s tab', /attached: !!\(att && att\.cv\), waitingAttach: att \? att\.waiting : \[\]/.test(popup) && /this\._lastAttach = \{ tabId: tab\.id, cv: !!cv\?\.success/.test(popup), 'missing');
  t('...and uses the job\'s tab, not whichever tab is in front', /if \(this\._jobTabId\) \{ try \{ tab = await chrome\.tabs\.get\(this\._jobTabId\); \}/.test(popup), 'missing');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
