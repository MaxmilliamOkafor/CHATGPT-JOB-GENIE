// A tool moving the tab straight on to the next job after Submit: the
// confirmation is still caught, the next job's advert is never read as
// this job's confirmation, and a newer job in the same tab ends the wait.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const AC = require(path.join(DIR, 'application-confirmed.js'));
const src = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
const body = src.slice(src.indexOf('  const WAIT_MS = '), src.indexOf('  async function run() {'));

function harness(state, store) {
  const listeners = { msg: [], upd: [], created: [] };
  const chrome = {
    runtime: { onMessage: { addListener: (f) => listeners.msg.push(f), removeListener: (f) => { listeners.msg = listeners.msg.filter((x) => x !== f); } } },
    tabs: {
      onCreated: { addListener: (f) => listeners.created.push(f), removeListener: (f) => { listeners.created = listeners.created.filter((x) => x !== f); } },
      get: async () => { if (state.closed) throw new Error('gone'); return { id: 7, url: state.url }; },
      onUpdated: { addListener: (f) => listeners.upd.push(f), removeListener: (f) => { listeners.upd = listeners.upd.filter((x) => x !== f); } },
    },
    scripting: { executeScript: async (o) => {
      if (o.args.length === 3) { state.watchers = (state.watchers || 0) + 1; return [{ result: true }]; }
      const R = new RegExp(o.args[0], 'i'), S = new RegExp(o.args[1], 'i');
      const hs = String(state.head || '').split(' | ').filter(Boolean);
      return [{ result: { heads: hs.filter((x) => R.test(x)), headStrong: hs.some((x) => S.test(x)), bodyStrong: S.test(state.body), advert: !!state.advert } }];
    } },
    storage: { local: { get: async () => ({ jg_followup_handoff: store }) } },
  };
  const window = { ApplicationConfirmed: AC };
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5)));
  const make = new Function('chrome', 'window', 'KEY', 'handoffId', 'sleep', body + '\nreturn { waitForConfirmation, watchTab };');
  const api = make(chrome, window, 'jg_followup_handoff', 'mine', sleep);
  return { api, listeners, fire: { created: (tab) => listeners.created.forEach((f) => f(tab)), msgFrom: (id, m) => listeners.msg.forEach((f) => f(m, { tab: { id } })), msg: (m) => listeners.msg.forEach((f) => f(m, { tab: { id: 7 } })), upd: (info) => listeners.upd.forEach((f) => f(7, info, { url: info.url || state.url })) } };
}
const job = { at: 1000, tab: 7, job: { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002', company: 'Acme', title: 'Risk Analyst' } };
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 1. A "Thank you" for half a second, then the next job: caught by the watcher.
  {
    const state = { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002', head: 'Risk Analyst', body: 'Apply for this job. Thank you for your interest in Acme.' };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(30);
    h.fire.msg({ action: 'JG_APPLICATION_CONFIRMED', url: state.url });
    state.url = 'https://job-boards.greenhouse.io/acme/jobs/8822839999'; state.head = 'GRC Analyst';
    t('a brief thank-you before the next job loads is caught', (await p) === 'confirmed');
    t('the watcher is put in the tab', state.watchers >= 1);
  }
  // 2. The next job's advert says "Thank you for your interest": not a confirmation.
  {
    const state = { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002', head: 'Risk Analyst', body: 'Apply for this job' };
    const store = { mine: job };
    const h = harness(state, store);
    const p = h.api.waitForConfirmation(7, 400, job);
    await tick(20);
    state.url = 'https://job-boards.greenhouse.io/acme/jobs/8822839999'; state.head = 'Thank you for your interest in joining Acme'; state.body = 'Thank you for your interest in Acme. Apply now.'; state.advert = true;
    h.fire.upd({ url: state.url }); h.fire.upd({ status: 'complete' });
    const r = await p;
    t('the next job\'s "thank you for your interest" is not this job\'s confirmation', r === 'moved-on', r);
  }
  // 3. Then that next job is handed over in the same tab: this one stops waiting.
  {
    const state = { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002', head: 'Risk Analyst', body: 'Apply' };
    const store = { mine: job };
    const h = harness(state, store);
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    store.next = { at: 2000, tab: 7, job: { url: 'https://job-boards.greenhouse.io/acme/jobs/8822839999' } };
    const r = await p;
    t('a newer job in the same tab ends the wait', r === 'moved-on', r);
  }
  // 3b. The same job tailored again in the same tab: the newer one carries on.
  {
    const state = { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002', head: 'Risk Analyst', body: 'Apply' };
    const store = { mine: job };
    const h = harness(state, store);
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    store.again = { at: 2000, tab: 7, job: { url: 'https://job-boards.greenhouse.io/acme/jobs/8822832002' } };
    t('the same job tailored again hands over quietly', (await p) === 'replaced');
    store.other = { at: 3000, tab: 9 };
  }
  // 4. The address passes through /thank-you on its way to the next job.
  {
    const state = { url: 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk_R1/apply', head: 'Review', body: 'Submit' };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    h.fire.upd({ url: 'https://acme.wd5.myworkdayjobs.com/en-US/External/thank-you' });
    t('a thank-you address the tab passes through is caught', (await p) === 'confirmed');
  }
  // 5. The page you applied from answers Submit with "Thank you for your interest".
  {
    const state = { url: 'https://acme.teamtailor.com/jobs/123-risk/applications/new', head: 'Apply', body: 'Upload CV' };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    state.head = 'Thank you for your interest in Acme!';
    t('on the same page, its own answer to Submit counts', (await p) === 'confirmed');
  }
  // 6. Text that was on the advert when watching began never counts.
  {
    const state = { url: 'https://acme.com/careers/jobs/123', head: 'Risk Analyst', body: 'Once your application has been received we will be in touch.' };
    const h = harness(state, { mine: job });
    const r = await h.api.waitForConfirmation(7, 300, job);
    t('wording already on the advert sends nothing', r === 'timeout', r);
  }
  // 5b. Apply opens the application in a new tab; the thank-you is shown there.
  {
    const state = { url: 'https://acme.com/careers/jobs/123456', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    let settled = false;
    const p = h.api.waitForConfirmation(7, 3000, job).then((r) => { settled = true; return r; });
    await tick(20);
    h.fire.msgFrom(99, { action: 'JG_APPLICATION_CONFIRMED' });
    await tick(300);
    t('a thank-you in an unrelated tab does not count', settled === false);
    h.fire.created({ id: 8, openerTabId: 7 });
    h.fire.msgFrom(8, { action: 'JG_APPLICATION_CONFIRMED' });
    t('a thank-you in the application tab opened from the job is caught', (await p) === 'confirmed');
  }
  // 6a. A careers page that says "Thank you for your interest" in a heading all along.
  {
    const state = { url: 'https://acme.com/careers/jobs/123456', head: 'Risk Analyst | Thank you for your interest in joining Acme', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const r = await h.api.waitForConfirmation(7, 400, job);
    t('a heading that was on the advert all along sends nothing', r === 'timeout', r);
  }
  // 6c. A candidate number in the form's address is not another job.
  {
    const state = { url: 'https://careers-acme.icims.com/jobs/12345/risk-analyst/job', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    state.url = 'https://careers-acme.icims.com/jobs/candidate/7654321/profile'; state.head = 'Your profile'; state.advert = true;
    await tick(60);
    h.fire.msg({ action: 'JG_APPLICATION_CONFIRMED' });
    t('a candidate number in the form\'s address keeps waiting', (await p) === 'confirmed');
  }
  // 6d. A host named "success" is not a thank-you page.
  {
    const state = { url: 'https://success.acme.com/jobs/123456', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const r = await h.api.waitForConfirmation(7, 300, job);
    t('a site called success.acme.com is not a thank-you page', r === 'timeout', r);
  }
  // 6b. The next steps of the same job's form are not another job.
  {
    const state = { url: 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk-Analyst_R12345', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    state.url = 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk-Analyst_R12345/apply/applyManually'; state.head = 'My Information';
    await tick(60);
    state.url = 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk-Analyst_R12345/apply/review'; state.head = 'Review';
    await tick(60);
    h.fire.msg({ action: 'JG_APPLICATION_CONFIRMED' });
    t('each step of the same job\'s form keeps waiting, then its thank-you counts', (await p) === 'confirmed');
  }
  // 7. The next job's advert says "once we have received your application".
  {
    const state = { url: 'https://acme.com/careers/jobs/11111', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 400, job);
    await tick(20);
    state.url = 'https://acme.com/careers/jobs/22222'; state.head = 'GRC Analyst'; state.body = 'Once we have received your application, we will review it.';
    t('the next advert\'s "we have received your application" is not a confirmation', (await p) === 'moved-on');
  }
  // 8. A thank-you page with no heading and no Apply button.
  {
    const state = { url: 'https://acme.com/careers/jobs/1', head: 'Risk Analyst', body: 'Apply', advert: true };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20);
    state.url = 'https://acme.com/careers/done'; state.head = ''; state.body = 'We have received your application and will be in touch.'; state.advert = false;
    t('a plain thank-you page after Submit is caught', (await p) === 'confirmed');
  }
  // 9. The tab closed.
  {
    const state = { url: 'https://acme.com/jobs/1', head: '', body: '', closed: false };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 3000, job);
    await tick(20); state.closed = true;
    t('a closed tab ends the wait', (await p) === 'closed');
  }
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('each handover keeps its tab', /all\[id\] = \{ at: Date\.now\(\), tab: tab\.id,/.test(pop));
  t('and says why a note was not sent', /the tab moved on to another job before the site confirmed this one/.test(src));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
