// The profile CV for LinkedIn Easy Apply (profile-cv.js) and the popup's
// refusal to tailor a LinkedIn job (20 Dec 2026). Max: "easy apply jobs
// shouldn't be tailored, just attach my current CV on my profile".
const fs = require('fs'), path = require('path'), assert = require('assert');
let failed = 0; const t = async (n, f) => { try { await f(); console.log('PASS  ' + n); } catch (e) { failed++; console.log('FAIL  ' + n + '  ' + e.message); } };
const ROOT = path.resolve(__dirname, '..');

function env(store, routes) {
  const calls = [];
  global.chrome = { storage: { local: {
    get: (k, cb) => { const o = {}; [].concat(k).forEach((x) => { if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); }); cb(o); },
    set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); cb && cb(); },
  } } };
  global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
  global.fetch = async (url, opt) => {
    calls.push({ url, auth: opt && opt.headers && opt.headers.Authorization, method: (opt && opt.method) || 'GET' });
    for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt);
    return { ok: false, status: 404, headers: { get: () => null } };
  };
  delete require.cache[require.resolve(path.join(ROOT, 'profile-cv.js'))];
  return { P: require(path.join(ROOT, 'profile-cv.js')), calls };
}
const file = (bytes, type) => ({ ok: true, status: 200, headers: { get: () => type }, arrayBuffer: async () => Uint8Array.from(Buffer.from(bytes)).buffer });

(async () => {
  await t('the file on the profile is downloaded as it is and kept', async () => {
    const store = { ats_session: { access_token: 'A', refresh_token: 'R', user: { id: 'u1' } }, ats_profile: { cv_file_path: 'u1/9.pdf', cv_file_name: 'Maxmilliam_Okafor_CV.pdf' } };
    const { P, calls } = env(store, [[/storage\/v1\/object\/cvs\/u1\/9\.pdf$/, () => file('%PDF-1.4 x', 'application/pdf')]]);
    const r = await P.getProfileCv();
    assert.strictEqual(r.ok, true); assert.strictEqual(r.name, 'Maxmilliam_Okafor_CV.pdf'); assert.strictEqual(r.mime, 'application/pdf');
    assert.strictEqual(Buffer.from(r.base64, 'base64').toString(), '%PDF-1.4 x');
    assert.strictEqual(store.jg_profile_cv.path, 'u1/9.pdf');
    const r2 = await P.getProfileCv();
    assert.strictEqual(r2.from, 'cache'); assert.strictEqual(calls.filter((c) => /storage\/v1/.test(c.url)).length, 1, 'downloaded twice');
  });
  await t('a new upload on the website replaces the kept copy', async () => {
    const store = { ats_session: { access_token: 'A', user: { id: 'u1' } }, ats_profile: { cv_file_path: 'u1/10.pdf', cv_file_name: 'New_CV.pdf' },
      jg_profile_cv: { path: 'u1/9.pdf', name: 'Old.pdf', mime: 'application/pdf', base64: 'eA==' } };
    const { P } = env(store, [[/cvs\/u1\/10\.pdf$/, () => file('%PDF-new', 'application/octet-stream')]]);
    const r = await P.getProfileCv();
    assert.strictEqual(r.name, 'New_CV.pdf'); assert.strictEqual(r.mime, 'application/pdf'); assert.strictEqual(r.from, 'profile');
  });
  await t('an expired sign-in is renewed once and saved', async () => {
    const store = { ats_session: { access_token: 'OLD', refresh_token: 'R', user: { id: 'u1' } }, ats_profile: { cv_file_path: 'u1/9.pdf', cv_file_name: 'CV.pdf' } };
    const { P, calls } = env(store, [
      [/auth\/v1\/token/, () => ({ ok: true, json: async () => ({ access_token: 'NEW', refresh_token: 'R2' }) })],
      [/cvs\/u1\/9\.pdf$/, (u, o) => o.headers.Authorization === 'Bearer NEW' ? file('%PDF', 'application/pdf') : { ok: false, status: 400, headers: { get: () => null } }],
    ]);
    const r = await P.getProfileCv();
    assert.strictEqual(r.ok, true); assert.strictEqual(store.ats_session.access_token, 'NEW'); assert.strictEqual(store.ats_session.refresh_token, 'R2');
    assert.strictEqual(calls.filter((c) => /token/.test(c.url)).length, 1);
  });
  await t('the path is read from the profile row when the cached profile lacks it', async () => {
    const store = { ats_session: { access_token: 'A', user: { id: 'u1' } }, ats_profile: {} };
    const { P } = env(store, [
      [/rest\/v1\/profiles/, () => ({ ok: true, json: async () => [{ cv_file_path: 'u1/7.pdf', cv_file_name: 'Max.pdf' }] })],
      [/cvs\/u1\/7\.pdf$/, () => file('%PDF', 'application/pdf')],
    ]);
    const r = await P.getProfileCv(); assert.strictEqual(r.ok, true); assert.strictEqual(r.name, 'Max.pdf');
  });
  await t('signed out or no CV on the profile: says so, never invents one', async () => {
    let { P } = env({ ats_profile: { cv_file_path: 'x.pdf' } }, []);
    assert.deepStrictEqual(await P.getProfileCv(), { ok: false, reason: 'signed-out' });
    ({ P } = env({ ats_session: { access_token: 'A', user: { id: 'u1' } }, ats_profile: {} }, [[/rest\/v1\/profiles/, () => ({ ok: true, json: async () => [{}] })]]));
    assert.deepStrictEqual(await P.getProfileCv(), { ok: false, reason: 'no-cv-on-profile' });
  });
  await t('LinkedIn list names match the profile file however they are written', async () => {
    const { P } = env({}, []);
    assert.ok(P.sameName('Maxmilliam_Okafor_CV.pdf', 'Maxmilliam Okafor CV'));
    assert.ok(!P.sameName('Maxmilliam_Okafor_Datadog_CV.pdf', 'Maxmilliam_Okafor_CV.pdf'));
  });
  await t('background answers only this extension, and loads profile-cv.js', async () => {
    const bg = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
    assert.ok(/importScripts\('profile-cv\.js'\)/.test(bg));
    assert.ok(/JG_PROFILE_CV'\) return;\s*\n\s*if \(sender\.id !== chrome\.runtime\.id\) return;/.test(bg));
  });
  await t('the Easy Apply filler asks for the profile CV, never a tailored one', async () => {
    const li = fs.readFileSync(path.join(ROOT, 'linkedin-autofill.js'), 'utf8');
    assert.ok(/await useProfileCv\(modal, profile\)/.test(li));
    assert.ok(!/cvPDF|ats_lastGeneratedDocuments|tailorDocuments/.test(li), 'reads a tailored file');
    // 21 Dec 2026: only CVs already saved on LinkedIn; nothing uploaded.
    assert.ok(!/\.files\s*=|new DataTransfer|type="file"\]'\)/.test(li), 'the filler uploads a file');
  });
  await t('the popup does not tailor a LinkedIn job, and Tailor-then-Apply stops there', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
    const m = src.match(/_onLinkedInJob\(say\) \{[\s\S]*?\n  \}\n/); assert.ok(m, 'no _onLinkedInJob');
    const fn = new Function('return {' + m[0] + '}')();
    const is = (url) => fn._onLinkedInJob.call({ currentJob: { url }, showToast: () => {} });
    assert.ok(is('https://www.linkedin.com/jobs/view/4502923633/')); assert.ok(is('https://ie.linkedin.com/jobs/search-results/?currentJobId=1'));
    assert.ok(!is('https://job-boards.greenhouse.io/datadog/jobs/7487353')); assert.ok(!is('https://notlinkedin.com/jobs/1'));
    const body = src.slice(src.indexOf('  async tailorDocuments(options = {}) {'));
    const gate = body.indexOf('this._onLinkedInJob(true)'), work = body.indexOf('this._preparedSig = \'\'');
    assert.ok(gate > 0 && gate < work, 'gate after the work starts');
    assert.ok(/await this\.tailorDocuments\(\{ force: true \}\);\s*\n\s*if \(this\._onLinkedInJob\(\)\) return;/.test(src), 'Tailor-then-Apply goes on');
    let said = ''; assert.ok(fn._onLinkedInJob.call({ currentJob: { url: 'https://www.linkedin.com/jobs/view/1/' }, showToast: (m) => { said = m; } }, true)); assert.ok(/profile/.test(said));
  });
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
