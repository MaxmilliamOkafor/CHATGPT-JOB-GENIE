// LinkedIn Easy Apply, the Dec 2026 server-driven form (SDUI), copied from
// the live ESW "Solutions Architect" dialog on 20 Dec 2026:
//   * an open <dialog data-testid="dialog"> with scrambled classes;
//   * every question in a [componentkey^="easyApplyFieldFocus"] wrapper;
//     required questions end in "*" and the inputs carry NO required attr;
//   * Location (city) is <p> + <input data-testid="typeahead-input"
//     aria-autocomplete="list">; suggestions open in a body-level popover
//     (role=listbox) as role=option rows holding a role=button, and only
//     the button takes the click;
//   * Yes/No radios have an EMPTY <label for>, the question in aria-label
//     and "Yes"/"No" in a <p> beside them; the question <p> sits outside
//     the fieldset;
//   * the CV list is a bare radiogroup (aria-label = file name) holding
//     #easyApplyUploadedResumeRef; "Upload resume" creates an
//     <input type=file> under <body> and clicks it;
//   * an unanswered question shows <p>This field is required</p>.
// ?resumes=docx (default: only LinkedIn's old Word CV) | mine (the profile PDF is on the list, not selected)
(function () {
  const P = new URLSearchParams(location.search);
  const RES = P.get('resumes') || 'docx';
  const LI = window.__LI = { layout: 'sdui', answers: {}, submitted: false, clicks: [], errors: [], step: 0, uploads: [], coverUploaded: false, pickerOpened: 0 };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  let uid = 0; const rid = () => '_r_' + (++uid).toString(36) + '_';
  const state = {};
  let F = [];
  const wrap = (key, inner) => '<div componentkey="easyApplyFieldFocus_ea_validation_' + key + '">' + inner + '</div>';

  function text(key, q, o) {
    o = o || {}; const id = rid();
    F.push({ key, id, kind: 'text', q, validate: o.validate });
    return wrap(key, '<label for="' + id + '"><div>' + esc(q) + '</div></label><div><input id="' + id + '" type="text" dir="auto"></div>');
  }
  // pre: the option LinkedIn has already chosen (your email, as live).
  function select(key, q, opts, pre) {
    const id = rid();
    F.push({ key, id, kind: 'select', q, pre });
    if (pre) state[key] = pre;
    return wrap(key, '<label for="' + id + '"><div>' + esc(q) + '</div></label><div><select id="' + id + '"' + (/\*\s*$/.test(q) ? ' required' : '') + '>'
      + '<option value="" disabled' + (pre ? '' : ' selected') + '>Select an option</option>' + opts.map((x, i) => '<option value="v' + i + '"' + (x === pre ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></div>');
  }
  function radio(key, q, opts) {
    const g = rid(); const name = 'radio-group-' + g;
    F.push({ key, name, kind: 'radio', q });
    const bare = q.replace(/\*\s*$/, '');
    return wrap(key, '<p>' + esc(q) + '</p><fieldset aria-describedby="error-message-' + g + '" role="radiogroup"><div>'
      + opts.map((x) => { const id = rid(); return '<div><div><div><input id="' + id + '" aria-label="' + esc(bare) + '" tabindex="0" type="radio" name="' + name + '" data-v="' + esc(x) + '"><label for="' + id + '"></label></div><div><p>' + esc(x) + '</p></div></div></div>'; }).join('')
      + '</div></fieldset>');
  }
  function typeahead(key, q) {
    const id = rid();
    F.push({ key, id, kind: 'typeahead', q });
    return wrap(key, '<p>' + esc(q) + '</p><div role="status" aria-live="polite" aria-atomic="true"></div><div data-expanded="false"><div><input id="' + id + '" data-testid="typeahead-input" autocomplete="off" dir="auto" placeholder="Enter city or location" aria-autocomplete="list"></div></div>');
  }
  const card = (name, checked) => { const id = rid(); return '<div><div role="button" tabindex="0"><div><p>' + (/\.pdf$/i.test(name) ? 'P' : 'W') + '</p></div><div><p><span>' + esc(name) + '</span></p></div></div>'
    + '<div><div aria-label="' + esc(name) + '"><input id="' + id + '" aria-label="' + esc(name) + '" tabindex="0" type="radio"' + (checked ? ' checked' : '') + ' name="radio-group-resume"><label for="' + id + '"></label></div></div></div>'; };

  const STEPS = [
    { title: 'Contact info', build: () => '<p>Contact info</p>'
      + text('first', 'First name*') + text('last', 'Last name*')
      + select('pcc', 'Phone country code*', ['France (+33)', 'Ireland (+353)', 'United Kingdom (+44)'])
      + text('phone', 'Mobile phone number*', { validate: (v) => /^\+?\d{7,15}$/.test(v.replace(/[\s()-]/g, '')) ? '' : 'Please enter a valid phone number' })
      + select('email', 'Email address*', ['maxokafordev@gmail.com'], 'maxokafordev@gmail.com')
      + typeahead('city', 'Location (city)*'), button: 'Next' },
    { title: 'Resume', build: () => {
      F.push({ key: 'resume', kind: 'resume' });
      const cards = RES === 'mine' ? card('Maxmilliam-Okafor-CV.docx', true) + card('Maxmilliam_Okafor_CV.pdf', false) : card('Maxmilliam-Okafor-CV.docx', true);
      return '<div><div><p>Resume*</p><p>Select or upload a resume in DOC, DOCX, or PDF format that is less than 2MB</p></div><div><fieldset role="radiogroup"><div><div id="easyApplyUploadedResumeRef" componentkey="easyApplyUploadedResumeRef"></div><div id="res-cards">' + cards + '</div></div></fieldset>'
        + '<div><button type="button" id="up-res"><span><span>Upload resume</span></span></button><div><a href="#tailor"><span><span>Tailor resume with AI</span></span></a></div></div></div></div>'
        + '<div><div><p>Cover letter</p><p>Be sure to include an updated cover letter</p></div><div><fieldset role="radiogroup"><div id="easyApplyUploadedCoverLetterRef" componentkey="easyApplyUploadedCoverLetterRef"></div></fieldset><button type="button" id="up-cl"><span><span>Upload cover letter</span></span></button></div></div>';
    }, button: 'Next' },
    { title: 'Additional Questions', build: () => '<p>Additional Questions</p>'
      + select('commute', 'This role requires working from our Dublin office 2–3 times per week. Are you based locally, or would you be willing to relocate or commute to meet this requirement? *', ['Yes, I’m in Dublin or close enough to commute 2–3 times a week.', 'I’m not local, but I’m willing to relocate to Dublin.', 'No, I’m not able to meet this requirement.'])
      + select('visa', 'Do you or will you ever require visa sponsorship to work from the office location you selected? *', ['No, I do not and will not require sponsorship', 'Not right now, but I may need it in the future', 'Yes, I currently require sponsorship'])
      + radio('ecom', 'Do you have any professional experience in ecommerce?*', ['Yes', 'No'])
      + radio('auth', 'Are you legally authorised to work in Ireland?*', ['Yes', 'No'])
      + radio('sponsor', 'Will you now or in the future require sponsorship?*', ['Yes', 'No'])
      + select('years', 'How many years of experience do you have as a Solution Engineer*', ['I have at least 3 years of experience as a solution engineer', 'I have less than 3 years of experience as a solution engineer', 'I have no experience as a solution engineer'])
      + text('salary', 'What are your salary expectations?*')
      + text('linkedin', 'LinkedIn Profile')
      + select('privacy', 'Candidate Privacy Notice*', ['Acknowledge'])
      + text('heard', 'Where did you hear about ESW?*'), button: 'Review' },
    { title: 'Review', build: () => '<p>Review your application</p><p>The employer will also receive a copy of your profile.</p>', button: 'Submit application' },
  ];

  let dlg, body, foot;
  function render() {
    F = [];
    const s = STEPS[LI.step];
    body.innerHTML = '<div><div>' + Math.round(100 * (LI.step + 1) / STEPS.length) + ' percent complete</div><p componentkey="sduiA11y_screenStart">' + (LI.step + 1) + '/' + STEPS.length + ' pages</p></div><div data-testid="lazy-column">' + s.build() + '</div>';
    s.fields = F;
    foot.innerHTML = '<hr role="presentation"><footer>' + (LI.step ? '<button type="button" id="ea-back"><span><span>Back</span></span></button>' : '') + '<button type="button" id="ea-go"><span><span>' + s.button + '</span></span></button></footer>';
    for (const f of F) wire(f);
    dlg.querySelector('#ea-go').addEventListener('click', go);
    const b = dlg.querySelector('#ea-back'); if (b) b.addEventListener('click', () => { LI.step--; render(); });
  }
  function fileBox(onFile) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf,application/msword';
    document.body.appendChild(inp);
    inp.addEventListener('change', () => { const f0 = inp.files && inp.files[0]; if (f0) onFile(f0); });
    return inp;
  }
  function wire(f) {
    if (f.kind === 'radio') {
      dlg.querySelectorAll('input[name="' + f.name + '"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) state[f.key] = r.getAttribute('data-v'); }));
      return;
    }
    if (f.kind === 'resume') {
      const hook = (r) => { r.addEventListener('change', () => { if (r.checked) state.resume = r.getAttribute('aria-label'); }); if (r.checked) state.resume = r.getAttribute('aria-label'); };
      dlg.querySelectorAll('input[name="radio-group-resume"]').forEach(hook);
      dlg.querySelector('#up-res').addEventListener('click', () => {
        const inp = fileBox((f0) => f0.arrayBuffer().then((b) => {
          LI.uploads.push({ name: f0.name, type: f0.type, size: f0.size, head: String.fromCharCode.apply(null, new Uint8Array(b).slice(0, 5)) });
          setTimeout(() => {
            dlg.querySelectorAll('input[name="radio-group-resume"]').forEach((r) => { r.checked = false; });
            dlg.querySelector('#res-cards').insertAdjacentHTML('afterbegin', card(f0.name, true));
            hook(dlg.querySelector('#res-cards input'));
            // As live: a success toast inside the dialog, role=alert, that
            // stays up while the next step is checked.
            let t = dlg.querySelector('#ea-toasts');
            if (!t) { dlg.insertAdjacentHTML('beforeend', '<section id="ea-toasts"><h2 data-testid="toasts-title">1 notification</h2><div><div tabindex="0" aria-hidden="false"><div role="alert"><div><div><p>Resume uploaded successfully</p></div><button type="button" aria-label="Dismiss"><span></span></button></div></div></div></div></section>'); }
          }, 600);
        }));
        LI.pickerOpened++;
        inp.click();
      });
      dlg.querySelector('#up-cl').addEventListener('click', () => { const inp = fileBox(() => { LI.coverUploaded = true; }); inp.click(); });
      return;
    }
    const el = document.getElementById(f.id);
    if (f.kind === 'select') { el.addEventListener('change', () => { state[f.key] = el.options[el.selectedIndex].textContent; }); return; }
    el.addEventListener('input', () => { state[f.key] = el.value; if (f.kind === 'typeahead') delete state[f.key + '__picked']; });
    if (f.kind !== 'typeahead') return;
    const pop = document.createElement('div'); pop.setAttribute('popover', 'manual'); pop.setAttribute('data-testid', 'typeahead-results-popover');
    const lbId = 'typeahead-results-' + f.id; document.body.appendChild(pop);
    el.addEventListener('input', () => {
      clearTimeout(el.__t);
      el.__t = setTimeout(() => {
        const q = el.value.trim().toLowerCase();
        const all = ['Dublin, County Dublin, Ireland', 'Greater Dublin', 'County Dublin, Ireland', 'Dublin, Ohio, United States', 'Dublin, California, United States', 'Lucan, County Dublin, Ireland', 'London, England, United Kingdom'];
        const hits = q ? all.filter((x) => x.toLowerCase().indexOf(q.split(',')[0]) === 0) : [];
        pop.innerHTML = hits.length ? '<div data-testid="typeahead-results-container" id="' + lbId + '" role="listbox"><div data-testid="lazy-column">'
          + hits.map((h) => '<div role="option" id="' + rid() + '" aria-selected="false"><div role="button" tabindex="-1"><div><div><div><p>' + h + '</p></div></div></div></div></div>').join('') + '</div></div>' : '';
        if (hits.length) el.setAttribute('aria-owns', lbId); else el.removeAttribute('aria-owns');
        try { if (hits.length) pop.showPopover(); else pop.hidePopover(); } catch (e) {}
        el.closest('[data-expanded]').setAttribute('data-expanded', String(!!hits.length));
        // Only the inner button commits the choice, as on LinkedIn.
        pop.querySelectorAll('[role=option] [role=button]').forEach((b) => b.addEventListener('click', () => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(el, b.textContent.trim());
          state[f.key] = el.value; state[f.key + '__picked'] = true; pop.innerHTML = ''; el.removeAttribute('aria-owns'); try { pop.hidePopover(); } catch (e) {}
        }));
      }, 250);
    });
  }
  function errorFor(f) {
    const v = state[f.key];
    if (f.kind === 'resume') return v ? '' : 'Please select a resume';
    const req = /\*\s*$/.test(f.q || '');
    if (f.kind === 'radio' || f.kind === 'select') return !req || v ? '' : 'This field is required';
    const s = String(v == null ? '' : v).trim();
    if (!s) return req ? 'This field is required' : '';
    if (f.kind === 'typeahead' && !state[f.key + '__picked']) return 'This field is required';
    return f.validate ? f.validate(s) : '';
  }
  function go() {
    const s = STEPS[LI.step];
    LI.clicks.push(dlg.querySelector('#ea-go').textContent.trim());
    dlg.querySelectorAll('.err').forEach((e) => e.remove());
    const bad = [];
    for (const f of s.fields) {
      const e = errorFor(f); if (!e) continue;
      bad.push(f.key + ': ' + e);
      const w = f.kind === 'resume' ? body : dlg.querySelector('[componentkey="easyApplyFieldFocus_ea_validation_' + f.key + '"]');
      if (w) w.insertAdjacentHTML('beforeend', '<p class="err">' + e + '</p>');
    }
    if (bad.length) { LI.errors.push({ step: s.title, bad }); return; }
    for (const f of s.fields) LI.answers[f.key] = state[f.key];
    if (s.button === 'Submit application') {
      LI.submitted = true;
      body.innerHTML = '<h2>Your application was sent to ESW!</h2>';
      foot.innerHTML = '<footer><button type="button" id="ea-done"><span><span>Done</span></span></button></footer>';
      dlg.querySelector('#ea-done').addEventListener('click', () => dlg.remove());
      return;
    }
    LI.step++; setTimeout(render, 200);
  }
  function open() {
    if (document.querySelector('dialog[data-testid="dialog"]')) return;
    dlg = document.createElement('dialog');
    dlg.className = 'fcukhn fcukhm fcuguu'; dlg.setAttribute('data-testid', 'dialog'); dlg.setAttribute('aria-labelledby', 'dialog-header');
    dlg.innerHTML = '<button type="button" aria-label="Dismiss"><span></span></button><h2 id="dialog-header">Apply to ESW</h2><div id="ea-body"></div><div id="ea-foot"></div>';
    document.body.appendChild(dlg); dlg.show();
    body = dlg.querySelector('#ea-body'); foot = dlg.querySelector('#ea-foot');
    render();
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('beforeend', '<main><h1>Solutions Architect</h1><p>ESW · County Dublin, Ireland</p>'
      + '<button type="button" id="jobs-apply-button-id" aria-label="Easy Apply to Solutions Architect at ESW"><span>Easy Apply</span></button></main>');
    document.getElementById('jobs-apply-button-id').addEventListener('click', open);
  });
})();
