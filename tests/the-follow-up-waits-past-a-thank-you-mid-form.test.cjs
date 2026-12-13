// McKESSON JR0156680, 13 DEC 2026. The follow-up ran at 17:08:53, two
// seconds after the form reached Review and before anyone pressed Submit.
// McKesson's Voluntary Disclosures step says "Thank you for applying to
// McKesson!" above Save and Continue. The watcher put in the tab already
// ignored a form that goes on; the runner's own read of the tab did not.
// It sent nothing only because the recruiter had heard from Max that day.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const AC = require(path.join(DIR, 'application-confirmed.js'));
const src = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
const body = src.slice(src.indexOf('  const WAIT_MS = '), src.indexOf('  async function run() {'));
const POSTING = 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers/job/Cork/Sr-Data-Visualization-Platform-Architect_JR0156680';
const TERMS = 'Terms and Conditions By submitting your application, you agree to provide McKesson with accurate and complete information. Thank you for applying to McKesson!';

// readTab's page function, run on a real page.
function runOn(html, o) {
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 10, height: 10 }]; };
  const f = new Function('document', 'getComputedStyle', 'return (' + o.func.toString() + ')').call(null, w.document, w.getComputedStyle.bind(w));
  return f.apply(null, o.args);
}
function harness(state) {
  const chrome = {
    runtime: { onMessage: { addListener() {}, removeListener() {} } },
    tabs: { onCreated: { addListener() {}, removeListener() {} }, onUpdated: { addListener() {}, removeListener() {} },
      get: async () => ({ id: 7, url: state.url, status: 'complete' }) },
    scripting: { executeScript: async (o) => (o.args.length >= 3 ? [{ result: true }] : [{ result: runOn(state.html, o) }]) },
    storage: { local: { get: async () => ({ jg_followup_handoff: { mine: job } }) } },
  };
  const window = { ApplicationConfirmed: AC };
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5)));
  const make = new Function('chrome', 'window', 'KEY', 'handoffId', 'sleep', body + '\nreturn { waitForConfirmation };');
  return make(chrome, window, 'jg_followup_handoff', 'mine', sleep);
}
const job = { at: 1000, tab: 7, job: { url: POSTING, company: 'McKesson', title: 'Sr. Data Visualization Platform Architect' } };
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const ADVERT = '<body><h2>Sr. Data Visualization Platform Architect</h2><a role="button">Apply</a></body>';
const VD = '<body><ol><li data-automation-id="progressBarActiveStep">Voluntary Disclosures</li></ol><h2>Voluntary Disclosures</h2><p>' + TERMS + '</p><button>Back</button><button data-automation-id="pageFooterNextButton">Save and Continue</button></body>';
const VD_PLAIN = '<body><h2>Voluntary Disclosures</h2><p>' + TERMS + '</p><button>Back</button><button>Save and Continue</button></body>';
const DONE = '<body><h2>Application Submitted</h2><p>Thank you for applying to McKesson!</p><a href="/userHome">Candidate Home</a><button>Continue</button></body>';

(async () => {
  for (const [name, html] of [['Workday footer and step bar', VD], ['a plain Save and Continue button', VD_PLAIN]]) {
    const state = { url: POSTING, html: ADVERT };
    const p = harness(state).waitForConfirmation(7, 300, job);
    await tick(20);
    state.url = POSTING + '/apply/applyManually'; state.html = html;
    const r = await p;
    t('"Thank you for applying" above ' + name + ' is not the confirmation', r === 'timeout', r);
  }
  {
    const state = { url: POSTING, html: ADVERT };
    const p = harness(state).waitForConfirmation(7, 2000, job);
    await tick(20);
    state.url = POSTING + '/apply/applyManually'; state.html = DONE;
    const r = await p;
    t('Workday\'s real "Application Submitted" page still is', r === 'confirmed', r);
  }
  t('the runner uses the same button words as the rest of Job Genie', src.includes(AC.STEP_BUTTON_SOURCE.replace(/\\/g, '\\')) || /save \(\?:and\|&\) next\|next\|next step\|review/.test(src), 'differs');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
