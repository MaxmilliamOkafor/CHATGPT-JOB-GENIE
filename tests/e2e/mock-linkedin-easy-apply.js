// A LinkedIn Easy Apply dialog, built from LinkedIn's own markup, in the
// three layouts LinkedIn serves (Dec 2026):
//   classic  /jobs/search/ and /jobs/view/: .jobs-easy-apply-modal in the page
//   shadow   /jobs/search-results/: the same modal inside the OPEN shadow root
//            of div#interop-outlet (document.querySelector cannot see it)
//   native   an open <dialog data-testid="dialog"> with scrambled classes and
//            footer buttons labelled only by their text
// The page validates every answer the way LinkedIn does (from input/change
// events, not from .value, like LinkedIn's framework), shows its inline
// errors and refuses to move on until they are fixed. Answers land in
// window.__LI.answers; window.__LI.submitted is set by Submit.
(function () {
  const P = new URLSearchParams(location.search);
  const layout = P.get('layout') || (/search-results/.test(location.pathname) ? 'shadow' : 'classic');
  const set = P.get('set') || 'full';
  const LI = window.__LI = { layout, answers: {}, submitted: false, clicks: [], errors: [], step: +(P.get('step') || 0) };
  const state = {};
  let uid = 0;
  const nid = (p) => p + '-formElement-urn-li-jobs-applyformcommon-easyApplyFormElement-4502923633-' + (++uid);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const native = layout === 'native';

  // ---- field builders (LinkedIn markup) --------------------------------
  const lab = (t) => native ? esc(t) : '<span aria-hidden="true">' + esc(t) + '</span><span class="visually-hidden">' + esc(t) + '</span>';
  function text(key, label, o) {
    o = o || {}; const id = nid(o.typeahead ? 'single-typeahead-entity-form-component' : 'single-line-text-form-component') + (o.numeric ? '-numeric' : '');
    F.push(Object.assign({ key, id, kind: o.typeahead ? 'typeahead' : (o.date ? 'date' : 'text') }, o));
    const extra = o.typeahead ? ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-listbox"' : '';
    return '<div class="' + (native ? '_f8k2' : 'fb-dash-form-element') + '" data-test-form-element>'
      + '<div ' + (o.date ? 'data-test-date-form-component' : 'data-test-single-line-text-form-component') + '>'
      + '<div class="artdeco-text-input--container"><label for="' + id + '" class="artdeco-text-input--label">' + lab(label) + '</label>'
      + '<input class="artdeco-text-input--input" id="' + id + '" type="text" dir="auto"' + (o.required === false ? '' : ' required aria-required="true"')
      + (o.date ? ' placeholder="mm/dd/yyyy" name="artdeco-date"' : '') + extra + ' aria-describedby="' + id + '-error"></div>'
      + (o.typeahead ? '<div id="' + id + '-listbox" role="listbox" class="basic-typeahead__triggered-content" hidden></div>' : '')
      + '<div id="' + id + '-error"></div></div></div>';
  }
  function area(key, label, o) {
    o = o || {}; const id = nid('multiline-text-form-component');
    F.push(Object.assign({ key, id, kind: 'text' }, o));
    return '<div data-test-form-element><div data-test-multiline-text-form-component><label for="' + id + '">' + lab(label) + '</label>'
      + '<textarea id="' + id + '" class="artdeco-text-input--input"' + (o.required === false ? '' : ' required aria-required="true"') + ' aria-describedby="' + id + '-error"></textarea>'
      + '<div id="' + id + '-error"></div></div></div>';
  }
  function select(key, label, options, o) {
    o = o || {}; const id = nid('text-entity-list-form-component');
    F.push(Object.assign({ key, id, kind: 'select' }, o));
    return '<div data-test-form-element><div data-test-text-entity-list-form-component><label for="' + id + '" class="fb-dash-form-element__label">' + lab(label) + '</label>'
      + '<select id="' + id + '"' + (o.required === false ? '' : ' aria-required="true" required') + ' data-test-text-entity-list-form-select aria-describedby="' + id + '-error">'
      + '<option value="Select an option">Select an option</option>' + options.map((x) => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('')
      + '</select><div id="' + id + '-error"></div></div></div>';
  }
  function radio(key, legend, options, o) {
    o = o || {}; const name = 'urn:li:fsd_formElement:urn:li:jobs_applyformcommon_easyApplyFormElement:(4502923633,' + (++uid) + ',multipleChoice)';
    F.push(Object.assign({ key, name, kind: 'radio' }, o));
    return '<fieldset data-test-form-builder-radio-button-form-component="true" id="radio-' + uid + '" aria-describedby="radio-' + uid + '-error">'
      + '<legend><span class="fb-dash-form-element__label-title--is-required" aria-hidden="true">' + lab(legend) + '</span><span class="visually-hidden">Required</span></legend>'
      + options.map((x, i) => '<div data-test-text-selectable-option="' + i + '" class="fb-text-selectable__option"><input name="' + esc(name) + '" type="radio" id="' + esc(name) + '-' + i + '" value="' + esc(x) + '" required aria-required="true" class="fb-form-element__checkbox">'
        + '<label for="' + esc(name) + '-' + i + '" data-test-text-selectable-option__label="' + esc(x) + '" class="t-14">' + esc(x) + '</label></div>').join('')
      + '<div id="radio-' + uid + '-error"></div></fieldset>';
  }
  function check(key, legend, label, o) {
    o = o || {}; const id = nid('checkbox-form-component');
    F.push(Object.assign({ key, id, kind: 'checkbox' }, o));
    return '<fieldset data-test-checkbox-form-component="true" aria-describedby="' + id + '-error"><legend><span aria-hidden="true">' + esc(legend) + '</span><span class="visually-hidden">Required</span></legend>'
      + '<div data-test-text-selectable-option="0"><input type="checkbox" id="' + id + '" class="fb-form-element__checkbox" required aria-required="true">'
      + '<label for="' + id + '" data-test-text-selectable-option__label="' + esc(label) + '">' + esc(label) + '</label></div><div id="' + id + '-error"></div></fieldset>';
  }
  const sect = (h, body) => '<div class="pb4"><h3 class="t-16 t-bold">' + esc(h) + '</h3>' + body + '</div>';

  // ---- the steps --------------------------------------------------------
  let F = [];
  const STEPS = [];
  const num = (lo, msg) => ({ numeric: true, validate: (v) => /^\d+$/.test(v) && +v >= lo && +v <= 99 ? '' : msg });
  const dec = { numeric: true, validate: (v) => /^\d+(\.\d+)?$/.test(v) && +v > 0 ? '' : 'Enter a decimal number larger than 0.0' };
  const big = { numeric: true, validate: (v) => /^\d+$/.test(v) && +v > 0 ? '' : 'Enter a whole number larger than 0' };
  const phone = { validate: (v) => { const d = v.replace(/[\s()-]/g, ''); return /^\+?\d{7,15}$/.test(d) ? '' : 'Please enter a valid phone number'; } };
  const date = { validate: (v) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v); if (!m) return 'Please enter a valid date in mm/dd/yyyy format'; const t = new Date(+m[3], +m[1] - 1, +m[2]); return t.getMonth() === +m[1] - 1 && t > new Date() ? '' : 'Please enter a valid date in mm/dd/yyyy format'; } };
  function step(title, build, button) { STEPS.push({ title, build, button }); }

  step('Contact info', () => sect('Contact info',
    '<div class="display-flex"><img alt="Maxmilliam Okafor"><div><h3>Maxmilliam Okafor</h3><p>Software Engineer at Meta</p><p>Dublin, County Dublin, Ireland</p></div></div>'
    + select('email', 'Email address', ['max@example.com'])
    + select('phoneCountry', 'Phone country code', ['Afghanistan (+93)', 'France (+33)', 'Ireland (+353)', 'Netherlands (+31)', 'United Kingdom (+44)', 'United States (+1)'])
    + text('phone', 'Mobile phone number', phone)
    + text('city', 'Location (city)', { typeahead: true })), 'next');
  // resumes=list    Max's CV and an old one, nothing chosen (default)
  //         other   a CV tailored for another job is pre-selected, Max's CV below it
  //         hidden  Max's CV is behind "Show 1 more resume"
  //         missing LinkedIn has only the tailored one: Max's must be uploaded
  const RES = P.get('resumes') || 'list';
  const card = (id, name, used, checked) => '<div class="jobs-document-upload-redesign-card__container"><input type="radio" id="jobsDocumentCardToggle-' + id + '" name="jobsDocumentCardToggle" class="jobs-document-upload-redesign-card__toggle-input visually-hidden"' + (checked ? ' checked' : '') + '>'
    + '<label for="jobsDocumentCardToggle-' + id + '" class="jobs-document-upload-redesign-card__toggle-label"><h3 class="jobs-document-upload-redesign-card__file-name">' + esc(name) + '</h3><p>' + used + '</p></label></div>';
  LI.uploads = LI.uploads || [];
  step('Resume', () => {
    F.push({ key: 'resume', kind: 'resume' });
    let cards;
    if (RES === 'other') cards = card('r0', 'Maxmilliam_Okafor_Enterprise_Sales_Engineer_UK_CV.pdf', 'Last used on 12/20/2026', true) + card('r1', 'Maxmilliam_Okafor_CV.pdf', 'Last used on 12/19/2026');
    else if (RES === 'hidden') cards = card('r0', 'Maxmilliam_Okafor_Enterprise_Sales_Engineer_UK_CV.pdf', 'Last used on 12/20/2026', true)
      + '<div id="more-res" hidden>' + card('r1', 'Maxmilliam_Okafor_CV.pdf', 'Last used on 12/19/2026') + '</div><button type="button" class="artdeco-button artdeco-button--tertiary" id="show-more-res">Show 1 more resume</button>';
    else if (RES === 'missing') cards = card('r0', 'Maxmilliam_Okafor_Enterprise_Sales_Engineer_UK_CV.pdf', 'Last used on 12/20/2026', true);
    else cards = card('r1', 'Maxmilliam_Okafor_CV.pdf', 'Last used on 12/19/2026') + card('r2', 'Old_CV_2024.pdf', 'Last used on 01/03/2025');
    return sect('Resume', '<span>Be sure to include an updated resume</span><div id="res-cards">' + cards + '</div>'
      + '<label class="jobs-document-upload__upload-button" for="jobs-document-upload-file-input-upload-resume">Upload resume</label><input id="jobs-document-upload-file-input-upload-resume" type="file" class="hidden" style="display:none">'
      + '<h3 class="t-16">Cover letter</h3><label for="cl-up">Upload cover letter</label><input id="cl-up" type="file" style="display:none">');
  }, 'next');
  step('Additional questions', () => sect('Additional questions',
    text('pyYears', 'How many years of work experience do you have with Python?', num(0, 'Enter a whole number between 0 and 99'))
    + text('psYears', 'How many years of experience do you have in pre-sales or solutions engineering?', dec)
    + radio('authNL', 'Are you legally authorized to work in the Netherlands?', ['Yes', 'No'])
    + radio('sponsor', 'Will you now or in the future require sponsorship for employment visa status (e.g. H-1B visa status)?', ['Yes', 'No'])
    + select('english', 'What is your level of proficiency in English?', ['None', 'Conversational', 'Professional', 'Native or bilingual'])
    + select('dutch', 'What is your level of proficiency in Dutch?', ['None', 'Conversational', 'Professional', 'Native or bilingual'])
    + radio('hybrid', 'Are you comfortable working in a hybrid setting?', ['Yes', 'No'])
    + radio('bachelor', "Have you completed the following level of education: Bachelor's Degree?", ['Yes', 'No'])
    + radio('relocate', 'Are you willing to relocate to Amsterdam?', ['Yes', 'No'])
    + radio('licence', "Do you have a valid driver's license?", ['Yes', 'No'])
    + text('salary', 'What is your desired annual base salary in EUR?', big)
    + text('notice', 'What is your notice period?', {})
    + text('start', 'Earliest start date', Object.assign({ date: true }, date))
    + text('linkedin', 'LinkedIn Profile', {})
    + select('remote', 'Which work arrangement do you prefer?', ['On-site', 'Hybrid', 'Remote'], { required: false })
    + (set === 'unknown' ? area('essay', 'Which Katapult customer story did you find most compelling, and why?', {}) : '')
    + check('privacy', 'Privacy notice', 'I have read and agree to the Katapult privacy notice')), 'review-or-next');
  step('Voluntary self identification', () => sect('Voluntary self identification',
    select('gender', 'Gender', ['Male', 'Female', 'Non-binary', 'I don’t wish to answer'])
    + select('race', 'Race', ['American Indian or Alaska Native', 'Asian', 'Black or African American', 'Hispanic or Latino', 'White', 'Two or more races', 'I don’t wish to answer'])
    + select('veteran', 'Veteran status', ['I am a protected veteran', 'I am not a protected veteran', 'I don’t wish to answer'])
    + select('disability', 'Disability', ['Yes, I have a disability (or previously had a disability)', 'No, I do not have a disability', 'I don’t wish to answer'])), 'review');
  step('Review your application', () => '<h3 class="t-18">Review your application</h3><p>The employer will also receive a copy of your profile.</p>'
    + '<div class="pb4"><h3>Contact info</h3><p>Maxmilliam Okafor</p></div>'
    + '<input type="checkbox" id="follow-company-checkbox" checked><label for="follow-company-checkbox">Follow Katapult to stay up to date with their page.</label>', 'submit');

  // ---- dialog shell -----------------------------------------------------
  const CSS = '<style>.visually-hidden{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(1px,1px,1px,1px)}'
    + '.fb-form-element__checkbox{opacity:0;position:absolute}.artdeco-modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:1000}'
    + '.artdeco-modal{background:#fff;width:744px;max-height:90vh;overflow:auto;padding:16px}label{display:block}[role=listbox] div{padding:4px;cursor:pointer}'
    + 'dialog{width:744px;max-height:90vh;overflow:auto}</style>';
  let root, body, footer, box;
  function mount() {
    const inner = '<button aria-label="Dismiss" data-test-modal-close-btn class="artdeco-modal__dismiss">×</button>'
      + '<div class="artdeco-modal__header"><h2 id="jobs-apply-header" class="t-18">Apply to Katapult</h2></div>'
      + '<div class="jobs-easy-apply-content"><div class="artdeco-modal__content jobs-easy-apply-modal__content"><form id="ea-form"><div id="ea-progress"></div><div id="ea-body"></div><footer role="presentation"><div id="ea-footer"></div></footer></form></div></div>';
    if (native) {
      box = document.createElement('dialog');
      box.setAttribute('data-testid', 'dialog'); box.setAttribute('data-test-modal-id', 'easy-apply-modal');
      box.setAttribute('aria-labelledby', 'jobs-apply-header'); box.className = '_9fk2a _9fk2b';
      box.innerHTML = CSS + inner.replace(/ class="[^"]*"/g, ' class="_x' + Math.random().toString(36).slice(2, 6) + '"');
      document.body.appendChild(box); box.show(); root = document;
    } else {
      const wrap = '<div data-test-modal-container class="artdeco-modal-overlay artdeco-modal-overlay--is-top-layer"><div data-test-modal role="dialog" tabindex="-1" class="artdeco-modal jobs-easy-apply-modal" aria-labelledby="jobs-apply-header">' + inner + '</div></div>';
      if (layout === 'shadow') {
        let host = document.getElementById('interop-outlet');
        const sr = host.shadowRoot || host.attachShadow({ mode: 'open' });
        sr.innerHTML = CSS + wrap; root = sr; box = sr.querySelector('[data-test-modal-container]');
      } else {
        const d = document.createElement('div'); d.id = 'artdeco-modal-outlet'; d.innerHTML = CSS + wrap; document.body.appendChild(d); root = document; box = d;
      }
    }
    body = root.querySelector('#ea-body'); footer = root.querySelector('#ea-footer');
    root.querySelector('[data-test-modal-close-btn], button[aria-label=Dismiss]').addEventListener('click', () => { LI.dismissed = true; close(); });
    root.querySelector('#ea-form').addEventListener('submit', (e) => e.preventDefault());
    render();
  }
  function close() { if (native) box.remove(); else if (layout === 'shadow') root.innerHTML = ''; else box.remove(); }

  function btn(kind) {
    const L = { next: ['Continue to next step', 'Next', 'data-easy-apply-next-button data-live-test-easy-apply-next-button'],
      review: ['Review your application', 'Review', 'data-live-test-easy-apply-review-button'],
      submit: ['Submit application', 'Submit application', 'data-live-test-easy-apply-submit-button'] }[kind];
    return (LI.step ? '<button type="button" id="ea-back"' + (native ? '' : ' aria-label="Back to previous step"') + ' class="artdeco-button artdeco-button--secondary">Back</button>' : '')
      + '<button type="button" id="ea-go"' + (native ? '' : ' aria-label="' + L[0] + '" ' + L[2]) + ' class="artdeco-button artdeco-button--primary"><span class="artdeco-button__text">' + L[1] + '</span></button>';
  }
  function render() {
    F = []; uid = 1000 * (LI.step + 1);
    const s = STEPS[LI.step];
    const pct = Math.round(100 * LI.step / STEPS.length);
    root.querySelector('#ea-progress').innerHTML = '<progress max="100" value="' + pct + '"></progress><span role="note" aria-label="Your job application progress is at ' + pct + ' percent.">' + pct + '%</span>';
    body.innerHTML = s.build();
    footer.innerHTML = btn(s.button === 'review-or-next' ? 'next' : s.button);
    s.fields = F;
    for (const f of F) wire(f);
    root.querySelector('#ea-go').addEventListener('click', go);
    const back = root.querySelector('#ea-back'); if (back) back.addEventListener('click', () => { LI.step--; render(); });
  }
  // LinkedIn reads its own state, set by events -- not the DOM's .value.
  function wire(f) {
    if (f.kind === 'radio') {
      root.querySelectorAll('input[name="' + f.name.replace(/"/g, '\\"') + '"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) state[f.key] = r.value; }));
      return;
    }
    if (f.kind === 'resume') {
      const hook = (r) => r.addEventListener('change', () => { if (r.checked) state.resume = r.id; });
      root.querySelectorAll('input[name=jobsDocumentCardToggle]').forEach((r) => { hook(r); if (r.checked) state.resume = r.id; });
      const more = root.querySelector('#show-more-res');
      if (more) more.addEventListener('click', () => { root.querySelector('#more-res').hidden = false; more.remove(); });
      // LinkedIn uploads the file, adds its card at the top and selects it.
      const up = root.querySelector('#jobs-document-upload-file-input-upload-resume');
      up.addEventListener('change', () => {
        const f0 = up.files && up.files[0]; if (!f0) return;
        f0.arrayBuffer().then((b) => {
          LI.uploads.push({ name: f0.name, type: f0.type, size: f0.size, head: String.fromCharCode.apply(null, new Uint8Array(b).slice(0, 5)) });
          setTimeout(() => {
            root.querySelector('#res-cards').insertAdjacentHTML('afterbegin', card('up' + LI.uploads.length, f0.name, 'Uploaded just now', true));
            const r = root.querySelector('#jobsDocumentCardToggle-up' + LI.uploads.length); hook(r); state.resume = r.id;
          }, 600);
        });
      });
      const cl = root.querySelector('#cl-up');
      if (cl) cl.addEventListener('change', () => { LI.coverUploaded = true; });
      return;
    }
    const el = root.getElementById ? root.getElementById(f.id) : document.getElementById(f.id);
    if (f.kind === 'checkbox') { el.addEventListener('change', () => { state[f.key] = el.checked; }); return; }
    const upd = () => { state[f.key] = el.value; if (f.kind === 'typeahead') delete state[f.key + '__picked']; };
    el.addEventListener('input', upd); el.addEventListener('change', () => { state[f.key] = el.value; });
    if (f.kind === 'typeahead') {
      el.addEventListener('input', () => {
        const lb = root.querySelector('#' + CSS_ESC(f.id + '-listbox'));
        clearTimeout(el.__t);
        el.__t = setTimeout(() => {
          const q = el.value.trim().toLowerCase();
          const all = ['Dublin, County Dublin, Ireland', 'Dublin, California, United States', 'Lucan, County Dublin, Ireland', 'Amsterdam, North Holland, Netherlands', 'London, England, United Kingdom'];
          const hits = q ? all.filter((x) => x.toLowerCase().indexOf(q.split(',')[0]) === 0) : [];
          lb.innerHTML = hits.map((h, i) => '<div role="option" id="' + f.id + '-opt-' + i + '" class="basic-typeahead__selectable"><span class="search-typeahead-v2__hit-text t-14 t-black t-bold">' + h + '</span></div>').join('');
          lb.hidden = !hits.length; el.setAttribute('aria-expanded', String(!!hits.length));
          lb.querySelectorAll('[role=option]').forEach((o) => {
            const pick = () => { el.value = o.textContent.trim(); state[f.key] = el.value; state[f.key + '__picked'] = true; lb.hidden = true; lb.innerHTML = ''; el.setAttribute('aria-expanded', 'false'); };
            o.addEventListener('mousedown', pick); o.addEventListener('click', pick);
          });
        }, 250);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== 'ArrowDown') return;
        const lb = root.querySelector('#' + CSS_ESC(f.id + '-listbox')); const o = lb.querySelector('[role=option]');
        if (o && e.key === 'Enter') o.click();
      });
    }
  }
  const CSS_ESC = (s) => (window.CSS && CSS.escape) ? CSS.escape(s) : s;
  function errorFor(f) {
    const v = state[f.key];
    if (f.kind === 'resume') return v ? '' : 'Please select a resume';
    if (f.kind === 'checkbox') return f.required === false || v ? '' : 'Please check this box to continue';
    if (f.kind === 'radio') return v ? '' : 'Please make a selection';
    if (f.kind === 'select') return f.required === false || (v && v !== 'Select an option') ? '' : 'Please make a selection';
    const s = String(v == null ? '' : v).trim();
    if (!s) return f.required === false ? '' : (f.kind === 'typeahead' ? 'Please enter a valid answer' : 'Please enter a valid answer');
    if (f.kind === 'typeahead' && !state[f.key + '__picked']) return 'Please select an option from the dropdown list';
    return f.validate ? f.validate(s) : '';
  }
  function go() {
    const s = STEPS[LI.step];
    LI.clicks.push(root.querySelector('#ea-go').textContent.trim());
    root.querySelectorAll('.artdeco-inline-feedback--error').forEach((e) => e.remove());
    const bad = [];
    for (const f of s.fields) {
      const e = errorFor(f);
      if (!e) continue;
      bad.push(f.key + ': ' + e);
      const holder = root.querySelector('#' + CSS_ESC((f.id || ('radio-x')) + '-error')) || body;
      const d = document.createElement('div'); d.className = 'artdeco-inline-feedback artdeco-inline-feedback--error'; d.setAttribute('role', 'alert');
      d.innerHTML = '<span class="artdeco-inline-feedback__message">' + e + '</span>'; holder.appendChild(d);
    }
    if (bad.length) { LI.errors.push({ step: s.title, bad }); return; }
    for (const f of s.fields) LI.answers[f.key] = state[f.key];
    if (s.button === 'review-or-next' && root.querySelector('#ea-go').textContent.trim() === 'Next') { /* fallthrough */ }
    if (s.button === 'submit') {
      LI.submitted = true; LI.follow = root.querySelector('#follow-company-checkbox').checked;
      body.innerHTML = '<h2>Your application was sent to Katapult!</h2><p>You can keep track of your application in the "Applied" tab of My Jobs.</p>';
      footer.innerHTML = '<button type="button" id="ea-done" class="artdeco-button artdeco-button--primary">Done</button>';
      root.querySelector('#ea-done').addEventListener('click', close);
      return;
    }
    LI.step++; setTimeout(render, 200);
  }

  // ---- the job page behind it -------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('beforeend',
      '<header class="global-nav"><input aria-label="Describe the job you want" placeholder="Describe the job you want"></header>'
      + '<main class="scaffold-layout__main"><ul><li data-occludable-job-id="4502923633" class="jobs-search-results__list-item job-card-container--active"><a href="/jobs/view/4502923633/">Solutions Architect</a> Katapult</li></ul>'
      + '<div class="jobs-search__job-details"><h1>Solutions Architect</h1><div>Katapult · Amsterdam Area (Hybrid)</div>'
      + '<button id="jobs-apply-button-id" class="jobs-apply-button artdeco-button artdeco-button--primary" aria-label="Easy Apply to Solutions Architect at Katapult" data-job-id="4502923633"><span class="artdeco-button__text">Easy Apply</span></button>'
      + '<h2>About the job</h2><p>Solutions Engineer - AI - Amsterdam. 2-6 years as solutions engineer, solutions architect, presales or customer engineer.</p></div></main>'
      + '<div id="interop-outlet" data-testid="interop-shadowdom"></div>');
    document.getElementById('jobs-apply-button-id').addEventListener('click', () => { LI.opened = true; mount(); });
  });
})();
