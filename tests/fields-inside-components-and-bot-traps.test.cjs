// Three things from studying NextRaise's autofill (no code copied):
//  1. a honeypot field is never filled (filling one marks you a bot),
//  2. fields and job text inside page components (shadow DOM) are found,
//  3. what still needs you is outlined on the page and listed.
// Run in real Chromium on a form built to have all three.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

(async () => {
  // Wiring, checked without a browser.
  t('Apply for me loads the guide', /ENGINE_FILES = \[[^\]]*'field-guide\.js'[^\]]*'apply-engine\.js'/.test(src('apply-driver.js')));
  t('autofill loads the guide', /AUTOFILL_VENDOR_FILES = \[[^\]]*'field-guide\.js'[^\]]*'autofill-runner\.js'/.test(src('background.js')));
  t('Apply for me outlines what needs you', /state === 'needs-you' && global\.JGFieldGuide/.test(src('apply-engine.js')));
  t('autofill outlines what it could not answer', /window\.JGFieldGuide\?\.show\(\)/.test(src('autofill-runner.js')));
  t('Apply for me skips bot traps in its own pass', /core\.isTrapField\(el, label\)/.test(src('apply-engine.js')));
  t('both job readers read text inside components', /JOB TEXT INSIDE PAGE COMPONENTS/.test(src('popup.js')) && /JOB TEXT INSIDE PAGE COMPONENTS/.test(src('content.js')));

  let chromium;
  try { ({ chromium } = require('playwright-core')); } catch (e) { console.log('SKIP the page: playwright-core not installed'); }
  const browser = chromium ? await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }).catch(() => null) : null;
  if (!browser) console.log('SKIP the page: no Chromium');
  if (browser) {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><body style="width:900px">
      <form id="f">
        <label for="fn">First name *</label><input id="fn" name="first_name" required>
        <label for="hp1">Website</label><input id="hp1" name="honeypot" type="text">
        <div style="position:absolute;left:-9999px;top:0"><label for="hp2">Email</label><input id="hp2" name="email_confirm" type="text"></div>
        <label for="hp3">Leave this field blank</label><input id="hp3" name="contact_me">
        <label for="ln">Last name *</label><input id="ln" name="last_name" required>
        <job-form></job-form>
      </form>
      <job-advert></job-advert>
      <script>
        customElements.define('job-form', class extends HTMLElement { connectedCallback() {
          const r = this.attachShadow({ mode: 'open' });
          r.innerHTML = '<label for="em">Email address *</label><input id="em" name="email" type="email" required>'
            + '<label for="why">Why do you want to join us? *</label><textarea id="why" name="why" required></textarea>';
        } });
        customElements.define('job-advert', class extends HTMLElement { connectedCallback() {
          const r = this.attachShadow({ mode: 'open' });
          r.innerHTML = '<section><h2>About the role</h2><p>' + 'You will build identity verification services. Requirements: 5 years experience with Go, React and PostgreSQL. Responsibilities include on-call. '.repeat(5) + '</p></section>';
        } });
      </script></body></html>`);
    for (const f of ['autofill-core.js', 'application-validator.js', 'field-guide.js']) await page.addScriptTag({ content: src(f) });
    const r = await page.evaluate(async () => {
      const profile = { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'maxokafordev@gmail.com', website: 'https://example.com', phone: '+353 87 426 1508' };
      const res = await window.AutofillCore.fillContainer(document, profile, {});
      const sr = document.querySelector('job-form').shadowRoot;
      const out = {
        filled: res.filled,
        fn: document.getElementById('fn').value, ln: document.getElementById('ln').value,
        em: sr.getElementById('em').value,
        hp1: document.getElementById('hp1').value, hp2: document.getElementById('hp2').value, hp3: document.getElementById('hp3').value,
      };
      const rep = window.ApplicationValidator.checkRequiredFields();
      out.missing = rep.missing.map((m) => m.label);
      out.n = window.JGFieldGuide.show();
      const host = document.querySelector('[data-jg-field-guide]');
      out.panel = host ? host.shadowRoot.textContent : '';
      out.outlined = sr.getElementById('why').style.outline;
      sr.getElementById('why').value = 'Because identity is the problem I like solving.';
      out.after = window.JGFieldGuide.refresh();
      out.outlinedAfter = sr.getElementById('why').style.outline;
      out.panelAfter = host && host.isConnected ? host.shadowRoot.textContent : '';
      host.shadowRoot.querySelector('.x').click();
      out.closed = !document.querySelector('[data-jg-field-guide]');
      return out;
    });
    t('a field inside a page component is filled', r.em === 'maxokafordev@gmail.com', JSON.stringify(r));
    t('normal fields are still filled', r.fn === 'Maxmilliam' && r.ln === 'Okafor', JSON.stringify(r));
    t('a field named "honeypot" is never filled', r.hp1 === '', r.hp1);
    t('a field moved off the page is never filled', r.hp2 === '', r.hp2);
    t('a field labelled "Leave this field blank" is never filled', r.hp3 === '', r.hp3);
    t('a required question inside a component is reported missing', r.missing.some((l) => /why do you want to join/i.test(l)), JSON.stringify(r.missing));
    t('...and only that one', r.missing.length === 1, JSON.stringify(r.missing));
    t('the guide lists it', r.n === 1 && /1 field needs you/.test(r.panel) && /Why do you want to join us\?/.test(r.panel), r.panel);
    t('...and outlines it in red', /solid/.test(r.outlined) && /2px/.test(r.outlined) && /220, 38, 38|dc2626/i.test(r.outlined), r.outlined);
    t('answering it removes the outline', r.after === 0 && r.outlinedAfter === '', JSON.stringify([r.after, r.outlinedAfter]));
    t('...and the list says it is done', /All required fields are done/.test(r.panelAfter), r.panelAfter);
    t('the list closes with its X', r.closed);

    // The popup's own job reader, run on the page.
    const reader = src('popup.js');
    const a = reader.indexOf('  // JOB TEXT INSIDE PAGE COMPONENTS.');
    const b = reader.indexOf('  result.isListPage = _looksLikeJobList();', a);
    const snippet = reader.slice(a, b);
    const desc = await page.evaluate((code) => { const result = { description: 'Apply now' }; new Function('result', code)(result); return result.description; }, snippet);
    t('the job text inside a component is read for tailoring', /Requirements: 5 years experience with Go, React and PostgreSQL/.test(desc) && desc.length > 400, desc.slice(0, 120));
    const kept = await page.evaluate((code) => { const result = { description: 'x'.repeat(600) }; new Function('result', code)(result); return result.description.length; }, snippet);
    t('...but never replaces a description already found', kept === 600, kept);
    await browser.close();
  }
  t('no em dashes in the new file', !/—/.test(src('field-guide.js')));
  console.log(`fields-inside-components-and-bot-traps: ${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
