// THE "I'M NOT A ROBOT" BOX IS TICKED ONCE, JUST BEFORE SUBMIT, in the real
// extension in Chromium. A stand-in reCAPTCHA box (served at Google's
// anchor address) only takes a real mouse click, as the real one does: a
// click made by a script is ignored. With the setting on, Apply for me
// ticks it through Chrome's debugger, the widget writes its token, and the
// clean form is submitted. With the setting off, nothing is clicked. A
// picture puzzle is always left to you.
//
//   NODE_PATH=<dir with playwright-core> node tests/e2e/captcha-box-is-ticked.e2e.cjs
const { chromium } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXT = path.resolve(__dirname, '..', '..');

const HOST = 'careers.acme-test.com';
const TOKEN = 'tok-' + 'x'.repeat(60);
const PROFILE = { first_name: 'Jane', last_name: 'Doe', email: 'jane.doe@example.com', phone: '+44 20 7946 0000', city: 'London', country: 'United Kingdom' };

const form = (puzzle) => '<!doctype html><html><head><meta charset="utf-8"><title>Apply: Data Analyst at Acme</title></head><body>'
  + '<h1>Data Analyst</h1><form id="f" action="/thanks" method="get">'
  + '<label for="fn">First name *</label><input id="fn" name="first_name" required><br>'
  + '<label for="ln">Last name *</label><input id="ln" name="last_name" required><br>'
  + '<label for="em">Email *</label><input id="em" name="email" type="email" required><br>'
  + '<div class="g-recaptcha" data-size="normal" style="margin:40px 0">'
  + '<iframe title="reCAPTCHA" src="https://www.google.com/recaptcha/api2/anchor?k=test" width="304" height="78" style="border:0"></iframe>'
  + '<textarea name="g-recaptcha-response" style="display:none"></textarea></div>'
  + (puzzle ? '<div style="position:absolute;top:10px;left:10px"><iframe title="recaptcha challenge" src="https://www.google.com/recaptcha/api2/bframe?k=test" width="400" height="580" style="border:0"></iframe></div>' : '')
  + '<button type="submit">Submit application</button></form>'
  + '<script>window.addEventListener("message", (e) => { if (e.data && e.data.token) document.querySelector("[name=g-recaptcha-response]").value = e.data.token; });'
  + 'document.getElementById("f").addEventListener("submit", (e) => { if (!document.querySelector("[name=g-recaptcha-response]").value) { e.preventDefault(); window.__refused = (window.__refused || 0) + 1; } });</script>'
  + '</body></html>';
const THANKS = '<!doctype html><html><head><meta charset="utf-8"><title>Thank you</title></head><body><h1>Thank you for applying</h1><p>We have received your application.</p></body></html>';
const ANCHOR = '<!doctype html><html><body style="margin:0;font:14px sans-serif">'
  + '<div id="box" style="position:absolute;left:12px;top:25px;width:28px;height:28px;border:2px solid #c1c1c1;border-radius:2px;cursor:pointer"></div>'
  + '<span style="position:absolute;left:52px;top:30px">I\'m not a robot</span>'
  + '<script>let clicks = 0, untrusted = 0;'
  + 'document.getElementById("box").addEventListener("click", (e) => { if (!e.isTrusted) { untrusted++; return; } clicks++;'
  + ' if (clicks === 1) { document.getElementById("box").textContent = "\\u2713"; parent.postMessage({ token: ' + JSON.stringify(TOKEN) + ' }, "*"); }'
  + ' else { document.getElementById("box").textContent = ""; parent.postMessage({ token: "" }, "*"); } });'
  + 'window.addEventListener("message", (e) => { if (e.data === "count") parent.postMessage({ clicks, untrusted }, "*"); });</script></body></html>';
const BFRAME = '<!doctype html><html><body style="margin:0;background:#fff"><p>Select all images with traffic lights</p></body></html>';

const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail && !ok ? '\n        ' + detail : '')); };

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-cap-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://' + HOST + '/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/thanks') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: THANKS });
    if (/\.(ico|png|svg)$/.test(u.pathname)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: form(u.pathname.includes('puzzle')) });
  });
  await ctx.route('https://www.google.com/recaptcha/api2/anchor**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: ANCHOR }));
  await ctx.route('https://www.google.com/recaptcha/api2/bframe**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: BFRAME }));
  await ctx.route(/^https:\/\/(?!careers\.acme-test\.com|www\.google\.com\/recaptcha).*/, (route) => route.fulfill({ status: 204, body: '' }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];

  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async (p) => { await chrome.storage.local.set({ ats_profile: p, jg_auto_submit: true, jg_captcha_tick: false }); }, PROFILE);

  const run = (url) => ext.evaluate(async (u) => {
    const [tab] = await chrome.tabs.query({ url: u.split('?')[0] + '*' });
    const r = await window.ApplyDriver.run(tab.id, { submit: true, checkPosting: false, jobUrl: u, company: 'Acme' });
    return { state: r.state, reason: r.reason, steps: (r.steps || []).map((s) => s.did || s.state) };
  }, url);
  const counts = (page) => page.evaluate(() => new Promise((res) => {
    const f = document.querySelector('iframe[src*="anchor"]');
    const on = (e) => { if (e.data && typeof e.data.clicks === 'number') { window.removeEventListener('message', on); res(e.data); } };
    window.addEventListener('message', on);
    f.contentWindow.postMessage('count', '*');
    setTimeout(() => res(null), 3000);
  }));

  // 1. Setting off: filled, nothing clicked, nothing sent.
  const off = await ctx.newPage();
  await off.goto('https://' + HOST + '/jobs/1/apply');
  let r = await run('https://' + HOST + '/jobs/1/apply');
  console.log('off:', r.state, '|', r.reason);
  check('setting off: the form is filled but not sent', r.state !== 'submitted' && /captcha/i.test(r.reason || ''), JSON.stringify(r));
  const offCount = await counts(off);
  check('...and the box is never clicked', offCount && offCount.clicks === 0, JSON.stringify(offCount));

  // The switch in Settings turns on, in the real popup (13 Nov: it would
  // not, because Chrome refuses "debugger" as an optional permission).
  await ext.waitForSelector('#jgCaptchaTick', { state: 'attached', timeout: 15000 });
  // The Settings panel is not the one on screen here: the switch is clicked as you would click it there.
  await ext.evaluate(() => document.getElementById('jgCaptchaTick').click());
  await ext.waitForTimeout(400);
  const sw2 = await ext.evaluate(async () => ({ box: document.getElementById('jgCaptchaTick').checked, saved: (await chrome.storage.local.get(['jg_captcha_tick'])).jg_captcha_tick, debuggerApi: !!chrome.debugger }));
  check('the Settings switch turns on and stays on', sw2.box === true && sw2.saved === true, JSON.stringify(sw2));
  check('...with Chrome\'s debugger available to the extension', sw2.debuggerApi === true, JSON.stringify(sw2));

  // 2. A picture puzzle on screen: left to you, never clicked.
  const pz = await ctx.newPage();
  await pz.goto('https://' + HOST + '/jobs/2/puzzle');
  r = await run('https://' + HOST + '/jobs/2/puzzle');
  console.log('puzzle:', r.state, '|', r.reason);
  check('a picture puzzle is left to you', r.state === 'needs-you' && /puzzle/i.test(r.reason || ''), JSON.stringify(r));
  const pzCount = await counts(pz);
  check('...and nothing is clicked', pzCount && pzCount.clicks === 0, JSON.stringify(pzCount));

  // 3. Setting on: ticked once, with a real click, then submitted.
  const on = await ctx.newPage();
  await on.goto('https://' + HOST + '/jobs/3/apply');
  r = await run('https://' + HOST + '/jobs/3/apply');
  console.log('on:', r.state, '|', r.reason, '\n  steps:', r.steps.join(' > '));
  check('setting on: the box is ticked', r.steps.includes('captcha-tick'), JSON.stringify(r.steps));
  check('...then the application is submitted and confirmed', r.state === 'submitted' && /thanks$/.test(on.url().split('?')[0]), r.state + ' ' + on.url());
  check('...with the token the box gave', new URL(on.url()).searchParams.get('g-recaptcha-response') === TOKEN, on.url());
  check('...ticked exactly once (a second tick undoes the first)', r.steps.filter((s) => s === 'captcha-tick').length === 1, JSON.stringify(r.steps));
  check('...and the names were filled', new URL(on.url()).searchParams.get('first_name') === 'Jane' && new URL(on.url()).searchParams.get('email') === PROFILE.email, on.url());

  await ctx.close();
  const failed = results.filter((x) => !x).length;
  console.log(failed ? '\n' + failed + ' failed' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
