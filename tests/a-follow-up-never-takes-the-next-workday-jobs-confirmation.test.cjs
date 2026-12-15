// LazyApply runs every Workday job in one tab. 15 Dec: Millerknoll
// (JR110249) timed out, the tab went on to Iron Mountain (J0110793), and
// Iron Mountain's "received" page sent Millerknoll's follow-up email.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const AC = require(path.join(DIR, 'application-confirmed.js'));
const src = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
const body = src.slice(src.indexOf('  const WAIT_MS = '), src.indexOf('  async function run() {'));
function harness(state, store) {
  const L = { msg: [], upd: [], created: [] };
  const on = (k) => ({ addListener: (f) => L[k].push(f), removeListener: (f) => { L[k] = L[k].filter((x) => x !== f); } });
  const chrome = {
    runtime: { onMessage: on('msg') },
    tabs: { onCreated: on('created'), onUpdated: on('upd'), get: async () => ({ id: 7, url: state.url, status: 'complete' }) },
    scripting: { executeScript: async (o) => {
      if (o.args.length >= 3) return [{ result: true }];
      const S = new RegExp(o.args[1], 'i'), R = new RegExp(o.args[0], 'i');
      const hs = String(state.head || '').split(' | ').filter(Boolean);
      return [{ result: { heads: hs.filter((x) => R.test(x)), headStrong: hs.some((x) => S.test(x)), bodyStrong: S.test(state.body || ''), advert: !!state.advert, fields: state.fields || 0 } }];
    } },
    storage: { local: { get: async () => ({ jg_followup_handoff: store }) } },
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5)));
  const api = new Function('chrome', 'window', 'KEY', 'handoffId', 'sleep', body + '\nreturn { waitForConfirmation, wdIdOf };')(chrome, { ApplicationConfirmed: AC }, 'jg_followup_handoff', 'mine', sleep);
  return { api, msg: (m) => L.msg.forEach((f) => f(m, { tab: { id: 7 } })), upd: (i) => L.upd.forEach((f) => f(7, i, { url: i.url || state.url })) };
}
const MK = 'https://millerknoll.wd1.myworkdayjobs.com/en-US/millerknoll/job/DK---Horsens/Digital-Systems-Specialist---Barselsvikariat_JR110249';
const IM = 'https://ironmountain.wd5.myworkdayjobs.com/en-US/iron-mountain/job/Remote/Warehouse-Operations-Specialist-II-1_J0110793';
const job = { at: 1000, tab: 7, job: { url: MK, company: 'Millerknoll', title: 'Digital Systems Specialist' } };
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const h0 = harness({ url: MK }, {});
  t('reads the Workday posting from the advert', h0.api.wdIdOf(MK) === 'jr110249');
  t('...and from a page of its application', h0.api.wdIdOf(IM + '/apply/applyManually') === 'j0110793');
  t('a Greenhouse address is not read as Workday', h0.api.wdIdOf('https://job-boards.greenhouse.io/acme/jobs/8822832002') === '');
  // 1. The next posting's thank-you message (its own address) is not this job's.
  {
    const state = { url: MK + '/apply/applyManually', fields: 6 };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 600, job);
    await tick(20);
    state.url = IM + '/apply/applyManually';
    h.msg({ action: 'JG_APPLICATION_CONFIRMED', url: state.url });
    const r = await p;
    t('Iron Mountain\'s confirmation is not Millerknoll\'s', r === 'moved-on', r);
  }
  // 2. Iron Mountain's "received" heading on screen: still not Millerknoll's.
  {
    const state = { url: MK + '/apply/applyManually', fields: 6 };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 600, job);
    await tick(20);
    state.url = IM + '/apply/applyManually'; state.head = 'Application Submitted'; state.body = 'Your application has been submitted'; state.fields = 0;
    const r = await p;
    t('a thank-you page of another posting ends the wait without sending', r === 'moved-on', r);
  }
  // 3. Millerknoll's own confirmation still counts.
  {
    const state = { url: MK + '/apply/applyManually', fields: 6 };
    const h = harness(state, { mine: job });
    const p = h.api.waitForConfirmation(7, 600, job);
    await tick(20);
    h.msg({ action: 'JG_APPLICATION_CONFIRMED', url: MK + '/apply/applyManually' });
    t('this posting\'s own confirmation is still caught', (await p) === 'confirmed');
  }
  // 4. The runner never takes a moved-on tab as submitted.
  t('moved on is not taken as submitted', /if \(got !== 'confirmed' && got !== 'moved-on' && await cvReachedForm\(h\)\)/.test(src));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
