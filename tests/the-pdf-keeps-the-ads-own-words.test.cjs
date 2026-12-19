// THE PDF KEEPS THE AD'S OWN WORDS (19 Dec 2026, 3.13.54).
//
// GoCardless "Data Science Manager": the tailored CV text had Leadership,
// Mentoring, Accountability and "Google Cloud Platform" on Skills, but the
// uploaded PDF had none of them. The PDF builder dropped every soft word not
// on the "Methods & professional skills" row and folded "Google Cloud
// Platform" into the "GCP" listed first. Jobscan read 79; the same text built
// with the ad scores 86. A word the ad names now stays, as the ad spells it;
// soft words the ad never uses still go.
global.window = global; global.self = global;
global.btoa = global.btoa || ((s) => Buffer.from(s, 'binary').toString('base64'));
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/text-pdf.js'); require(R + '/aiapply-format.js');
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const F = path.join(__dirname, 'fixtures');
const cv = fs.readFileSync(path.join(F, 'live-19dec', 'gocardless-dsm-cv-3.13.54-text.txt'), 'utf8');
const jd = fs.readFileSync(path.join(F, 'jds', 'gocardless-data-science-manager.txt'), 'utf8');
// The text a PDF shows: every (...) Tj string of its (possibly deflated) content streams.
function pdfText(bin) {
  const out = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g; let m;
  while ((m = re.exec(bin))) {
    let s = m[1];
    try { s = zlib.inflateSync(Buffer.from(s, 'binary')).toString('binary'); } catch (e) {}
    const tj = /\(((?:\\.|[^\\)])*)\)\s*Tj/g; let k;
    while ((k = tj.exec(s))) out.push(k[1].replace(/\\([()\\])/g, '$1'));
  }
  return out.join(' ');
}
const A = global.AiApplyFormat;
const withAd = pdfText(A.buildCv(cv, { posting: jd }));
['Leadership', 'Mentoring', 'Accountability', 'Google Cloud Platform', 'GCP'].forEach((w) =>
  t('with the ad, the PDF says "' + w + '"', new RegExp('\\b' + w + '\\b').test(withAd), withAd.slice(withAd.indexOf('SKILLS'), withAd.indexOf('SKILLS') + 600)));
const noAd = pdfText(A.buildCv(cv));
t('without the ad, a soft word on the main row still goes (Leadership)', !/\bLeadership\b/.test(noAd.slice(noAd.indexOf('SKILLS'))));
t('without the ad, one name per skill (GCP, no Google Cloud Platform)', !/Google Cloud Platform/.test(noAd));
// The setting does not leak into the next CV.
const after = pdfText(A.buildCv(cv));
t('the ad given to one build is not used by the next', !/\bLeadership\b/.test(after.slice(after.indexOf('SKILLS'))));
t('setPosting is there for the page flow', typeof A.setPosting === 'function');
const popup = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
t('popup builds the CV PDF with the ad', /AiApplyFormat\.buildCv\(text, \{ posting:/.test(popup));
const content = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
t('the page flow hands the ad to the PDF builder', /AiApplyFormat\.setPosting\(jobInfo\.description/.test(content));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
