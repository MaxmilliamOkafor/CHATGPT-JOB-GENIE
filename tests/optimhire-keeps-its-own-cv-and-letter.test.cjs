// OPTIMHIRE'S RUN KEEPS ITS OWN CV AND COVER LETTER (31 Dec 2026, Max: "when OptimHire is processing
// its automation and it attaches its CV and cover letter, Job Genie attaches its own, the cover letter
// attachment messes up"). Job Genie's files may replace another tool's at any time, and that rule never
// knew OptimHire: two CVs and two letters took turns in the same boxes. While html[data-oh-run] is
// fresh, Job Genie removes, replaces and adds nothing; once that run is over it attaches as before.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'document-attachments.js'), 'utf8');
const CONTENT = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
let P = 0, F = 0; const t = (n, ok, d) => { ok ? P++ : F++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (ok ? '' : '  ' + d)); };

function page() {
  const dom = new JSDOM(`<form><div class="field"><label for="cv">Resume/CV</label><input type="file" id="cv"></div>
    <div class="field"><label for="cl">Cover letter</label><input type="file" id="cl"><button type="button" aria-label="Remove file">Remove</button></div></form>`, { runScripts: 'outside-only' });
  const w = dom.window, d = w.document, removed = [];
  w.DataTransfer = class { constructor() { this.files = []; this.items = { add: (f) => this.files.push(f) }; } };
  for (const el of d.querySelectorAll('input')) { let f = []; Object.defineProperty(el, 'files', { get: () => f, set: (v) => { f = Array.from(v); } }); }
  d.querySelector('button').addEventListener('click', () => { removed.push(1); d.getElementById('cl').files = []; });
  w.eval(SRC);
  const put = (id, name) => { d.getElementById(id).files = [{ name, size: 5, lastModified: 1 }]; };
  put('cv', 'OptimHire-CV.pdf'); put('cl', 'OptimHire-Cover-Letter.pdf');
  const attach = (kind, id) => w.JobGenieAttachments.replace({ doc: d, kind, timeout: 300, matches: (el) => el.id === id,
    file: { name: 'JG-' + kind + '.pdf', size: 9, lastModified: 2, type: 'application/pdf' } });
  const names = () => ['cv', 'cl'].map((id) => (d.getElementById(id).files[0] || {}).name || '').join(' + ');
  return { d, attach, names, removed };
}
(async () => {
  let p = page();
  p.d.documentElement.setAttribute('data-oh-run', String(Date.now()));
  const a = await p.attach('cv', 'cv'), b = await p.attach('cover', 'cl');
  t('during an OptimHire run its CV and letter stay, a matching pair', p.names() === 'OptimHire-CV.pdf + OptimHire-Cover-Letter.pdf', p.names());
  t('...nothing is removed either', !p.removed.length, p.removed.length);
  t('...and it is not reported as attached', !a.success && !b.success && !!a.optimhire && !!b.optimhire, JSON.stringify([a, b]));
  p.d.documentElement.setAttribute('data-oh-run', String(Date.now() - 60000));
  await p.attach('cv', 'cv'); await p.attach('cover', 'cl');
  t('the run is over: Job Genie attaches both of its own', p.names() === 'JG-cv.pdf + JG-cover.pdf', p.names());
  p = page(); await p.attach('cv', 'cv'); await p.attach('cover', 'cl');
  t('no OptimHire on the page: as before', p.names() === 'JG-cv.pdf + JG-cover.pdf', p.names());
  // Every other way content.js writes, clears or reveals a file box asks first.
  for (const fn of ['function killXButtons()', 'function forceCVReplace()', 'function forceCoverReplace()', 'async function attachPreparedDocuments()', 'function pasteCoverLetterText(text)']) {
    const i = CONTENT.indexOf(fn);
    t(fn.replace(/^.*function /, '') + ' stands aside too', i > 0 && /ohRun\(\)/.test(CONTENT.slice(i, i + 700)), i);
  }
  console.log('\n' + P + ' passed, ' + F + ' failed'); process.exit(F ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
