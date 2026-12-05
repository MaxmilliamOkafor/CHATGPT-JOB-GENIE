// The light redesign (v3.11): a paper-white popup with a brand band, tabs
// with icons, white cards on a grey page and one accent.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = R('popup-revamp.css'), nav = R('popup-navigation.js'), html = R('popup.html');
t('the page is light, the cards white', /--d-bg: #f3f4f8/.test(css) && /--d-s1: #ffffff/.test(css) && /color-scheme: light/.test(css));
t('one accent colour', /--d-acc: #5b5bf0/.test(css));
t('every tab carries a line icon', /TAB_ICONS\[id\]/.test(nav) && ['apply', 'docs', 'followup', 'settings'].every((k) => new RegExp('\\b' + k + ": '<").test(nav)));
t('a Settings page title sits beside the back button, never under it', /\.jg-back \+ h2\.jg-group-title:not\(#jgNone\) \{[^}]*padding: 0 0 0 44px/.test(css));
t('status pills share one style (soft fill, no outline)', /\.jg-conn-state:not\(#jgNone\) \{[^}]*box-shadow: none/.test(css));
t('off switches stay visible on white', /:not\(:checked\)[^{]*\{ background: #8f95aa/.test(css));
t('disabled buttons have one readable look', /button:disabled:not\(#jgNone\)[^{]*\{[^}]*color: #5f647a/.test(css));
t('the Activity icon has room before its word', /\.audit-btn:not\(#jgNone\) \{ padding: 0 14px 0 30px/.test(css));
t('More tools labels use sentence case', /Open dashboard/.test(html) && />Bulk apply</.test(html) && />Daily job search</.test(html));
t('no emoji in the new stylesheet', !/[\u{1F300}-\u{1FAFF}]/u.test(css));
console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0);
