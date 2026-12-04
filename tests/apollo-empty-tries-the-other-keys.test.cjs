// APOLLO EMPTY IS NOT THE END OF THE LOOKUP.
//
// "Apollo showed no usable work email for the best match after one
// credit" ended the contact lookup, with Apollo used through the browser,
// even when a Hunter, ContactOut or Closely key was saved. Now the other
// keys are tried next, and Apollo's own API is skipped (the same data,
// another credit). With no other key saved, Apollo's answer stands.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const loadCjs = (f) => { const fs = require('fs'), path = require('path'), Module = require('module');
  const file = path.join(__dirname, '..', f); const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)); m._compile(fs.readFileSync(file, 'utf8'), file); return m.exports; };
let STORE = {};
let APOLLO = { ok: false, results: [], reason: 'no-usable-email' };
global.chrome = { runtime: { id: 'test', lastError: null, sendMessage: (m, cb) => cb(APOLLO) }, storage: { local: {
  get: (keys, cb) => { const out = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in STORE) out[k] = STORE[k]; }); cb(out); },
  set: (obj, cb) => { Object.assign(STORE, obj); cb && cb(); },
  remove: (keys, cb) => { (Array.isArray(keys) ? keys : [keys]).forEach((k) => delete STORE[k]); cb && cb(); } } } };
let CALLS = [];
const reply = (status, json) => ({ ok: status >= 200 && status < 300, status, json: async () => json });
global.fetch = async (url) => { CALLS.push(url); if (/api\.hunter\.io/.test(url)) return reply(200, { data: { organization: 'New Relic', emails: [
  { first_name: 'Aoife', last_name: 'Byrne', position: 'Technical Recruiter', value: 'aoife.byrne@newrelic.com', confidence: 91 }] } });
  return reply(200, {}); };
const E = loadCjs('contact-enrichment.js');
const ctx = { company: 'New Relic', title: 'Lead Accountant', location: 'Atlanta, GA', domain: 'newrelic.com' };

(async () => {
  STORE = {}; await E.saveConfig({ enabled: true, provider: 'apollo-browser' });
  let r = await E.findContacts(ctx);
  t('no other key saved: Apollo\'s answer stands', !r.ok && r.reason === 'no-usable-email' && !CALLS.length, JSON.stringify(r) + ' ' + CALLS.join(','));

  await E.saveKey('hunter', { apiKey: 'hunter-key' });
  await E.saveKey('apollo', { apiKey: 'apollo-key' });
  CALLS = [];
  r = await E.findContacts(ctx);
  t('Apollo empty: Hunter is tried and finds the recruiter', r.ok && r.results[0] && r.results[0].email === 'aoife.byrne@newrelic.com', JSON.stringify(r).slice(0, 300));
  t('...Apollo\'s own API is not asked again for the same empty answer', !CALLS.some((u) => /apollo\.io/.test(u)), CALLS.join(' | '));
  t('...and the result says Apollo came first', r.afterApollo === 'no-usable-email', r.afterApollo);

  APOLLO = { ok: true, results: [{ email: 'jane@newrelic.com', name: 'Jane', score: 9 }] };
  CALLS = [];
  r = await E.findContacts(ctx);
  t('Apollo finds someone: nothing else is asked, no credits spent', r.ok && r.results[0].email === 'jane@newrelic.com' && !CALLS.length, CALLS.join(','));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
