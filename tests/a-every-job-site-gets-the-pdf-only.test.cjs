// ALL ATS SHOULD BE PDF (Max, 14 Dec 2026). The tailored CV and cover
// letter go to every job site as a PDF and only as a PDF. Before this,
// a Word copy was built on every tailoring run and still reached forms:
// the Workday fast loop wrote the stored Word file straight into the
// upload field, four paths built the Word file first, the function that
// turned a stored PDF into a file always returned nothing, and a field
// that refused the PDF was handed the Word copy and then a .txt behind
// the applicant's back. The Word file was also malformed (the last one,
// SmartRecruiters / Version 1, had no Experience or Education).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const C = read('content.js'), P = read('popup.js'), B = read('bulk-runner.js'), PA = read('pending-attach.js'), H = read('popup.html');
const code = (s) => s.split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');

// ---- 1. Nothing in the upload paths builds or sends a Word file.
t('the page script never builds a Word file to upload', !/buildDocxFileFromText\(|createDocxFile\(/.test(code(C)), 'content.js still builds or wraps a .docx');
t('...nor builds one in its own tailoring flow', !/DocxGenerator\.from(Cv|CoverLetter)Text\(/.test(code(C)), 'content.js calls DocxGenerator.fromCvText');
t('the popup never builds a Word copy', !/DocxGenerator\.from(Cv|CoverLetter)Text\(/.test(code(P)), 'popup.js calls DocxGenerator.from*Text');
t('the popup never sends a Word file to the page', !/(cvDocx|coverDocx|[^.]\bdocx)\s*:\s*[a-zA-Z(]/.test(code(P)), 'popup.js still passes docx base64');
t('the popup never reads a Word copy to send or download', !/generatedDocuments\.(cv|cover)Docx\b(?!FileName)/.test(code(P).replace(/verifyDeliveredCv\(\) \{[\s\S]*?\n  \}\n/, '')), 'a Word copy is still read');
t('the injected attach never names a file .docx', !/\+ '\.docx'/.test(code(P)), 'attachByInjection still makes a .docx');
t('Bulk Apply / Workday hand-off sends PDFs only', !/Docx/.test(code(B).replace(/buildDocxArtifact/g, '')), 'bulk-runner.js still reads a Word copy');
t('a waiting attach carries no Word alternative', !/alternatives: \[fileOf\(d\)\]/.test(PA), 'pending-attach.js still queues the Word file');
t('the popup has no Word download button', !/downloadCvDocx|downloadCoverDocx/.test(H + code(P)), 'the W button is still there');
t('old Word copies in storage are cleared', /remove\(\['cvDocx', 'cvDocxFileName', 'coverDocx', 'coverDocxFileName'\]\)/.test(P), 'stale cvDocx never removed');

// ---- 2. The Workday fast loop goes through the PDF, not the raw stored file.
const wd = C.slice(C.indexOf('function _forceCVReplaceImpl()'), C.indexOf('// Non-Workday: existing behavior'));
t('Workday writes the PDF chosen for the field', /fileFor\(target, 'cv'\)/.test(wd) && !/dt\.items\.add\(cvFile\)/.test(wd), wd.slice(0, 300));

// ---- 3. The page's file helpers, run for real.
const fn = (name) => { const i = C.indexOf('function ' + name + '('); let d = 0, j = C.indexOf('{', i); for (; j < C.length; j++) { if (C[j] === '{') d++; else if (C[j] === '}' && --d === 0) break; } return C.slice(i, j + 1); };
const TextPdf = { buildCv: (s) => '%PDF-1.7\n' + s, build: (s) => '%PDF-1.7\n' + s };
const AiApplyFormat = undefined, DocxGenerator = undefined; // eslint-disable-line no-unused-vars
const env = eval('(function(){' + [fn('createBlobFile'), fn('createPDFFile'), fn('buildPdfFileFromText'), fn('pdfFirst')].join('\n')
  + '; return { createBlobFile, createPDFFile, buildPdfFileFromText, pdfFirst }; })()');
const pdfB64 = Buffer.from('%PDF-1.7\nhello').toString('base64');
const zipB64 = Buffer.from('PK\x03\x04word').toString('base64');
const p = env.createPDFFile(pdfB64, 'Maxmilliam_Okafor_CV.docx');
t('a stored PDF becomes a file again (it always returned nothing)', p && p.name === 'Maxmilliam_Okafor_CV.pdf' && p.type === 'application/pdf', p && p.name);
t('Word bytes are never wrapped as a PDF', env.createPDFFile(zipB64, 'CV.pdf') === null);
const built = env.buildPdfFileFromText('Maxmilliam Okafor\nEXPERIENCE', 'Maxmilliam_Okafor_CV.docx');
t('a CV built from its text is a .pdf', built && built.name === 'Maxmilliam_Okafor_CV.pdf' && built.type === 'application/pdf', built && built.name);
const o = env.pdfFirst(built, 'text');
t('a PDF goes with no alternative behind it', o.file === built && o.alternatives.length === 0, JSON.stringify(o.alternatives.map((f) => f.name)));
const legacy = new File(['x'], 'Old.docx', { type: 'application/msword' });
const o2 = env.pdfFirst(legacy, 'Maxmilliam Okafor');
t('an old Word file in memory is replaced by its PDF', /\.pdf$/.test(o2.file.name) && o2.alternatives.length === 0, o2.file.name);

// ---- 4. A field that refuses PDF is left for you, with a message.
(async () => {
  const A = require(path.join(DIR, 'document-attachments.js'));
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<form><label for="r">Resume</label><input type="file" id="r" accept=".doc,.docx"></form>');
  const doc = dom.window.document;
  const input = doc.getElementById('r');
  let written = false;
  Object.defineProperty(input, 'files', { set() { written = true; }, get() { return []; } });
  const pdf = new File([Buffer.from('%PDF-1.7')], 'Maxmilliam_Okafor_CV.pdf', { type: 'application/pdf' });
  const r = await A.replace({ doc, file: pdf, alternatives: [], kind: 'cv', matches: () => true, timeout: 50 });
  t('a Word-only field is not given a Word file', !r.success && !written, JSON.stringify(r));
  t('...it says so in plain words', r.refusedPdf === true && /only accepts Word/.test(r.message), r.message);
  const dom2 = new JSDOM('<form><label for="r">Resume</label><input type="file" id="r" accept=".pdf"></form>');
  t('a PDF field accepts the PDF', A.accepts(dom2.window.document.getElementById('r'), pdf));

  // ---- 5. The follow-up email attaches PDFs only.
  t('the follow-up picks only PDFs', /const pick = \(pdf, pdfName, fallbackBase\)/.test(P) && !/pick\(g\.cvDocx/.test(P));

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
