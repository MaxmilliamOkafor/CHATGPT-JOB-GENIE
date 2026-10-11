const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP apollo-browser: jsdom not installed'); process.exit(0); }
const root = path.join(__dirname, '..');
vm.runInThisContext(fs.readFileSync(path.join(root, 'contact-enrichment.js'), 'utf8'));
const B = require('../apollo-browser.js');
const E = global.ContactEnrichment;
const ctx = { company: 'Acme', title: 'Platform Engineer', location: 'Dublin, Ireland', domain: 'acme.test', url: 'https://jobs.acme.test/123' };
function page(html, hash = '#/people?page=1&qKeywords=Acme%20recruiter') {
  const dom = new JSDOM(html, { url: 'https://app.apollo.io/' + hash });
  global.document = dom.window.document; global.location = dom.window.location;
  global.getComputedStyle = dom.window.getComputedStyle;
  dom.window.HTMLElement.prototype.getClientRects = function () { return this.hidden ? [] : [{}]; };
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  return dom;
}
const row = (email = '<button>Access email</button>') => `<div role="treegrid"><div role="row">
  <div role="columnheader">Name</div><div role="columnheader">Job title</div><div role="columnheader">Company</div><div role="columnheader">Emails</div><div role="columnheader">Location</div>
  </div><div role="row"><div role="cell"><a href="#/people/person1">Aoife Byrne</a></div><div role="cell">Technical Recruiter</div>
  <div role="cell"><a href="#/organizations/acme"><img></a><a href="#/organizations/acme">Acme</a></div><div role="cell">${email}</div><div role="cell">Dublin, Ireland</div></div></div>`;

test('live-style treegrid preserves name, employer, location and exact reveal control', () => {
  page(row() + '<p>account-owner@unrelated.test</p><button>Access Mobile</button>');
  const result = B.pageStep('snapshot', { query: 'Acme recruiter' });
  assert.equal(result.rows.length, 1); const p = result.rows[0];
  assert.equal(p.company, 'Acme'); assert.equal(p.location, 'Dublin, Ireland'); assert.equal(p.email, '');
  let clicked = 0;
  document.querySelector('[role="cell"] button').addEventListener('click', () => clicked++);
  assert.equal(B.pageStep('reveal', { ...p, name: 'Someone Else' }).reason, 'apollo-contact-changed');
  assert.equal(clicked, 0);
  assert.equal(B.pageStep('reveal', p).clicked, true); assert.equal(clicked, 1);
});
test('unknown column layout stops instead of borrowing emails from elsewhere', () => {
  page(row().replace('Job title</div>', 'Unknown column</div>'));
  assert.equal(B.pageStep('snapshot').ready, false);
});
test('nested gridcells are not counted as duplicate columns', () => {
  page(row());
  for (const cell of document.querySelectorAll('[role="cell"]')) {
    const inner = document.createElement('div'); inner.setAttribute('role', 'gridcell');
    while (cell.firstChild) inner.appendChild(cell.firstChild);
    cell.appendChild(inner);
  }
  const p = B.pageStep('snapshot').rows[0];
  assert.equal(p.name, 'Aoife Byrne'); assert.equal(p.company, 'Acme'); assert.equal(p.title, 'Technical Recruiter');
});
test('search URLs use employer keywords and role-title filters', () => {
  for (const url of B.searchUrls(ctx)) {
    const query = new URLSearchParams(new URL(url).hash.split('?')[1]);
    // The employer's website when it is known, its name otherwise.
    if (query.getAll('qOrganizationDomainsList[]').length) assert.deepEqual(query.getAll('qOrganizationDomainsList[]'), ['acme.test']);
    else assert.equal(query.get('qKeywords'), 'Acme');
    assert(query.getAll('personTitles[]').length);
  }
});
test('verification and ambiguous emails are never invented', () => {
  page(row('a@acme.test <span title="Unverified">Unverified</span>'));
  assert.equal(B.pageStep('snapshot').rows[0].verified, false);
  page(row('a@acme.test b@acme.test'));
  assert.equal(B.pageStep('snapshot').rows[0].email, '');
  page(row('a@acme.test <span title="Verified">Verified</span>'));
  assert.equal(B.pageStep('snapshot').rows[0].verified, true);
});
test('login, human verification and exhausted credits stop without clicking', () => {
  for (const [html, reason] of [['<input type="password">', 'apollo-login-required'],
    ['<p>Verify you are human</p>', 'apollo-verification-required'], ['<p>Not enough credits</p>', 'apollo-credits-required']]) {
    page(html); assert.equal(B.pageStep('snapshot').reason, reason);
  }
});
test('ranking rejects wrong company and specialism, and prefers matching geography', () => {
  const p = { id: '1', company: 'Acme', name: 'Aoife Byrne', title: 'Technical Recruiter', location: 'Dublin, Ireland' };
  const ranked = B.rank([p, { ...p, id: '2', location: 'Dublin, Ohio, United States' },
    { ...p, id: '3', company: 'Another Firm' }, { ...p, id: '4', title: 'Sales Recruiter' },
    { ...p, id: '5', title: 'Engineering Manager' }], ctx);
  assert.deepEqual(ranked.map(p => p.id), ['1', '5', '2']);
  assert.equal(B.resultFor({ ...p, email: 'person@gmail.com' }, ctx), null);
  assert.equal(B.resultFor({ ...p, email: 'person@other.test' }, ctx), null);
  assert.equal(B.resultFor({ ...p, email: 'employee123@acme.test' }, ctx).firstName, 'Aoife');
  assert.notEqual(B.jobKey(ctx), B.jobKey({ ...ctx, location: 'London, UK' }));
});
// Equally good people: one credit buys the address, and a second is spent
// only on someone better matched than the one already found.
test('worker spends a credit only when it buys a better match, caches and closes only owned tab', async () => {
  let store = {}, created = 0, closed = [], revealed = [], url = '';
  const people = [1, 2, 3].map(n => ({ id: '#/people/' + n, name: 'Person ' + n, company: 'Acme', title: 'Technical Recruiter', location: 'Dublin, Ireland', canReveal: true }));
  global.chrome = { storage: { local: {
    get: (keys, cb) => { const result = typeof keys === 'string' ? { [keys]: store[keys] } : Object.fromEntries(keys.map(k => [k, store[k]])); cb?.(result); return Promise.resolve(result); },
    set: (obj, cb) => { Object.assign(store, obj); cb?.(); return Promise.resolve(); }
  } }, tabs: {
    create: async p => { created++; url = p.url; assert.equal(p.active, false); return { id: 91 }; },
    get: async () => ({ url, status: 'complete' }), update: async (_, p) => { url = p.url; },
    remove: async id => { closed.push(id); }
  }, scripting: { executeScript: async ({ args }) => {
    if (args[0] === 'reveal') { revealed.push(args[1].id); return [{ result: { clicked: true } }]; }
    return [{ result: { ready: true, rows: people.map(p => ({ ...p, email: revealed.includes(p.id) ? 'person' + p.id.slice(-1) + '@acme.test' : '', verified: true })) } }];
  } } };
  const result = await B.lookup(ctx);
  assert.equal(result.results.length, 1); assert.equal(revealed.length, 1); assert.deepEqual(closed, [91]);
  await B.lookup(ctx); assert.equal(created, 1); assert.equal(revealed.length, 1);
  await E.saveConfig({ enabled: false }); assert.equal((await B.lookup(ctx)).reason, 'disabled');
});
test('no-key result reaches automatic recipient selection with its first name', async () => {
  await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  let sent = 0;
  chrome.runtime = { sendMessage: (message, cb) => {
    sent++; assert.equal(message.action, 'JG_APOLLO_BROWSER_LOOKUP');
    cb({ ok: true, source: 'apollo-browser', results: [{ name: 'Aoife Byrne', firstName: 'Aoife',
      company: 'Acme', title: 'Technical Recruiter', email: 'employee123@acme.test', source: 'apollo-browser', verified: false }] });
  } };
  const selected = await E.bestEmail(ctx);
  assert.equal(selected.email, 'employee123@acme.test'); assert.equal(selected.firstName, 'Aoife');
  assert.equal(selected.requiresReview, true); assert.equal(selected.verified, false);
  const published = await E.findContacts({ ...ctx, pageEmails: ['hiring@acme.test'] });
  assert.equal(published.source, 'job-page'); assert.equal(sent, 1);
  chrome.scripting.executeScript = async () => [{ result: { reason: 'apollo-login-required' } }];
  // The recruiter found above would be reused for another Acme job; forget
  // them so this checks what a sign-in page does to a real search.
  await chrome.storage.local.set({ [B.PEOPLE]: {} });
  const blocked = await B.lookup({ ...ctx, jobId: 'different-job' });
  assert.equal(blocked.reason, 'apollo-login-required');
});
