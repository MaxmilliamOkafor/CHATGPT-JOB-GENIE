// THE AUDIT NEVER KEEPS A SECRET, AND SHOWS EACH THING ONCE.
//
// The audit log (audit-log.js) is written by every part of Job Genie and
// the audit page (audit.js) exports all of it in one file, to be read or
// shared to fix a problem. A password, token, API key or a file's
// contents must never be in either, and an event recorded both in the
// audit log and in an older record is shown once.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
let store = {};
global.chrome = { runtime: { getManifest: () => ({ version: '9.9.9' }) }, storage: { local: {
  get: (k, cb) => { const r = k === null ? Object.assign({}, store) : Object.fromEntries([].concat(k).filter((x) => x in store).map((x) => [x, store[x]])); if (cb) cb(r); return Promise.resolve(r); },
  set: (o, cb) => { Object.assign(store, o); if (cb) cb(); return Promise.resolve(); } }, onChanged: { addListener() {} } } };
const A = require(path.join(__dirname, '..', 'audit-log.js'));
const P = require(path.join(__dirname, '..', 'audit.js'));

const r = A.redact({ password: 'hunter2', note: 'ok', auth: { access_token: 'abc' }, h: 'Bearer abc.def', k: 'sk-ABCDEFGHIJKLMNOP', jwt: 'eyJhbGciOiJIUzI1NiJ9.x', long: 'x'.repeat(2000) });
t('a password, token, bearer header, API key and session token are hidden', r.password === '[hidden]' && r.auth.access_token === '[hidden]' && r.h === '[hidden]' && r.k === '[hidden]' && r.jwt === '[hidden]' && r.note === 'ok', JSON.stringify(r).slice(0, 200));
t('a long value is cut, with its length', /\.\.\. \(2000 chars\)$/.test(r.long), r.long.slice(-30));
const c = P.clean({ cvDocx: 'UEsDB' + 'A'.repeat(5000), profile: { first_name: 'Max', openai_api_key: 'sk-x' }, cv: 'Max Okafor\nPROFESSIONAL SUMMARY' });
t('file contents are replaced by their size', /^\[file data, \d+ KB, not included\]$/.test(c.cvDocx), c.cvDocx.slice(0, 60));
t('...the profile stays, its key does not', c.profile.first_name === 'Max' && c.profile.openai_api_key === '[hidden]', JSON.stringify(c.profile));
t('...and the CV text stays', /PROFESSIONAL SUMMARY/.test(c.cv), c.cv);
t('a stored login, session or Gmail token is hidden whole', ['jg_ats_account', 'ats_session', 'followup_oauth_token', 'enrichment_config', 'workday_password'].every((k) => P.SECRET_STORE.test(k)) && !P.SECRET_STORE.test('ats_profile'), 'pattern');

(async () => {
  const now = Date.now();
  store = { jg_audit: [{ at: now, level: 'success', where: 'background', area: 'apply', what: 'Application submitted and confirmed by the site', details: { posting: 'https://x/jobs/1' } }],
    jg_submitted: { 'https://x/jobs/1': now - 5000, 'https://x/jobs/2': now - 9000 } };
  const { entries } = await P.load();
  const subs = entries.filter((e) => /submitted and confirmed/.test(e.what));
  t('an event in both the audit log and an older record is shown once', subs.length === 2 && subs.filter((e) => e.details.posting === 'https://x/jobs/1').length === 1, JSON.stringify(subs.map((e) => e.details.posting)));
  const g = P.problems([{ at: 1, level: 'error', where: 'page', area: 'x', what: 'failed on job 123' }, { at: 2, level: 'error', where: 'page', area: 'x', what: 'failed on job 456' }]);
  t('the same problem with different numbers is grouped', g.length === 1 && g[0].n === 2, JSON.stringify(g));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
