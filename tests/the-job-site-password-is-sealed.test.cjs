// The job-site password Apply for me signs in with is stored encrypted
// (AES-GCM, a key the browser will not export), opened only for the run,
// and one saved in plain text by an earlier version is sealed on first read.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
if (!globalThis.crypto) globalThis.crypto = require('crypto').webcrypto;
const store = {};
globalThis.chrome = { storage: { local: {
  get: async (keys) => { const o = {}; for (const k of [].concat(keys)) if (k in store) o[k] = JSON.parse(JSON.stringify(store[k])); return o; },
  set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); },
  remove: async (keys) => { for (const k of [].concat(keys)) delete store[k]; },
} } };
const V = require('../vault.js');
const keys = new Map();
V._setKeyStore({ get: async (id) => keys.get(id) || null, put: async (id, k) => { keys.set(id, k); } });
(async () => {
  await V.saveAccount('max@example.com', 'Str0ng!Pass#1');
  const raw = JSON.stringify(store.jg_ats_account);
  t('the password is not in storage', !/Str0ng/.test(raw) && !('password' in store.jg_ats_account), raw);
  t('...it is sealed', V.isSealed(store.jg_ats_account.sealed));
  t('the email stays readable', store.jg_ats_account.email === 'max@example.com');
  const k = keys.get('account-v1');
  t('the key cannot be exported', k && k.extractable === false && k.algorithm.name === 'AES-GCM' && k.algorithm.length === 256);
  const a = await V.loadAccount();
  t('it opens for the run', a.email === 'max@example.com' && a.password === 'Str0ng!Pass#1' && !a.unreadable);
  const s1 = await V.seal('same'), s2 = await V.seal('same');
  t('each seal is different (a fresh IV)', s1.ct !== s2.ct && s1.iv !== s2.iv);
  const bad = Object.assign({}, store.jg_ats_account.sealed, { ct: Buffer.from('tampered-data-123').toString('base64') });
  t('a changed one does not open', (await V.open(bad)) === null);

  store.jg_ats_account = { email: 'old@example.com', password: 'PlainOld#2024' };
  const b = await V.loadAccount();
  t('a plain-text one from before still works', b.password === 'PlainOld#2024');
  t('...and is sealed on that first read', V.isSealed(store.jg_ats_account.sealed) && !/PlainOld/.test(JSON.stringify(store)));

  delete store.jg_ats_account;
  Object.assign(store, { workday_email: 'wd@example.com', workday_password: 'Wd#Pass2024', workday_verify_password: 'Wd#Pass2024' });
  const c = await V.loadAccount();
  t('the old Workday login becomes the one job-site login', c.email === 'wd@example.com' && c.password === 'Wd#Pass2024');
  t('...with no plain copy left', !('workday_password' in store) && !('workday_verify_password' in store) && !/Wd#Pass/.test(JSON.stringify(store)));

  keys.clear(); V._setKeyStore({ get: async (id) => keys.get(id) || null, put: async (id, kk) => { keys.set(id, kk); } });
  const d = await V.loadAccount();
  t('a lost key says so, never a wrong password', d.unreadable === true && d.password === '');

  const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  t('Apply for me opens it only for the run', /global\.JGVault\.loadAccount\(\)/.test(src('apply-driver.js')));
  t('...and says when it cannot be read', /saved job-site password could not be read/.test(src('apply-engine.js')));
  t('Settings saves it sealed', /JGVault\.saveAccount\(e, pw\.value\)/.test(src('apply-for-me-ui.js')) && !/jg_ats_account: \{ email: e, password/.test(src('apply-for-me-ui.js')));
  t('the old Workday box saves it sealed too', /JGVault\.saveAccount\(email, password\)/.test(src('popup.js')) && !/workday_password: password/.test(src('popup.js')) && !/workday_password: message\.password/.test(src('background.js')));
  t('the worker seals one left in plain text', /importScripts\('vault\.js'\)/.test(src('background.js')));
  t('the debug panel hides it', /'jg_ats_account'/.test(src('debug-settings.js')));
  t('the popup loads it before Apply for me', src('popup.html').indexOf('vault.js') > 0 && src('popup.html').indexOf('vault.js') < src('popup.html').indexOf('apply-driver.js'));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
