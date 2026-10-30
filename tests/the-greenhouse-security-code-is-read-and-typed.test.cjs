// Greenhouse's newer form: "A verification code was sent to ... enter the
// 8-character code" in eight one-letter boxes under "Security code". The
// code is read from Gmail (any case), typed one letter per box, and the
// application's own Submit sends it, in real Chromium.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = globalThis;
const M = require(path.join(DIR, 'mailbox-codes.js'));

t('an 8-character mixed-case code is read', (M.extract('Copy and paste this code into the security code field on your application: Xk7Qp2Ma. It expires soon.', ['greenhouse.io'], 8) || {}).code === 'Xk7Qp2Ma');
t('written after "code is:", any case', (M.extract('Your security code is: abcdefgh. Use it soon.', ['greenhouse.io'], 8) || {}).code === 'abcdefgh');
t('an ordinary word is never taken for a code', !M.extract('Thanks for applying to Nametag. Your application is in progress.', ['greenhouse.io'], 8));
t('a 6-digit code still works', (M.extract('Your verification code is 482913', ['x.com'], 6) || {}).code === '482913');
const mb = fs.readFileSync(path.join(DIR, 'mailbox-codes.js'), 'utf8');
t('the search names the site alone too (greenhouse-mail.io sends it)', /names = \(hosts \|\| \[\]\)\.map\(_root\)/.test(mb) && /-in:sent/.test(mb));
const drv = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');
t('the driver passes the code length and that it already submitted', /length: r\.length \|\| 0/.test(drv) && /afterSubmit: !!submitted/.test(drv));

const page = `<!doctype html><html><body><form>
  <label for="email">Email</label><input id="email" type="email" value="max@x.com">
  <label for="resume">Resume/CV</label><input id="resume" type="file">
  <label for="first">First name</label><input id="first" value="Max">
  <p>A verification code was sent to max@x.com. To submit your application, enter the 8-character code to confirm you're a human.</p>
  <h3>Security code</h3>
  <div class="security-code"><div class="boxes">${Array.from({ length: 8 }, (_, i) => `<input type="text" maxlength="1" id="security-input-${i}" style="width:30px;height:30px">`).join('')}</div></div>
  <button type="submit" id="go">Submit application</button>
</form><script>window.__clicked=0;document.getElementById('go').addEventListener('click',(e)=>{e.preventDefault();window.__clicked++;});</script></body></html>`;

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright-core')); } catch (e) { console.log('SKIP the page: playwright-core not installed'); }
  const browser = chromium ? await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }).catch(() => null) : null;
  if (browser) {
    const p = await browser.newPage();
    await p.setContent(page);
    for (const f of ['application-confirmed.js', 'autofill-core.js', 'application-validator.js', 'written-answers.js', 'apply-engine.js']) await p.addScriptTag({ path: path.join(DIR, f) });
    const first = await p.evaluate(() => window.JGApplyEngine.step({ afterSubmit: true }));
    t('the page is read as asking for a code', first && first.state === 'verify' && first.hasCodeBox === true, JSON.stringify(first));
    t('...of 8 characters', first && first.length === 8, JSON.stringify(first));
    const entered = await p.evaluate(() => window.JGApplyEngine.step({ code: 'Xk7Qp2Ma', afterSubmit: true }));
    await p.waitForTimeout(500);
    const boxes = await p.evaluate(() => [...document.querySelectorAll('[id^=security-input-]')].map((b) => b.value).join(''));
    t('the code is typed one letter per box', entered.state === 'verify-entered' && boxes === 'Xk7Qp2Ma', boxes);
    t('and the application\'s Submit sends it', (await p.evaluate(() => window.__clicked)) === 1);
    await p.setContent(page);
    for (const f of ['application-confirmed.js', 'autofill-core.js', 'application-validator.js', 'written-answers.js', 'apply-engine.js']) await p.addScriptTag({ path: path.join(DIR, f) });
    await p.evaluate(() => window.JGApplyEngine.step({ code: 'Xk7Qp2Ma', afterSubmit: false }));
    await p.waitForTimeout(500);
    t('Submit is never pressed by a code step this run did not reach by submitting', (await p.evaluate(() => window.__clicked)) === 0);
    await browser.close();
  } else console.log('SKIP the page: no Chromium');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
