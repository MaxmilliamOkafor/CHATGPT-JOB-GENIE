// A RETRY OPENS A NEW TAB WHEN ITS OWN IS GONE.
//
// McKesson Workday (13 Dec 2026): a job first started with Apply for me
// from the popup keeps that tab as its own. After the browser restarted,
// Retry on it in Bulk Apply was "Skipped: The tab was closed before Apply
// for me started", every time, without opening anything. Now the job opens
// in the Bulk Apply window like any queued job. A job whose tab is still
// open keeps using it.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const DIR = path.join(__dirname, '..');

function world(openTabs) {
  const store = {};
  const calls = { windows: 0, created: [], updated: [] };
  const chrome = {
    storage: { local: { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); return o; }, set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); } }, onChanged: { addListener() {} } },
    tabs: {
      get: async (id) => { if (openTabs.includes(id)) return { id, windowId: 7 }; throw new Error('No tab with id: ' + id); },
      create: async (o) => { calls.created.push(o); return { id: 500 + calls.created.length, windowId: o.windowId }; },
      update: async (id, o) => { calls.updated.push([id, o]); return { id }; },
      remove: async () => {}, query: async () => [], onRemoved: { addListener() {} }, onUpdated: { addListener() {} },
    },
    windows: { get: async () => { throw new Error('none'); }, create: async () => { calls.windows++; return { id: 9, tabs: [{ id: 90 }] }; }, remove: async () => {}, onRemoved: { addListener() {} } },
    alarms: { create() {}, clear() {}, onAlarm: { addListener() {} } },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    runtime: { getURL: (p) => 'chrome-extension://x/' + p, onMessage: { addListener() {} }, sendMessage: async () => {} },
  };
  const ctx = { chrome, console, setTimeout: () => 0, clearTimeout() {}, URL, Date, JSON, Promise, Math };
  ctx.self = ctx; ctx.globalThis = ctx; ctx.window = undefined;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'bulk-queue.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'bulk-controller.js'), 'utf8'), ctx);
  return { ctx, store, calls };
}

(async () => {
  const URL1 = 'https://mckesson.wd3.myworkdayjobs.com/External_Careers/job/Cork/Senior-Data-Platform-Engineer_JR0156682';
  for (const [name, tabs] of [['gone', []], ['open', [321]]]) {
    const w = world(tabs);
    const Q = w.ctx.BulkQueue, C = w.ctx.BulkController;
    if (!Q || !C) { t('the Bulk Apply worker loads', false, 'BulkQueue ' + !!Q + ' BulkController ' + !!C); break; }
    let s = Q.addJobs(Q.empty(), [{ url: URL1, title: 'Senior Data Platform Engineer', company: 'McKesson' }], {}, 1).state;
    s.jobs[0].ownTab = 321;
    s.run.state = 'running';
    w.store[Q.STORAGE_KEY] = s;
    await C.step();
    await new Promise((r) => setImmediate(r));
    const job = w.store[Q.STORAGE_KEY].jobs[0];
    if (name === 'gone') {
      t('own tab gone: the job is not skipped', job.status !== 'skipped', job.status + ' ' + job.reason);
      t('...the posting is opened in the Bulk Apply window', w.calls.windows === 1 && w.calls.updated.some(([, o]) => o.url === URL1), JSON.stringify(w.calls));
      t('...and the job forgets the closed tab', !job.ownTab && job.tabId === 90, JSON.stringify(job));
    } else {
      t('own tab open: no new window', w.calls.windows === 0 && !w.calls.updated.some(([, o]) => o.url === URL1), JSON.stringify(w.calls));
      t('...the job keeps its tab', job.ownTab === 321 && job.status !== 'skipped', JSON.stringify(job));
    }
  }
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
