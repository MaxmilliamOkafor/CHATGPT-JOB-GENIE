// THE FOLLOW-UP REACHES A PERSON, OUT OF YOUR WAY.
//
// From the recordings of 2 Nov (AlphaSense, Manager, IT Service Delivery):
//   - after "Access email", Apollo showed its "access emails on LinkedIn:
//     Continue" pop-up; Job Genie pressed Continue, the Apollo tab became
//     LinkedIn's feed, and no email went;
//   - two "sending your follow-up" tabs opened for the one job;
//   - those tabs and Apollo's sat in your tab bar;
//   - the cover letter listed the LinkedIn link twice;
//   - the summary named "accuracy" as a strength beside ISO 27001.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }

function apolloPage(html) {
  const dom = new JSDOM(html, { url: 'https://app.apollo.io/#/people?page=1&qKeywords=AlphaSense' });
  global.document = dom.window.document; global.location = dom.window.location;
  global.getComputedStyle = dom.window.getComputedStyle;
  dom.window.HTMLElement.prototype.getClientRects = function () { return this.hidden ? [] : [{}]; };
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  return dom;
}
const ROW = `<div role="treegrid"><div role="row"><div role="columnheader">Name</div><div role="columnheader">Job title</div>
  <div role="columnheader">Company</div><div role="columnheader">Emails</div><div role="columnheader">Location</div></div>
  <div role="row"><div role="cell"><a href="#/people/p1">Aoife Byrne</a></div><div role="cell">Technical Recruiter</div>
  <div role="cell"><a href="#/organizations/as">AlphaSense</a></div><div role="cell"><button>Access email</button></div><div role="cell">London, United Kingdom</div></div></div>`;

test('Apollo\'s LinkedIn pop-up is never confirmed', { skip: !JSDOM }, () => {
  vm.runInThisContext(read('contact-enrichment.js'));
  const B = require('../apollo-browser.js');
  const dom = apolloPage(ROW + `<div role="dialog"><p>Access emails anywhere: find contact info on LinkedIn with the Apollo Chrome extension.</p>
    <button id="go">Continue</button></div>`);
  let clicked = false;
  dom.window.document.getElementById('go').addEventListener('click', () => { clicked = true; });
  globalThis.__jgConfirmed = new Set();
  B.pageStep('snapshot', { query: 'AlphaSense', revealing: '#/people/p1', domain: 'alpha-sense.com' });
  assert.equal(clicked, false);
});

test('...while Apollo\'s own "use a credit to access this email" is', { skip: !JSDOM }, () => {
  const B = require('../apollo-browser.js');
  const dom = apolloPage(ROW + `<div role="dialog"><p>Accessing this email uses 1 credit.</p><button id="ok">Access email</button></div>`);
  let clicked = false;
  dom.window.document.getElementById('ok').addEventListener('click', () => { clicked = true; });
  globalThis.__jgConfirmed = new Set();
  B.pageStep('snapshot', { query: 'AlphaSense', revealing: '#/people/p1', domain: 'alpha-sense.com' });
  assert.equal(clicked, true);
});

test('one follow-up per job: the waiting one is reused, not a second tab', () => {
  const src = read('popup.js');
  assert.match(src, /if \(!runnerOpen\) await this\.openRunner\(/);
  assert.match(src, /id = prior;/);
});

test('the follow-up and Apollo open in Job Genie\'s minimised window', async () => {
  const made = [];
  global.chrome = {
    storage: { session: { get: async () => ({}), set: async () => {} } },
    windows: { create: async (o) => { made.push(o); return { id: 5, tabs: [{ id: 50 }] }; }, get: async () => ({ id: 5 }) },
    tabs: { create: async () => { throw new Error('a tab in your tab bar'); } },
  };
  const Q = require('../quiet-tab.js');
  const tab = await Q.open('https://app.apollo.io/#/people');
  assert.equal(tab.id, 50);
  assert.equal(made[0].state, 'minimized');
  assert.equal(made[0].focused, false);
  assert.match(read('apollo-browser.js'), /root\.QuietTab\.open\(/);
  assert.match(read('popup.html'), /quiet-tab\.js/);
  assert.match(read('background.js'), /importScripts\('quiet-tab\.js'\)/);
});

test('the cover letter writes each header line once', () => {
  global.window = global;
  const P = require('../cv-polish.js');
  const letter = ['Maxmilliam Okafor', 'Dublin, Ireland', 'maxokafordev@gmail.com',
    'https://linkedin.com/in/maxokafor', 'https://linkedin.com/in/maxokafor', '2 November 2026', '',
    'Dear Hiring Team,', '', 'I am applying for the Manager, IT Service Delivery role at AlphaSense. At Accenture, I closed all but three gaps found in an ISO 27001 pre-audit.',
    '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
  const out = P.polishLetter(letter, { jobTitle: 'Manager, IT Service Delivery', company: 'AlphaSense', location: 'Dublin, Ireland' });
  assert.equal(out.split('linkedin.com/in/maxokafor').length - 1, 1, out);
});

test('the summary never names a trait as a strength', () => {
  const src = read('supabase/functions/_shared/summaryShape.ts');
  const NOT = new RegExp(src.match(/const NOT_A_STRENGTH = \/(.+)\/i;/)[1], 'i');
  for (const w of ['accuracy', 'Attention to detail', 'communication', 'quality', 'policy']) assert.ok(NOT.test(w), w);
  for (const w of ['ISO 27001', 'Incident Management', 'ITIL', 'Kubernetes', 'Vendor Management']) assert.ok(!NOT.test(w), w);
  assert.match(src, /if \(NOT_A_STRENGTH\.test\(term\)\) continue;/);
});

test('the CV lists only skills the profile or the work shows', () => {
  global.window = global;
  require('../keyword-taxonomy.js');
  const P = require('../cv-polish.js');
  const cv = ['Maxmilliam Okafor', 'Manager, IT Service Delivery', '', 'PROFESSIONAL EXPERIENCE',
    'Accenture | Senior Software Engineer', '• Led incident management for 40 services, cutting mean time to restore by 35%.',
    '• Closed all but three gaps found in an ISO 27001 pre-audit using Python and Terraform.', '',
    'TECHNICAL SKILLS', 'Programming: Python, TypeScript, Terraform',
    'Domain: Agile, Scrum, ITIL, Major Incident Management, Intune, Equipment Lifecycle, Device Management, Vendor Management',
    'Languages: English, Igbo', '', 'EDUCATION', 'BSc Computer Science'].join('\n');
  const profileText = 'Skills: Python, TypeScript, Terraform, Agile, Scrum, ITIL, Vendor Management. '
    + 'Software engineer with eight years across Meta, SolimHealth, Accenture and Citigroup, building data platforms and cloud architecture.';
  const { text, changes } = P.polishCv(cv, { profileText, company: 'AlphaSense' });
  for (const gone of ['Intune', 'Equipment Lifecycle', 'Device Management']) assert.ok(!text.includes(gone), gone + '\n' + text);
  for (const kept of ['Python', 'ITIL', 'Major Incident Management', 'Vendor Management', 'Igbo']) assert.ok(text.includes(kept), kept + '\n' + text);
  assert.ok(changes.includes('unbacked skill'));
  // With no profile to judge by, nothing is cut.
  assert.ok(P.polishCv(cv, { company: 'AlphaSense' }).text.includes('Intune'));
});
