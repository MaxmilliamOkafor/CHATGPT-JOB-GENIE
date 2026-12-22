// THE POPUP SCREENS READ A+ (3.13.74).
//
// The 22 Dec grading found eight things a reader trips on: Recent jobs listed
// Datadog twice, once as "… | Datadog Careers"; the Email page named Apollo
// as the recruiter finder though LeadOcean and Flow AI are asked first; the
// menu said "Recruiter email" and the page "Email"; tailoring sat indented
// under a switch it does not depend on, whose help said "nothing happens";
// the chosen follow-up template looked like the others; "5 answers saved"
// never said which; the driving licence read "Ask me on each form" though
// the profile says Yes; the letter preview signed "Kind regards," under a
// letter that ends "Warm regards,"; the CSV tool looked unlike its row mates.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.JG_ROOT || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function cleanJobTitle() {
  const src = read('popup.js');
  const i = src.indexOf('static cleanJobTitle(');
  assert.ok(i > 0, 'popup.js has no cleanJobTitle');
  const body = src.slice(src.indexOf('{', i), src.indexOf('\n  }\n', i) + 4);
  return new Function('title', 'company', body.slice(1, -2));
}

test('a careers-site suffix is not part of a job title', () => {
  const f = cleanJobTitle();
  assert.equal(f('Enterprise Sales Engineer – UK/Ireland | Datadog Careers', 'Datadog'), 'Enterprise Sales Engineer – UK/Ireland');
  assert.equal(f('Job Application for Lead Data Analyst at Jump Trading', 'Jump Trading'), 'Lead Data Analyst');
  assert.equal(f('Sales Engineer | Zscaler', 'Zscaler'), 'Sales Engineer');
  assert.equal(f('Engineer | Python', 'Acme'), 'Engineer | Python', 'a real title with a bar is kept');
  assert.equal(f('Solutions Architect', 'Rubrik'), 'Solutions Architect');
});

test('Recent jobs lists one row per job, dashes or suffix aside', () => {
  const src = read('popup.js');
  assert.match(src, /map\(\(h\) => Object\.assign\(\{\}, h, \{ title: ATSTailor\.cleanJobTitle\(h\.title, h\.company\) \}\)\)/);
  assert.match(src, /replace\(\/\[\\u2013\\u2014\]\/g, '-'\)/);
  assert.match(src, /title: ATSTailor\.cleanJobTitle\(job\.title, job\.company\)/);
});

test('the Email page says who finds the recruiter, in the order used', () => {
  const html = read('popup.html');
  assert.match(html, /asks LeadOcean, then\s+Flow AI/);
  assert.match(html, />Backup provider</);
  assert.match(read('contact-enrichment.js'), /Used only when LeadOcean and Flow AI find nobody/);
  assert.match(read('popup-navigation.js'), /section\('Recruiter email', settings\)/);
  assert.doesNotMatch(read('popup-navigation.js'), /section\('Email', settings\)/);
});

test('Automation: tailoring is its own row and the help is true', () => {
  const html = read('popup.html');
  assert.doesNotMatch(html, /When it is off, nothing happens until you press a button/);
  assert.doesNotMatch(html, /autofill-sub-setting" id="autoTailorRow"/);
  assert.doesNotMatch(html, /💼/);
  assert.match(read('popup-revamp.css'), /#autoTailorRow \{ margin-left: 0 !important; padding-left: 0 !important; border-left: 0 !important; \}/);
  assert.match(read('popup-aplus.js'), /Fills the LinkedIn Easy Apply form open in this tab once\./);
});

test('the chosen follow-up template stands out', () => {
  const css = read('popup-revamp.css');
  const last = css.lastIndexOf('.jg-seg-wrap:not(#jgNone) button[aria-pressed="true"]');
  assert.ok(last > css.lastIndexOf('html body .jg-seg-wrap button[aria-pressed="true"]'), 'the accent rule comes last');
  assert.match(css.slice(last), /box-shadow: inset 0 0 0 1\.5px #5b5bf0/);
});

test('saved answers are listed, each with Remove', () => {
  const nav = read('popup-navigation.js');
  assert.match(nav, /savedList\.id = 'jgSavedAnswers'/);
  assert.match(nav, /'Remove the saved answer to: ' \+ q/);
  assert.match(nav, /answers\.append\(aHead, aHelp, tally, savedList,/);
});

test('the driving licence reads the website profile', () => {
  assert.match(read('popup.js'), /drivers_license: \['driving_license'/);
});

test('the letter preview signs off as your letters do', () => {
  const ls = read('letter-style.js');
  assert.match(ls, /text: profileClose \|\| 'Kind regards,'/);
  assert.match(ls, /warm regards/);
});

test('More tools: the CSV tool is a row, the dashboard says why Lovable', () => {
  const nav = read('popup-navigation.js');
  assert.match(nav, /row\.id = 'jgCsvRow'/);
  assert.match(nav, /sum\.style\.setProperty\('display', 'none', 'important'\)/);
  assert.match(read('popup-revamp.css'), /\.bulk-panel input\[type="file"\]::file-selector-button/);
  assert.match(nav, /Your dashboard is private, so it opens in Lovable, where you are signed in\./);
});
