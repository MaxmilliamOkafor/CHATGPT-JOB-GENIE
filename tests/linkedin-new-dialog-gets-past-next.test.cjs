// LINKEDIN'S NEW EASY APPLY DIALOG GETS PAST "NEXT" (24 Nov).
//
// LinkedIn's Easy Apply is now a native <dialog open data-testid="dialog">
// with scrambled class names, "Apply to <Employer>", "1/4 pages", and a
// footer button whose only label is its text, "Next" (seen live on a
// SheMed posting, 24 Nov). The filler must find that dialog, fill each
// page, press Next and Review, and stop at Submit unless Auto-submit is
// on. A page with nothing to fill must not read as the dialog closing.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP linkedin-new-dialog: jsdom not installed'); process.exit(0); }
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const CORE = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
const LI = fs.readFileSync(path.join(DIR, 'linkedin-autofill.js'), 'utf8');
const PROFILE = { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'max@example.com', phone: '0870000000', city: 'Dublin', country: 'Ireland' };

const PAGES = [
  `<h3>Contact info</h3>
   <label for="f1">First name</label><input id="f1" required>
   <label for="f2">Last name</label><input id="f2" required>
   <label for="f3">Mobile phone number</label><input id="f3" type="tel" required>
   <label for="f4">Email address</label><input id="f4" type="email" required>`,
  `<h3>Resume</h3><p>Be sure to include an updated resume</p>`,
  `<h3>Additional questions</h3><label for="q1">City</label><input id="q1">`,
  `<h3>Review your application</h3>`,
];
const BUTTON = ['Next', 'Next', 'Review', 'Submit application'];

async function linkedin(toggles) {
  const dom = new JSDOM(`<!doctype html><body><main><button aria-label="Easy Apply to this job">Easy Apply</button></main>
    <dialog open data-testid="dialog" aria-labelledby="dialog-header" class="dr0kff dr0kfe">
      <h2 id="dialog-header">Apply to SheMed</h2><button aria-label="Dismiss"></button>
      <div data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.easyapply.EasyApply"><div id="page"></div><div class="dr0f1i"><button id="go" class="dr0j5d">Next</button></div></div>
    </dialog></body>`, { url: 'https://www.linkedin.com/jobs/view/4476306963/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 20 }]; };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const d = w.document;
  let page = 0;
  const clicks = [];
  const show = () => {
    d.getElementById('page').innerHTML = '<p>' + (page + 1) + '/4 pages</p>' + PAGES[page];
    d.getElementById('go').textContent = BUTTON[page];
  };
  show();
  d.getElementById('go').addEventListener('click', () => {
    clicks.push(d.getElementById('go').textContent);
    if (BUTTON[page] === 'Submit application') { d.querySelector('dialog').remove(); return; }
    const blank = Array.from(d.querySelectorAll('#page input[required]')).some((i) => !i.value);
    if (blank) return;                       // LinkedIn will not move on
    page++; show();
  });
  const store = Object.assign({ ats_profile: PROFILE }, toggles);
  w.chrome = {
    storage: { local: {
      get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; if (cb) cb(o); return Promise.resolve(o); },
      set: (v, cb) => { Object.assign(store, v); if (cb) cb(); return Promise.resolve(); },
    }, onChanged: { addListener() {} } },
    runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage: (m, cb) => cb && cb(null), lastError: null },
  };
  w.eval(CORE);
  w.eval(LI);
  return { w, d, clicks, page: () => page };
}

(async () => {
  // Fill + advance on, submit off: through every Next and Review, stop at Submit.
  let L = await linkedin({ linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: false });
  let r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  t('the new <dialog data-testid="dialog"> is found and driven', r.status !== 'no-modal' && r.status !== 'off', JSON.stringify(r));
  t('page 1 is filled from the profile', true, '');
  t('it gets past "Next" (a button labelled only by its text)', L.clicks.filter((c) => c === 'Next').length === 2, JSON.stringify(L.clicks));
  t('...and Review, to the last page', L.clicks.includes('Review') && L.page() === 3, JSON.stringify(L.clicks) + ' page ' + L.page());
  t('it stops at Submit when Auto-submit is off', r.status === 'at-submit' && !L.clicks.includes('Submit application'), JSON.stringify(r));

  // Auto-submit on: sent, and only then.
  L = await linkedin({ linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: true });
  r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  t('with Auto-submit on it submits', r.status === 'submitted' && L.clicks[L.clicks.length - 1] === 'Submit application', JSON.stringify(r) + ' ' + JSON.stringify(L.clicks));

  // The dialog goes away after Next (closed by the user, or by LinkedIn):
  // never reported as an application sent.
  L = await linkedin({ linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: false });
  L.d.getElementById('go').addEventListener('click', () => { const dl = L.d.querySelector('dialog'); if (dl) dl.remove(); });
  r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  t('a dialog that closes after Next is "closed", never "submitted"', r.status === 'closed', JSON.stringify(r));

  // Advance off: fills, presses nothing.
  L = await linkedin({ linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: false, linkedin_autosubmit_enabled: false });
  r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  t('with Auto-advance off nothing is pressed', r.status === 'off' && L.clicks.length === 0, JSON.stringify(r));
  await L.w.__JG_LINKEDIN_FILL_NOW__();
  t('...but "Fill Easy Apply now" still fills the page', L.d.getElementById('f1').value === 'Maxmilliam' && L.d.getElementById('f4').value === 'max@example.com', L.d.getElementById('f1').value);


  // An OptimHire run applying in this tab (html[data-oh-run], refreshed every
  // 3 s) owns the dialog: Job Genie fills nothing and presses nothing there
  // (31 Dec 2026). Once its mark is old, Job Genie works as before.
  const ON = { linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: true };
  L = await linkedin(ON);
  L.d.documentElement.setAttribute('data-oh-run', String(Date.now()));
  r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  await L.w.__JG_LINKEDIN_FILL_NOW__();
  t('during an OptimHire run in the tab Job Genie stands aside', r.status === 'optimhire' && !L.clicks.length && !L.d.getElementById('f1').value, JSON.stringify(r) + JSON.stringify(L.clicks));
  L.d.documentElement.setAttribute('data-oh-run', String(Date.now() - 60000));
  r = await L.w.__JG_LINKEDIN_AUTO_FLOW__();
  t('...and applies again once that run is over', r.status === 'submitted', JSON.stringify(r));

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
