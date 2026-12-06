// APPLY FOR ME APPLIES, AND SUBMITS ONLY A COMPLETE APPLICATION.
//
// One click: the posting is checked (a closed one costs nothing), the
// form is opened, a job-site account is created or signed into, the
// documents are attached, every page is filled from the profile and the
// saved answers, and the final Submit is pressed only when the page is
// completely clean. Anything less is left filled, with a list of what is
// left. The site's own confirmation is what counts as submitted, and a
// posting is never submitted twice. No AI and no paid service in any of it.
//
// Checked end to end in real Chromium against a stand-in job site; these
// are the rules that make it safe.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

(async () => {
  // ---- the final Submit is recognised, and nothing else is mistaken for it
  global.window = global;
  require(path.join(DIR, 'apply-engine.js'));
  const E = global.JGApplyEngine;
  for (const l of ['Submit application', 'Submit', 'Send application', 'Complete application', 'Review and submit', 'Absenden']) {
    t('"' + l + '" is the final Submit', E.isSubmitLabel(l), l);
  }
  for (const l of ['Apply now', 'Apply', 'Easy Apply', 'Next', 'Continue', 'Save and continue', 'Sign in', 'Create account', 'Upload resume', 'Submit a question', 'Subscribe']) {
    t('"' + l + '" is not', !E.isSubmitLabel(l), l);
  }

  // ---- Submit is pressed in ONE place, and only on a completely clean page
  const engine = read('apply-engine.js');
  const presses = engine.match(/realClick\(submit\)/g) || [];
  t('Submit is pressed in exactly one place', presses.length === 1, presses.length + ' presses');
  const guard = engine.slice(engine.indexOf('const clean = '), engine.indexOf('realClick(submit)'));
  t('...only when nothing required is empty and the form shows no error', /const clean = !needs/.test(guard), guard.slice(0, 120));
  t('...only when every required written question is answered', /!k\.written\.some\(\(w\) => w\.required\)/.test(guard), 'written questions ignored');
  t('...never with a captcha on the page', /!k\.captcha/.test(guard), 'captcha ignored');
  t('...only on the final page', /k\.finalPage/.test(guard), 'could submit a middle page');
  t('...only with the CV attached', /cvOk/.test(guard) && /if \(clean && cvOk && o\.submit === true\)/.test(guard), 'CV not required');
  t('...and only when asked to', /o\.submit === true/.test(guard), 'submits unasked');
  t('Next is never a submit control', /!isSubmitLabel\(t\)/.test(engine), 'Next could be Submit');
  const driver = read('apply-driver.js');
  t('the driver has no click of its own', !/\.click\(|realClick/.test(driver), 'the driver clicks');
  t('a posting already submitted is never submitted again', /submit: wantSubmit && !submitted && !before/.test(driver), 'no guard');
  t('Submit is pressed at most once per run', /r\.state === 'submitting'\) \{ submitted = true/.test(driver), 'could press twice');
  t('only the site\'s confirmation counts as submitted', /p\.kind === 'done'[\s\S]{0,80}if \(submitted\)/.test(driver) && /state: 'submitted'/.test(driver), 'no confirmation check');
  t('it submits unless submitting was switched off in storage', /store\[K_AUTO\] !== false/.test(driver), 'no default');

  // ---- job-site logins only, never social or personal accounts
  t('a social sign-in button is never pressed', /SOCIAL_RE\.test\(controlText\(b\)/.test(engine), 'social buttons pressable');
  t('personal accounts are never signed into', /PERSONAL_HOSTS = \/.*linkedin\|indeed\|glassdoor.*google/.test(engine), 'no personal host guard');
  t('marketing boxes are never ticked', /!\/marketing\|newsletter\|subscribe/.test(engine) || /\|\| \/marketing\|newsletter\|subscribe[^\n]*\) continue;/.test(engine), 'marketing consent ticked');
  t('a sign-in page is told from a create page by its fields', /isCreate = pws0\.length > 1 \|\| pws0\.some\(confirmish\)/.test(engine), 'decided by page text');

  // ---- saved answers: matched by wording, never across employers blindly
  const saved = { 'What is your notice period?': '1 month', 'Why do you want to work at Acme?': 'Acme answer' };
  t('a reworded question finds its saved answer', E.savedAnswerFor('What is your current notice period?', saved) === '1 month',
    String(E.savedAnswerFor('What is your current notice period?', saved)));
  t('a question about another employer does not borrow Acme\'s answer', E.savedAnswerFor('Why do you want to work at Beta?', saved) === null,
    String(E.savedAnswerFor('Why do you want to work at Beta?', saved)));
  t('identity and payment details are never learned', /NEVER_SAVE = \/password\|ssn\|social security\|passport.*bank\|iban.*credit card/.test(engine), 'sensitive answers saved');

  // ---- is the posting still open?
  const P = require(path.join(DIR, 'posting-check.js'));
  t('Greenhouse, Lever and Ashby posting URLs are recognised',
    P.parse('https://job-boards.greenhouse.io/spacex/jobs/8820957002#/').id === '8820957002'
      && P.parse('https://jobs.lever.co/acme/0f6c1c2e-1234-4b8f-9a55-1a2b3c4d5e6f/apply').board === 'lever'
      && P.parse('https://jobs.ashbyhq.com/ramp/9f8e7d6c-1234-4567-89ab-cdef01234567/application').board === 'ashby'
      && P.parse('https://acme.wd3.myworkdayjobs.com/x/job/1').board === 'workday'
      && P.locate('https://acme.wd3.myworkdayjobs.com/x/job/1', ['https://job-boards.greenhouse.io/acme/jobs/5']).board === 'greenhouse', 'parse');
  const res = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  t('a 404 from Greenhouse is closed', (await P.check('https://job-boards.greenhouse.io/acme/jobs/1', async () => res(404, {}))).live === false, 'not closed');
  t('a server error is unknown, never closed', (await P.check('https://job-boards.greenhouse.io/acme/jobs/1', async () => res(503, {}))).live === null, 'called closed');
  t('a network failure is unknown', (await P.check('https://jobs.lever.co/acme/0f6c1c2e-1234-4b8f-9a55-1a2b3c4d5e6f', async () => { throw new Error('offline'); })).live === null, 'called closed');
  const gh = await P.check('https://job-boards.greenhouse.io/acme/jobs/1', async () => res(200, { questions: [
    { label: 'Are you legally authorised to work in Ireland?*', required: true, fields: [{ name: 'question_42', type: 'multi_value_single_select', values: [{ label: 'Yes' }, { label: 'No' }] }] },
  ] }));
  t('Greenhouse\'s question list comes back with the real dropdown choices',
    gh.live === true && gh.schema.question_42.options.join('/') === 'Yes/No' && gh.schema.question_42.required
      && gh.schema.question_42.label === 'Are you legally authorised to work in Ireland?', JSON.stringify(gh.schema));
  const ab = await P.check('https://jobs.ashbyhq.com/ramp/9f8e7d6c-1234-4567-89ab-cdef01234567', async () => res(200, { jobs: [{ id: 'other' }] }));
  t('an Ashby posting missing from a board that lists others is closed', ab.live === false, JSON.stringify(ab));
  const ab2 = await P.check('https://jobs.ashbyhq.com/ramp/9f8e7d6c-1234-4567-89ab-cdef01234567', async () => res(200, { jobs: [] }));
  t('an empty Ashby board proves nothing', ab2.live === null, JSON.stringify(ab2));

  // ---- verification codes: read-only, recent, and only links back to the same site
  const MC = require(path.join(DIR, 'mailbox-codes.js'));
  t('the Gmail permission is read-only', MC.SCOPE === 'https://www.googleapis.com/auth/gmail.readonly', MC.SCOPE);
  t('a code is read out of the email', (MC.extract('Your verification code is 482913. It expires in 10 minutes.', ['acme.icims.com']) || {}).code === '482913', 'no code');
  t('"expires" is not a code', !(MC.extract('This link expires soon. Thanks', ['acme.icims.com'])), 'word taken as code');
  t('a verification link on the same site is used',
    (MC.extract('<a href="https://careers-acme.icims.com/verify?token=abc">Verify</a>', ['careers-acme.icims.com']) || {}).link === 'https://careers-acme.icims.com/verify?token=abc', 'link');
  t('a link to any other site is never followed', MC.extract('Click https://evil.example/verify?x=1', ['careers-acme.icims.com']) === null, 'foreign link used');
  const mail = read('mailbox-codes.js');
  t('only the last 15 minutes are ever read', /MAX_AGE_MIN = 15/.test(mail) && /newer_than:1h/.test(mail), 'unbounded search');
  t('the token lives in session storage', /chrome\.storage\.session/.test(mail), 'token persisted');

  // ---- Bulk Apply and the popup use it
  const Q = require(path.join(DIR, 'bulk-queue.js'));
  t('a confirmed submission is Submitted', Q.classify({ ok: true, apply: { state: 'submitted', reason: 'Submitted.' } }).status === 'submitted', 'status');
  t('a job the site says you already applied to is Skipped', Q.classify({ ok: true, apply: { state: 'already', reason: 'x' } }).status === 'skipped', 'status');
  t('a submitted posting counts as applied', Object.keys(Q.appliedIndex([], [{ status: 'submitted', key: 'k', finishedAt: 5 }])).includes('k'), 'not counted');
  t('a finished apply run is Ready to submit', Q.classify({ ok: true, apply: { state: 'ready', reason: 'Filled and checked.' } }).status === 'ready', 'status');
  t('a closed posting is Skipped', Q.classify({ ok: true, apply: { state: 'closed', reason: 'closed' } }).status === 'skipped', 'status');
  t('anything left for you is Needs you, with its reason',
    Q.classify({ ok: true, apply: { state: 'needs-you', reason: '1 written question for you' } }).reason === '1 written question for you', 'reason');
  const runner = read('bulk-runner.js');
  t('the runner checks the posting before tailoring', runner.indexOf('postingCheck') > 0 && runner.indexOf('postingCheck') < runner.indexOf('app.tailorDocuments'), 'order');
  t('the runner reuses documents already tailored for the same job', /params\.get\('reuse'\) === '1'/.test(runner) && /if \(!reused\)/.test(runner), 'no reuse');
  const ctl = read('bulk-controller.js');
  t('your own tab closes only once the site confirms the application', /ownTabOf/.test(ctl)
    && /\(j\.status === 'failed' \|\| j\.status === 'submitted' \|\| j\.status === 'skipped'\) && !j\.ownTab/.test(ctl)
    && /if \(j && j\.status === 'submitted' && j\.ownTab\) \{/.test(ctl) && /if \(n\.run\.jobTabId !== own\) await _closeTab\(own\);/.test(ctl), 'own tab closed on a failure');
  const html = read('popup.html');
  for (const f of ['mailbox-codes.js', 'apply-driver.js', 'bulk-queue.js', 'apply-for-me-ui.js']) t('popup.html loads ' + f, html.includes('src="' + f + '"'), f);
  t('the engine files the driver injects exist', ['autofill-core.js', 'application-validator.js', 'apply-engine.js'].every((f) => fs.existsSync(path.join(DIR, f))), 'missing file');
  const bg = read('background.js');
  t('the worker answers the posting check', /JG_POSTING_CHECK/.test(bg) && /importScripts\('posting-check\.js'\)/.test(bg), 'not wired');

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
