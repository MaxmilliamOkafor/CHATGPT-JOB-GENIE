// ANOTHER TOOL'S PANEL IS NOT THE FORM.
//
// McKesson Workday (Senior Data Platform Engineer, 13 Dec 2026): on the
// "Forgot Password" page, Jobright's boxes sat on <body> beside Workday's
// form: #ua-drawer with a hidden CV upload (#ua-resume-file), a CSV upload
// and a job-URL box, plus #ua-fab and #ua-ats. Their upload boxes made the
// page look like an application form, so Apply for me filled the email in
// as a form field and never pressed Reset Password: no reset email came.
// Jobright's boxes are now another tool's panel, in both copies of the rule.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');

const fn = (src, name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return '';
};
const PAGE = '<body><div id="wd-root"><form><h2>Forgot Password</h2>'
  + '<label for="input-6">Email Address*</label><input type="text" data-automation-id="email" id="input-6">'
  + '<div class="WOPT"><div id="ua-note">kept: a page box named ua-</div></div>'
  + '<div role="button" aria-label="Reset Password" data-automation-id="click_filter"></div>'
  + '<button type="submit" data-automation-id="resetPasswordButton">Reset Password</button></form></div>'
  + '<div id="ua-fab" style="display:none"></div>'
  + '<div id="ua-drawer"><div class="ua-body"><div class="ua-sec">'
  + '<input type="file" id="ua-resume-file" style="display:none"><input type="file" id="ua-csv">'
  + '<input type="text" id="ua-url" placeholder="Paste job URL..."></div></div></div>'
  + '<div id="ua-ats"><button>Autofill</button></div></body>';

for (const file of ['autofill-core.js', 'document-attachments.js']) {
  const src = fs.readFileSync(path.join(DIR, file), 'utf8');
  const name = (src.match(/const FOREIGN_UI_NAME = (\/.*\/[a-z]*);/) || [])[1];
  const body = fn(src, 'isForeignUi');
  t(file + ': has the rule', !!name && !!body, 'missing');
  if (!name || !body) continue;
  const run = (old) => {
    const w = new JSDOM(PAGE).window;
    const code = old ? body.replace(/\n\s*\/\/ Jobright's own boxes[\s\S]*?return true;\n/, '\n') : body;
    const isForeignUi = new Function('window', 'const FOREIGN_UI_NAME = ' + name + '; const _foreignTop = new WeakMap();\n' + code + '\nreturn isForeignUi;')(w);
    const q = (s) => w.document.querySelector(s);
    return { q, isForeignUi, own: Array.from(w.document.querySelectorAll('input')).filter((el) => !isForeignUi(el)).map((el) => el.id) };
  };
  const now = run(false);
  t(file + ': Jobright\'s hidden CV upload is its panel', now.isForeignUi(now.q('#ua-resume-file')), 'read as the page');
  t(file + ': ...and its CSV upload and URL box', now.isForeignUi(now.q('#ua-csv')) && now.isForeignUi(now.q('#ua-url')), 'read as the page');
  t(file + ': ...and its Autofill box', now.isForeignUi(now.q('#ua-ats button')), 'read as the page');
  t(file + ': the page keeps only Workday\'s email box', JSON.stringify(now.own) === '["input-6"]', JSON.stringify(now.own));
  t(file + ': Workday\'s Reset Password stays the page\'s', !now.isForeignUi(now.q('[data-automation-id="click_filter"]')) && !now.isForeignUi(now.q('[data-automation-id="resetPasswordButton"]')), 'foreign');
  t(file + ': a ua- box inside the page is still the page', !now.isForeignUi(now.q('#ua-note')), 'foreign');
  const old = run(true);
  t(file + ': ...the old rule read the uploads as the page (the McKesson bug)', old.own.includes('ua-resume-file') && old.own.includes('ua-csv'), JSON.stringify(old.own));
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
