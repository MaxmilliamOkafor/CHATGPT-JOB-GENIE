// A TAILORED CV AND LETTER GO AS PDF FIRST (25 Nov).
//
// Almost every upload field takes a PDF and some take nothing else; a
// field that takes only Word is rare. So the form gets the PDF built from
// the reviewed text, then the DOCX, then plain text. The CV's PDF is laid
// out as its DOCX is (bold name and headings, rules, bullets, dates on the
// right), in real text an ATS reads in order. The popup's download button
// saves the PDF; "W" beside it saves the Word version.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const DIR = path.join(__dirname, '..');
const TextPdf = require(path.join(DIR, 'text-pdf.js'));
let pdfParse = null;
// pdf-parse 2 (the version CI installs) exports a PDFParse class, not a function.
try {
  const { PDFParse } = require('pdf-parse');
  if (PDFParse) pdfParse = async (buf) => ({ text: (await new PDFParse({ data: new Uint8Array(buf) }).getText()).text });
} catch (e) {}

const CV = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-cv.txt'), 'utf8')
  .replace('IT Security Analyst\n', 'IT Security Analyst\nDublin, Ireland  |  +353 87 000 0000  |  max@example.com\n');

(async () => {
  const pdf = TextPdf.buildCv(CV);
  t('a CV becomes a PDF', /^%PDF-1\.4/.test(pdf) && /%%EOF\n$/.test(pdf), pdf.slice(0, 20));
  t('...with bold headings and an italic title', /\/Helvetica-Bold/.test(pdf) && /\/Helvetica-Oblique/.test(pdf), 'fonts missing');
  t('...and a rule under each heading', /\d+\.\d+ \d+\.\d+ m \d+\.\d+ \d+\.\d+ l S/.test(pdf), 'no rule');
  t('no text is empty', TextPdf.buildCv('   ') === '', 'built');
  const pages = TextPdf.layoutCv(CV);
  const all = pages.flat();
  const name = all.find((i) => i.text === 'Maxmilliam Okafor');
  t('the name is large and bold', name && name.size === 18 && name.font === 'F2', JSON.stringify(name));
  const dates = all.find((i) => i.text === 'January 2023 - Present');
  const right = 595.28 - 56;
  const end = dates ? dates.x + (() => { let w = 0; for (const ch of dates.text) w += ch === ' ' ? 278 : /\d/.test(ch) ? 556 : 556; return w / 1000 * 10; })() : 0;
  t('dates sit on the right margin', dates && Math.abs(end - right) < 25, dates && JSON.stringify(dates));
  const head = all.find((i) => i.text === 'PROFESSIONAL EXPERIENCE');
  t('a heading is bold', head && head.font === 'F2', JSON.stringify(head));
  const title = all.find((i) => /^Software Engineer/.test(i.text || ''));
  t('a job title is in italics', title && title.font === 'F3', JSON.stringify(title));
  const label = all.find((i) => i.text === 'Programming: ');
  t('a skills label is bold', label && label.font === 'F2', JSON.stringify(label));

  if (pdfParse) {
    const text = (await pdfParse(Buffer.from(pdf, 'binary'))).text;
    t('every word is readable, in order', text.indexOf('Maxmilliam Okafor') < text.indexOf('PROFESSIONAL SUMMARY')
      && text.indexOf('PROFESSIONAL SUMMARY') < text.indexOf('PROFESSIONAL EXPERIENCE')
      && text.indexOf('PROFESSIONAL EXPERIENCE') < text.indexOf('TECHNICAL SKILLS'), text.slice(0, 400));
    t('employer and dates never run together', /Meta\s+January 2023 - Present/.test(text) && !/MetaJanuary/.test(text), text.slice(0, 900));
    t('a bullet never runs into its first word', /•\s+Cut response times/.test(text), text.slice(0, 900));
    t('a long bullet keeps every word', /ISO 27001\s+pre-audit/.test(text), text);
  } else {
    console.log('  SKIP  text read-back (pdf-parse not installed)');
  }

  // The order a form gets: PDF, then the DOCX, then text.
  const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const from = C.indexOf('  function buildPdfFileFromText(');
  const to = C.indexOf('  function createBlobFile(', from);
  class FakeFile { constructor(parts, name, opts) { this.name = name; this.type = (opts && opts.type) || ''; } }
  const ctx = { TextPdf, File: FakeFile, console: { warn() {}, log() {} }, Uint8Array };
  vm.runInNewContext(C.slice(from, to) + '\nthis.pdfFirst = pdfFirst;', ctx);
  const docx = new FakeFile([], 'Maxmilliam_Okafor_IT_Security_Analyst_CV.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const order = ctx.pdfFirst(docx, CV);
  t('the form gets the PDF first', order.file.name === 'Maxmilliam_Okafor_IT_Security_Analyst_CV.pdf' && order.file.type === 'application/pdf', order.file.name);
  t('...then the DOCX', order.alternatives[0] === docx, order.alternatives.map((f) => f.name).join(', '));
  t('...then plain text', order.alternatives[1] && /\.txt$/.test(order.alternatives[1].name), order.alternatives.map((f) => f.name).join(', '));
  const own = new FakeFile([], 'My_CV.pdf', { type: 'application/pdf' });
  t('a file of your own goes as it is', ctx.pdfFirst(own, CV).file === own, ctx.pdfFirst(own, CV).file.name);
  t('with no text to build from, the DOCX goes', ctx.pdfFirst(docx, '').file === docx, ctx.pdfFirst(docx, '').file.name);
  t('both attach paths put the PDF first', (C.match(/pdfFirst\(file, (?:text \|\| ''|source)\)/g) || []).length === 2, 'missing');
  t('every path keeps the text the PDF is built from', /if \(message\.cvText\) cvPlainText = message\.cvText;/.test(C)
    && (C.match(/cvPlainText = tailoredCV;/g) || []).length === 2 && /if \(_cvTxt\) cvPlainText = _cvTxt;/.test(C), 'missing');

  // A field that takes only Word gets the DOCX.
  const A = require(path.join(DIR, 'document-attachments.js'));
  const pdfFile = order.file;
  t('a Word-only field gets the DOCX', A.chooseFile({ accept: '.doc,.docx' }, pdfFile, order.alternatives) === docx, 'not docx');
  t('a PDF-only field gets the PDF', A.chooseFile({ accept: '.pdf' }, pdfFile, order.alternatives) === pdfFile, 'not pdf');
  t('an open field gets the PDF', A.chooseFile({ accept: '' }, pdfFile, order.alternatives) === pdfFile, 'not pdf');

  // The popup.
  const H = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
  const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('the download button says PDF', /id="downloadCv"[^>]*title="Download CV \(PDF\)"/.test(H) && /id="downloadCover"[^>]*title="Download Cover Letter \(PDF\)"/.test(H), 'title');
  t('...and saves the PDF', /'downloadCv'\)\?\.addEventListener\('click', \(\) => this\.downloadPdfVersion\('cv'\)\)/.test(P)
    && /'downloadCover'\)\?\.addEventListener\('click', \(\) => this\.downloadPdfVersion\('cover'\)\)/.test(P), 'wiring');
  t('"W" saves the Word version', /id="downloadCvDocx"/.test(H) && /'downloadCvDocx'\)\?\.addEventListener\('click', \(\) => this\.downloadDocxVersion\('cv'\)\)/.test(P), 'missing');
  const disp = P.slice(P.indexOf('  updateDocumentDisplay() {'), P.indexOf('this.updateMatchAnalysisUI();', P.indexOf('  updateDocumentDisplay() {')));
  t('the document list names the PDF, not the DOCX', /this\._pdfOf\(type\)/.test(disp) && /base \+ '\.pdf'/.test(disp) && !/textContent = [^;]*DocxFileName/.test(disp), disp.slice(0, 300));
  t('the popup loads the PDF builder before popup.js', H.indexOf('<script src="text-pdf.js">') !== -1 && H.indexOf('<script src="text-pdf.js">') < H.indexOf('<script src="popup.js">'), 'order');
  t('the attach request carries the PDF', /pdfB64: pdf && pdf\.b64, pdfName: pdf && pdf\.name/.test(P), 'missing');
  t('...and an injected attach puts it first, the DOCX after', /alternatives = \[file\];/.test(P) && /A\.replace\(\{ doc: document, file: first, alternatives, kind: m\.type, matches \}\)/.test(P), 'missing');
  t('a file waiting for its field carries its PDF', /waiting\.cv = withPdf\(/.test(P) && /kept\.cover = withPdf\(/.test(P), 'missing');
  const PA = fs.readFileSync(path.join(DIR, 'pending-attach.js'), 'utf8');
  t('...which goes first when the field appears, and when it is put back', (PA.match(/const o = filesOf\(d\); (?:r = )?await A\.replace\(\{ doc: document, file: o\.file, alternatives: o\.alternatives/g) || []).length === 2, 'missing');
  t('...and either version counts as attached', (PA.match(/namesOf\(d\)\.includes\(f\.name\)/g) || []).length === 3, 'missing');
  const M = require(path.join(DIR, 'manifest.json'));
  const group = M.content_scripts.find((c) => (c.js || []).includes('content.js'));
  t('pages load the PDF builder before content.js', group.js.indexOf('text-pdf.js') !== -1 && group.js.indexOf('text-pdf.js') < group.js.indexOf('content.js'), 'order');

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
