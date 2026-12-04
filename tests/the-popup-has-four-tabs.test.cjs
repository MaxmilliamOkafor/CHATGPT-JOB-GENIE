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

console.log('\nNO CARD IS LEFT BEHIND UNDER THE TABS');
// 11 Nov: the LeadOcean and Flow cards were never moved, so they sat in a
// dropdown inside a dropdown below every tab. Every card in the follow-up
// panel must be one the navigation moves by its title.
const moved = [...nav.matchAll(/card\('([^']+)'\)/g)].map((m) => m[1]);
const titles = [...html.matchAll(/fu-card-title">([^<]+)/g)].map((m) => m[1].trim().toLowerCase());
for (const title of titles) t('  "' + title + '" is moved to a tab', moved.some((m) => title.startsWith(m)), 'no card(...) call for it in popup-navigation.js');
t('  Settings opens with the Connections list', /section\('Connections', settings\)/.test(nav) && /settings\.prepend\(jump\)/.test(nav), '');
t('  each connection row goes to its card', /goTo\(key\)/.test(nav) && /leadocean: loCard, flow: flowCard, gmail: gmailCard/.test(nav), '');
t('  the Follow-up tab shows who finds the person', /connList\(\['leadocean', 'flow', 'gmail'\]\)/.test(nav), '');
t('  LeadOcean shows its recent activity', html.includes('id="leadOceanActivity"'), '');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
