// From a live NVIDIA application (19 Oct 2026): the phone "+353 08 742
// 61508" was refused ("Enter a valid format"; "0874261508" works), the
// extension got the number too, skills went in as "[object Object]", the
// tailored CV was not attached, and Apply for me did not follow Tailor.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const store = { ats_profile: { first_name: 'Max', last_name: 'Okafor', phone: '+353 087 426 1508', country: 'Ireland', skills: [{ name: 'Python' }, { label: 'SQL' }, 'Risk Management', { id: 7 }] } };
globalThis.chrome = { storage: { local: { get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; if (cb) cb(o); return Promise.resolve(o); }, set: async () => {} } }, runtime: {} };
globalThis.window = globalThis;
require('../autofill-core.js');
require('../workday-engine.js');
require('../workday-steps.js');
const W = globalThis.JGWorkday, C = globalThis.AutofillCore;
const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
(async () => {
  const me = await W.profileFor({ docs: {} });
  // The Workday guide (27 Oct 2026) enters it without the trunk 0; the
  // NVIDIA form with the 0 is kept as the fallback.
  t('the phone is digits only, without the trunk 0', me.phone === '874261508', me.phone);
  t('...with the 0 kept as the fallback form', me.phoneAlt === '0874261508', me.phoneAlt);
  t('skills saved as objects are their names', me.skills.includes('Python') && me.skills.includes('SQL') && me.skills.includes('Risk Management') && !me.skills.some((s) => /object/.test(s)), me.skills);
  t('the extension is left empty', C.answerFor('Phone Extension', C.normaliseProfile(store.ats_profile), {}) === '');
  const steps = src('workday-steps.js'), eng = src('workday-engine.js');
  t('device type: Mobile first, as the guide enters it', /\[me\.phoneType, 'Mobile', 'Cell', 'Personal', 'Home'\]/.test(steps));
  t('"How did you hear": the first choice when none is close', /fallbackFirst: true/.test(steps));
  t('a choice is ticked by its own checkbox', /function choiceBox\(opt\)/.test(eng) && /data-uxi-multiselect-id/.test(eng));
  t('the newer Workday design is read by id and name', /#phoneNumber--phoneNumber/.test(eng) && /input\[name="companyName"\]/.test(eng));
  t('what you edit while it fills is not written over', /const editedByYou = /.test(eng) && /if \(editedByYou\(el, el\.value\)\) return true;/.test(eng));
  t('"Sign in with email" is pressed', /with \(e-\?mail\|email address\)/.test(steps));
  const Q = require('../bulk-queue.js');
  t('the job page and its application pages are one posting', Q.samePosting('https://nvidia.wd5.myworkdayjobs.com/en-US/x/job/Remote/Solution-Architect_JR2026891', 'https://nvidia.wd5.myworkdayjobs.com/en-US/x/job/Remote/Solution-Architect_JR2026891/apply/applyManually'));
  t('...and two jobs are not', !Q.samePosting('https://a.wd1.myworkdayjobs.com/x/job/A_R1111', 'https://a.wd1.myworkdayjobs.com/x/job/B_R2222'));
  t('the tailored files you reviewed are the ones uploaded (as PDF, 3 Dec)', /chrome\.storage\.local\.get\(\['cvPDF', 'cvFileName', 'coverPDF', 'coverFileName', 'cvDocx', 'cvDocxFileName', 'coverDocx', 'coverDocxFileName'\]\)/.test(src('bulk-runner.js')));
  t('Tailor & Review goes on to Apply for me', /window\.JGApplyForMe\.start\(\{ afterTailor: true \}\)/.test(src('popup.js')) && /jg_apply_after_tailor/.test(src('apply-for-me-ui.js')));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
