// PDF IS WHAT GOES OUT (3 Dec, Max: "use only the PDF").
//
// The CV and cover letter go to forms, Bulk Apply/Workday uploads and the
// follow-up email as PDFs built from the same final text as the DOCX. The
// PDFs made earlier in a run came from a draft (Paddle's PDF letter had
// three lines, its DOCX four paragraphs), so they are rebuilt last.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const B = fs.readFileSync(path.join(DIR, 'bulk-runner.js'), 'utf8');
const build = P.slice(P.indexOf('  buildDocxArtifact() {'), P.indexOf('  async checkPendingAutomationTrigger()'));
t('the PDFs are rebuilt from the final text, after the DOCX', /for \(const kind of \['cv', 'cover'\]\)[\s\S]{0,200}this\._pdfOf\(kind\)/.test(build)
  && build.indexOf('this._pdfOf(kind)') > build.indexOf('fromCoverLetterText'));
t('...and become the stored CV and letter PDFs', /this\.generatedDocuments\.cvPdf = pdf\.b64/.test(build) && /this\.generatedDocuments\.coverPdf = pdf\.b64/.test(build));
t('the stored format says pdf', /attach_format: 'pdf'/.test(P) && !/attach_format: 'docx'/.test(P));
t('the page is told pdf', /format: 'pdf',\n\s*\/\/ CV/.test(P));
const fa = P.slice(P.indexOf('  followupAttachments() {'), P.indexOf('  followupAttachments() {') + 1500);
t('the follow-up email attaches only the PDF', fa.indexOf('if (pdf) return') !== -1 && fa.indexOf('if (docx) return') === -1);
const nc = P.slice(P.indexOf('  followupNamedCover() {'), P.indexOf('  followupNamedCover() {') + 2000);
t('the named cover letter is a PDF, never Word', /TextPdf\.build\(text/.test(nc) && nc.indexOf("baseName + '.pdf'") !== -1 && nc.slice(0, nc.indexOf('\n  }\n')).indexOf('fromCoverLetterText(text') === -1);
t('the follow-up hand-off keeps the PDF', /if \(g\.cvPdf\) delete g\.cvDocx;/.test(P) && !/if \(g\.cvDocx\) delete g\.cvPdf;/.test(P));
t('Bulk Apply hands Workday the PDF first', /d\.cvPDF \? \{ kind: 'cv', name: pdfName/.test(B) && /d\.coverPDF \? \{ kind: 'cover', name: pdfName/.test(B));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
