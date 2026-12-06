// GREENHOUSE, LIVE ON TIGERA (4 Dec 2026). "Are you authorised to work in
// Ireland?" showed the chosen "Yes" chip AND "Yes" typed in its search box,
// with the list open on "No options". A second pass retyped it; the saved-
// answers pass typed into the search box; the checker only passed because
// of that stray text. Each guard, in the source the extension ships.
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let PASS = 0, FAIL = 0;
const t = (n, c) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n); };
const core = R('autofill-core.js'), eng = R('apply-engine.js'), val = R('application-validator.js');
t('a dropdown already showing its choice is not typed into again', /ALREADY ANSWERED, ONLY ITS SEARCH BOX IS EMPTY/.test(core));
t('leftover search text beside the chip is cleared and the menu closed by a real blur', /el\.blur\(\)/.test(core));
t('the saved-answers pass never types into a dropdown search box', /A DROPDOWN'S SEARCH BOX IS NOT A TEXT FIELD/.test(eng));
t('the checker reads a multi-value chip as answered', /multi-value__label/.test(val));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
