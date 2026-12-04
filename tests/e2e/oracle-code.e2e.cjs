// Oracle Cloud (hcmUI CandidateExperience): "Confirm Your Identity" with one
// box per digit, labelled "Enter verification code digit 1 of six".
//   NODE_PATH=<dir with playwright-core> node tests/e2e/oracle-code.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs');
const R = require('path').resolve(__dirname, '..', '..');
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true, args: ['--no-sandbox'] });
  const p = await br.newPage();
  const boxes = [1,2,3,4,5,6].map((i) => `<input type="text" inputmode="numeric" aria-label="Enter verification code digit ${i} of six." class="b">`).join('');
  await p.setContent(`<html><head><title>Oracle</title></head><body><h1>Confirm Your Identity</h1><p>The verification code was sent to this email address: m@x.com. When you get the code, type the code into the field to confirm your identity and complete your job application.</p>
  <div class="code">${boxes}</div><label><input type="checkbox"> Keep me signed in</label><button id="v">VERIFY</button><script>window.pressed=0;document.getElementById('v').onclick=()=>window.pressed++;</script></body></html>`);
  for (const f of ['autofill-core.js', 'application-confirmed.js', 'application-validator.js', 'field-guide.js', 'apply-engine.js']) await p.addScriptTag({ content: fs.readFileSync(R + '/' + f, 'utf8') });
  const r = await p.evaluate(async () => {
    const c = window.JGApplyEngine.classify();
    const probe = window.JGApplyEngine.probe();
    const s = await window.JGApplyEngine.step({ code: '483920', account: {} });
    await new Promise((x) => setTimeout(x, 500));
    return { kind: c.kind, probeKind: probe.kind, state: s.state, typed: Array.from(document.querySelectorAll('.b')).map((b) => b.value).join(''), pressed: window.pressed };
  });
  const ok = r.kind === 'verify' && r.typed === '483920' && r.pressed === 1;
  console.log((ok ? 'PASS' : 'FAIL') + '  Oracle six-box code: recognised, typed, Verify pressed  ' + JSON.stringify(r));
  process.exitCode = ok ? 0 : 1;
  await br.close();
})();
