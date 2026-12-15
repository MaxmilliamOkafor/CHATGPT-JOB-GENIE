// EQUINIX, 15 DEC 2026. The follow-up waited for the confirmation when the
// browser closed. The job ran again, the kept Workday files went back in,
// nothing was tailored twice, so no follow-up was handed over at all.
// followup-resume.js hands one over from the kept files, never twice.
const path = require('path');
const J = require(path.join(__dirname, '..', 'job-key.js'));
const R = require(path.join(__dirname, '..', 'followup-resume.js'));
let PASS = 0, FAIL = 0;
const ok = (c, m) => { if (c) { PASS++; console.log('ok  ' + m); } else { FAIL++; console.log('FAIL ' + m); } };
const URL = 'https://equinix.wd1.myworkdayjobs.com/en-US/external/job/Warsaw/FP-A-Senior-Analyst_JR-165246/apply/applyManually#/';
function env(init) {
  const data = Object.assign({}, init);
  const storage = { get: async (keys) => { const o = {}; for (const k of keys) if (k in data) o[k] = JSON.parse(JSON.stringify(data[k])); return o; }, set: async (o) => Object.assign(data, JSON.parse(JSON.stringify(o))) };
  const opened = [];
  const kept = { title: 'FP&A Senior Analyst', company: 'Equinix', location: 'Warsaw', cv: 'CV TEXT', coverLetter: 'LETTER',
    files: [{ kind: 'cv', name: 'cv.pdf', base64: 'Q1Y=' }, { kind: 'cover', name: 'cl.pdf', base64: 'Q0w=' }] };
  const JobKey = Object.assign({}, J, { workdayDocsFor: async (u) => (J.workdayJobKey(u) === J.workdayJobKey(URL) ? kept : null) });
  const deps = (runners) => ({ JobKey, storage, runnerUrl: 'chrome-extension://x/popup.html', open: async (u) => opened.push(u), listRunners: async () => runners || [] });
  return { data, opened, deps };
}
(async () => {
  // 1. Lost follow-up: handed over again, with the kept PDFs, waiting for the confirmation.
  let e = env({});
  let r = await R.resume(URL, 77, e.deps());
  const h = r.ok && e.data.jg_followup_handoff[r.id];
  ok(r.ok, 'a lost follow-up is handed over again');
  ok(h && h.tab === 77 && h.waitForSubmit === true && h.attached === true, 'it watches the new tab and waits for the confirmation');
  ok(h && h.docs.cvPdf === 'Q1Y=' && h.docs.coverPdf === 'Q0w=' && h.docs.cv === 'CV TEXT', 'it carries the kept CV and cover letter');
  ok(h && h.job.company === 'Equinix' && h.job.title === 'FP&A Senior Analyst', 'it is filed under the right job');
  ok(e.opened.length === 1 && /followupTab=77&handoff=/.test(e.opened[0]), 'the runner opens once');
  // 2. Asked again on the next page: not twice.
  r = await R.resume(URL, 77, e.deps());
  ok(!r.ok && e.opened.length === 1, 'never handed over twice for the same posting');
  // 3. Already sent for this posting.
  e = env({ followup_sent_log: { [URL.split('#')[0] + '|hr@equinix.com']: { at: 'x' } } });
  r = await R.resume(URL, 77, e.deps());
  ok(!r.ok && r.why === 'already sent' && !e.opened.length, 'nothing when a note for it was already sent');
  // 4. A runner already waits for it (the normal case: tailoring just handed it over).
  e = env({ jg_followup_handoff: { abc: { at: Date.now(), tab: 77, job: { url: URL } } } });
  r = await R.resume(URL, 77, e.deps(['chrome-extension://x/popup.html?followupTab=77&handoff=abc']));
  ok(!r.ok && !e.opened.length, 'nothing while a follow-up for it is already waiting');
  // 5. Its old handoff is still stored but its runner died with the browser: reused, re-pointed.
  e = env({ jg_followup_handoff: { abc: { at: Date.now() - 7200000, tab: 12, job: { url: URL } } } });
  r = await R.resume(URL, 99, e.deps([]));
  ok(r.ok && r.id === 'abc' && e.data.jg_followup_handoff.abc.tab === 99, 'a stored follow-up whose runner died is picked up on the new tab');
  // 6. Follow-up switched off, or not Workday.
  e = env({ followup_enabled: false });
  ok(!(await R.resume(URL, 77, e.deps())).ok && !e.opened.length, 'nothing when the follow-up is switched off');
  e = env({});
  ok(!(await R.resume('https://boards.greenhouse.io/acme/jobs/123', 77, e.deps())).ok, 'only Workday postings with kept files');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
