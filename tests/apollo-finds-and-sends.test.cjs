// APOLLO FOUND PEOPLE AND NOTHING WAS SENT.
//
// Reproduced in Chromium against a stand-in Apollo, each ending with no
// follow-up:
//   - "Acme AI" on the posting is "Acme" in Apollo, so every person was
//     rejected as another employer;
//   - after "Access email" the address showed in a popup, or beside a
//     personal address, and neither was read;
//   - a verified badge carried its word in a tooltip or an SVG title, so the
//     address was treated as unverified and never sent on its own.
// And the safety rules still hold: another firm's address, a personal
// mailbox and the signed-in account's own address are never taken.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP apollo-finds-and-sends: jsdom not installed'); process.exit(0); }
const root = path.join(__dirname, '..');
vm.runInThisContext(fs.readFileSync(path.join(root, 'contact-enrichment.js'), 'utf8'));
const B = require('../apollo-browser.js');

function page(html) {
  const dom = new JSDOM('<nav><a href="#/people">People</a> max.okafor@gmail.com</nav>' + html, { url: 'https://app.apollo.io/#/people?page=1&qKeywords=Acme' });
  global.document = dom.window.document; global.location = dom.window.location;
  global.getComputedStyle = dom.window.getComputedStyle;
  dom.window.HTMLElement.prototype.getClientRects = function () { return [{}]; };
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  return dom;
}
const grid = (email) => `<div role="treegrid"><div role="row"><div role="columnheader">Name</div><div role="columnheader">Job title</div>
  <div role="columnheader">Company</div><div role="columnheader">Emails</div><div role="columnheader">Location</div></div>
  <div role="row"><div role="gridcell"><a href="#/people/p1">Aoife Byrne</a></div><div role="gridcell">Technical Recruiter</div>
  <div role="gridcell"><a href="#/organizations/acme">Acme</a></div><div role="gridcell">${email}</div><div role="gridcell">Dublin, Ireland</div></div></div>`;
const ctx = (extra) => Object.assign({ company: 'Acme AI', title: 'Platform Engineer', location: 'Dublin, Ireland', url: 'https://job-boards.greenhouse.io/acmeai/jobs/77' }, extra);

test('the work address is taken from beside a personal one, with its verified badge', () => {
  page(grid('aoife.byrne@acme.ai <svg><title>Verified email</title></svg> aoife@gmail.com'));
  const p = B.pageStep('snapshot', { domain: 'acme.ai' }).rows[0];
  assert.equal(p.email, 'aoife.byrne@acme.ai');
  assert.equal(p.verified, true);
});

test('an unverified badge is never read as verified', () => {
  page(grid('aoife.byrne@acme.ai <span data-tooltip="Unverified">?</span>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].verified, false);
});

test('"Access email" with an icon is still the reveal control; phone is not', () => {
  page(grid('<button><i></i>Access email</button>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].canReveal, true);
  page(grid('<button>Access Mobile</button>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].canReveal, false);
});

test('after the click, the address in the popup is read, never the account\'s own', () => {
  page(grid('<button>Access email</button>') + '<div data-radix-popper-content-wrapper><div role="dialog">aoife.byrne@acme.ai <span title="Verified">ok</span> aoife.home@gmail.com</div></div>'
    + '<div role="menu">max.okafor@gmail.com</div>');
  const p = B.pageStep('snapshot', { revealing: '#/people/p1' }).rows[0];
  assert.equal(p.email, 'aoife.byrne@acme.ai');
  assert.equal(p.verified, true);
  // Without a reveal in progress, a popup is not read at all.
  assert.equal(B.pageStep('snapshot', {}).rows[0].email, '');
});

test('a popup holding only someone else\'s address is not taken', () => {
  page(grid('<button>Access email</button>') + '<div role="dialog">max.okafor@gmail.com</div>');
  assert.equal(B.pageStep('snapshot', { revealing: '#/people/p1' }).rows[0].email, '');
});

test('"Acme AI" on the posting matches "Acme" in Apollo; "Acme Robotics" does not', () => {
  const rows = [{ id: 'a', name: 'Aoife Byrne', title: 'Technical Recruiter', company: 'Acme', location: 'Dublin, Ireland' },
    { id: 'b', name: 'Ben Ross', title: 'Technical Recruiter', company: 'Acme Robotics', location: 'Dublin, Ireland' }];
  assert.deepEqual(B.rank(rows, ctx()).map(p => p.id), ['a']);
  assert.deepEqual(B.rank(rows, ctx({ company: 'Acme' })).map(p => p.id), ['a']);
});

test('a near-match name is used only with an address carrying the employer\'s name', () => {
  const p = { id: 'a', name: 'Aoife Byrne', title: 'Technical Recruiter', company: 'Acme', location: 'Dublin, Ireland', loose: true, verified: true, verificationStatus: 'verified' };
  assert.equal(B.resultFor({ ...p, email: 'aoife.byrne@acme.ai' }, ctx()).email, 'aoife.byrne@acme.ai');
  assert.equal(B.resultFor({ ...p, email: 'aoife.byrne@zenith.com' }, ctx()), null);
  assert.equal(B.resultFor({ ...p, email: 'aoife.byrne@acme.ai' }, ctx({ domain: 'other.com' })), null);
  assert.equal(B.resultFor({ ...p, email: 'aoife@gmail.com' }, ctx()), null);
});

test('lookups wait their turn instead of being refused as busy', () => {
  const src = fs.readFileSync(path.join(root, 'apollo-browser.js'), 'utf8');
  assert.doesNotMatch(src, /if \(active\) return fail\('apollo-busy'\)/);
  assert.match(src, /const task = turn\.then\(/);
});

test('a general inbox standing in for a recipient never stops the lookup', () => {
  const pop = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
  const enrich = pop.slice(pop.indexOf('  async followupEnrich() {'), pop.indexOf('  apolloLookupMessage(reason) {'));
  assert.match(enrich, /if \(this\.followupToTaken\(\)\) return '';/);
  assert.doesNotMatch(enrich, /followupTo'\)\?\.value\.trim\(\)\) return/);
});

test('a send Gmail refused, or the spam guard held, is never reported as sent', () => {
  const pop = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
  const auto = pop.slice(pop.indexOf('  async autoSendFollowup() {'), pop.indexOf('  async followupEnrichmentState() {'));
  assert.match(auto, /const sent = await this\.followupSend\(\{ test: false \}\);[\s\S]{0,200}sent\.state === 'skipped'[\s\S]{0,200}sent\.state !== 'sent'/);
});

test('a checkbox column with no heading does not shift the name into the wrong cell', () => {
  page(`<div role="treegrid"><div role="row"><div role="columnheader">Name</div><div role="columnheader">Job title</div>
    <div role="columnheader">Company</div><div role="columnheader">Emails</div><div role="columnheader">Location</div></div>
    <div role="row"><div role="gridcell"><input type="checkbox"></div><div role="gridcell"><a href="#/people/p1">Aoife Byrne</a></div><div role="gridcell">Technical Recruiter</div>
    <div role="gridcell"><a href="#/organizations/acme">Acme</a></div><div role="gridcell">aoife.byrne@acme.ai</div><div role="gridcell">Dublin, Ireland</div></div></div>`);
  const p = B.pageStep('snapshot', {}).rows[0];
  assert.deepEqual([p.name, p.title, p.company, p.email, p.location], ['Aoife Byrne', 'Technical Recruiter', 'Acme', 'aoife.byrne@acme.ai', 'Dublin, Ireland']);
});

test('headings are read by meaning: Title, Organization, Work email', () => {
  page(grid('aoife.byrne@acme.ai').replace('>Job title<', '>Title<').replace('>Company<', '>Organization<').replace('>Emails<', '>Work email<'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].email, 'aoife.byrne@acme.ai');
});

test('"Access email" is clicked for the checked person even after Apollo rewrites its address', () => {
  page(grid('<button>Access email</button>'));
  const p = B.pageStep('snapshot', {}).rows[0];
  let clicked = 0;
  document.querySelector('[role="gridcell"] button').addEventListener('click', () => clicked++);
  assert.equal(B.pageStep('reveal', { ...p, query: 'https://app.apollo.io/#/people?qKeywords=Acme&personTitles[]=Recruiter' }).clicked, true);
  assert.equal(clicked, 1);
});

// From a real Apollo table (Alarm.com): the addresses were on screen with
// Apollo's envelope-and-tick icon, and the follow-up still was not sent.
test('Apollo\'s envelope-and-tick icon counts as verified; a warning icon does not', () => {
  page(grid('<i class="zp-icon mdi mdi-email-check-outline"></i><span>aoife.byrne@acme.ai</span>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].verified, true);
  page(grid('<i class="zp-icon mdi mdi-email-alert-outline"></i><span>aoife.byrne@acme.ai</span>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].verified, false);
});

test('an icon with no words is hovered and its tooltip read', () => {
  const dom = page(grid('<svg class="zp-icon"><path d="M1 1"></path></svg><span>aoife.byrne@acme.ai</span>'));
  document.querySelector('svg').addEventListener('mouseover', () => {
    const tip = dom.window.document.createElement('div'); tip.setAttribute('role', 'tooltip'); tip.textContent = 'Verified'; document.body.appendChild(tip);
  });
  // Before the hover: shown by Apollo at the employer with no warning, but not
  // explicitly marked, so the tooltip is still read.
  assert.equal(B.pageStep('snapshot', {}).rows[0].verificationStatus, 'shown-by-apollo');
  assert.equal(B.pageStep('hover', { id: '#/people/p1' }).hovered, true);
  const after = B.pageStep('snapshot', { hovering: '#/people/p1' }).rows[0];
  assert.equal(after.verified, true); assert.equal(after.verificationStatus, 'verified');
});

test('a tooltip that says unverified keeps it unverified', () => {
  const dom = page(grid('<svg class="zp-icon"></svg><span>aoife.byrne@acme.ai</span>'));
  document.querySelector('svg').addEventListener('mouseover', () => {
    const tip = dom.window.document.createElement('div'); tip.setAttribute('role', 'tooltip'); tip.textContent = 'Unverified email'; document.body.appendChild(tip);
  });
  B.pageStep('hover', { id: '#/people/p1' });
  assert.equal(B.pageStep('snapshot', { hovering: '#/people/p1' }).rows[0].verified, false);
});

test('a known person is read even after Apollo rewrites its address', () => {
  page(grid('aoife.byrne@acme.ai'));
  const q = 'https://app.apollo.io/#/people?qKeywords=Other&personTitles[]=Recruiter';
  assert.equal(B.pageStep('snapshot', { query: q }).ready, false);
  assert.equal(B.pageStep('snapshot', { query: q, person: '#/people/p1' }).rows[0].email, 'aoife.byrne@acme.ai');
});

test('searching stops with time left to read and reveal the email', () => {
  const src = fs.readFileSync(path.join(root, 'apollo-browser.js'), 'utf8');
  assert.match(src, /const searchUntil = deadline - 45000;/);
  assert.match(src, /if \(Date\.now\(\) >= searchUntil\) break;/);
  // Credits are spent only on someone better than the best already found.
  // Credits go only on someone better: the preferred role (hiring manager first), then the score.
  assert.match(src, /if \(results\.length && byPreference\(ctx\)\(candidate, \[\.\.\.results\]\.sort\(byPreference\(ctx\)\)\[0\]\) >= 0\) continue;/);
});

test('"Remote - US", "Hybrid (USA)" and "Remote - Ireland" name their country', () => {
  const E = global.ContactEnrichment;
  assert.equal(E.countryOf('Remote - US'), 'united states');
  assert.equal(E.countryOf('Hybrid (USA)'), 'united states');
  assert.equal(E.countryOf('Remote - Ireland'), 'ireland');
  assert.equal(E.countryOf('Tysons, VA'), 'united states');
  assert.equal(E.countryOf('Remote'), '');
});

// From the user's own Apollo: every email sits behind "Access email", the
// verified mark is an icon with no readable name, and some accounts ask to
// confirm. One credit, on the best match, and the address is used.
test('an address Apollo shows at the employer, with no warning, is good to send', () => {
  page(grid('<svg class="zp_k3"><path d="M1 1"></path></svg><span class="zp_q7">aoife.byrne@acme.ai</span>'));
  const p = B.pageStep('snapshot', {}).rows[0];
  assert.equal(p.verified, true);
  page(grid('<span>aoife.byrne@gmail.com</span>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].verified, false);
  page(grid('<span title="Risky email">aoife.byrne@acme.ai</span>'));
  assert.equal(B.pageStep('snapshot', {}).rows[0].verified, false);
});
test('Apollo\'s own column labels and "/#/people/" links are read', () => {
  page(`<div role="grid"><div role="row" aria-rowindex="2"><div role="cell" data-id="contact.name"><a href="/#/people/p9">Tallulah Axinn</a></div>
    <div role="cell" data-id="contact.job_title">Data Science Manager</div><div role="cell" data-id="contact.account"><a href="#/organizations/s">Shift Technology</a><button>Save</button></div>
    <div role="cell" data-id="contact.emails"><a href="mailto:tallulah.axinn@shift-technology.com"><svg></svg></a></div></div></div>`);
  const p = B.pageStep('snapshot', {}).rows[0];
  assert.deepEqual([p.name, p.title, p.company, p.email], ['Tallulah Axinn', 'Data Science Manager', 'Shift Technology', 'tallulah.axinn@shift-technology.com']);
});
test('Apollo\'s confirm popup is pressed once after Access email, never an upgrade popup', () => {
  const dom = page(grid('<button>Access email</button>') + '<div role="dialog"><p>Access email? This uses 1 credit.</p><button id="ok">Confirm</button></div>'
    + '<div role="dialog"><p>Upgrade your plan to get more credits</p><button id="up">Continue</button></div>');
  let ok = 0, up = 0;
  document.getElementById('ok').addEventListener('click', () => ok++);
  document.getElementById('up').addEventListener('click', () => up++);
  globalThis.__jgConfirmed = new Set();
  B.pageStep('snapshot', { revealing: '#/people/p1' });
  B.pageStep('snapshot', { revealing: '#/people/p1' });
  assert.equal(ok, 1); assert.equal(up, 0);
  // Without a reveal in progress, no popup is ever pressed.
  globalThis.__jgConfirmed = new Set();
  B.pageStep('snapshot', {});
  assert.equal(ok, 1);
});
test('one credit per job, on the best match', () => {
  const src = fs.readFileSync(path.join(root, 'apollo-browser.js'), 'utf8');
  assert.match(src, /if \(!already && \(!candidate\.canReveal \|\| revealed\.length >= 1\)\) continue;/);
});
