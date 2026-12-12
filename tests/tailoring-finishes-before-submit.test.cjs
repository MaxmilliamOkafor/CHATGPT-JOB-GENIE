// TAILORING FIRST (11 Dec 2026, Max): "if Job Genie, LazyApply and Jobright
// are operating together it still waits for Job Genie tailoring to fully
// complete at 100%" before the autofill finishes and Submit is pressed, and
// tailoring starts at a normal pace (no 4 ms "hyper blazing" triggers).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

function page() {
  const attrs = {};
  const documentElement = { setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
  const document = { documentElement, getElementById: () => null };
  const window = { document };
  window.top = window;
  const sb = { window, document, chrome: { runtime: { sendMessage: () => {}, lastError: null } }, setTimeout, setInterval: () => 0, clearTimeout, Date, Promise, console };
  vm.createContext(sb);
  vm.runInContext(read('lazyapply-sync.js'), sb);
  return { J: window.JGLazy, attrs };
}

(async () => {
  console.log('THE MARK');
  const { J, attrs } = page();
  t('no mark: not tailoring', J.tailoring() === false);
  J.working(true);
  t('working(true) marks the page', /^working\|\d+$/.test(attrs['data-jobgenie-tailor'] || ''), attrs['data-jobgenie-tailor']);
  t('a fresh mark: tailoring', J.tailoring() === true);
  attrs['data-jobgenie-tailor'] = 'working|' + (Date.now() - 200000);
  t('a mark nobody refreshed for 200 s is not believed', J.tailoring() === false);
  J.working(true); J.working(false);
  t('working(false) says done', /^done\|\d+$/.test(attrs['data-jobgenie-tailor'] || ''));
  t('done: not tailoring', J.tailoring() === false);

  console.log('WAITING');
  J.working(true);
  const t0 = Date.now();
  setTimeout(() => J.working(false), 1500);
  const waited = await J.waitTailoring(20000);
  const took = Date.now() - t0;
  t('waitTailoring waits for the end of the tailoring', waited === true && took >= 1500, took + ' ms');
  t('...and lets the attach settle afterwards', took >= 2500, took + ' ms');
  t('nothing to wait for: answers at once', (await J.waitTailoring(20000)) === false);

  console.log('EVERY SUBMIT AND THE AUTOFILL WAIT');
  const engine = read('apply-engine.js'), driver = read('apply-driver.js'), runner = read('autofill-runner.js'), wd = read('workday-steps.js'), content = read('content.js'), popup = read('popup.js'), bg = read('background.js');
  t('Apply for me: Submit is not pressed while tailoring', /o\.submit === true && global\.JGLazy[\s\S]{0,80}tailoring\(\)\)[\s\S]{0,40}state: 'tailoring'/.test(engine));
  t('the driver waits (without using up a step) and looks again', /r\.state === 'tailoring'[\s\S]{0,600}n--[\s\S]{0,120}continue/.test(driver));
  t('the driver gives up only after 6 minutes, without submitting', /TAILOR_WAIT_MS = 6 \* 60000/.test(driver) && /Submit was not pressed/.test(driver));
  t('Workday review: Submit waits too', /isSubmitButton\(btn\) && global\.JGLazy[\s\S]{0,80}tailoring\(\)\)[\s\S]{0,40}state: 'tailoring'/.test(wd));
  t('page autofill waits for the tailoring and looks again', /JGLazy\.tailoring\(\)\)[\s\S]{0,120}waiting-for-tailoring/.test(runner) && /waitingForTailor && enabled/.test(runner));
  t('frames in another site ask the tab', /JG_TAILOR_ASK/.test(bg) && /JG_TAILOR_ASK/.test(read('lazyapply-sync.js')));
  t('the mark covers starting, tailoring, reading the files and attaching', /const jgBusyNow = \(\) => tailoringInProgress \|\| attachBusy > 0 \|\| filesPending > 0/.test(content));
  t('the popup marks the page through the attach', /_docsFinal/.test(popup));

  console.log('A NORMAL PACE');
  t('no 4 ms trigger left', !/HYPER BLAZING/.test(content) && !/\}, 4\);/.test(content));
  t('tailoring starts once the page has settled', /waitForPageSettled\(\)\.then/.test(content));
  t('no success banner shown on a timer before anything is done', !/updateBanner\(SUCCESS_BANNER_MSG, 'success'\);\s*\}, 1500\)/.test(content));

  console.log('FOUND IN THE LIVE RUN WITH ALL THREE (12 Dec 2026)');
  t('both files on the form close the "about to start" window (AG1: held 27 s)', /if \(result && \(result\.success \|\| result\.filed\)\) tailorStartingAt = 0;/.test(content));
  t('a start request nobody answers counts as queued after 10 s', /if \(!answered && !nextStep\) startingGrace\(8000\); \}, 10000\)/.test(content));
  {
    const i = popup.indexOf("console.log('[ATS Tailor] Stored CV + cover letter in chrome.storage (attached as PDF)')");
    const head = popup.slice(Math.max(0, i - 900), i);
    const att = popup.indexOf('await this.attachBothDocuments();', i), fill = popup.indexOf('this.fillFormAfterTailor({ afterTailor: true })', i);
    t('the job the files are for is saved with the files, before the attach and the form filling (ESW: "tailored for Strategic Client Architect")',
      i > 0 && /jg_last_tailored_for: \{ url: this\.currentJob\?\.url/.test(head) && att > i && fill > att);
  }
  {
    // The page autofill engine is injected only once tailoring is over.
    const attrs = {}; const sent = [];
    const documentElement = { setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
    const document = { documentElement, getElementById: () => null, querySelectorAll: () => [], title: 'Apply', body: { innerText: 'Apply for this job' } };
    const window = { document, location: { hostname: 'job-boards.greenhouse.io', pathname: '/acme/jobs/1', href: 'https://job-boards.greenhouse.io/acme/jobs/1' } };
    window.top = window;
    const chrome = { runtime: { lastError: null, id: 'x', onMessage: { addListener() {} }, sendMessage: (m, cb) => { sent.push(m.action || m.type); if (typeof cb === 'function') cb({ ok: true }); } },
      storage: { local: { get: (k, cb) => cb({ autofill_enabled: true }), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } } };
    const sb = { window, document, location: window.location, chrome, setTimeout, setInterval, clearInterval, clearTimeout, Date, Promise, console: { log() {}, warn() {}, info() {}, debug() {} }, MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; } };
    vm.createContext(sb);
    vm.runInContext(read('lazyapply-sync.js'), sb);
    vm.runInContext(read('autofill-controller.js'), sb);
    const C = window.AutofillController; C.enabled = true;
    window.JGLazy.working(true);
    const beat = setInterval(() => window.JGLazy.working(true), 300);
    const p = C._requestInject({ reason: 'auto-on-load' });
    await new Promise((r) => setTimeout(r, 2500));
    t('page autofill is not injected while Job Genie is tailoring', !sent.includes('JG_AUTOFILL_INJECT') && window.__JG_AUTOFILL_DISABLED__ === true, JSON.stringify(sent));
    clearInterval(beat); window.JGLazy.working(false);
    await p;
    t('...and is injected once both files are attached', sent.includes('JG_AUTOFILL_INJECT') && window.__JG_AUTOFILL_DISABLED__ === false, JSON.stringify(sent));
    window.JGLazy.working(true);
    await new Promise((r) => setTimeout(r, 700));
    t('a second tailoring on the same tab closes the engine again', window.__JG_AUTOFILL_DISABLED__ === true);
    window.JGLazy.working(false);
    await new Promise((r) => setTimeout(r, 700));
    t('...and opens it when that tailoring is done', window.__JG_AUTOFILL_DISABLED__ === false);
    const sent0 = sent.length;
    await C._requestInject({ reason: 'manual-run', force: true });
    t('"Run now" (your own click) is never held', sent.length === sent0 + 1);
  }

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
