// 15 Dec 2026, NTT Senior Forward Deployed Engineer (LazyApply run): tailored
// on the ad, but no files were kept for My Experience; Job Genie held Save and
// Continue for up to 6 minutes and LazyApply gave the job up at 4.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
const popup = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
const JobKey = require(path.join(root, 'job-key.js'));
let pass = 0, fail = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('ok', name); } catch (e) { fail++; console.log('FAIL', name, e && e.message); } }

(async () => {
  await t('the hold ends before LazyApply calls the step stuck (4 min)', () => {
    const m = /const WD_HOLD_MAX = (\d+);/.exec(content);
    assert.ok(m, 'WD_HOLD_MAX');
    assert.ok(Number(m[1]) < 4 * 60000 && Number(m[1]) >= 90000, m[1]);
  });
  await t('four unconfirmed uploads release Save and Continue', () => {
    assert.ok(/wdState === 'missing' && wdTries >= 4 && !jgBusyNow\(\)/.test(content));
  });
  await t('each upload-step state and try is written to the debug log', () => {
    assert.ok(/wdLog\('Workday, another tool filling: tailored files '/.test(content));
    assert.ok(/wdLog\('Workday upload try '/.test(content));
  });
  await t('already tailored: a pending note and a live trigger both keep the files when missing', () => {
    assert.ok(/if \(done === 'tailored'\) await this\._keepWorkdayDocsIfMissing\(/.test(popup));
    assert.ok(/this\._keepWorkdayDocsIfMissing\(String\(\(tab && tab\.url\) \|\| url\)\)/.test(popup));
  });

  // Behaviour of _keepWorkdayDocsIfMissing, lifted out of popup.js.
  const src = /  async _keepWorkdayDocsIfMissing\(url\) \{[\s\S]*?\n  \}\n/.exec(popup)[0];
  const make = (store, gen) => {
    const ctx = { generatedDocuments: gen, _jobTabUrl: 'orig', kept: [], async _keepWorkdayDocs() { this.kept.push(this._jobTabUrl); return true; } };
    global.window = { JobKey: Object.assign({}, JobKey, { workdayDocsFor: async (u) => store.docs[JobKey.workdayJobKey(u)] || null }) };
    global.chrome = { storage: { local: { get: async () => ({ jg_last_tailored_for: store.last }) } } };
    const fn = new Function('return (async function ' + src.trim().replace(/^async /, '').replace(/^_keepWorkdayDocsIfMissing/, '') + ')')();
    return { ctx, run: (u) => fn.call(ctx, u) };
  };
  const ad = 'https://nttlimited.wd3.myworkdayjobs.com/en-US/NTT_Careers/job/Northern-Ireland/Senior-Forward-Deployed-Engineer_R-153692';
  await t('missing files for the job last tailored are kept, against the job tab address', async () => {
    const r = make({ docs: {}, last: { url: ad + '#/' } }, { cv: 'CV text' });
    assert.strictEqual(await r.run(ad + '/apply/applyManually'), true);
    assert.deepStrictEqual(r.ctx.kept, [ad + '/apply/applyManually']);
    assert.strictEqual(r.ctx._jobTabUrl, 'orig');
  });
  await t('files already kept: nothing redone', async () => {
    const r = make({ docs: { [JobKey.workdayJobKey(ad)]: { at: Date.now() } }, last: { url: ad } }, { cv: 'x' });
    assert.strictEqual(await r.run(ad), true); assert.strictEqual(r.ctx.kept.length, 0);
  });
  await t('another job last tailored: never keeps its files under this one', async () => {
    const r = make({ docs: {}, last: { url: 'https://pfizer.wd1.myworkdayjobs.com/en-US/PfizerCareers/job/Dublin/Lead_4968487-2' } }, { cv: 'x' });
    assert.strictEqual(await r.run(ad), false); assert.strictEqual(r.ctx.kept.length, 0);
  });
  await t('not Workday: nothing kept', async () => {
    const r = make({ docs: {}, last: { url: 'https://boards.greenhouse.io/x/jobs/1' } }, { cv: 'x' });
    assert.strictEqual(await r.run('https://boards.greenhouse.io/x/jobs/1'), false);
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
