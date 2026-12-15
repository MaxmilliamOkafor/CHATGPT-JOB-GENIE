// KAINOS + WOLTERS KLUWER, 15 DEC 2026. The Kainos note was still open
// in Gmail when the Wolters Kluwer note was prepared. The Kainos tab heard
// the new payload and put the Wolters Kluwer CV and cover letter in the
// Kainos draft (four PDFs, two of them for another employer). Each payload
// now carries its subject, and a compose only takes files with its own.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'); const path = require('path');
const { JSDOM } = require('jsdom');

async function run(html, subject, waitMs) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://mail.google.com/mail/u/0/?fs=1&to=x%40y.com&tf=cm' });
  const w = dom.window;
  // jsdom lays nothing out: everything attached counts as shown.
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.DataTransfer = class { constructor() { const a = []; this.items = { add: (f) => a.push(f) }; this.files = a; } };
  w.DragEvent = class extends w.Event { constructor(t, o) { super(t, o); this.dataTransfer = o && o.dataTransfer; } };
  const input = w.document.querySelector('input[type=file]');
  // Gmail draws a chip per file once its input takes them.
  Object.defineProperty(input, 'files', { set(v) { this._f = v; }, get() { return this._f || []; } });
  input.addEventListener('change', () => { for (const f of input.files) { const c = w.document.createElement('div'); c.className = 'dL'; c.textContent = f.name; input.parentNode.appendChild(c); } });
  const store = { followup_pending_attachments: { at: Date.now(), subject, files: [
    { filename: 'Maxmilliam_Okafor_CV.pdf', base64: Buffer.from('%PDF-1.4 cv').toString('base64') },
    { filename: 'Maxmilliam_Okafor_Cover_Letter.pdf', base64: Buffer.from('%PDF-1.4 letter').toString('base64') }] } };
  const sent = [];
  w.chrome = { storage: { local: { get: (k, cb) => cb({ followup_pending_attachments: store.followup_pending_attachments }), remove: (k, cb) => { delete store.followup_pending_attachments; cb && cb(); } } },
    runtime: { sendMessage: (m) => sent.push(m) } };
  w.console = { log: () => {}, warn: () => {} };
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'gmail-compose-attach.js'), 'utf8'));
  for (let i = 0; i < (waitMs || 20000) / 250 && !sent.length; i++) await new Promise((r) => setTimeout(r, 250));
  return { store, sent, chips: Array.from(w.document.querySelectorAll('.dL')).map((e) => e.textContent) };
}

(async () => {
  console.log('A GMAIL DRAFT ONLY TAKES THE FILES MADE FOR IT');
  const page = (su) => '<body><div class="nH" role="main"><div class="aoI" role="region">'
    + '<input name="subjectbox" value="' + su + '"><table><tr><td>'
    + '<div class="Am aiL Al editable" role="textbox" contenteditable="true" g_editable="true">Dear Nikki</div>'
    + '</td></tr></table><div class="bAK"><input type="file" multiple></div></div></div></body>';
  const KAINOS = 'Application submitted - Product Manager (Job ID JR_18924)';
  const WK = 'Application submitted - Legal AI Quality & Safety Reporting Analyst (Job ID R0061714)';
  const a = await run(page(KAINOS), WK, 12000);
  t('the Kainos draft takes none of the Wolters Kluwer files', a.chips.length === 0 && a.sent.length === 0, JSON.stringify(a.chips));
  t('the Wolters Kluwer files stay waiting for their own draft', !!a.store.followup_pending_attachments, 'payload was claimed');
  const b = await run(page(WK), WK);
  t('the Wolters Kluwer draft gets its two PDFs', b.chips.length === 2 && (b.sent[0] || {}).ok === true, JSON.stringify(b.chips));
  const c = await run(page('  application submitted -  Product Manager (Job ID JR_18924) '), KAINOS);
  t('spacing and case do not stop the right draft', c.chips.length === 2, JSON.stringify(c.chips));
  const d = await run(page('Anything'), undefined);
  t('an older payload with no subject still attaches', d.chips.length === 2, JSON.stringify(d.chips));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
