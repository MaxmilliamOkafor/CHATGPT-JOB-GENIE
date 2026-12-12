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

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
