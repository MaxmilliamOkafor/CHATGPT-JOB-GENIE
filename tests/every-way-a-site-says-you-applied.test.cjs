// The follow-up (and Apollo with it) waits for the site to say the
// application went in, in any of the ways sites say it.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const C = require(path.join(DIR, 'application-confirmed.js'));

const said = [
  // "Thank you" variants
  'Thank you for applying', 'Thank you for applying to Stripe', 'Thank you for applying for Risk Analyst',
  'Thank you for applying for the Senior Risk Analyst position', 'Thank you for your application',
  'Thank you for your application to Alarm.com', 'Thank you for your interest in Stripe',
  'Thank you for your interest in the GRC Analyst role', 'Thank you for applying with us', 'Thank you for considering Stripe',
  'Thank you for submitting your application', 'Thank you for your submission', 'Thanks for applying',
  'Thanks for applying to Stripe!', 'Thanks for your application', 'Thanks for your interest in Stripe',
  'Thanks for applying, Maxmilliam!', 'Thank you! Your application has been received',
  // "Received" and confirmation variants
  'Application received', 'Application Received – Risk Analyst', 'Your application has been received',
  "We've received your application", 'We’ve received your application', 'We have received your application',
  'We received your application for Risk Analyst', 'Application confirmation', 'Confirmation of your application',
  'Application submitted', 'Your application was submitted successfully', 'Application successfully submitted',
  'Job application confirmation', 'Application acknowledgement', 'Acknowledgement of your application',
  'Receipt of your application', 'Your application is in!', 'Got it! Your application to Stripe',
  'Success! Your application has been sent', 'Your application to Stripe has been submitted',
  'You have successfully applied', 'Submission received',
  // European sites
  'Vielen Dank für Ihre Bewerbung', 'Ihre Bewerbung ist eingegangen', 'Wir haben Ihre Bewerbung erhalten',
  'Merci pour votre candidature', 'Nous avons bien reçu votre candidature', 'Bedankt voor je sollicitatie',
  'Je sollicitatie is ontvangen', 'Gracias por tu solicitud', 'Hemos recibido tu candidatura',
  'Grazie per la tua candidatura', 'Abbiamo ricevuto la tua candidatura', 'Recebemos sua candidatura',
];
for (const s of said) t('read as applied: ' + s, C.test(s));
const notYet = ['Apply for this job', 'Submit application', 'Your application will be reviewed by our team',
  'Before you submit your application, check the details', 'How to apply', 'Application deadline: 30 November',
  'Review your application', 'Upload your CV', 'Start your application', 'Thank you for reading'];
for (const s of notYet) t('not read as applied: ' + s, !C.test(s));
t('a thank-you address counts', C.testUrl('https://job-boards.greenhouse.io/acme/jobs/1/confirmation') && C.testUrl('https://acme.com/careers/thank-you'));
t('a job address does not', !C.testUrl('https://job-boards.greenhouse.io/acme/jobs/8822832002'));
// Two addresses a real send ends on that say nothing on the page itself.
t('Workday\'s completed-application address counts', C.testUrl('https://acme.wd1.myworkdayjobs.com/en-US/External/jobTasks/completed/application'));
t('...a Workday job or an unfinished task does not', !C.testUrl('https://acme.wd1.myworkdayjobs.com/en-US/External/job/London/Engineer_R123')
  && !C.testUrl('https://acme.wd1.myworkdayjobs.com/en-US/External/jobTasks/inProgress'));
t('Lever sending you on with LeverAppId counts', C.testUrl('https://www.acme.com/careers/applied-ok?LeverAppId=5f1c2d3e-aaaa-bbbb'));
t('...a Lever job does not', !C.testUrl('https://jobs.lever.co/acme/5f1c2d3e-aaaa-bbbb-cccc-1234567890ab'));
const eng = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
t('Apply for me and the follow-up read the whole address', /AC\.testUrl\(location\.href\)/.test(eng) && /AC\.testUrl\(String\(u\)\)/.test(fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8')));

// The follow-up runner reads the job tab with this list.
const run = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
t('the follow-up waits with the full list', /const AC = window\.ApplicationConfirmed;/.test(run) && /args: \[CONFIRM_TEXT, CONFIRM_STRONG\]/.test(run) && /const RE = new RegExp\(source, 'i'\), STRONG = new RegExp\(strongSource, 'i'\);/.test(run));
t('the list loads before the runner', /<script src="application-confirmed\.js"><\/script>\s*<script src="followup-runner\.js"><\/script>/.test(fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8')));
t('text that was on the job advert already does not count', /headsAtStart = new Set\(heads\)/.test(run) && /heads\.some\(\(x\) => !headsAtStart\.has\(x\)\) \|\| \(body && !bodyAtStart\)/.test(run));
const drv = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');
t('Apply for me finishes on the same list', /ENGINE_FILES = \['application-confirmed\.js'/.test(drv) && /globalThis\.ApplicationConfirmed\.TEXT/.test(fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8')));
const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
t('and the page script knows a thank-you page', man.content_scripts.some((c) => c.js.indexOf('application-confirmed.js') !== -1 && c.js.indexOf('application-confirmed.js') < c.js.indexOf('content.js')));
t('the note waits for the confirmation by default', /waitForSubmit: o\.waitForSubmit !== false/.test(fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8')));

// The function the runner runs in the tab, on a real-shaped page.
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (JSDOM) {
  const at = run.indexOf('func: (source, strongSource) => {');
  const fnSrc = run.slice(at + 'func: '.length, run.indexOf('    }).then((res)', at));
  const fn = (html) => { const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { runScripts: 'outside-only' });
    dom.window.__src = C.SOURCE; dom.window.__strong = C.STRONG_SOURCE; return dom.window.eval('(' + fnSrc.replace(/,\s*$/, '') + ')(window.__src, window.__strong)'); };
  const done = fn('<h1>Thanks for applying, Max!</h1><p>We will be in touch.</p>');
  t('a confirmation heading is read', done.heads.length === 1 && done.headStrong === true, JSON.stringify(done));
  const advert = fn('<h1>Risk Analyst</h1><p>... Thank you for your interest in Acme.</p><button>Submit application</button>');
  t('the advert\'s own "thank you for your interest" is only body text, and weak', advert.heads.length === 0 && advert.bodyStrong === false, JSON.stringify(advert));
  t('and the advert is known by its Submit button', advert.advert === true && done.advert === false);
}

(async () => {
  if (!JSDOM) { finish(); return; }
  // The watcher the runner puts in the tab.
  const at = run.indexOf('func: (source, strongSource, firstPage, stepSource) => {');
  const wSrc = run.slice(at + 'func: '.length, run.indexOf('    }).catch(() => null);', at));
  const page = (html, first) => {
    const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { runScripts: 'outside-only' });
    const sent = [];
    dom.window.chrome = { runtime: { sendMessage: (m) => sent.push(m) } };
    Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
    dom.window.__a = C.SOURCE; dom.window.__b = C.STRONG_SOURCE; dom.window.__f = first; dom.window.__s = C.STEP_BUTTON_SOURCE;
    dom.window.eval('(' + wSrc.replace(/,\s*$/, '') + ')(window.__a, window.__b, window.__f, window.__s)');
    return { dom, sent };
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const a1 = page('<h1>Risk Analyst</h1><p>Thank you for your interest in Acme.</p><form><button>Submit application</button></form>', true);
  await wait(50);
  t('the advert you apply from sends nothing by itself', a1.sent.length === 0);
  a1.dom.window.document.body.innerHTML = '<h1>Thanks for applying, Max!</h1>';
  await wait(400);
  t('the watcher reports a thank-you the moment it is drawn', a1.sent.length === 1 && a1.sent[0].action === 'JG_APPLICATION_CONFIRMED');
  const a2 = page('<h1>Thank you for your interest in joining Acme</h1><p>Once we have received your application we will review it.</p><a>Apply now</a>', false);
  await wait(400);
  t('the next job\'s advert, loaded after Submit, is not a confirmation', a2.sent.length === 0);
  const a3 = page('<p>We have received your application and will be in touch.</p>', false);
  await wait(50);
  t('a thank-you page loaded after Submit is', a3.sent.length === 1);
  // McKesson Workday (13 Dec 2026): Voluntary Disclosures, before Submit.
  const a4 = page('<h2>Voluntary Disclosures</h2><p>Terms and Conditions</p>', true);
  await wait(50);
  a4.dom.window.document.body.innerHTML = '<h2>Voluntary Disclosures</h2><p>Thank you for applying to McKesson!</p><button data-automation-id="pageFooterNextButton">Save and Continue</button>';
  await wait(400);
  t('a thank-you above Save and Continue, before Submit, sends nothing', a4.sent.length === 0, JSON.stringify(a4.sent));
  a4.dom.window.document.body.innerHTML = '<h2>Application Submitted</h2><p>Thank you for applying to McKesson!</p>';
  await wait(400);
  t('...and the real confirmation after it still does', a4.sent.length === 1, JSON.stringify(a4.sent));
  finish();
})();
function finish() {

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
}
