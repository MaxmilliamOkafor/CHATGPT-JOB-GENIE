// A WORKABLE FORM GETS THE CV AND THIS JOB'S LETTER (22 Dec 2026).
//
// Live, TetraScience Senior Scientific Data Engineer (apply.workable.com):
//   - the required Resume box stayed empty: "No matching upload field
//     found". Workable gives the input no <label>, names it data-ui="resume"
//     and labels it by two ids; the text around it reads "*ResumeSVGs not
//     supported by this browser.", so the word "resume" was never found;
//   - the panel asked "SVGs not supported by this browser." as a question;
//   - the Cover letter AND the Summary box got the profile's old letter:
//     tailoring ran with the popup closed, ats_lastJob still named the
//     Datadog job, so the filler refused the tailored letter as another job's.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('skip: jsdom missing'); process.exit(0); }

// Workable's Resume field, as its page draws it.
const FORM = `<form><div data-ui="section-fields">
  <div class="field"><label for="summary">Summary (Optional)</label><textarea id="summary" name="summary"></textarea></div>
  <div class="styles--3aPac"><div class="styles--3IYUq"><span>*</span><span id="NhrceUw27SgW9G6z_label">Resume</span></div><div class="styles--1L916"><div id="description_input_HOlj"><svg><title>SVGs not supported by this browser.</title></svg></div><input data-ui="resume" tabindex="-1" id="input_files_input_HOlj" type="file" aria-labelledby="NhrceUw27SgW9G6z_label description_input_HOlj" accept=".pdf,.doc,.docx" required><button type="button">Choose file</button> or drag and drop here</div></div>
  <div class="field"><label for="cover_letter">Cover letter (Optional)</label><textarea id="cover_letter" name="cover_letter"></textarea></div>
</div></form>`;

console.log('THE RESUME BOX IS THE CV');
{
  const dom = new JSDOM('<!doctype html><html><body>' + FORM + '</body></html>', { url: 'https://apply.workable.com/tetrascience/j/CD8C2AFA42/apply/' });
  const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const a = C.indexOf('  function _withoutAttachmentNoise(text)');
  const b = C.indexOf('  /**\n   * Sole-candidate rule.');
  const src = C.slice(a, b) + '\nthis.fileFieldKind = fileFieldKind;';
  const ctx = { document: dom.window.document, _attachedFileNames: () => [] };
  vm.runInNewContext(src, ctx);
  const input = dom.window.document.getElementById('input_files_input_HOlj');
  t('  Workable\'s upload box reads as the CV', ctx.fileFieldKind(input) === 'cv', JSON.stringify(ctx.fileFieldKind(input)));
}

{
  // The attach loop had run on the ad page and stopped; the form opening
  // (same job, next address) never started it again.
  const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const same = C.slice(C.indexOf("console.log('[ATS Tailor] Same job, next step"), C.indexOf('// A DIFFERENT JOB.'));
  t('  the form opening after the ad attaches this page\'s files', /if \(filesLoaded\)[\s\S]{0,200}attachLoopStarted = false;[\s\S]{0,60}ultraFastReplace\(\)/.test(same), 'not restarted');
}
{
  // A letter pasted into a box starts at "Dear", not at the letterhead.
  const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const fn = C.slice(C.indexOf('  function pasteCoverLetterText(text)'), C.indexOf('// ============ LOAD FILES AND START'));
  const box = { value: '', disabled: false, readOnly: false, labels: [{ textContent: 'Cover letter (Optional)' }], getAttribute: () => '', name: 'cover_letter', id: '', placeholder: '',
    dispatchEvent() {}, ownerDocument: { defaultView: { HTMLTextAreaElement: { prototype: {} } } } };
  const ctx = { document: { querySelectorAll: () => [box] }, lazyRun: () => false, ohRun: () => false, Event: class {} };
  vm.runInNewContext(fn + '\nthis.paste = pasteCoverLetterText;', ctx);
  ctx.paste('Maxmilliam Okafor\nSenior Scientific Data Engineer\nDublin, Ireland  |  maxokafordev@gmail.com\n\nDear TetraScience team,\n\nI am applying.\n\nKind regards,\nMaxmilliam Okafor');
  t('  the pasted letter starts at its greeting, no letterhead', /^Dear TetraScience team,/.test(box.value), JSON.stringify(box.value.slice(0, 60)));
  // "...the work I did at Meta." is not "At Meta, I am applying...".
  global.window = global;
  const P = require(path.join(DIR, 'cv-polish.js'));
  const cvT = 'MAXMILLIAM OKAFOR\n\nPROFESSIONAL EXPERIENCE\nSoftware Engineer\nMeta | Dublin | 01/2023 - Present\n- Rebuilt the PySpark pipeline.\n';
  const L = 'Dear TetraScience team,\n\nI am applying for the Senior Scientific Data Engineer role at TetraScience because it builds on the work I did at Meta.\n\nKind regards,\nMaxmilliam Okafor';
  const line = P.polishLetter(L, { cvText: cvT, company: 'TetraScience' }).split('\n').find((x) => /applying/.test(x)) || '';
  t('  the opener keeps "the work I did at Meta"', /^I am applying .* the work I did at Meta\.$/.test(line), line);
}
console.log('\nTHE ICON\'S FALLBACK TEXT IS NOT A QUESTION');
{
  const dom = new JSDOM('<!doctype html><html><body>' + FORM + '</body></html>', { url: 'https://apply.workable.com/x/', pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window;
  w.CSS = { escape: (s) => s };
  // jsdom lays nothing out; on the page the box has a size.
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const ctx = w; ctx.module = undefined;
  vm.runInContext(fs.readFileSync(path.join(DIR, 'application-validator.js'), 'utf8'), dom.getInternalVMContext());
  const r = w.ApplicationValidator.checkRequiredFields(w.document);
  const labels = r.missing.map((m) => m.label);
  t('  the empty Resume box is named "Resume"', labels.length === 1 && /Resume/.test(labels[0]), JSON.stringify(labels));
  t('  ...and nothing asks "SVGs not supported by this browser."', !labels.some((l) => /SVG/i.test(l)), JSON.stringify(labels));
}

console.log('\nTHE FILLER TAKES THIS PAGE\'S TAILORED LETTER');
(async () => {
  let got = null, gotOpt = null;
  const TAILORED_CV = 'MAXMILLIAM OKAFOR\nSenior Scientific Data Engineer\n\nPROFESSIONAL SUMMARY\nData engineer with nine years building pipelines on AWS and Databricks for regulated data at Meta and Citi.\n\nEXPERIENCE';
  const TAILORED_LETTER = 'Dear Hiring Manager,\n\nI am applying for the Senior Scientific Data Engineer role at TetraScience.';
  const store = { autofill_enabled: true, ats_lastJob: { title: 'Enterprise Sales Engineer - UK/Ireland' }, coverLetterText: TAILORED_LETTER };
  const get = (k, cb) => { const r = {}; (Array.isArray(k) ? k : [k]).forEach((x) => { if (x in store) r[x] = store[x]; }); if (cb) cb(r); return Promise.resolve(r); };
  const context = {
    window: { ATSPlatforms: { detect: () => 'workable' },
      AutofillCore: { labelFor: () => '', loadProfile: async () => ({ cover_letter: 'OLD PROFILE LETTER' }), fillContainer: async (d, p, opt) => { got = p; gotOpt = opt; return { filled: 2 }; } },
      JGTailoredHere: () => ({ cv: TAILORED_CV, cover: TAILORED_LETTER }) },
    document: { title: 'Senior Scientific Data Engineer - TetraScience', body: { innerText: 'Senior Scientific Data Engineer' }, documentElement: {}, querySelectorAll: () => [], querySelector: (s) => (s === 'input[type="password"]' ? null : {}) },
    location: { hostname: 'apply.workable.com', href: 'https://apply.workable.com/tetrascience/j/CD8C2AFA42/apply/', pathname: '/tetrascience/j/CD8C2AFA42/apply/', search: '' },
    URL, chrome: { storage: { onChanged: { addListener() {} }, local: { get } } },
    MutationObserver: class { observe() {} disconnect() {} }, setTimeout: () => 1, clearTimeout: () => {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(DIR, 'autofill-runner.js'), 'utf8'), context);
  await context.window.JobGenieAutofill.run();
  t('  with "Submit for me" on, the required privacy box is ticked', gotOpt && gotOpt.allowConsent === true, JSON.stringify(gotOpt && gotOpt.allowConsent));
  t('  the letter box gets this job\'s letter, not the profile\'s', got && got._coverLetter === TAILORED_LETTER, got && String(got._coverLetter).slice(0, 60));
  t('  ...and Summary reads this job\'s tailored CV', got && got._docText === TAILORED_CV, got && String(got._docText).slice(0, 60));
  const core = require(path.join(DIR, 'autofill-core.js'));
  const ans = core.answerFor ? core.answerFor('Summary (Optional)', Object.assign({ cover_letter: 'OLD PROFILE LETTER' }, got || {}), {}) : null;
  if (ans !== null) t('  the Summary answer is the CV\'s summary', /^Data engineer with nine years/.test(String(ans)), String(ans).slice(0, 80));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
