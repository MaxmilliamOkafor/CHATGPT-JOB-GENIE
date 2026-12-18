// THE TAILOR BUTTON FINISHES LIKE THE PAGE (18 Dec 2026, 3.13.52).
//
// Live run on Dataiku "GenAI Engineer", tailored with the popup's "Tailor CV
// and cover letter" button: the CV came out at 1,021 words with the old
// engine's summary ("Track record includes ..."), the base bullets ("six
// hours", "Build and own") and none of the ad's skills. prepareDocumentText
// restored the engine's CV after every pass, jobscanFit included. The page's
// auto-tailoring (content.js) ends adPhrases -> keepSections -> jobscanFit;
// the button must end the same way, after the engine's CV is restored and
// before the letter is built from it.
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
const src = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
const start = src.indexOf('prepareDocumentText() {');
const body = src.slice(start, src.indexOf('\n  buildDocxArtifact()', start));
const restore = body.indexOf('if (engineCv) { g.cv = engineCv; g.engineCv = engineCv; }');
const letter = body.indexOf('AiApplyFormat.letter(');
const fitAfter = body.indexOf('CvPolish.jobscanFit(', restore);
const phrasesAfter = body.indexOf('CvPolish.adPhrases(', restore);
const keepAfter = body.indexOf('AiApplyFormat.keepSections(', restore);
t('prepareDocumentText restores the engine CV (the case this guards)', restore > 0);
t('jobscanFit runs after the engine CV is restored', fitAfter > restore);
t('the ad\'s skills go on before jobscanFit', phrasesAfter > restore && phrasesAfter < fitAfter);
t('the kept sections come back before jobscanFit', keepAfter > restore && keepAfter < fitAfter);
t('the letter is built from the finished CV', letter > fitAfter);
t('the finished CV stays the engine CV for later passes', /g\.engineCv = g\.cv;/.test(body.slice(fitAfter, letter)));
// The page path keeps its order.
const c = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
const a = c.indexOf('CvPolish.adPhrases(cvTextOut'), k = c.indexOf('AiApplyFormat.keepSections(cvTextOut'), j = c.indexOf('CvPolish.jobscanFit(cvTextOut');
t('the page path still runs adPhrases -> keepSections -> jobscanFit', a > 0 && a < k && k < j);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
