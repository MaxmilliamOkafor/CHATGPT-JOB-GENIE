// OTHER TOOLS' PANELS ARE NEVER TOUCHED.
//
// LazyApply, OptimHire, Jobright and the like put their own panels into
// the application page, often inside a shadow root. Job Genie's field
// scanner searched shadow roots too, so it typed your name into LazyApply's
// own text box (tests/e2e/side-by-side-with-other-tools shows it in a real
// browser). One rule, isForeignUi, keeps every fill, click, attach and
// unhide out of them; it lives in autofill-core.js and
// document-attachments.js and the two copies must be the same.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const block = (src) => src.slice(src.indexOf("  // OTHER TOOLS' PANELS ARE NOT THE APPLICATION."), src.indexOf('    return false;\n  }\n', src.indexOf('function isForeignUi(el)')) + 20);
const core = read('autofill-core.js'), att = read('document-attachments.js');
t('the rule is the same in both files', block(core) === block(att) && block(core).length > 500, 'differs');
t('the field scanner skips other tools\' panels and their shadow roots', /if \(isForeignUi\(el\)\) continue;/.test(core) && /shadowRoot && !isForeignUi\(all\[i\]\.shadowRoot\)/.test(core), 'missing');
t('the attach never picks an upload field in another tool\'s panel', /filter\(\(el\) => !isForeignUi\(el\)\)\s*\.filter\(\(el\) => \(shadowHost\(el\) \? outerKind\(el\) === kind : matches\(el\)\)\)/.test(att), 'missing');
t('the apply engine never clicks a button in one', /C\(\)\.isForeignUi\(x\)/.test(read('apply-engine.js')) && /foreign\(el\)/.test(read('apply-engine.js')), 'missing');
t('the Workday engine skips them too', /const qa = \(s, root\) => \{ try \{ return Array\.from\(\(root \|\| document\)\.querySelectorAll\(s\)\)\.filter\(notForeign\);/.test(read('workday-engine.js')), 'missing');
const content = read('content.js');
t('the page script never unhides, or clicks "Attach" or "Upload" in, another tool\'s panel', (content.match(/notForeignUi/g) || []).length >= 5, (content.match(/notForeignUi/g) || []).length);
t('the waiting attach and the backup attach skip them', /A\.isForeignUi && A\.isForeignUi\(el\)/.test(read('pending-attach.js')) && /A\.isForeignUi && A\.isForeignUi\(el\)/.test(read('popup.js')), 'missing');
for (const name of ['LazyApply', 'lazy-apply', 'OptimHire', 'Jobright', 'Simplify']) {
  const re = new RegExp((core.match(/const FOREIGN_UI_NAME = \/(.+)\/i;/) || [])[1], 'i');
  t('"' + name + '" is recognised', re.test(name), re.source.slice(0, 60));
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
