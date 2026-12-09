// The "needs your answer" card never covers the form's own Save and
// Continue button (AVEVA Workday, 6 Dec 2026: 340 px card, 457 px window).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
global.window = global; global.document = { addEventListener() {}, querySelectorAll: () => [] };
eval(fs.readFileSync(path.join(__dirname, '..', 'field-guide.js'), 'utf8'));
const G = global.JGFieldGuide;
const R = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const left = 800 - 16 - 340;
t('the card rises above Save and Continue', G.clearBottom([R(640, 400, 140, 40)], 457, left) === 457 - 400 + 12, G.clearBottom([R(640, 400, 140, 40)], 457, left));
t('a button outside its corner leaves it at 16 px', G.clearBottom([R(20, 400, 140, 40)], 457, left) === 16);
t('a button high on the page is no footer', G.clearBottom([R(640, 60, 140, 40)], 457, left) === 16);
t('an off-screen button is ignored', G.clearBottom([R(640, 900, 140, 40)], 457, left) === 16);
t('the card code places itself on every refresh', /render\(items\);\s*\n\s*placeClear\(\);/.test(fs.readFileSync(path.join(__dirname, '..', 'field-guide.js'), 'utf8')));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
