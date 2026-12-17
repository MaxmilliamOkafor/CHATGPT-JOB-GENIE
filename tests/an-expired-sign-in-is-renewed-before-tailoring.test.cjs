// AN EXPIRED SIGN-IN IS RENEWED BEFORE TAILORING.
//
// Reported 17 Dec 2026 (2K Sr. Data Analyst, Greenhouse): the sign-in token
// lasts an hour and only the popup renewed it. A job opened later failed with
// "Could not load profile" and the banner stayed on "Working on it". Now the
// page renews the token first, uses another tab's newer token when its own
// renewal is refused, falls back to the saved profile, and says why it stopped.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const a = src.indexOf('function _jwtExp'), b = src.indexOf('function updateBanner(');
t('content.js renews the sign-in', a > 0 && b > a, 'no freshSession');
const jwt = (exp) => 'h.' + Buffer.from(JSON.stringify({ exp })).toString('base64').replace(/=+$/, '') + '.s';
const now = Math.floor(Date.now() / 1000);
async function run(session, store, fetchImpl) {
  const ctx = { Date, JSON, console: { log() {}, warn() {} }, atob: (s) => Buffer.from(s, 'base64').toString('binary'), SUPABASE_URL: 'https://x', SUPABASE_ANON_KEY: 'k', fetch: fetchImpl,
    chrome: { storage: { local: { get: (k, cb) => cb({ ats_session: store.s }), set: (o, cb) => { store.s = o.ats_session; cb && cb(); } } } } };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) + '\nthis.f = freshSession;', ctx);
  return ctx.f(session);
}
(async () => {
  if (a < 0) return done();
  const valid = { access_token: jwt(now + 3000), refresh_token: 'r1', user: { id: 'u' } };
  let calls = 0;
  const ok = async () => { calls++; return { ok: true, json: async () => ({ access_token: jwt(now + 3600), refresh_token: 'r2' }) }; };
  let s = await run(valid, { s: valid }, ok);
  t('a valid token is kept, no renewal', s === valid && calls === 0, calls);
  const old = { access_token: jwt(now - 9000), refresh_token: 'r1', user: { id: 'u' } };
  const store = { s: old };
  s = await run(old, store, ok);
  t('an expired token is renewed', s.refresh_token === 'r2' && s.user.id === 'u', JSON.stringify(s));
  t('the renewed sign-in is saved for other tabs', store.s.refresh_token === 'r2', JSON.stringify(store.s));
  const newer = { access_token: jwt(now + 3500), refresh_token: 'r9', user: { id: 'u' } };
  calls = 0;
  s = await run(old, { s: newer }, ok);
  t("another tab's newer token is used without a second renewal", s === newer && calls === 0, calls);
  const st2 = { s: old };
  s = await run(old, st2, async () => { st2.s = newer; return { ok: false, status: 400 }; });
  t('a refused renewal falls back to the newest saved sign-in', s === newer, JSON.stringify(s));
  s = await run(old, { s: old }, async () => { throw new Error('offline'); });
  t('offline: the old sign-in is returned, nothing thrown', s === old, JSON.stringify(s));
  const uses = (src.match(/await freshSession\(/g) || []).length;
  t('all three tailoring paths renew first', uses >= 3, uses);
  t('the saved profile stands in when the server refuses it', /profileRes\.ok \? null : await new Promise/.test(src), 'no fallback');
  t('a stopped run never leaves "Working on it" on screen', /Job Genie could not reach your profile/.test(src) && /Tailoring did not finish/.test(src), 'no banner');
  done();
})();
function done() { console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0); }
