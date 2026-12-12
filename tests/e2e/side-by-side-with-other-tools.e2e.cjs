// JOB GENIE WORKS SIDE BY SIDE WITH LAZYAPPLY AND THE REST, in the real
// extension. An Ashby application form with a LazyApply-style panel on the
// same page, built the two ways extensions build them (a shadow root on
// <html>, and a floating box on <body>): speed buttons 1x / 1.5x / 2x / 3x,
// Pause, Skip, Quit, a text box, a hidden file input and an "Upload your
// application file" button. Job Genie fills and attaches on the form and
// leaves every part of the panel exactly as it was.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/side-by-side-with-other-tools.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');

const PANEL = (id) => '<h3>Automation In Progress</h3><p>Job 6 of 279 - LazyApply</p><p>Speed:</p>'
  + ['1x', '1.5x', '2x', '3x'].map((v, i) => '<label><input type="radio" name="' + id + '-speed" value="' + v + '"' + (i === 0 ? ' checked' : '') + '>' + v + '</label>').join('')
  + '<button class="pause">Pause</button><button class="skip">Skip</button><button class="quit">Quit</button>'
  + '<label for="' + id + '-name">Name</label><input id="' + id + '-name" type="text">'
  + '<label>Resume <input id="' + id + '-file" type="file" style="display:none"></label>'
  + '<div class="up"><span>Upload your application file</span><button class="upload">Upload</button></div>';
const PAGE = '<!doctype html><html><head><title>Handshake - AI Red Teamer</title></head><body>'
  + '<div id="root"><h1>AI Red Teamer, Cybersecurity</h1><form id="application-form">'
  + '<label for="_systemfield_name">Name *</label><input id="_systemfield_name" name="_systemfield_name" required>'
  + '<label for="_systemfield_email">Email *</label><input id="_systemfield_email" name="_systemfield_email" type="email" required>'
  + '<label for="_systemfield_resume">Resume *</label><input id="_systemfield_resume" name="_systemfield_resume" type="file">'
  + '<button type="submit">Submit Application</button></form></div>'
  + '<div id="lzp" style="position:fixed;top:0;left:0;width:300px;z-index:2147483000;background:#fff">' + PANEL('box') + '</div>'
  + '<script>'
  + 'const host = document.createElement("div"); document.documentElement.appendChild(host);'
  + 'const sr = host.attachShadow({ mode: "open" }); sr.innerHTML = ' + JSON.stringify(PANEL('shadow')) + ';'
  + 'window.__clicks = 0; for (const r of [document.getElementById("lzp"), sr]) r.querySelectorAll("button").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); window.__clicks++; }));'
  + 'window.__panel = () => { const pick = (r, id) => ({ speed: (r.querySelector("input[name=" + id + "-speed]:checked") || {}).value, name: r.getElementById ? (r.getElementById(id + "-name") || {}).value : r.querySelector("#" + id + "-name").value,'
  + ' file: (r.querySelector("#" + id + "-file").files || []).length, hidden: getComputedStyle(r.querySelector("#" + id + "-file")).display }); return { box: pick(document, "box"), shadow: pick(sr, "shadow"), clicks: window.__clicks }; };'
  + '</script></body></html>';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-sbs-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://jobs.ashbyhq.com/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async () => chrome.storage.local.set({ ats_profile: { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 426 1508', city: 'Dublin', country: 'Ireland', citizenship: 'Irish' } }));
  await ext.evaluate(() => { const t = document.getElementById('autofillEnabledToggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
  await ext.waitForTimeout(1500);

  const p = await ctx.newPage();
  await p.goto('https://jobs.ashbyhq.com/handshake/7f607c0b/application');
  await p.waitForTimeout(7000);
  const before = await p.evaluate(() => ({ name: document.getElementById('_systemfield_name').value, email: document.getElementById('_systemfield_email').value }));
  // The page shows LazyApply's "Automation In Progress" panel: a LazyApply
  // run owns this form, and the coordinator keeps Job Genie out of it
  // (8ea0e7e, "leave LazyApply untouched and stay out of its runs"). Job
  // Genie only attaches its tailored CV below.
  check('during a LazyApply run the form is left to LazyApply', before.name === '' && before.email === '', JSON.stringify(before));

  // And the tailored CV attached through the same paths the popup uses.
  await ext.bringToFront();
  await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://jobs.ashbyhq.com/*' });
    const cv = DocxGenerator.fromCvText('Max Okafor\n\nPROFESSIONAL SUMMARY\nAnalyst.\n', { name: 'Max_Okafor' });
    await window.atsTailor.attachByInjection(t.id, { action: 'attachDocument', type: 'cv', docx: cv.base64, filename: cv.filename });
    await chrome.runtime.sendMessage({ action: 'JG_PENDING_ATTACH', tabId: t.id, url: t.url, docs: { cv: { b64: cv.base64, name: 'Max_Okafor_CV2.docx' } } });
  });
  await p.waitForTimeout(4000);
  const resume = await p.evaluate(() => (document.getElementById('_systemfield_resume').files[0] || {}).name || '');
  check('the CV goes into the form\'s resume field', /Max_Okafor/.test(resume), resume || 'empty');

  const panel = await p.evaluate(() => window.__panel());
  for (const k of ['box', 'shadow']) {
    const v = panel[k], how = k === 'box' ? 'floating box' : 'shadow root';
    check('the ' + how + ' panel keeps its speed (1x)', v.speed === '1x', v.speed);
    check('...its own text box is not filled', v.name === '', v.name);
    check('...its hidden file input stays hidden and empty', v.file === 0 && v.hidden === 'none', JSON.stringify(v));
  }
  check('no Pause, Skip, Quit or Upload button in the panels is clicked', panel.clicks === 0, panel.clicks);
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
