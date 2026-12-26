// PRIMARK, SMARTRECRUITERS, 13 DEC 2026. The one-click form's Next button
// is an <spl-button>, not a <button>. Job Genie found no Next and no
// Submit and still reported "Filled and checked on the final page. Review
// it and press Submit." on page one, with Experience, Education and the
// screening questions still ahead.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'apply-engine.js'), 'utf8');
const m = /const CLICKABLE = '([^']+)'/.exec(src);
t('SmartRecruiters <spl-button> counts as a button', m && m[1].split(',').includes('spl-button'), m && m[1]);
const { JSDOM } = require('jsdom');
const doc = new JSDOM('<body><footer><oc-button type="primary"><spl-button type="primary"><span>Next</span></spl-button></oc-button></footer></body>').window.document;
t('...so the Next of the one-click form is found', doc.querySelectorAll(m[1]).length === 1 && doc.querySelector(m[1]).textContent.trim() === 'Next', 'not found');
const i = src.indexOf("const state = needs || k.written.some((w) => w.required) ? 'needs-you' : 'ready';");
const guard = src.lastIndexOf('if (!needs && !k.finalPage && !findNext())', i);
t('a page with no Next and no Submit is never called the final page', guard > 0 && i - guard < 1800 && /state: 'needs-you'/.test(src.slice(guard, i)), 'still ready');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
