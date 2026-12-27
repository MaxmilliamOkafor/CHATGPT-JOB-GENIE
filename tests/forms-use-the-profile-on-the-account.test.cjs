// Forms are filled from the profile on the account (27 Dec 2026). A line
// corrected on the website stayed wrong in forms, and the old CV file with
// it, until the popup was opened.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const ROOT = process.env.JG_DIR || path.resolve(__dirname, '..');

const OLD = 'Integrated FLUX Kontext with MongoDB for memory reconstruction.';
const NEW = 'Built memory reconstruction on MongoDB.';
const role = (b) => [{ company: 'Solim Health', bullets: [b] }];
const row = (o) => Object.assign({ user_id: 'u1', first_name: 'Max', professional_experience: role(NEW), cv_file_path: 'u1/new.pdf', cv_file_name: 'CV.pdf', openai_api_key: 'k' }, o);

function env(over, answer) {
  const store = Object.assign({
    ats_session: { access_token: 'A', refresh_token: 'R', user: { id: 'u1' } },
    ats_profile: { user_id: 'u1', first_name: 'Max', professional_experience: role(OLD), cv_file_path: 'u1/old.pdf', only_here: 1 },
    jg_profile_cv: { path: 'u1/old.pdf', name: 'CV.pdf', mime: 'application/pdf', base64: 'b2xk' },
  }, over);
  const calls = [];
  global.chrome = { storage: { local: {
    get: (k, cb) => { const o = {}; [].concat(k).forEach((x) => { if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); }); cb(o); },
    set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); if (cb) cb(); },
  } } };
  global.fetch = async (url, o) => {
    calls.push(url);
    if (/auth\/v1\/token/.test(url)) return { ok: true, status: 200, json: async () => ({ access_token: 'B', refresh_token: 'R2' }) };
    if (/rest\/v1\/profiles/.test(url)) return answer(o.headers.Authorization);
    return { ok: true, status: 200, headers: { get: () => 'application/pdf' }, arrayBuffer: async () => Uint8Array.from(Buffer.from('new')).buffer };
  };
  const f = path.join(ROOT, 'profile-cv.js');
  delete require.cache[require.resolve(f)];
  return { P: require(f), store, calls };
}
const ok = (o) => ({ ok: true, status: 200, json: async () => [row(o)] });
const no = (status) => ({ ok: false, status, json: async () => ({}) });

test('a line corrected on the website reaches the forms without the popup', async () => {
  const { P, store } = env({}, () => ok());
  await P.refreshSavedProfile();
  const s = JSON.stringify(store.ats_profile);
  assert.ok(s.includes(NEW) && !/kontext/i.test(s), s);
  assert.strictEqual(store.ats_profile.only_here, 1);
  assert.ok(!('openai_api_key' in store.ats_profile), 'a key was kept in the browser');
});
test('the CV replaced on the website is the one sent', async () => {
  const { P } = env({}, () => ok());
  const r = await P.getProfileCv();
  assert.strictEqual(r.path, 'u1/new.pdf');
  assert.strictEqual(Buffer.from(r.base64, 'base64').toString(), 'new');
});
test('a server that does not answer leaves the saved profile and CV in use', async () => {
  const { P, store } = env({}, () => no(500));
  assert.strictEqual((await P.getProfileCv()).path, 'u1/old.pdf');
  assert.ok(JSON.stringify(store.ats_profile).includes(OLD));
  const e = env({}, () => ({ ok: true, status: 200, json: async () => [] }));
  await e.P.refreshSavedProfile();
  assert.strictEqual(e.store.ats_profile.first_name, 'Max');
});
test('an expired sign-in is renewed once, at the start only', async () => {
  const answer = (a) => (a === 'Bearer B' ? ok() : no(401));
  let e = env({}, answer);
  assert.strictEqual(await e.P.refreshSavedProfile({ renew: true }), true);
  assert.strictEqual(e.store.ats_session.access_token, 'B');
  assert.strictEqual(e.calls.filter((u) => /token/.test(u)).length, 1);
  // When a renewed sign-in was just stored, it is never renewed again (no loop).
  e = env({}, answer);
  assert.strictEqual(await e.P.refreshSavedProfile({ renew: false }), false);
  assert.ok(!e.calls.some((u) => /token/.test(u)));
});
test('a sign-in the popup renewed meanwhile is used, not renewed twice', async () => {
  let e;
  e = env({}, (a) => {
    if (a === 'Bearer B') return ok();
    e.store.ats_session = { access_token: 'B', refresh_token: 'R2', user: { id: 'u1' } };
    return no(401);
  });
  assert.strictEqual(await e.P.refreshSavedProfile({ renew: true }), true);
  assert.ok(!e.calls.some((u) => /token/.test(u)));
});
test('it is not asked again within the time given, nor when signed out', async () => {
  let e = env({ jg_profile_at: Date.now() - 1000 }, () => ok());
  await e.P.refreshSavedProfile({ maxAgeMs: 600000 });
  assert.strictEqual(e.calls.length, 0);
  e = env({ ats_session: null }, () => ok());
  await e.P.refreshSavedProfile();
  assert.strictEqual(e.calls.length, 0);
});
test('another account\'s profile is replaced, not mixed in', async () => {
  const { P, store } = env({}, () => ok({ user_id: 'u2' }));
  await P.refreshSavedProfile();
  assert.ok(!('only_here' in store.ats_profile));
});
test('the background reads it at start and when the sign-in is renewed', () => {
  const bg = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
  assert.ok(/freshProfile\(true\);\s*\n\s*chrome\.storage\.onChanged\.addListener\(\(c, area\) => \{ if \(area === 'local' && c\.ats_session && c\.ats_session\.newValue\) freshProfile\(\); \}\)/.test(bg));
});
