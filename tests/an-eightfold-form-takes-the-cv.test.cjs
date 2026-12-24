// AN EIGHTFOLD FORM TAKES THE CV, AND THE VODAFONE FILES SAY WHAT YOU DID
// (24 Dec 2026, live: Vodafone "Security Defence and Prevent Lead",
// vodafone.eightfold.ai/careers/apply?pid=563018698684697).
//   - "Your CV is not attached (No matching upload field found)": the resume
//     input has no id or name, its label points at an id nobody has, and the
//     text around it is glued together ("...supported for resumeSelect File");
//   - the job page itself, before Apply, flagged "Your CV is not attached";
//   - the files were named "..._Security_Defence_and_Prevent_CV.pdf";
//   - Skills carried "Resilience" (our cyber resilience), "Flexibility" (a
//     benefit), "Management skills" beside "Stakeholder management";
//   - two bullets were looser retellings of the base CV's own, one of them
//     turning one regulated client into several;
//   - the letter said "Previously, at" twice in one paragraph.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const FX = path.join(__dirname, 'fixtures', 'eightfold-vodafone');
const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');

console.log('THE RESUME BOX IS THE CV');
let JSDOM = null; try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (JSDOM) {
  const dom = new JSDOM('<!doctype html><html><body>' + fs.readFileSync(path.join(FX, 'apply-form.html'), 'utf8') + '</body></html>', { url: 'https://vodafone.eightfold.ai/careers/apply?pid=563018698684697' });
  const a = C.indexOf('  function _withoutAttachmentNoise(text)');
  const b = C.indexOf('  // A "resume parser" box ("Autofill from resume") is not the Resume field;');
  const ctx = { document: dom.window.document, _attachedFileNames: () => [] };
  vm.runInNewContext(C.slice(a, b) + '\nthis.kind = fileFieldKind; this.extra = isExtraDocumentsBox;', ctx);
  const f = Array.from(dom.window.document.querySelectorAll('input[type=file]'));
  t('  four upload boxes on the form', f.length === 4, f.length);
  t('  "Upload your resume" reads as the CV', ctx.kind(f[0]) === 'cv', JSON.stringify(ctx.kind(f[0])));
  t('  "Additional Documents" 1-3 are not the CV', f.slice(1).every((i) => ctx.kind(i) !== 'cv' && ctx.extra(i)), f.slice(1).map((i) => ctx.kind(i)).join(','));
} else console.log('  skip: jsdom missing');

console.log('AN AD WITH NO FORM IS NOT FLAGGED');
{
  const at = C.slice(C.indexOf('  async function attachPreparedDocuments()'), C.indexOf('  function loadFilesAndStart(given)'));
  t('  no employer upload field: nothing tried, nothing flagged', /noForm: true/.test(at) && /!own\.length && !docGroup/.test(at), 'guard missing');
  t('  Greenhouse\'s labelled group still counts as a form', /docGroup/.test(at) && /role="group"/.test(at), 'group check missing');
  const ld = C.slice(C.indexOf('  function loadFilesAndStart(given)'), C.indexOf('  function loadFilesAndStart(given)') + 6000);
  t('  the banner never says "not attached" for an ad', /result\.noForm\)[^\n]*return;/.test(ld), 'no early return');
}

console.log('THE FILE NAME KEEPS THE ROLE');
{
  global.window = global;
  require(path.join(DIR, 'cv-polish.js'));
  require(path.join(DIR, 'docx-generator.js'));
  const D = global.DocxGenerator;
  t('  "Security Defence and Prevent Lead" keeps Lead', D.buildFileBase('Maxmilliam', 'Okafor', 'Security Defence and Prevent Lead') === 'Maxmilliam_Okafor_Security_Defence_and_Prevent_Lead', D.buildFileBase('Maxmilliam', 'Okafor', 'Security Defence and Prevent Lead'));
  t('  JumpCloud still without its country', D.buildFileBase('Maxmilliam', 'Okafor', 'Manager, Sales Engineering - United Kingdom') === 'Maxmilliam_Okafor_Manager_Sales_Engineering', D.buildFileBase('Maxmilliam', 'Okafor', 'Manager, Sales Engineering - United Kingdom'));
  t('  never ends on "and"', !/_(and|of)$/.test(D.buildFileBase('A', 'B', 'Head of Data and Analytics Platform Engineering Lead')), D.buildFileBase('A', 'B', 'Head of Data and Analytics Platform Engineering Lead'));
}

console.log('THE LAST CHECKS ON THE VODAFONE FILES');
{
  try { require(path.join(DIR, 'jd-requirements.js')); } catch (e) {}
  try { require(path.join(DIR, 'keyword-taxonomy.js')); } catch (e) {}
  const P = require(path.join(DIR, 'cv-polish.js'));
  const L24 = path.join(__dirname, 'fixtures', 'live-24dec');
  const prof = fs.readFileSync(path.join(L24, 'base-cv.txt'), 'utf8') + ' ' + fs.readFileSync(path.join(L24, 'profile.json'), 'utf8');
  const r = P.lastChecks(fs.readFileSync(path.join(FX, 'vf-cv.txt'), 'utf8'), fs.readFileSync(path.join(FX, 'vf-letter.txt'), 'utf8'),
    { posting: fs.readFileSync(path.join(FX, 'vf-jd.txt'), 'utf8'), company: 'Vodafone', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  const skills = (r.cv.split('TECHNICAL SKILLS')[1] || '').split('PROJECTS')[0];
  t('  no "Resilience" (our cyber resilience)', !/\bresilience\b/i.test(skills), skills);
  t('  no "Flexibility" (a benefit)', !/\bflexibility\b/i.test(skills), skills);
  t('  "Playbooks" stays: the ad asks you to write them', /\bplaybooks\b/i.test(skills), skills);
  t('  no bare "Management skills" beside "Stakeholder management"', !/(^|,\s*)Management skills/.test(skills) && /Stakeholder management/.test(skills), skills);
  t('  no bare "Leadership skills" beside "Technical leadership skills"', !/(^|,\s*)Leadership skills/.test(skills) && /Technical leadership skills/.test(skills), skills);
  t('  Accenture: one regulated financial services client, as your CV says', /regulated financial services client/.test(r.cv) && !/regulated clients/.test(r.cv), r.cv.split('\n').filter((x) => /regulated/.test(x)).join(' | '));
  t('  the summary says the same', /At Accenture, led the security architecture for a regulated financial services client/.test(r.cv), '');
  t('  the letter says the same', /regulated financial services client/.test(r.letter) && !/regulated clients/.test(r.letter), '');
  t('  the vaguer copy of the on-call bullet is gone', !/Led incident response efforts and author/.test(r.cv), '');
  t('  the on-call bullet itself stays', /Hold primary on-call responsibility for 2 critical services/.test(r.cv), '');
  t('  "Previously, at" once in the letter', (r.letter.match(/Previously, at/g) || []).length === 1, (r.letter.match(/Previously, at/g) || []).length);
  t('  the figures stay figures ("all but 3")', /all but 3 of their ISO 27001/.test(r.cv), '');
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
