/**
 * Job Genie - Apply for me, the part that works on the page
 *
 * Injected into every frame of a job tab when "Apply for me" runs, and
 * driven one step at a time by apply-driver.js. Each step looks at the
 * page, does ONE thing, and says what it did:
 *
 *   jd       the page is the job description: open the application form
 *   auth     the site wants an account: fill your saved job-site login,
 *            create the account or sign in
 *   verify   the site emailed a code: type the code the driver found
 *   form     fill the page from your profile and saved answers, then
 *            Next, or stop at the final page
 *
 * SUBMITTING. With "Submit when everything checks out" on (the default),
 * the final Submit is pressed only when the page is completely clean: no
 * empty required field, no error the form shows, no captcha, the CV
 * attached and every required written question answered. Anything less
 * and the page is left filled for you, never submitted half-done. After
 * the press, the site's own confirmation is what counts as submitted.
 *
 * No AI and no paid service: every answer comes from your profile and
 * the answers you have saved.
 *
 * Ideas adapted, not copied, from two MIT projects: career-ops (opening
 * the form behind an Apply button, telling apart why a form cannot be
 * filled, checking the form after filling) and the Jobright automation
 * layer (job-site account walls, and never pressing a social sign-in).
 *
 * window.JGApplyEngine
 */
(function (global) {
  'use strict';
  if (global.JGApplyEngine && global.JGApplyEngine.__v >= 1) return;

  const C = () => global.AutofillCore;
  const V = () => global.ApplicationValidator;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  // THE PAGE'S OWN WORDS, NOT ITS COOKIE NOTICE (McKesson Workday, 13 Dec
  // 2026): its folded notice, [data-automation-id="legalNotice"], is 7,945
  // characters of page text ahead of everything else, so the first 4,000 to
  // 6,000 characters read here held no sign-in error, no "application
  // received" and no question. Cookie and legal notices are left out.
  const NOTICE_SEL = '[data-automation-id="legalNotice"],#onetrust-consent-sdk,#onetrust-banner-sdk,#CybotCookiebotDialog,#truste-consent-track,[id*="cookie" i],[class*="cookie" i]';
  const bodyText = (n) => {
    try {
      let t = (document.body && document.body.innerText) || '';
      if (t.length > 2000) {
        for (const el of document.querySelectorAll(NOTICE_SEL)) {
          if (el.parentElement && el.parentElement.closest(NOTICE_SEL)) continue;
          const s = String(el.innerText || '').trim();
          // Never a box holding the page itself: a notice has no fields.
          if (el.querySelector('form,main,[role="main"],textarea,select,input:not([type=hidden]):not([type=checkbox]):not([type=radio])')) continue;
          if (s.length >= 200) t = t.replace(s, ' ');
        }
      }
      return t.slice(0, n || 6000);
    } catch (e) { return ''; }
  };

  function visible(el) {
    try {
      if (C() && C().isVisible) return C().isVisible(el);
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden';
    } catch (e) { return false; }
  }

  /** Elements, including those inside open shadow roots. */
  function deepAll(sel, limit) {
    const out = [];
    const max = limit || 400;
    const walk = (root) => {
      if (out.length >= max) return;
      // Never another tool's panel (AutofillCore.isForeignUi).
      const foreign = (x) => { try { return !!(C() && C().isForeignUi && C().isForeignUi(x)); } catch (e) { return false; } };
      try { for (const el of root.querySelectorAll(sel)) { if (foreign(el)) continue; out.push(el); if (out.length >= max) return; } } catch (e) {}
      try {
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot && !foreign(el.shadowRoot)) walk(el.shadowRoot);
          if (out.length >= max) return;
        }
      } catch (e) {}
    };
    walk(document);
    return out;
  }

  const labelOf = (el) => {
    try { return norm((C() && C().labelFor(el)) || el.getAttribute('aria-label') || el.placeholder || el.name || ''); } catch (e) { return ''; }
  };
  const controlText = (el) => norm(el && (el.innerText || el.textContent || el.value
    || (el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'))) || ''));

  function nativeSet(el, value) {
    if (C() && C().setValue) return C().setValue(el, value);
    try {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    } catch (e) { el.value = value; }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function realClick(el) {
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    // Workday lays a transparent click_filter over many of its buttons
    // (Sign In, Create Account): that layer is what takes the click.
    // Only the layer lying over THIS button: a page with a Sign In button
    // and a Create Account link has one over Sign In alone, and the link
    // pressed through it signed in instead.
    let target = el;
    try {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const sib = el.parentElement && Array.from(el.parentElement.children).find((c) => c !== el && c.getAttribute('data-automation-id') === 'click_filter');
      if (top && top !== el && top.getAttribute && top.getAttribute('data-automation-id') === 'click_filter') target = top;
      else if (sib) {
        const s = sib.getBoundingClientRect();
        if (s.left <= r.left + 1 && s.right >= r.right - 1 && s.top <= r.top + 1 && s.bottom >= r.bottom - 1) target = sib;
      }
    } catch (e) {}
    try {
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: global }));
      }
    } catch (e) {}
    try { target.click(); } catch (e) {}
  }

  // ── THE FINAL SUBMIT: found, never pressed ────────────────────────────
  const SUBMIT_POSITIVE = /\bsubmit\b|^\s*send\b|\bsend\s+(my\s+)?(application|cv|r[eé]sum[eé])\b|^\s*(finish|complete)\s*(my\s+)?(application)?\s*$|\bcomplete\s+(my\s+)?application\b|\babsenden\b|\benvoyer\b|\bsoumettre\b|\benviar\b|\binvia\b|\bverzenden\b/i;
  const SUBMIT_NEGATIVE = /\b(cancel|back|previous|close|dismiss|skip|delete|remove|discard|withdraw|clear|reset|upload|browse|attach|add|edit|search|subscribe|newsletter|feedback|contact|chat|question|comment|report)\b|\b(sign|log)\s?in\b|\bcreate\s+account\b|\bregister\b|save\s+(as\s+)?draft|^\s*apply\b|apply\s+now|easy\s+apply/i;
  const isSubmitLabel = (t) => { const s = norm(t); return !!s && s.length <= 60 && !SUBMIT_NEGATIVE.test(s) && SUBMIT_POSITIVE.test(s); };
  // SmartRecruiters' one-click form draws Next and Submit as <spl-button>
  // elements, not <button>: nothing here matched, so a first page with
  // Next still to press was reported as "Filled and checked on the final
  // page" (Primark, 13 Dec 2026).
  const CLICKABLE = 'button,input[type="submit"],input[type="button"],a[role="button"],[role="button"],a,spl-button';
  const enabled = (el) => el && visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  function findSubmit() {
    const labelled = deepAll(CLICKABLE, 300).filter(enabled).find((el) => isSubmitLabel(controlText(el)));
    if (labelled) return labelled;
    // THE FORM'S OWN SUBMIT BUTTON, WHATEVER IT IS CALLED. Some forms end
    // with "Apply" or "Send" rather than "Submit", and those runs stopped
    // at "Ready to submit". Accepted only when it is the submit button of
    // the form holding the application (an email or CV field, or several
    // inputs) and there is no Next button: on a job page, "Apply" opens the
    // form and is never pressed as a submit.
    const own = deepAll('form button[type="submit"], form input[type="submit"], form button:not([type])', 40).filter(enabled).find((el) => {
      const t = controlText(el);
      if (!/^(apply|apply now|apply for (this )?(job|position|role)|send|done|finish|go)$/i.test(t)) return false;
      const f = el.closest('form');
      if (!f) return false;
      const inputs = f.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea');
      return inputs.length >= 3 && !!f.querySelector('input[type="email"], input[type="file"], input[name*="email" i]');
    });
    if (own && !deepAll(CLICKABLE, 300).filter(enabled).some((el) => NEXT_RE.test(controlText(el)))) return own;
    return null;
  }

  const NEXT_RE = /^(next|continue|save (and|&) continue|save (and|&) next|next step|next page|continue to|proceed|review( and continue)?|weiter|suivant|continuer|siguiente|continuar|avanti|volgende|dalej)\b/i;
  const SOCIAL_RE = /linkedin|google|facebook|apple|microsoft|indeed|github|twitter|\bsso\b|single sign/i;
  function findNext() {
    return deepAll(CLICKABLE, 300).filter(enabled).find((el) => {
      const t = controlText(el);
      return t.length <= 40 && NEXT_RE.test(t) && !isSubmitLabel(t) && !SOCIAL_RE.test(t);
    }) || null;
  }

  // ── WHAT KIND OF PAGE IS THIS ─────────────────────────────────────────
  function fields() {
    return deepAll('input,select,textarea,[role="combobox"]', 400).filter((el) => {
      const type = (el.type || '').toLowerCase();
      if (['hidden', 'submit', 'button', 'image', 'reset', 'search'].includes(type)) return false;
      return type === 'file' || visible(el);
    });
  }

  function hasApplicationForm() {
    const fs = fields();
    // A FORM KEPT BEHIND AN APPLY TAB (Recruitee, Hostaway, 4 Dec 2026):
    // only its hidden upload inputs counted, so the run "filled" a form it
    // never opened. Upload inputs alone, with every other field hidden and
    // an Apply button on screen, are not the form yet.
    const files = fs.filter((el) => (el.type || '').toLowerCase() === 'file');
    const shown = fs.filter((el) => (el.type || '').toLowerCase() !== 'file');
    if (files.length && !shown.length && deepAll('input:not([type=hidden]):not([type=file]),textarea,select', 40).length && applyTrigger()) return false;
    if (files.length) return true;
    if (document.querySelector('#application_form, #application-form, form.application-form, .application-form, [data-qa="application-form"], #application, form[action*="apply" i]')) {
      return fs.length >= 2;
    }
    const personal = fs.filter((el) => /name|e-?mail|phone|resume|cv|linkedin/i.test(labelOf(el) + ' ' + (el.name || '') + ' ' + (el.id || '')));
    return personal.length >= 3;
  }

  function passwordFields() { return deepAll('input[type=password]', 12).filter((el) => visible(el) && !el.disabled); }
  function emailField() {
    const c = deepAll('input[type=email],input[autocomplete="username"],input[autocomplete="email"],input[name*="email" i],input[id*="email" i],input[name*="user" i],input[id*="user" i],input[type=text],input:not([type])', 80)
      .filter((el) => visible(el) && !el.disabled && !el.readOnly && el.type !== 'password');
    // Workday marks its email box only with data-automation-id="email".
    return c.find((el) => /e-?mail|user.?name|user.?id|login/i.test(labelOf(el) + ' ' + (el.name || '') + ' ' + (el.id || '') + ' ' + (el.autocomplete || '') + ' ' + (el.type || '') + ' ' + (el.getAttribute('data-automation-id') || ''))) || null;
  }
  const AUTH_COPY = /(sign|log)\s?in\b|create (an )?(account|profile)|register|welcome back|forgot(ten)? (your )?password|reset (your )?password|enter your email|continue with (your )?email|existing (candidate|user)|returning (candidate|applicant)|already have an account|anmelden|konto erstellen|se connecter|cr[ée]er un compte|iniciar sesi[óo]n|crear (una )?cuenta|inloggen|account aanmaken/i;
  function emailChoice() {
    if (emailField() || passwordFields().length) return null;
    return deepAll('[data-automation-id="SignInWithEmailButton"]', 2).find(enabled)
      || deepAll('button,[role="button"],a', 120).filter(enabled)
        .find((b) => /^(sign ?in|log ?in|continue|apply) with (your )?e-?mail( address)?$|^use (your )?e-?mail( address)?$/i.test(controlText(b))) || null;
  }
  // AN EMAIL TO START, NO ACCOUNT (Oracle Cloud: Dell, JPMorgan Chase, 6 Dec
  // 2026): "Get started right away by simply using your email", one email
  // box, the terms box and Next. No password, so it was neither a sign-in
  // nor a form, and the run stopped with "No application form was found".
  function looksLikeEmailStart() {
    if (/myworkday(jobs|site)\.com$/i.test(location.hostname)) return false;
    if (passwordFields().length || hasApplicationForm()) return false;
    const ef = emailField();
    if (!ef || !findNext()) return false;
    const own = fields().filter((el) => visible(el) && !/checkbox|radio/i.test(el.type || '')
      && !/robots? only|leave (?:this )?(?:field )?blank|honey ?pot/i.test(labelOf(el) + ' ' + (el.name || '') + ' ' + (el.id || '')));
    if (own.length > 1) return false;
    return /using your e-?mail|enter your e-?mail|your e-?mail address|get started|to (get )?start/i.test(bodyText(3000))
      || /\/apply\/email\b/i.test(location.pathname);
  }
  async function emailStartStep(o) {
    const em = String((o.account && o.account.email) || '').trim();
    if (!em) return { state: 'needs-you', code: 'no-email', reason: 'Add your email address to your profile, then try again.' };
    const ef = emailField();
    if (ef && !norm(ef.value)) nativeSet(ef, em);
    tickConsents();
    await sleep(700);
    tickConsents();
    const btn = findNext();
    if (!btn) return { state: 'needs-you', code: 'no-next', reason: 'Your email is filled in. Press Next on the tab to continue.' };
    realClick(btn);
    return { state: 'moved', did: 'email-start' };
  }
  function looksLikeAuth() {
    // Workday's sign-in step first offers Google, LinkedIn or "Sign in with
    // email"; the email and password boxes only appear after that click.
    if (emailChoice()) return true;
    if (hasApplicationForm() && !passwordFields().length) return false;
    if (passwordFields().length) return true;
    if (!emailField()) return false;
    const urlSays = /\/(auth|login|signin|sign-in|register|account|candidate-?login)\b/i.test(location.pathname);
    return urlSays || AUTH_COPY.test(bodyText(3000));
  }
  const VERIFY_COPY = /verify your (email|account|address|identity)|verification (email|code|link)|check your (inbox|email)|we('ve| have)? sent (you )?(an? )?(email|code|link)|confirm your (email|identity)|enter the code we sent|one.?time (code|passcode)|code (was|has been) sent/i;
  // "Enter verification code digit 1 of six" (Oracle Cloud): one box per digit.
  const DIGIT_BOX = /\bdigit \d+ of\b|\bcharacter \d+ of\b|code digit|\bdigit \d+\b/i;
  // A CODE SPLIT ACROSS BOXES. Greenhouse's newer form asks for "the
  // 8-character code" in eight one-letter boxes under "Security code", and
  // none of them is labelled "code" on its own. Four or more empty
  // one-character boxes side by side are that code.
  function codeBoxes() {
    const one = deepAll('input[type=text],input[type=tel],input[type=number],input[type=password],input:not([type])', 120)
      .filter((el) => visible(el) && !el.disabled && !el.readOnly && (el.maxLength === 1 || el.getAttribute('maxlength') === '1'
        || DIGIT_BOX.test((el.getAttribute('aria-label') || '') + ' ' + labelOf(el))));
    if (one.length < 4) return [];
    // The largest set sharing a close ancestor, in page order.
    let best = [];
    for (const el of one) {
      const host = el.parentElement && (el.parentElement.parentElement || el.parentElement);
      const group = one.filter((x) => host && host.contains(x));
      if (group.length > best.length) best = group;
    }
    return best.length >= 4 ? best : [];
  }
  function codeField() {
    const boxes = codeBoxes();
    if (boxes.length && boxes.some((b) => !norm(b.value))) return boxes[0];
    return deepAll('input[type=text],input[type=tel],input[type=number],input:not([type])', 60)
      .filter((el) => visible(el) && !el.disabled && !el.readOnly && !norm(el.value))
      .find((el) => {
        const hay = labelOf(el) + ' ' + (el.name || '') + ' ' + (el.id || '') + ' ' + (el.autocomplete || '') + ' ' + (el.getAttribute('aria-label') || '');
        return !/password/i.test(hay) && /\b(code|otp|pin|one.?time|verification|passcode|token|security)\b/i.test(hay);
      }) || null;
  }
  // How long the code is: the boxes, or the page's own words ("the
  // 8-character code").
  function codeLength() {
    const n = codeBoxes().length;
    if (n) return n;
    const m = /\b(\d{1,2})[- ](?:character|digit|letter)s?\b[^.]{0,30}\bcode\b/i.exec(bodyText(4000));
    return m ? Number(m[1]) : 0;
  }
  function looksLikeVerify() { return VERIFY_COPY.test(bodyText(4000)) && (!hasApplicationForm() || !!codeField()); }

  function challenge() {
    const t = (document.title || '').toLowerCase();
    const b = bodyText(4000).toLowerCase();
    const u = location.href.toLowerCase();
    const dom = !!document.querySelector('#challenge-running, #challenge-form, .cf-browser-verification, #px-captcha, #cf-please-wait');
    const hits = [/just a moment|checking your browser|attention required|verifying you/.test(t),
      /__cf_chl|challenges\.cloudflare\.com|captcha-delivery|px-captcha/.test(u), dom,
      /verify (you|that you) are (a )?human|are you human|not a robot|checking your browser/.test(b)].filter(Boolean).length;
    return hits >= 2;
  }
  // THE "I'M NOT A ROBOT" BOX. When the setting is on, Apply for me ticks
  // the box once, as the last thing before Submit (a tick goes stale in a
  // couple of minutes, and a second tick undoes the first). It never
  // solves a picture puzzle: when one appears, the run stops for you.
  const CAPTCHA_BOXES = [
    { kind: 'recaptcha', sel: 'iframe[src*="recaptcha/api2/anchor"], iframe[src*="recaptcha/enterprise/anchor"]' },
    { kind: 'hcaptcha', sel: 'iframe[src*="hcaptcha"][src*="frame=checkbox"], iframe[data-hcaptcha-widget-id][title*="checkbox" i]' },
    // Workable draws its Turnstile in a div#turnstile-container-* whose
    // frame sits in a closed shadow root, so .cf-turnstile never matched
    // (8 Dec 2026).
    { kind: 'turnstile', sel: '.cf-turnstile, [id^="turnstile-container"], iframe[src*="challenges.cloudflare.com"]' },
  ];
  /** A box ticked already: the widget wrote its token into the form. */
  function captchaSolved() {
    const tokens = deepAll('textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"], input[name="cf-turnstile-response"]', 10);
    return tokens.length > 0 && tokens.some((el) => String(el.value || '').length > 20);
  }
  /** A picture puzzle is open: only you can answer it. */
  function captchaPuzzle() {
    for (const el of deepAll('iframe[src*="recaptcha/api2/bframe"], iframe[src*="recaptcha/enterprise/bframe"], iframe[src*="hcaptcha"][src*="frame=challenge"]', 10)) {
      const r = el.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 200 && visible(el)) return true;
    }
    return false;
  }
  /** The centre of the tick box, in this frame's viewport pixels, or null. */
  function captchaBox() {
    if (captchaSolved() || captchaPuzzle()) return null;
    for (const { kind, sel } of CAPTCHA_BOXES) {
      for (const el of deepAll(sel, 10)) {
        let r = el.getBoundingClientRect();
        if (r.width < 60 || r.height < 40 || !visible(el)) continue;
        try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); r = el.getBoundingClientRect(); } catch (e) {}
        // The box sits at the left of the widget, centred top to bottom
        // (the compact reCAPTCHA keeps it near the top).
        const y = kind === 'recaptcha' && r.height > 100 ? 30 : r.height / 2;
        return { kind, x: Math.round(r.left + 28), y: Math.round(r.top + y), w: Math.round(r.width), h: Math.round(r.height) };
      }
    }
    return null;
  }

  // Only a captcha a person has to click. The invisible reCAPTCHA badge on
  // nearly every form needs nothing and is ignored, and a box already
  // ticked is done.
  function interactiveCaptcha() {
    if (captchaSolved() && !captchaPuzzle()) return false;
    const sels = ['iframe[src*="recaptcha/api2/anchor"]', '.g-recaptcha[data-size="normal"]', 'iframe[src*="hcaptcha"]',
      '.cf-turnstile', '[id^="turnstile-container"]', 'iframe[src*="turnstile"]', 'iframe[src*="arkoselabs"]', 'iframe[src*="funcaptcha"]', '.geetest_holder'];
    for (const s of sels) {
      for (const el of deepAll(s, 20)) {
        const r = el.getBoundingClientRect();
        if (r.width >= 60 && r.height >= 40 && visible(el)) return true;
      }
    }
    return false;
  }
  // AFTER SUBMIT ON WORKABLE (8 Dec 2026, from LazyApply's 7 Dec run).
  // A "Verify you are human" box opens under the form and Submit greys
  // out, with no error text: 14 applications sat there unsent. And after
  // about 40 applications in an hour Workable answers "Something went
  // wrong. Please try again later": nothing was sent.
  const SITE_REFUSED = /something went wrong\.?\s*we are working on (this|it)|please try again later/i;
  function humanCheck() {
    for (const e of deepAll('[id^="turnstile-container"], .cf-turnstile, iframe[src*="challenges.cloudflare.com"]', 10)) {
      if (e.hidden || (e.parentElement && e.parentElement.closest('[hidden]'))) continue;
      const r = e.getBoundingClientRect();
      if (r.height >= 40 && r.width >= 120 && visible(e)) return true;
    }
    return false;
  }
  function isWorkable() { return /(^|\.)workable\.com$/i.test(location.hostname); }

  // WORKDAY'S "VERIFY YOUR ACCOUNT BEFORE YOU SIGN IN OR REQUEST A
  // VERIFICATION EMAIL": Workday sends nothing until that link is pressed,
  // so the inbox stayed empty (Nexperia, Ipsen, kCura, 7 Dec 2026). It is
  // pressed once per site in 30 minutes, before the inbox is read.
  const RESEND_RE = /request a (new )?verification (e-?mail|link)|resend (the )?(account )?(verification|activation)( e-?mail| link)?|send (the |a )?(verification|activation) (e-?mail|link) again|send (verification|activation) (e-?mail|link)/i;
  function requestVerificationEmail() {
    const W = global.JGWorkday;
    if (!(W && W.isWorkday && W.isWorkday())) return '';
    const key = 'jg_verify_asked|' + location.hostname;
    try { if (Date.now() - Number(localStorage.getItem(key) || 0) < 30 * 60000) return ''; } catch (e) {}
    const els = deepAll('button, a, [role="button"], [role="link"], [data-automation-id]', 300).filter(visible);
    const auto = (el) => el.getAttribute('data-automation-id') || '';
    const hit = els.find((el) => /resend|verification/i.test(auto(el)) && !/^(email|password|verifyPassword)$/i.test(auto(el)) && /^(button|a)$/i.test(el.tagName))
      || els.find((el) => { const t = controlText(el); return t.length < 120 && RESEND_RE.test(t); });
    if (!hit) return '';
    try { localStorage.setItem(key, String(Date.now())); } catch (e) {}
    setTimeout(() => realClick(hit), 30);
    return controlText(hit).slice(0, 60) || 'verification email';
  }

  const CLOSED = /no longer accepting|position has been filled|posting (is|has been) closed|job (is )?no longer available|this (job|position|posting|role) (is |has )?(closed|expired|been filled|no longer)|applications? (are|is) (now )?closed/i;

  // WORKDAY'S START CHOICES: only "Apply Manually". "Autofill with Resume"
  // lets Workday's parser rewrite your history, and "Use My Last
  // Application" re-sends an old one; both are links into /apply/, which
  // the matcher below would otherwise accept as the application.
  const WD_NOT_MANUAL = /autofill ?with ?resume|use ?my ?last ?application|autofillWithResume|useMyLastApplication|^autofill application$/i;
  // NOT THIS JOB'S APPLY (EPRI, 6 Dec 2026): the header's "Apply for Future
  // Consideration" is a talent-pool sign-up, and was pressed while
  // Workday's Apply Manually box was still drawing.
  const NOT_THIS_JOB = /future consideration|talent (community|pool|network)|join our (talent|team network)|job alerts?|general application|navigationItem-|utilityButton/i;
  function workdayManual() {
    const byAid = deepAll('[data-automation-id="applyManually"]', 3).find(enabled);
    if (byAid) return byAid;
    const byHref = deepAll('a[href*="applyManually" i]', 3).find(enabled);
    if (byHref) return byHref;
    return deepAll('button,a,[role="button"]', 200).filter(enabled)
      .find((el) => /^(apply manually|manuell bewerben|postuler manuellement|(postular|solicitar) manualmente|candidatar(-se)? manualmente|candidati manualmente|handmatig solliciteren|aplikuj ręcznie)$/i.test(controlText(el))) || null;
  }
  function applyTrigger() {
    // A Workday start dialog is open: Apply Manually, and nothing else.
    if (/myworkday(jobs|site)\.com$/i.test(location.hostname)) {
      const manual = workdayManual();
      if (manual) return manual;
    }
    // A link straight to the application on a known ATS, or the site's own
    // apply path: followed in this tab.
    const links = deepAll('a[href]', 400).filter((a) => visible(a))
      .filter((a) => !NOT_THIS_JOB.test(controlText(a) + ' ' + (a.getAttribute('data-automation-id') || '')))
      .filter((a) => !WD_NOT_MANUAL.test(controlText(a) + ' ' + (a.getAttribute('href') || '') + ' ' + (a.getAttribute('data-automation-id') || '')));
    const ats = links.find((a) => {
      const h = a.getAttribute('href') || '';
      return /greenhouse\.io|lever\.co|ashbyhq\.com|rippling|smartrecruiters|workable|recruitee|teamtailor|bamboohr|jobvite|myworkdayjobs|icims|\/apply\b|\/application\b/i.test(h)
        && !/submit|linkedin\.com|indeed\.com|facebook|twitter|mailto:/i.test(h)
        && /apply|application|interested/i.test(controlText(a) + ' ' + h);
    });
    if (ats) return ats;
    // Workday names its Apply button, in every language.
    const wd = deepAll('[data-automation-id="adventureButton"],[data-automation-id="applyButton"],[data-automation-id="jobPostingApplyButton"]', 5).find(enabled);
    if (wd) return wd;
    // On Workday only its own Apply button counts: anything else named
    // "Apply…" there is the site's header or a talent pool.
    if (/myworkday(jobs|site)\.com$/i.test(location.hostname) && deepAll('[data-automation-id="adventureButton"]', 2).length) return null;
    return deepAll('button,a,[role="button"]', 300).filter(enabled).find((el) => {
      const t = controlText(el);
      return t.length <= 40 && /^(apply( now| for this (job|position|role)| to this job| here| online)?|start (your )?application|begin application|i'?m interested|(jetzt )?bewerben|postuler|candidater|solicitar|aplicar|candidatarse|candidati|solliciteren|aplikuj)\b/i.test(t)
        && !/submit|applied|withdraw|save|easy apply|linkedin|indeed/i.test(t)
        && !WD_NOT_MANUAL.test(t + ' ' + (el.getAttribute('href') || '') + ' ' + (el.getAttribute('data-automation-id') || ''))
        && !NOT_THIS_JOB.test(t + ' ' + (el.getAttribute('data-automation-id') || ''));
    }) || null;
  }

  // ── COOKIE BANNERS ──────────────────────────────────────────────────
  // A consent banner sits over the Apply button and the form, and a click
  // under it lands on the banner. Closed first, with the least consent the
  // banner offers: "Reject all" or "Necessary only" before "Accept".
  const COOKIE_BOX = '[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[id*="onetrust" i],[id*="CybotCookiebot" i],[class*="cc-window" i],[id*="didomi" i],[id*="usercentrics" i],[class*="gdpr" i],[aria-label*="cookie" i],[role="dialog"],[role="alertdialog"]';
  function cookieButton() {
    const boxes = deepAll(COOKIE_BOX, 40).filter((b) => visible(b) && /cookie|consent|privacy|tracking/i.test(norm(b.textContent).slice(0, 1500)));
    for (const prefer of [/^(reject|decline|deny|refuse)( all| optional| non-essential| additional)?( cookies)?$|necessary (cookies )?only|only (necessary|essential|required)|essential (cookies )?only|continue without accepting/i,
      /^(accept|allow|agree|ok|okay|got it|i agree|i understand|understood|close)( all)?( cookies)?$|^accept (all|and close)/i]) {
      for (const b of boxes) {
        const btn = Array.from(b.querySelectorAll('button,[role="button"],a,input[type="button"],input[type="submit"]')).filter((x) => !(C() && C().isForeignUi && C().isForeignUi(x)))
          .find((x) => visible(x) && prefer.test(controlText(x)) && !/settings|preferences|manage|customi[sz]e|more info|learn more/i.test(controlText(x)));
        if (btn) return btn;
      }
    }
    return null;
  }

  // ── JOB BOARDS ──────────────────────────────────────────────────────
  // Indeed and LinkedIn list jobs whose application is on the employer's
  // own site: the "Apply on company site" link goes there. Their own
  // one-click forms need your Indeed or LinkedIn login, which Job Genie
  // never signs into.
  const BOARD_HOST = /(^|\.)(indeed\.[a-z.]+|linkedin\.com|glassdoor\.[a-z.]+|ziprecruiter\.com)$/i;
  function companySiteLink() {
    return deepAll('a[href],button,[role="button"]', 400).filter(enabled).find((el) => {
      const t = controlText(el);
      return /apply on (the )?(company|employer)('?s)? (site|website)|apply on company|continue to (the )?(company|employer) (site|website)|apply externally|external apply/i.test(t)
        || (el.tagName === 'A' && /^apply( now)?$/i.test(t) && el.href && !BOARD_HOST.test(safeHost(el.href)) && /^https?:/i.test(el.href));
    }) || null;
  }
  function safeHost(u) { try { return new URL(u, location.href).hostname; } catch (e) { return ''; } }
  function boardOnlyApply() {
    return deepAll('button,a,[role="button"]', 300).filter(enabled).some((el) => /^(easy apply|apply now|indeed apply|apply with indeed|quick apply)$/i.test(controlText(el)));
  }

  // The site's own word that the application went in.
  // Every way a site says it (application-confirmed.js, loaded first); the
  // short list stays for a page where that file did not load.
  const CONFIRMED = (globalThis.ApplicationConfirmed && globalThis.ApplicationConfirmed.TEXT)
    || /thank(s| you) for (applying|your application|your interest in (joining|working)|submitting)|application (has been |was )?(received|submitted|sent|complete)|we('ve| have) (received|got) your application|successfully (submitted|applied)|your application is (on its way|complete|in)|you('ve| have) (successfully )?applied/i;
  const ALREADY = /you('ve| have) already applied|already (submitted|applied) (an application|for this|to this)|application already (exists|submitted)/i;
  function confirmed() {
    const t = bodyText(5000);
    const AC = globalThis.ApplicationConfirmed;
    const byUrl = AC && AC.testUrl ? AC.testUrl(location.href) : /\/(thank-?you|thanks|confirmation|success|submitted)\b/i.test(location.pathname);
    // "Thanks for your interest in a career with Workday!" heads Workday's
    // Create Account page (6 Dec 2026): a weak phrase counts only as the
    // answer to a Submit pressed in this tab in the last ten minutes.
    const strong = AC && AC.testStrong ? AC.testStrong(t) : CONFIRMED.test(t);
    let pressed = 0; try { pressed = Number(sessionStorage.getItem('jg_submit_pressed') || 0); } catch (e) {}
    const weakOk = pressed && Date.now() - pressed < 600000 && CONFIRMED.test(t);
    if (!(strong || weakOk || byUrl) || findSubmit()) return false;
    // Text alone, with the form's next step still on screen, is not it.
    if (!byUrl && AC && AC.formGoesOn && AC.formGoesOn(document)) return false;
    return true;
  }

  function classify() {
    if (confirmed()) return { kind: 'done' };
    if (ALREADY.test(bodyText(5000))) return { kind: 'blocked', code: 'already-applied', reason: 'The site says you have already applied to this job.' };
    if (challenge()) return { kind: 'blocked', code: 'bot-challenge', reason: 'The site is asking to check you are human before it shows the form. Open the tab and complete the check.' };
    if (looksLikeVerify()) return { kind: 'verify' };
    if (looksLikeEmailStart()) return { kind: 'email-start' };
    if (looksLikeAuth()) return { kind: 'auth' };
    // A Workday wizard page is the form, though its fields are buttons
    // and lists rather than inputs.
    const W = global.JGWorkday;
    if (hasApplicationForm() || (W && W.isWizard && W.isWizard())) return { kind: 'form' };
    if (CLOSED.test(bodyText(6000)) || /not found|no longer|expired/i.test(document.title || '')) {
      return { kind: 'blocked', code: 'expired', reason: 'This posting is closed and no longer takes applications.' };
    }
    if (BOARD_HOST.test(location.hostname)) {
      if (companySiteLink()) return { kind: 'board' };
      if (boardOnlyApply()) return { kind: 'blocked', code: 'board-login', reason: 'This job only takes applications through ' + (/linkedin/i.test(location.hostname) ? 'LinkedIn Easy Apply' : /indeed/i.test(location.hostname) ? 'Indeed\'s own form' : 'the job board\'s own form') + ', which needs your login there. Job Genie never signs into it. Open the tab to apply yourself.' };
    }
    if (applyTrigger()) return { kind: 'jd' };
    if (/^(jobs|careers|all jobs|open (positions|roles)|search jobs|current openings)\b/i.test(document.title || '')
      || /\/(jobs|careers|search|positions)\/?(\?|$)/i.test(location.pathname)) {
      return { kind: 'blocked', code: 'listing-page', reason: 'This is a careers listing, not a single job. Open the job itself and try again.' };
    }
    return { kind: 'blocked', code: 'no-form', reason: 'No application form or Apply button was found on this page.' };
  }

  /** A fingerprint of the current step, so the driver can tell a new page from the same one. */
  function signature() {
    const f = fields();
    const W = global.JGWorkday;
    const wd = W && W.isWizard() ? W.activeStepName() + '|' : '';
    return location.pathname + '|' + wd + f.length + '|' + f.slice(0, 12).map((el) => el.name || el.id || '').join(',');
  }

  function uploadState() {
    const inputs = deepAll('input[type=file]', 20);
    const want = (el, re) => re.test(labelOf(el) + ' ' + (el.name || '') + ' ' + (el.id || '') + ' ' + (el.accept || ''));
    const cv = inputs.filter((el) => want(el, /resume|cv|curriculum/i) || inputs.length === 1);
    const has = (el) => !!(el.files && el.files.length);
    return { any: inputs.length > 0, cvEmpty: cv.length > 0 && !cv.some(has) };
  }

  // ── ACCOUNT WALLS ─────────────────────────────────────────────────────
  // Only on job sites. A personal account (LinkedIn, Indeed, Google) is
  // never signed into here, whatever the page asks.
  const PERSONAL_HOSTS = /(^|\.)(linkedin|indeed|glassdoor|ziprecruiter|dice|monster|google|facebook|apple|microsoft|github|jobright)\.[a-z.]+$/i;

  function authSubmit(mode) {
    const SIGNIN = /^(sign ?in|log ?in|continue|next|get started|anmelden|weiter|se connecter|continuer|iniciar sesi[óo]n|entrar|continuar|inloggen|aanmelden)\b/i;
    const CREATE = /^(create (an? )?(account|profile)|create my account|register|sign ?up|continue|next|get started|konto erstellen|registrieren|cr[ée]er (un )?compte|crear (una )?cuenta|account aanmaken)\b/i;
    const known = deepAll('[data-automation-id="createAccountSubmitButton"],[data-automation-id="signInSubmitButton"]', 4).find(enabled);
    if (known) return known;
    const re = mode === 'create' ? CREATE : SIGNIN;
    const btns = deepAll('button,input[type=submit],input[type=button],[role="button"],a[role="button"]', 200)
      .filter(enabled).filter((b) => !SOCIAL_RE.test(controlText(b) + ' ' + (b.className || '')));
    return btns.find((b) => re.test(controlText(b))) || btns.find((b) => /^(submit|continue|next)\b/i.test(controlText(b))) || null;
  }

  function inFormLink(re) {
    return deepAll('button,a,[role="button"]', 200).filter(enabled)
      .filter((b) => !/utilityButtonSignIn|headerSignIn/i.test(b.getAttribute('data-automation-id') || ''))
      .find((b) => controlText(b).length < 50 && re.test(controlText(b))) || null;
  }

  function tickConsents() {
    // Workday's terms box on Create Account often has no label of its own.
    for (const c of deepAll('input[data-automation-id="createAccountCheckbox"]', 2).filter(visible)) if (!c.checked) realClick(c);
    for (const c of deepAll('input[type=checkbox]', 40)) {
      const l = labelOf(c);
      if (c.checked || !/agree|accept|consent|acknowledge|privacy|terms/i.test(l) || /marketing|newsletter|subscribe|job alerts?|offers|promotions|updates about|new (?:job )?opportunities|talent (?:community|network|pool)|communications/i.test(l)) continue;
      const target = visible(c) ? c : drawnBoxFor(c);
      if (target && target._native) target.click();
      else if (target) realClick(target);
    }
  }

  // A HIDDEN CHECKBOX WITH A DRAWN ONE IN ITS PLACE (Oracle Cloud, JPMorgan
  // Chase, 6 Dec 2026): the real input is invisible and the box you see is
  // a span inside its label. Skipping the hidden input left "I agree with
  // the terms and conditions" unticked, Next was refused and the site put
  // up its hCaptcha. The drawn box is clicked; failing that, the label.
  function drawnBoxFor(c) {
    const lab = (c.id && document.querySelector('label[for="' + CSS.escape(c.id) + '"]')) || c.closest('label');
    const scope = lab || c.parentElement;
    if (!scope) return null;
    const drawn = Array.from(scope.querySelectorAll('[class*="checkbox__button"], [class*="checkbox-button"], [role="checkbox"], [class*="checkbox"]:not(input)'))
      .find((e) => e !== c && visible(e) && !e.querySelector('a'));
    if (drawn) return drawn;
    // No drawn box: the input's own click, which ticks it and tells the
    // page (never a click on the label, whose words are often a link).
    return { click: () => c.click(), _native: true };
  }

  // The text of the errors a page is showing: alerts, error messages, and
  // the notes tied to a field marked invalid. Never the page's standing
  // instructions.
  function shownErrorText() {
    const out = [];
    for (const e of deepAll('[role="alert"], [aria-live="assertive"], [data-automation-id*="error" i], [class*="error" i], [id*="error" i]', 60)) {
      if (!visible(e)) continue;
      const t = norm(e.textContent);
      if (t && t.length < 400) out.push(t);
    }
    for (const f of deepAll('input[aria-invalid="true"]', 20)) {
      for (const id of String(f.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)) {
        const d = document.getElementById(id);
        if (d && visible(d)) out.push(norm(d.textContent));
      }
    }
    return out.join('\n');
  }

  const CREATE_LINK = /^(create (an )?account|create my account|sign ?up|register|new user|don'?t have an account|konto erstellen|cr[ée]er un compte|crear (una )?cuenta|criar conta|crea (un )?account|account aanmaken)/i;
  // What a refused sign-in or a taken address says in the languages Workday
  // is shown in. Read only from the errors a page shows, never its text.
  const WRONG_LOGIN_X = /(?:e-?mail|passwort|kennwort|mot de passe|contrase[ñn]a|senha|password|wachtwoord|has[łl]o)[^.\n]{0,60}(?:falsch|ungültig|incorrecte?s?\b|invalides?\b|incorrect[oa]s?|no (?:es |son )?v[aá]lid[oa]s?|inv[aá]lid[oa]s?|errat[aoi]|non valid[aoi]|onjuist|ongeldig|nieprawidłow)|(?:ungültige|falsche|onjuiste?|ongeldige?|nieprawidłow\w*)[^.\n]{0,40}(?:e-?mail|passwort|kennwort|wachtwoord|hasło)/i;
  const EXISTS_X = /existiert bereits|bereits (?:registriert|vorhanden|verwendet)|existe d[ée]j[àa]|d[ée]j[àa] (?:utilis|enregistr|associ)|ya (?:existe|est[áa] registrad)|j[áa] existe|esiste gi[àa]|gi[àa] (?:registrat|in uso)|bestaat al\b|al in gebruik|już istnieje/i;
  const FORGOT_X = /^(forgot (your )?password|forgotten (your )?password|reset (your )?password|trouble (signing|logging) in|can'?t (sign|log) in|passwort vergessen|mot de passe oublié|¿?has olvidado|¿?olvid|esqueceu|password dimenticata|wachtwoord vergeten)/i;
  const RESET_ASKED = /password (?:has |is )?expired|(?:must|need to|required to|have to|please) (?:change|reset|update) your password|password (?:change|reset) (?:is )?required|passwort (?:ist )?abgelaufen|mot de passe a expiré|contraseña ha (?:caducado|expirado)/i;
  const RESET_SENT = /(?:sent|emailed)[^.\n]{0,60}(?:reset|new password|change your password)|(?:reset|change)[^.\n]{0,40}(?:link|email)[^.\n]{0,20}(?:sent|on its way)/i;
  const forgotLink = () => inFormLink(FORGOT_X) || deepAll('[data-automation-id="forgotPasswordLink"]', 2).find(enabled);

  async function authStep(o) {
    if (PERSONAL_HOSTS.test(location.hostname)) {
      return { state: 'needs-you', code: 'personal-login', reason: 'This page wants your personal ' + location.hostname.split('.').slice(-2, -1)[0] + ' login. Sign in on the tab yourself.' };
    }
    const acct = o.account || {};
    if (acct.unreadable && !acct.password) {
      return { state: 'needs-you', code: 'login', reason: 'Your saved job-site password could not be read. Enter it again under Settings, Job site accounts, or sign in on the tab.' };
    }
    if (!acct.email || !acct.password) {
      return { state: 'needs-you', code: 'login', reason: 'This site needs an account. Add a job-site login under Settings, Job site accounts, or sign in on the tab.' };
    }
    // Google / LinkedIn / email: always email. A personal account is never used.
    const viaEmail = emailChoice();
    if (viaEmail) { setTimeout(() => realClick(viaEmail), 30); return { state: 'moved', did: 'sign-in-with-email' }; }
    // The errors the page shows are read on their own too (McKesson
    // Workday, 13 Dec 2026): its folded cookie notice is 8,000 characters
    // of page text before the form, so "You may have entered the wrong
    // email address or password" was past the first 4,000 and never read.
    // Sign In was pressed 4 times and "Forgot your password?" never.
    const text = bodyText(4000) + '\n' + shownErrorText();
    // A SESSION THAT RAN OUT: the page is reloaded and the step runs again.
    if (/session (has )?(expired|timed out)|your session (is|has) (expired|ended)|signed out due to inactivity/i.test(text) && !o.reloaded) {
      setTimeout(() => location.reload(), 30);
      return { state: 'auth', did: 'reload-session' };
    }
    // TOO MANY TRIES: the site has blocked sign-in for now. Another try
    // only extends the block.
    if (/too many (sign[- ]?in |login )?(attempts|tries)|temporarily (locked|blocked|disabled)|try again (later|in \d+)/i.test(text)) {
      return { state: 'needs-you', code: 'login-blocked', reason: 'This site has paused sign-in after too many tries. Wait, then use "Forgot your password?" on the tab.' };
    }

    // THE PASSWORD RESET, STEP BY STEP. An account made here before with a
    // different password (by you, or another tool) rejects the saved one,
    // and a locked account does too. The site's own "Forgot your
    // password?" fixes both: the reset email is read from your Gmail and
    // your saved Job Genie password is set, once per run.
    if (o.resetStage === 'forgot' && emailField() && !passwordFields().length) {
      const ef0 = emailField();
      if (!norm(ef0.value)) nativeSet(ef0, acct.email);
      await sleep(250);
      const send = deepAll('button,input[type=submit],[role="button"]', 80).filter(enabled)
        .find((b) => /^(submit|send|reset( password)?|continue|next|request|email me|send (me )?(a )?(reset )?(link|email))\b/i.test(controlText(b)));
      if (!send) return { state: 'needs-you', code: 'reset-no-button', reason: 'The password reset form is filled in, but there was no Send button to press. Finish it on the tab.' };
      setTimeout(() => realClick(send), 30);
      return { state: 'reset-requested', host: location.hostname };
    }
    if (o.resetStage === 'link' && passwordFields().length) {
      for (const f of passwordFields()) nativeSet(f, acct.password);
      await sleep(300);
      const set = deepAll('button,input[type=submit],[role="button"]', 80).filter(enabled)
        .find((b) => /^(reset|change|update|set|save|submit|continue|confirm)\b/i.test(controlText(b)));
      if (!set) return { state: 'needs-you', code: 'reset-no-button', reason: 'Your saved password is filled in on the reset page, but there was no button to press. Finish it on the tab.' };
      setTimeout(() => realClick(set), 30);
      return { state: 'auth', did: 'reset-password', accountHost: location.hostname };
    }

    // THE SITE ASKS FOR A NEW PASSWORD ITSELF: "Your password has expired",
    // "You must reset your password". The emailed link is followed as for a
    // forgotten one; where nothing was sent yet, "Forgot your password?" asks.
    if (!o.resetStage && passwordFields().length < 2 && RESET_ASKED.test(text)) {
      if (o.canReset && RESET_SENT.test(text)) return { state: 'reset-requested', host: location.hostname };
      const forgot = o.canReset && forgotLink();
      if (forgot) { setTimeout(() => realClick(forgot), 30); return { state: 'auth', did: 'forgot-password' }; }
      return { state: 'needs-you', code: 'reset-needed', reason: 'This site wants you to set a new password before you sign in. '
        + (o.canReset ? 'Use "Forgot your password?" on the tab.' : 'Open the link it emails you, or connect Gmail under Settings, Job site accounts, so Job Genie can follow it.') };
    }
    // A reset link that has run out, or a password the site has had before.
    if (o.resetStage && /link (?:is |has )?(?:no longer valid|expired|already been used)|(?:cannot|can't|must not) (?:be the same as|reuse|use)[^.\n]{0,60}password|previously used password/i.test(text)) {
      return { state: 'needs-you', code: 'reset-refused', reason: 'The site did not take the password reset ("' + ((text.match(/[^.\n]*(?:expired|no longer valid|already been used|reuse|same as|previously used)[^.\n]*/i) || [''])[0].trim().slice(0, 120)) + '"). Use "Forgot your password?" on the tab once more.' };
    }
    const oneBox = passwordFields().length < 2;     // a sign-in form, not Create Account
    let wrongLogin = false;
    if (/wrong (email|password)|incorrect (email|password)|invalid (email|password|credentials)|might be locked|locked out|account (is |has been )?locked/i.test(text) || WRONG_LOGIN_X.test(shownErrorText())) wrongLogin = oneBox && (o.authAttempts || 0) > 0;
    // NO ACCOUNT HERE AFTER ALL (25 Dec 2026): the site was noted as known
    // when Create Account was pressed, not when it worked, so later runs
    // signed in to nothing, asked for a reset of nothing and stopped. A
    // refused sign-in tries Create Account once: it goes in, or the site
    // says the address exists and the reset is right.
    if (wrongLogin && !o.triedCreate && !o.existsSeen && !o.resetStage) {
      const toCreate = inFormLink(CREATE_LINK) || deepAll('[data-automation-id="createAccountLink"]', 2).find(enabled);
      if (toCreate) { setTimeout(() => realClick(toCreate), 30); return { state: 'auth', did: 'open-create-account', wrongLogin: true }; }
    }
    // (Known to exist and already refused once: no second try, which only
    // brings the site's lock closer.)
    if (wrongLogin || (oneBox && passwordFields().length && o.wrongSeen && o.existsSeen && !o.resetStage)) {
      if (o.canReset && (!o.resetStage || o.resetStage === 'forgot')) {
        const forgot = forgotLink();
        if (forgot) { setTimeout(() => realClick(forgot), 30); return { state: 'auth', did: 'forgot-password' }; }
      }
      return { state: 'needs-you', code: 'login-failed', reason: o.resetStage === 'done'
        ? 'Your saved job-site password still did not work after the reset. Sign in on the tab.'
        : o.canReset
          ? 'Your saved job-site password did not work here, and there was no "Forgot your password?" link to use. Sign in on the tab.'
          : 'An account already exists here with a different password. Connect Gmail under Settings, Job site accounts, so Job Genie can reset it to your saved password, or use "Forgot your password?" on the tab.' };
    }
    // THE SITE'S PASSWORD RULES: a saved password it will not accept for a
    // new account is said plainly, with the site's own rule.
    // Only what the site SHOWS AS AN ERROR counts (McKesson Workday, 13 Dec
    // 2026): its Create Account page always lists "Password Requirements:
    // A special character, A minimum of 8 characters...", and that list was
    // read as a refusal of the saved password.
    if ((o.authAttempts || 0) > 0 && passwordFields().length > 1) {
      const rule = (shownErrorText().match(/[^.\n]*(?:password (?:must|should|needs to)|must (?:contain|include|be at least)|at least \d+ characters|password (?:requirements|policy|is too (?:weak|short))|does not meet)[^.\n]*/i) || [])[0];
      if (rule) return { state: 'needs-you', code: 'password-rules', reason: 'This site does not accept your saved job-site password for a new account ("' + rule.trim().slice(0, 140) + '"). Change it under Settings, Job site accounts, to one with upper and lower case, a number and a symbol, 12 or more characters.' };
    }
    // (Presses of Create Account and Sign In; moving between the two forms
    // is not a try.)
    if ((o.authPresses === undefined ? (o.authAttempts || 0) : o.authPresses) >= 4 || (o.authAttempts || 0) >= 10) {
      return { state: 'needs-you', code: 'login-stuck', reason: 'The account step did not move on after 4 tries. It is filled in on the tab for you.' };
    }
    // A site that already rejected "create" because the address exists:
    // switch to its sign-in form, same credentials.
    if (/already (exists|in use|registered)|account.*already exists|email.*(taken|in use)/i.test(text) || EXISTS_X.test(shownErrorText())) {
      const toSignIn = inFormLink(/^(sign ?in|log ?in|already have)/i) || deepAll('[data-automation-id="signInLink"]', 2).find(enabled);
      if (toSignIn) { setTimeout(() => realClick(toSignIn), 30); return { state: 'auth', did: 'switch-to-sign-in' }; }
    }
    // WHICH FORM IS THIS: decided by the fields, not by the words on the
    // page. A sign-in page nearly always also says "Create an account".
    const confirmish = (f) => /confirm|verify|re-?enter|retype|repeat/i.test(labelOf(f) + (f.name || '') + (f.id || '') + (f.getAttribute('data-automation-id') || ''));
    const heads = deepAll('h1,h2,h3,legend', 20).map((h) => controlText(h)).join(' ');
    const pws0 = passwordFields();
    // Workday's account step with its password boxes not drawn yet
    // (McKesson, 13 Dec 2026): waited for, never pressed with half a login.
    const WD = global.JGWorkday;
    if (!pws0.length && WD && WD.onAccountStep && WD.onAccountStep() && !/forgot|reset/i.test(heads)) {
      return { state: 'opening', label: 'Workday account step' };
    }
    const isCreate = pws0.length > 1 || pws0.some(confirmish)
      || (pws0.length === 0 && /create (an )?(account|profile)|register|sign ?up/i.test(heads));
    // A first visit has no account: go to Create Account before trying
    // to sign in, rather than failing a sign-in first.
    if (!isCreate && pws0.length && !o.accountKnown) {
      const toCreate = inFormLink(CREATE_LINK)
        || deepAll('[data-automation-id="createAccountLink"]', 2).find(enabled);
      if (toCreate) { setTimeout(() => realClick(toCreate), 30); return { state: 'auth', did: 'open-create-account' }; }
    }

    // A PASSWORD WORKDAY NEVER TAKES is said before it is refused.
    if (isCreate && /myworkday(jobs|site)\.com$/i.test(location.hostname)) {
      const pw = acct.password;
      const lacks = [pw.length < 8 && '8 characters', !/[A-Z]/.test(pw) && 'a capital letter', !/[a-z]/.test(pw) && 'a small letter', !/\d/.test(pw) && 'a number', !/[^A-Za-z0-9]/.test(pw) && 'a symbol'].filter(Boolean);
      if (lacks.length) return { state: 'needs-you', code: 'password-rules', reason: 'Workday will not accept your saved job-site password: it still needs ' + lacks.join(', ') + '. Change it under Settings, Job site accounts, then press Apply for me again.' };
    }
    // THE SAVED LOGIN, WHOLE (25 Dec 2026). Another tool or the browser had
    // typed its own email or an old password, and only empty boxes were
    // filled, so a mixed pair was sent. A new account always takes the saved
    // pair. A sign-in keeps what is there only when both boxes were filled
    // and it has not been refused yet (a login your browser saved).
    const ef = emailField();
    const pwf = passwordFields();
    const theirs = !isCreate && !(o.authAttempts > 0) && ef && norm(ef.value) && pwf.length && pwf.every((f) => norm(f.value));
    if (ef && !theirs && norm(ef.value).toLowerCase() !== acct.email.toLowerCase()) nativeSet(ef, acct.email);
    if (!theirs) for (const f of pwf) if (f.value !== acct.password) nativeSet(f, acct.password);
    await sleep(250);
    tickConsents();
    await sleep(250);
    let btn = null;
    for (let i = 0; i < 8 && !btn; i++) {
      btn = authSubmit(isCreate ? 'create' : 'signin') || authSubmit(isCreate ? 'signin' : 'create');
      if (!btn) { tickConsents(); await sleep(400); }
    }
    if (!btn) return { state: 'needs-you', code: 'login-no-button', reason: 'The login is filled in, but there was no Continue or Sign in button to press. Finish it on the tab.' };
    setTimeout(() => realClick(btn), 30);
    return { state: 'auth', did: isCreate ? 'create-account' : 'sign-in', accountHost: location.hostname };
  }

  function verifyStep(o) {
    const box = codeField();
    // "We have sent you a link to reset your password" is a reset to follow,
    // not an account to confirm: the emails are not the same one.
    if (!box && !o.resetStage && o.canReset && RESET_SENT.test(bodyText(4000) + '\n' + shownErrorText())) return { state: 'reset-requested', host: location.hostname };
    if (o.code && box) {
      const code = String(o.code).trim();
      const boxes = codeBoxes();
      if (boxes.length > 1) {
        // One character per box, in order, as typing would.
        boxes.forEach((b, i) => {
          try { b.focus(); } catch (e) {}
          nativeSet(b, code.charAt(i) || '');
          try { b.dispatchEvent(new KeyboardEvent('keyup', { key: code.charAt(i) || '', bubbles: true })); } catch (e) {}
        });
      } else nativeSet(box, code);
      // The code is part of the application (Greenhouse): its Submit sends
      // it, and only when this run already pressed Submit on the checked,
      // complete form (the code is what that Submit asked for). Otherwise
      // it is a sign-in step: Continue, Verify or Next.
      const verifyBtn = deepAll('button,[role="button"],input[type="submit"]', 80).filter(enabled)
        .find((el) => /^(verify|verify code|verify email|confirm|confirm code|submit code|continue|next|weiter|bestätigen|vérifier|confirmer|verificar|confirmar|verifica|conferma|bevestigen)$/i.test(controlText(el)));
      let go = (o.afterSubmit && hasApplicationForm() && findSubmit()) || verifyBtn || authSubmit('signin') || findNext();
      // A sign-in fallback must not be the application's Submit.
      if (go && !o.afterSubmit && isSubmitLabel(controlText(go))) go = null;
      if (go) setTimeout(() => realClick(go), 300);
      return { state: 'verify-entered' };
    }
    const asked = box ? '' : requestVerificationEmail();
    return { state: 'verify', hasCodeBox: !!box, host: location.hostname, length: codeLength(), asked };
  }

  // ── SAVED ANSWERS, MATCHED BY THE QUESTION'S WORDING ─────────────────
  const STOP = new Set('a an the and or of to for in on at is are you your do does have has with this that what why how please describe tell us about be will would can our we'.split(' '));
  // A single digit counts: "Address Line 3" is not "Address Line 1".
  const words = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => (w.length > 1 || /^\d$/.test(w)) && !STOP.has(w)));
  function similarity(a, b) {
    const A = words(a), B = words(b);
    if (!A.size || !B.size) return 0;
    let both = 0;
    for (const w of A) if (B.has(w)) both++;
    return both / (A.size + B.size - both);
  }
  function savedAnswerFor(label, saved) {
    // Who you are and where you live come from your profile, never from an
    // answer saved for a look-alike question.
    if (/password|e-?mail|phone|first name|last name|full name|address|postcode|postal|zip|county|province|city/i.test(String(label || ''))) return null;
    let best = null, score = 0;
    for (const [q, a] of Object.entries(saved || {})) {
      if (!a) continue;
      // "Yes" saved for Kafka is not the answer for Salesforce.
      if (C() && C().sameClaim && !C().sameClaim(label, q)) continue;
      const s = similarity(label, q);
      if (s > score) { score = s; best = a; }
    }
    return score >= 0.6 ? best : null;
  }

  // Answers you type are remembered for the next form, except anything
  // that identifies or pays you.
  const NEVER_SAVE = /password|ssn|social security|passport|national (id|insurance)|bank|iban|sort code|account number|credit card|cvv|date of birth|\bdob\b|e-?mail|phone|first name|last name|full name|address|postcode|zip/i;
  let learning = false;
  function learnAnswers() {
    if (learning) return;
    learning = true;
    document.addEventListener('change', (e) => {
      // Only what a person typed: Job Genie's own fills are not "your answers".
      if (!e.isTrusted) return;
      const el = e.target;
      if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const type = (el.type || '').toLowerCase();
      if (['password', 'file', 'hidden', 'checkbox'].includes(type)) return;
      const q = labelOf(el);
      let a = el.tagName === 'SELECT' ? norm(el.options[el.selectedIndex] && el.options[el.selectedIndex].text) : norm(el.value);
      if (type === 'radio') a = el.checked ? norm(labelOf(el) || el.value) : '';
      const question = type === 'radio' && C() ? norm(C().questionFor(el)) : q;
      if (!question || !a || question.length < 8 || a.length > 3000 || NEVER_SAVE.test(question)) return;
      remember(question, a);
    }, true);
    // Workday's dropdowns and pickers are lists, not selects: the option
    // you click is the answer to its field's question.
    document.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      const D = global.JGWorkdayDom;
      const opt = e.target && e.target.closest && e.target.closest('[role="option"],[data-automation-id="promptOption"],[data-automation-id="menuItem"]');
      if (!opt) return;
      // GREENHOUSE, LEVER, ASHBY: their "Select..." dropdowns are lists
      // too. The option you click answers the question of the dropdown
      // that is open (or, once it has closed, the one holding the focus).
      if (!D || !(global.JGWorkday && global.JGWorkday.isWorkday && global.JGWorkday.isWorkday())) {
        const core = C();
        const box = document.querySelector('[role="combobox"][aria-expanded="true"], input[aria-expanded="true"], [aria-haspopup="listbox"][aria-expanded="true"]')
          || (document.activeElement && /^(INPUT|BUTTON|DIV)$/.test(document.activeElement.tagName)
            && (document.activeElement.getAttribute('role') === 'combobox' || document.activeElement.getAttribute('aria-haspopup') === 'listbox') ? document.activeElement : null);
        if (!box || !core) return;
        const q = norm(core.labelFor(box)).replace(/\s*[*＊]\s*$/, '');
        const picked = norm(opt.textContent);
        if (!q || !picked || q.length < 8 || picked.length > 300 || NEVER_SAVE.test(q)) return;
        remember(q, picked);
        return;
      }
      const a = norm(opt.textContent);
      let field = null;
      const open = document.querySelector('[aria-expanded="true"][aria-haspopup="listbox"]');
      if (open) field = D.containerOf(open);
      if (!field) field = opt.closest('[data-automation-id^="formField-"]');
      const question = field ? norm(D.labelOf(field)) : '';
      if (!question || !a || question.length < 8 || a.length > 300 || NEVER_SAVE.test(question)) return;
      remember(question, a);
    }, true);
  }
  function remember(question, a) {
    if (C() && C().yoursAlone && C().yoursAlone(question)) return;   // asked of you each time (field-guide.js)
    try {
      chrome.storage.local.get(['ua_profile'], (r) => {
        const prof = (r && r.ua_profile) || {};
        const answers = Object.assign({}, prof.application_answers || {}, { [question]: a });
        chrome.storage.local.set({ ua_profile: Object.assign({}, prof, { application_answers: answers }) });
      });
    } catch (err) {}
  }

  // Questions a person has to write. Left for you unless a saved answer fits.
  const WRITTEN = /why (do you|are you|this|our)|tell us|describe|cover letter|motivation|what (interests|excites|attracts)|about yourself|additional information|anything else|explain|summar/i;

  // WHERE THE JOB IS, FROM THE PAGE ITSELF, when the documents did not
  // carry it. "Will you require sponsorship?" names no country, and is
  // answered for the job's country: without one it was left for you.
  function pageLocation() {
    try {
      const sel = '.job__location, .location, [class*="job-location" i], [class*="jobLocation" i], .posting-categories .location, [class*="_location_" i], [data-automation-id="locations"], [itemprop="jobLocation"]';
      for (const e of deepAll(sel, 20)) {
        const t = norm(e.textContent);
        if (t && t.length > 2 && t.length < 90 && visible(e)) return t;
      }
    } catch (e) {}
    return '';
  }

  // ORACLE'S POSTCODE IS A LOOKUP LIST (Dell, 6 Dec 2026): typed text
  // that is not one of its entries leaves "The Postal Code field is
  // required". Your Eircode when the list has it, else the Oracle postcode
  // you chose, else the first code of your own routing area (D04 …), which
  // the run reports so you can change it.
  let postcodeNote = '';
  async function oraclePostcode(P) {
    if (!/\/hcmUI\/CandidateExperience\//i.test(location.pathname)) return false;
    const box = deepAll('input[name="postalCode"][role="combobox"]', 4).find(visible);
    if (!box) return false;
    const list = () => document.getElementById(box.getAttribute('aria-controls') || '');
    const rows = () => { const l = list(); return l ? Array.from(l.querySelectorAll('[role="row"],[role="option"]')).filter(visible) : []; };
    const picked = () => box.getAttribute('aria-invalid') !== 'true' && !!norm(box.value) && !/required/i.test((document.getElementById(box.getAttribute('aria-describedby') || '') || {}).textContent || '');
    if (picked() && box.dataset.jgPostcode) return false;
    const own = String(P.postal_code || P.zip_code || P.zip || '').trim().toUpperCase();
    const chosen = String(P.oracle_postal_code || '').trim().toUpperCase();
    const area = (own.match(/^[A-Z]\d[\dW]/) || [])[0] || '';
    const tries = [[own, 'exact'], [chosen, 'exact'], [area, 'first']].filter((x) => x[0]);
    for (const [q, how] of tries) {
      box.focus();
      nativeSet(box, '');
      nativeSet(box, q);
      let r = [];
      for (let i = 0; i < 12 && !r.length; i++) { await sleep(250); r = rows(); }
      const tight = (x) => norm(x).replace(/\s+/g, '').toUpperCase();
      const hit = how === 'exact' ? r.find((x) => tight(x.textContent) === tight(q)) : r[0];
      if (!hit) continue;
      // The cell inside the row takes the click; the row itself does not.
      realClick(hit.querySelector('[role="gridcell"],[role="option"]') || hit);
      await sleep(600);
      if (box.getAttribute('aria-invalid') === 'true' && tight(box.value) !== tight(hit.textContent)) continue;
      box.dataset.jgPostcode = '1';
      postcodeNote = how === 'first' ? 'Postcode set to ' + norm(hit.textContent) + ': the site\'s list has no ' + (own || 'entry for your postcode') + '. Change it on the page if you prefer another.' : '';
      return true;
    }
    nativeSet(box, '');
    postcodeNote = 'The site\'s postcode list has none of your postcodes. Pick one on the page.';
    return false;
  }

  async function fillStep(o) {
    const core = C();
    if (!core) return { state: 'needs-you', code: 'engine', reason: 'The form filler did not load on this page.' };
    // The job's own CV and employer go with the profile, so "Do you have
    // experience with X?" agrees with the CV being sent, and "Have you
    // worked here before?" is checked against your work history.
    const profile = Object.assign({}, await core.loadProfile(), {
      _docText: (o.docs && o.docs.cv) || '',
      _company: o.company || (o.docs && o.docs.company) || '',
      // Where the job is, so "Do you require sponsorship?" is answered
      // for that country, not guessed.
      _jobLocation: (o.docs && o.docs.location) || pageLocation(),
      _jobText: String((o.docs && o.docs.description) || '').slice(0, 60000),
    });
    // THIS JOB'S LETTER, NOT THE ONE SAVED ON YOUR PROFILE (SmartRecruiters,
    // SAP, 4 Dec 2026): "Message to the Hiring Team" got the profile's old
    // letter ("eight years", the old phone). The tailored one goes, from
    // its greeting on: the contact block is already in the form.
    const letter = String((o.docs && o.docs.coverLetter) || '');
    const fo = { allowConsent: true };
    // Never another employer's letter: one addressed "Dear Paddle team"
    // stays out of SAP's form (4 Dec 2026).
    const to = (/^\s*dear\s+(.+?)\s+(?:team|hiring team|recruiting team)\b/im.exec(letter) || [])[1] || '';
    const pageText = (String(document.title || '') + ' ' + String(location.href) + ' ' + String((document.body && document.body.innerText) || '').slice(0, 20000)).toLowerCase();
    const forHere = !to || pageText.includes(to.toLowerCase()) || pageText.includes(to.toLowerCase().split(/\s+/)[0]);
    if (letter.trim() && forHere) { const at = letter.search(/^\s*(?:dear|hello|hi)\b/im); fo.coverLetter = (at > 0 ? letter.slice(at) : letter).trim(); }
    const res = await core.fillContainer(document, profile, fo);
    try { const pc = await oraclePostcode(profile); if (pc) res.filled = (res.filled || 0) + 1; } catch (e) {}
    // A QUESTION THAT APPEARS ONCE ANOTHER IS ANSWERED. Greenhouse shows
    // "Please identify your race" only after "Are you Hispanic/Latino?"
    // is answered (GitLab, 6 Nov), so the one pass left it empty. A second
    // pass a moment later fills what has appeared; anything already
    // filled, by you or the first pass, is left as it is.
    try {
      await new Promise((r) => setTimeout(r, 700));
      const again = await core.fillContainer(document, profile, fo);
      if (res && again && typeof again.filled === 'number') res.filled = (res.filled || 0) + again.filled;
    } catch (e) {}

    // GREENHOUSE PUBLISHES ITS OWN QUESTION LIST: the exact wording, whether
    // each is required, and every dropdown choice. Its dropdowns are
    // custom widgets whose choices are not in the page until opened, so
    // the answer is matched to a real choice first and then picked.
    const schema = o.ghSchema || null;
    let fromSchema = 0;
    if (schema) {
      for (const [name, q] of Object.entries(schema)) {
        if (!q || !Array.isArray(q.options) || !q.options.length) continue;
        let el = null;
        try { el = document.getElementById(name) || document.querySelector('[name="' + core.escapeSelector(name) + '"]'); } catch (e) {}
        if (!el || norm(el.value)) continue;
        const combo = el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox';
        if (!combo && el.tagName !== 'SELECT') continue;
        let want = core.isYesNoOptions(q.options) ? core.yesNoFor(q.label, profile) : core.answerFor(q.label, profile, {});
        if (!want) want = savedAnswerFor(q.label, profile.application_answers || {});
        // The real choices are known here, so the one that answers the
        // question is picked even when its wording differs from the answer.
        const choice = (want && core.soleMatch(q.options, want, (x) => x))
          || (core.chooseOption && core.chooseOption(q.label, q.options, profile, want || ''));
        if (!choice) continue;
        const ok = el.tagName === 'SELECT' ? core.fillSelect(el, choice) : await core.fillCustomDropdown(el, choice, {});
        if (ok) fromSchema++;
      }
    }

    // Saved answers for the questions the profile could not answer.
    const saved = profile.application_answers || {};
    let fromSaved = 0;
    const written = [];
    const composed = [];
    for (const el of deepAll('textarea,input[type=text],input:not([type])', 120)) {
      if (!visible(el) || norm(el.value) || el.readOnly || el.disabled) continue;
      // A DROPDOWN'S SEARCH BOX IS NOT A TEXT FIELD (Greenhouse, Tigera, 4
      // Dec 2026): once "Yes" was chosen, its emptied search box got the
      // saved "Yes" typed in again, and the list stood open on "No options".
      if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-autocomplete') || /select__input|-input$/i.test(el.className || '')) continue;
      const label = labelOf(el);
      if (!label) continue;
      if (core.isTrapField && core.isTrapField(el, label)) continue;   // a bot trap: never filled
      const a = savedAnswerFor(label, saved);
      if (a && core.setValue(el, a)) { fromSaved++; continue; }
      if (el.tagName === 'TEXTAREA' || WRITTEN.test(label)) {
        const max = Number(el.maxLength) > 0 ? Number(el.maxLength) : null;
        const req = el.required || el.getAttribute('aria-required') === 'true' || /\*\s*$/.test(label);
        // Written from this job's tailored CV and cover letter.
        const W = global.WrittenAnswers;
        const answer = W && o.docs ? W.compose(label, o.docs, { max: max || 1500, required: !!req }) : '';
        if (answer && core.setValue(el, answer)) { composed.push(label.slice(0, 80)); continue; }
        written.push({ label: label.slice(0, 140), max, required: !!req });
      }
    }
    for (const el of deepAll('select', 60)) {
      if (!visible(el) || el.value) continue;
      const a = savedAnswerFor(labelOf(el), saved);
      if (a) core.fillSelect(el, a);
    }
    learnAnswers();
    await sleep(400);
    const check = checkPage(written);
    check.composed = composed;
    if (postcodeNote) check.notes = [postcodeNote];
    return { filled: res.filled + fromSaved + fromSchema + composed.length, check };
  }

  let attachedNow = null;
  let afterSubmitNow = false;
  // AFTER SUBMIT, THE BROWSER'S OWN WORD. A page that did not move after
  // Submit often holds a field its own validation refuses ("Please fill
  // out this field", "Please enter an email address") with no red text
  // anywhere. Each is named with its label, so "fields need you" points
  // at the exact field. Only after Submit: before it, an empty required
  // field is :invalid too, and the required-field check already lists it.
  function refusedByBrowser() {
    const out = [];
    for (const el of deepAll('input:invalid, select:invalid, textarea:invalid', 40)) {
      const type = String(el.type || '').toLowerCase();
      if (type === 'hidden') continue;
      const own = el.labels && el.labels[0] ? norm(el.labels[0].textContent || '') : '';
      const label = own || labelOf(el);
      const msg = norm(el.validationMessage || '');
      if (!label || !msg) continue;
      // A bot trap is never named, and never filled.
      if (C() && C().isTrapField && C().isTrapField(el, label)) continue;
      if (/robots? only|leave (?:this )?(?:field )?blank|honey ?pot/i.test(label + ' ' + own + ' ' + (el.name || ''))) continue;
      if (!visible(el) && !(el.labels && el.labels[0] && visible(el.labels[0]))) continue;
      out.push(label.replace(/\s*[*\u2731]+\s*$/, '').slice(0, 80) + ' (' + msg.slice(0, 80) + ')');
    }
    return out;
  }
  function checkPage(written) {
    const v = V();
    const rep = v && v.checkRequiredFields ? v.checkRequiredFields() : { missing: [] };
    // A document the attach step reports as attached is not "missing",
    // even where the site clears its file input and shows the name instead.
    const att = attachedNow || {};
    const missing = (rep.missing || []).map((m) => norm(m && m.label || m)).filter(Boolean)
      .filter((l) => !(att.cv && /resume|\bcv\b|curriculum/i.test(l)) && !(att.cover && /cover letter/i.test(l)));
    const errors = [];
    for (const e of deepAll('[aria-invalid="true"], [role="alert"], .error, .field-error, [class*="error-message" i], [class*="errorMessage"]', 60)) {
      const t = norm(e.textContent);
      if (t && t.length > 2 && t.length < 160 && visible(e) && /required|invalid|please|must|enter|select|error|missing/i.test(t)) errors.push(t);
    }
    if (afterSubmitNow) { try { errors.push(...refusedByBrowser()); } catch (e) {} }
    const writtenLabels = new Set((written || []).map((w) => w.label));
    return {
      missing: Array.from(new Set(missing)).filter((l) => !writtenLabels.has(l.slice(0, 140))).slice(0, 12),
      errors: Array.from(new Set(errors)).slice(0, 6),
      written: (written || []).slice(0, 10),
      captcha: interactiveCaptcha(),
      finalPage: !!findSubmit(),
    };
  }

  /** Look only. */
  function probe() {
    const c = classify();
    // Workday's wizard uploads its own documents (workday-steps.js).
    const W = global.JGWorkday;
    const wizard = !!(W && W.ownsUploads());
    return Object.assign(c, { signature: signature(), upload: c.kind === 'form' && !wizard ? uploadState() : null, url: location.href, workday: wizard });
  }

  /** Look, then do one thing. */
  async function step(opts) {
    const o = opts || {};
    if (global.JGLazy && global.JGLazy.running()) return { state: 'needs-you', reason: 'LazyApply is filling and submitting this application. Job Genie tailors and attaches your documents here.' };
    // Apply for me is driving this tab: page autofill stands aside.
    global.__JG_DRIVER_AT = Date.now();
    attachedNow = o.attached || null;
    afterSubmitNow = !!o.afterSubmit;
    const cookie = cookieButton();
    if (cookie) { realClick(cookie); await new Promise((r) => setTimeout(r, 400)); }
    const c = classify();
    if (c.kind === 'done') return { state: 'confirmed' };
    // After Submit, Workable's human check and its refusal come first:
    // the form behind them is still there and would be read as unchanged.
    if (o.afterSubmit) {
      if (humanCheck() && !captchaSolved()) return { state: 'needs-you', code: 'human-check', reason: 'The site is asking you to confirm you are human. Tick "Verify you are human" on the tab, then press Submit if it does not send on its own.' };
      if (isWorkable() && SITE_REFUSED.test(bodyText(6000))) {
        let pressed = 0, was = '0';
        try { pressed = Number(sessionStorage.getItem('jg_submit_pressed') || 0); was = sessionStorage.getItem('jg_refused_before') || '0'; } catch (e) {}
        if (was !== '1' || Date.now() - pressed > 5000) return { state: 'site-refused', code: 'site-refused', reason: 'Workable answered "Something went wrong. Please try again later."' };
      }
    }
    // Workday's "Something went wrong, refresh": reloaded before the page
    // is judged, since the error box hides the form behind it.
    const W = global.JGWorkday;
    if (W && W.recover && c.code !== 'already-applied') { const rec = W.recover(); if (rec) return rec; }
    if (c.kind === 'blocked') return { state: 'blocked', code: c.code, reason: c.reason };
    // WORKDAY: its own choices first (Apply Manually, the CV page), then
    // each wizard page by the Workday engine. Sign-in and email codes stay
    // with the steps below.
    // Workday's account step still drawing its boxes: waited for, never
    // filled as a page of the application.
    if (W && W.isWorkday() && W.onAccountStep && W.onAccountStep() && c.kind !== 'auth' && c.kind !== 'verify' && c.kind !== 'done') {
      return { state: 'opening', label: 'Workday account step' };
    }
    if (W && W.isWorkday() && c.kind !== 'auth' && c.kind !== 'verify') {
      learnAnswers();
      const pre = await W.preStep(o);
      if (pre) return pre;
      if (W.isWizard()) {
        const r = await W.step(Object.assign({}, o, { api: { savedAnswerFor } }));
        if (r && r.state === 'needs-you' && global.JGFieldGuide) { try { global.JGFieldGuide.show(); } catch (e) {} }
        return r;
      }
    }
    if (c.kind === 'board') {
      const l = companySiteLink();
      const to = l && l.tagName === 'A' && /^https?:/i.test(l.href) ? l.href : '';
      // Followed in this tab, so the run stays in the one job tab.
      if (to) setTimeout(() => location.assign(to), 30);
      else { try { if (l.target) l.target = '_self'; } catch (e) {} setTimeout(() => realClick(l), 30); }
      return { state: 'opening', label: controlText(l).slice(0, 40) };
    }
    if (c.kind === 'verify') return verifyStep(o);
    if (c.kind === 'email-start') return emailStartStep(o);
    if (c.kind === 'auth') return authStep(o);
    if (c.kind === 'jd') {
      const t = applyTrigger();
      if (!t) return { state: 'blocked', code: 'no-form', reason: 'No Apply button was found.' };
      const href = t.tagName === 'A' && t.getAttribute('href');
      // A link to "#" (Workday's Apply) opens a dialog by script: it is
      // clicked, not followed, or nothing happens.
      const away = href && !/^\s*(?:#|javascript:)/i.test(href) && /^https?:\/\//i.test(t.href) && t.href.split('#')[0] !== location.href.split('#')[0];
      if (away) { const to = t.href; setTimeout(() => location.assign(to), 30); }
      else { try { if (t.target) t.target = '_self'; } catch (e) {} setTimeout(() => realClick(t), 30); }
      return { state: 'opening', label: controlText(t).slice(0, 40) };
    }
    // A sign-in or Create Account page read as the form while it was still
    // drawing (McKesson, 6 Dec 2026: "Password (needs your answer)"): the
    // password boxes make it the account step, filled from your saved login.
    if (passwordFields().length && !(W && W.isWizard && W.isWizard())) return authStep(o);
    // The form.
    const up = uploadState();
    if (up.cvEmpty && !o.attachedHere) return { state: 'needs-attach' };
    const f = await fillStep(o);
    const k = f.check;
    const needs = k.missing.length || k.errors.length;
    if (!k.finalPage && !needs) {
      const next = findNext();
      if (next) { setTimeout(() => realClick(next), 30); return { state: 'next', filled: f.filled, label: controlText(next).slice(0, 30) }; }
    }
    // Everything else is done and only the robot box is left: tick it once,
    // as the last thing, when that setting is on. A puzzle is yours.
    if (!needs && !k.written.some((w) => w.required) && k.captcha && k.finalPage && o.tickCaptcha && !o.captchaTried) {
      if (captchaPuzzle()) return { state: 'needs-you', filled: f.filled, check: k, puzzle: true, reason: 'The captcha is asking for a picture puzzle, which only you can answer. Solve it on the tab, then press Submit.' };
      const box = captchaBox();
      if (box) return { state: 'captcha', filled: f.filled, check: k, box, frameUrl: location.href };
    }
    const clean = !needs && !k.written.some((w) => w.required) && !k.captcha && k.finalPage;
    // TAILORING FIRST (11 Dec 2026, Max): never Submit while Job Genie is
    // still tailoring or attaching this job's CV and cover letter. The
    // driver waits and looks again; the form stays as it is.
    if (clean && o.submit === true && global.JGLazy && global.JGLazy.tailoring && global.JGLazy.tailoring()) {
      return { state: 'tailoring', filled: f.filled, check: k, reason: 'Job Genie is still tailoring your CV and cover letter for this job.' };
    }
    const cvOk = !uploadState().any || (o.attached && o.attached.cv) || !uploadState().cvEmpty;
    // Press Submit only on a completely clean final page, once.
    if (clean && cvOk && o.submit === true) {
      const submit = findSubmit();
      if (submit) {
        try { sessionStorage.setItem('jg_submit_pressed', String(Date.now())); sessionStorage.setItem('jg_refused_before', SITE_REFUSED.test(bodyText(6000)) ? '1' : '0'); } catch (e) {}
        setTimeout(() => realClick(submit), 60);
        return { state: 'submitting', filled: f.filled, check: k, label: controlText(submit).slice(0, 40) };
      }
    }
    // NO NEXT AND NO SUBMIT IS NOT THE FINAL PAGE. "Ready" means the
    // Submit button is on screen; a page where neither could be found is
    // left for you, said as it is.
    if (!needs && !k.finalPage && !findNext()) {
      // Submit is there, greyed out until the robot box is ticked (Personio,
      // 26 Dec 2026): that is the step, not a missing button.
      const waiting = deepAll(CLICKABLE, 300).find((el) => visible(el) && !enabled(el) && isSubmitLabel(controlText(el)));
      // Cloudflare draws its box where no page script can see it; its own
      // script or answer field on the page says it is there.
      const robot = k.captcha || !!document.querySelector('.cf-turnstile, input[name="cf-turnstile-response"], script[src*="challenges.cloudflare.com"]');
      if (waiting) return { state: 'needs-you', filled: f.filled, check: k, reason: robot ? 'Everything is filled in. Tick the "Verify you are human" box, then press Submit.' : 'Everything asked is filled in, but the site keeps its Submit button switched off. Check the form on the tab.' };
      return { state: 'needs-you', filled: f.filled, check: k, reason: 'Filled what this page asks, but no Next or Submit button Job Genie recognises was found. Finish on the tab.' };
    }
    const state = needs || k.written.some((w) => w.required) ? 'needs-you' : 'ready';
    // Needs you: the fields are outlined on the page and listed, so the
    // tab opens on exactly what to answer.
    if (state === 'needs-you' && global.JGFieldGuide) { try { global.JGFieldGuide.show(); } catch (e) {} }
    return { state, filled: f.filled, check: k };
  }

  global.JGApplyEngine = { __v: 1, _tickConsents: tickConsents, _oraclePostcode: oraclePostcode, _postcodeNote: () => postcodeNote, probe, step, classify, isSubmitLabel, similarity, savedAnswerFor, refusedByBrowser, captchaBox, captchaSolved, captchaPuzzle, humanCheck, requestVerificationEmail, SITE_REFUSED };
})(typeof window !== 'undefined' ? window : globalThis);
