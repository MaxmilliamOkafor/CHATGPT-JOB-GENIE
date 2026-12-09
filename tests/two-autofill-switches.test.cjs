// TWO AUTOFILL SWITCHES: AI ATS PAGE AUTOFILL AND LINKEDIN EASY APPLY.
//
// Four switches (page autofill, Easy Apply, auto-advance, auto-submit)
// became two at the owner's request. The LinkedIn one moves fill, advance
// and submit together, asks once before arming a submit, and a mixed
// state from before the merge is cleared rather than silently armed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const rowOf = (id) => { const i = html.indexOf('id="' + id + '"'); return html.slice(html.lastIndexOf('<div class="setting-row', i), i); };
t('"Fill application forms automatically" is shown', /Fill application forms automatically/.test(html) && !/hidden/.test(rowOf('autofillEnabledToggle')), '');
t('"LinkedIn Easy Apply Autofill" is shown', /LinkedIn Easy Apply Autofill/.test(html) && !/hidden/.test(rowOf('linkedinAutofillToggle')), '');
t('the auto-advance switch is folded in', /<div class="setting-row autofill-setting" hidden>/.test(rowOf('linkedinAutoAdvanceToggle')), rowOf('linkedinAutoAdvanceToggle'));
t('the auto-submit switch is folded in', /<div class="setting-row autofill-setting" hidden>/.test(rowOf('linkedinAutoSubmitToggle')), '');
const li = js.slice(js.indexOf("getElementById('linkedinAutofillToggle')?.addEventListener"), js.indexOf("getElementById('linkedinAutoAdvanceToggle')?.addEventListener"));
t('the LinkedIn switch sets fill, advance and submit together',
  /linkedin_autofill_enabled: enabled/.test(li) && /linkedin_autoadvance_enabled: enabled/.test(li) && /linkedin_autosubmit_enabled: enabled/.test(li), li);
t('...asks once before it can submit', /confirm\(/.test(li), '');
t('a mixed state from before is cleared, not armed', /const liAll = /.test(js) && /linkedin_autosubmit_enabled: false/.test(js.slice(js.indexOf('const liAll = '), js.indexOf('const liAll = ') + 600)), '');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
