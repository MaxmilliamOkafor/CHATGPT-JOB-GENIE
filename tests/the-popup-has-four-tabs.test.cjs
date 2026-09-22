// THE POPUP HAS FOUR TABS, AND EVERY CONTROL IT MOVES EXISTS.
//
// popup-navigation.js builds Apply / Documents / Follow-up / Settings by
// moving existing elements, so a selector that no longer matches would
// silently leave a control behind on no tab at all. Every one it moves is
// checked against popup.html here, and the load order is pinned: it has to
// run after popup.js has bound its listeners.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
const nav = fs.readFileSync(path.join(DIR, 'popup-navigation.js'), 'utf8');

console.log('LOAD ORDER');
t('  popup-navigation.js loads after popup.js',
  html.indexOf('src="popup.js"') > 0 && html.indexOf('src="popup-navigation.js"') > html.indexOf('src="popup.js"'), '');
t('  the tab styles are linked', /href="popup-tabs\.css"/.test(html), '');

console.log('\nEVERY ELEMENT IT MOVES IS IN THE PAGE');
const ids = [...nav.matchAll(/\$\('#([A-Za-z][\w-]*)'/g)].map((m) => m[1]);
const classes = [...nav.matchAll(/\$\('\.([A-Za-z][\w-]*)'/g)].map((m) => m[1]);
for (const id of [...new Set(ids)].filter((x) => !x.startsWith('jg'))) t('  #' + id, html.includes('id="' + id + '"'), 'missing from popup.html');
for (const c of [...new Set(classes)]) t('  .' + c, new RegExp('class="[^"]*\\b' + c + '\\b').test(html), 'missing from popup.html');
for (const title of ['recipient', 'message template', 'is this working', 'gmail connection', 'contact lookup']) {
  t('  follow-up card "' + title + '"', new RegExp('fu-card-title">' + title, 'i').test(html), '');
}

console.log('\nTHE FOUR TABS');
for (const tab of ['Apply', 'Documents', 'Follow-up', 'Settings']) t('  ' + tab, nav.includes("'" + tab + "'"), '');
t('  Quick Extract, AI Extract and Skill Gap fold into Tailor', /boost\.hidden = true/.test(nav), '');
t('  an edit to the preview rebuilds the DOCX', /t\.buildDocxArtifact\(\)/.test(nav), '');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
