// MCKESSON, 13 DEC 2026. The follow-up for an address Job Genie looked up
// (not one the posting published) opens in Gmail for a look before Send,
// as ?view=cm&fs=1: Gmail draws the message as the PAGE, with no dialog
// and no .AD box. The attach script only knew the pop-up compose box, so
// it logged "no compose window appeared" and the CV and cover letter
// never went in. The message body is now the anchor.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'); const path = require('path');
const { JSDOM } = require('jsdom');

async function run(html) {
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
  const store = { followup_pending_attachments: { at: Date.now(), files: [
    { filename: 'Maxmilliam_Okafor_CV.pdf', base64: Buffer.from('%PDF-1.4 cv').toString('base64') },
    { filename: 'Maxmilliam_Okafor_Cover_Letter.pdf', base64: Buffer.from('%PDF-1.4 letter').toString('base64') }] } };
  const sent = [];
  w.chrome = { storage: { local: { get: (k, cb) => cb({ followup_pending_attachments: store.followup_pending_attachments }), remove: (k, cb) => { delete store.followup_pending_attachments; cb && cb(); } } },
    runtime: { sendMessage: (m) => sent.push(m) } };
  w.console = { log: () => {}, warn: () => {} };
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'gmail-compose-attach.js'), 'utf8'));
  for (let i = 0; i < 80 && !sent.length; i++) await new Promise((r) => setTimeout(r, 250));
  return { sent, chips: Array.from(w.document.querySelectorAll('.dL')).map((e) => e.textContent) };
}

(async () => {
  console.log('THE FULL-PAGE DRAFT (?view=cm&fs=1) GETS BOTH PDFS');
  const page = '<body><div class="nH" role="main"><div class="aoI" role="region"><table><tr><td>'
    + '<div class="Am aiL Al editable" role="textbox" contenteditable="true" g_editable="true">Dear Sara</div>'
    + '</td></tr></table><div class="bAK"><input type="file" multiple></div></div></div></body>';
  const r = await run(page);
  const m = r.sent[0] || {};
  t('the attach script reports success', m.action === 'JG_GMAIL_ATTACH_RESULT' && m.ok === true, JSON.stringify(r.sent));
  t('both files went in, once each', r.chips.length === 2 && r.chips[0] === 'Maxmilliam_Okafor_CV.pdf' && r.chips[1] === 'Maxmilliam_Okafor_Cover_Letter.pdf', JSON.stringify(r.chips));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
