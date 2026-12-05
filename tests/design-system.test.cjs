// The popup's look comes from one design system (popup-design.css), loaded
// last, with its own font, one accent and no emoji icons in Settings.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n           >> ' + info : '')); } };
const html = read('popup.html');
const css = read('popup-design.css');
const nav = read('popup-navigation.js');
const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
t('popup-revamp.css is the last stylesheet, right after popup-design.css', links.slice(-2).join(',') === 'popup-design.css,popup-revamp.css', links.join(', '));
t('the font is bundled with the extension', fs.existsSync(path.join(root, 'fonts/Inter.woff2')) && /url\("fonts\/Inter\.woff2"\)/.test(css));
t('one accent colour', /--d-acc: #5b5bf0/.test(css) && !/#4f46e5/i.test(css));
t('no emoji icons left in the Settings rows', !/class="setting-icon"/.test(html));
t('Settings has one level of navigation (a list, not a second tab bar)', /jump\.hidden = true/.test(nav) && /'jg-conn jg-nav'/.test(nav));
t('a hidden letter-style row stays hidden under the grid layout', /\.ls-row\[style\*="display: none"\]/.test(css));
t('job titles are never cut short in Recent jobs', !/history-item-title[^}]*text-overflow: ellipsis/.test(css.split('round 5')[1] || ''));
t('screening answers saved as true/false show as Yes/No', /true\|yes\|y/.test(read('popup.js')));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
