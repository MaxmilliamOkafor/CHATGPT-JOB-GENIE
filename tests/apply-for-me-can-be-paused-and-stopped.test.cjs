// Apply for me can be paused and stopped: in the popup card, on the Bulk
// Apply page, and in the job search itself.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }

(async () => {
  // The job search stops between boards.
  global.self = globalThis;
  require('../job-board-api.js');
  const F = require('../daily-job-fetch.js');
  let asked = 0, stop = false;
  const list = Array.from({ length: 20 }, (_, i) => ({ board: 'greenhouse', token: 'c' + i }));
  await F.fetchCompanies(list, { pool: 1, shouldStop: () => stop, fetch: async () => { asked++; if (asked === 3) stop = true; return { ok: true, status: 200, json: async () => ({ jobs: [] }) }; } });
  t('a stopped fetch asks no more boards', asked === 3, asked);

  const ap = read('autopilot.js');
  t('the search has a stop', /function stop\(\)/.test(ap) && /root\.Autopilot = \{ run, stop,/.test(ap));
  t('it checks between steps and adds nothing once stopped', (ap.match(/if \(stopAsked\) return finish\(\{ ok: false, stopped: true/g) || []).length >= 3
    && ap.indexOf('if (stopAsked) return finish') < ap.indexOf("action: 'JG_BULK_ADD'"));
  t('the fetch is told to stop', /shouldStop: \(\) => stopAsked/.test(ap));
  t('the background answers Stop', /message\.action === 'JG_AUTOPILOT_STOP'/.test(read('background.js')));
  const bp = read('bulk-apply.js');
  t('Bulk Apply has Stop search, and Stop ends the search too', /autopilotStop/.test(read('bulk-apply.html')) && /send\(\{ action: 'JG_AUTOPILOT_STOP' \}\); send\(\{ action: 'JG_BULK_STOP' \}\)/.test(bp));

  if (!JSDOM) { console.log('SKIP popup card: jsdom not installed'); }
  else {
    const dom = new JSDOM('<div id="jgPanel-apply"><div class="actions-card"></div></div>', { runScripts: 'outside-only' });
    const w = dom.window;
    const store = { jg_bulk_v2: { jobs: [], run: { state: 'running' } } };
    const sent = [];
    const listeners = [];
    w.chrome = {
      storage: { local: { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; return o; }, set: async (o) => Object.assign(store, o) },
        onChanged: { addListener: (f) => listeners.push(f) } },
      runtime: { sendMessage: (m, cb) => { sent.push(m.action); if (m.action === 'JG_BULK_PAUSE') store.jg_bulk_v2.run.state = 'paused';
        if (m.action === 'JG_BULK_RESUME') store.jg_bulk_v2.run.state = 'running'; if (m.action === 'JG_BULK_STOP') store.jg_bulk_v2.run.state = 'idle'; cb && cb({}); }, lastError: null },
      tabs: { query: async () => [], create: () => {} },
    };
    w.eval(read('apply-for-me-ui.js'));
    await new Promise((r) => setTimeout(r, 50));
    const $ = (id) => w.document.getElementById(id);
    t('the card has Pause and Stop', !!$('jgApplyPause') && !!$('jgApplyStop'));
    t('shown while applying', $('jgApplyControls').style.display !== 'none' && $('jgApplyPause').textContent === 'Pause');
    $('jgApplyPause').click();
    await new Promise((r) => setTimeout(r, 50));
    t('Pause pauses, and the button turns into Resume', sent.includes('JG_BULK_PAUSE') && $('jgApplyPause').textContent === 'Resume');
    $('jgApplyPause').click();
    await new Promise((r) => setTimeout(r, 50));
    t('Resume resumes', sent.includes('JG_BULK_RESUME') && $('jgApplyPause').textContent === 'Pause');
    $('jgApplyStop').click();
    await new Promise((r) => setTimeout(r, 50));
    t('Stop ends the search and the applying', sent.includes('JG_AUTOPILOT_STOP') && sent.includes('JG_BULK_STOP'));
    t('and the buttons go once nothing is running', $('jgApplyControls').style.display === 'none');
    store.jg_autopilot_progress = { running: true, at: Date.now(), message: 'Checking employers' };
    for (const f of listeners) f({ jg_autopilot_progress: { newValue: store.jg_autopilot_progress } }, 'local');
    await new Promise((r) => setTimeout(r, 50));
    t('Stop shows while it is finding jobs', $('jgApplyControls').style.display !== 'none' && $('jgApplyPause').style.display === 'none');
  }
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
