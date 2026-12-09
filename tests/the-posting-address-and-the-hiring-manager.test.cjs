// When the posting gives an email address, the note goes there AND,
// with Apollo on, to the hiring manager Apollo finds: one note each, never
// twice to one person, never a recruiter as the "second" note, never a
// second person for a job already written to, under the same spam guard.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');

const method = (name) => {
  const m = new RegExp('^  async ' + name + '\\(([^)]*)\\) \\{[\\s\\S]*?\\n  \\}', 'm').exec(src);
  return m ? m[0].replace(/^  async /, 'async ') : '';
};
const hmSrc = method('followupHiringManagerToo');
const auto = method('autoSendFollowup');
t('the second note exists', !!hmSrc && !!auto);

// The wrapper: the posting's address first, the hiring manager after.
t('the posting address is sent first, the hiring manager after it',
  /await this\.autoSendFollowup\(\);[\s\S]*followupHiringManagerToo\(this\._followupPostingSent, first\)/.test(auto));
t('only after the first note went (or its inbox was only recently written to)',
  /first\.state === 'sent' \|\| first\.state === 'compose-opened' \|\| personOnly/.test(auto) && /samePerson/.test(auto));
t('only for an address the posting published, not one you typed',
  /if \(publishedForHiring && !typedByYou\) this\._followupPostingSent = ctx\.email;/.test(auto));

function el() { return { value: '', dataset: {}, textContent: '', style: {} }; }
async function run(opts) {
  const o = opts || {};
  const els = { followupTo: el(), followupResult: el() };
  els.followupTo.value = 'jobs@acme.com';
  els.followupTo.dataset.autofilled = '1';
  const mem = { followup_sent_log: o.log || { 'https://acme.com/jobs/1|jobs@acme.com': { at: Date.now() } } };
  const calls = { send: 0, compose: 0, apollo: 0 };
  const env = {
    document: { getElementById: (id) => els[id] || null },
    chrome: { storage: { local: {
      get: async (k) => { const out = {}; for (const x of [].concat(k)) if (x in mem) out[x] = mem[x]; return out; },
      set: async (o2) => Object.assign(mem, o2),
    } } },
    ContactEnrichment: { loadConfig: async () => ({ enabled: o.apolloOff ? false : true, provider: 'apollo-browser' }) },
    FollowupEmail: { isConnected: async () => o.gmail !== false },
  };
  const Cls = new Function(...Object.keys(env), 'return class {\n' + hmSrc + '\n}')(...Object.values(env));
  const app = new Cls();
  app.currentJob = { url: 'https://acme.com/jobs/1', title: 'Risk Analyst' };
  app.jdContact = { email: 'jobs@acme.com', jobId: 'R-1', hasPublishedEmail: true, emailSource: 'job-page' };
  app.generatedDocuments = { jdContact: app.jdContact };
  app.followupContext = async () => ({ email: els.followupTo.value, company: 'Acme' });
  app.followupApolloNow = async () => {
    calls.apollo++;
    calls.sawClean = !app.jdContact.email && !els.followupTo.value && app.jdContact.jobId === 'R-1';
    if (o.held) return { state: 'skipped', message: 'held by the spam guard.' };
    if (o.found) { Object.assign(app.jdContact, o.found); els.followupTo.value = o.found.email; }
    return null;
  };
  app.followupSend = async () => { calls.send++; calls.sentTo = els.followupTo.value; return o.sendResult || { state: 'sent' }; };
  app.followupCompose = async () => { calls.compose++; calls.composedTo = els.followupTo.value; return o.composeResult; };
  await app.followupHiringManagerToo('jobs@acme.com', { state: 'sent', message: 'Follow-up sent to jobs@acme.com with 2 attachment(s).' });
  return { calls, mem, app, els };
}
const HM = { email: 'sarah@acme.com', contactName: 'Sarah Kelly', contactRole: 'hiring-manager', verified: true, personal: false };

(async () => {
  let r = await run({ found: HM });
  t('Apollo looks with a clean slate (the job kept, the posting address out)', r.calls.sawClean === true);
  t('a verified hiring manager is sent in the background', r.calls.send === 1 && r.calls.sentTo === 'sarah@acme.com');
  t('the result names both', /jobs@acme\.com[\s\S]*Also sent to the hiring manager, Sarah Kelly \(sarah@acme\.com\)/.test(r.mem.followup_last_outcome.message), r.mem.followup_last_outcome);
  t('the posting contact is put back afterwards', r.app.jdContact.email === 'jobs@acme.com' && r.els.followupTo.value === 'jobs@acme.com' && r.els.followupTo.dataset.autofilled === '1');

  r = await run({ found: Object.assign({}, HM, { verified: false }) });
  t('an unverified hiring manager opens in Gmail to check', r.calls.send === 0 && r.calls.compose === 1 && r.calls.composedTo === 'sarah@acme.com');

  r = await run({ found: HM, gmail: false });
  t('Gmail not connected: it opens in Gmail', r.calls.send === 0 && r.calls.compose === 1);

  r = await run({ found: { email: 'tom@acme.com', contactRole: 'recruiter', verified: true } });
  t('a recruiter is not a second note', r.calls.send === 0 && r.calls.compose === 0 && /no hiring manager/.test(r.mem.followup_last_outcome.message));

  r = await run({ found: Object.assign({}, HM, { email: 'jobs@acme.com' }) });
  t('never the same person twice', r.calls.send === 0 && r.calls.compose === 0);

  r = await run({});
  t('nobody found: one note was enough', r.calls.send === 0 && r.calls.compose === 0 && r.mem.followup_last_outcome);

  r = await run({ held: true, found: HM });
  t('the spam guard holds the second note', r.calls.send === 0 && r.calls.compose === 0 && /held by the spam guard/.test(r.mem.followup_last_outcome.message));

  r = await run({ found: HM, log: { 'https://acme.com/jobs/1|jobs@acme.com': {}, 'https://acme.com/jobs/1|sarah@acme.com': {} } });
  t('a job already written to its hiring manager gets nobody new', r.calls.apollo === 0 && r.calls.send === 0);

  r = await run({ found: HM, apolloOff: true });
  t('Apollo off: only the posting address', r.calls.apollo === 0 && r.calls.send === 0);

  r = await run({ found: HM, sendResult: { state: 'skipped', message: 'Skipped: emailed Sarah on 1 Oct.' } });
  t('the hiring manager skipped by the per-person rule is not opened in Gmail either', r.calls.compose === 0 && /emailed Sarah/.test(r.mem.followup_last_outcome.message));

  t('no em dashes in the new code', !/—/.test(hmSrc + auto));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
