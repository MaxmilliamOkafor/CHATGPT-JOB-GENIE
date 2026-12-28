/**
 * Job Genie - Workday, the pages
 *
 * The Workday application wizard, one page per call (see
 * workday-engine.js for the field fillers):
 *
 *   Apply           the choice Workday offers: Apply Manually is taken,
 *                   so nothing from a previous application or a CV
 *                   parse is reused
 *   CV page         on sites that start with "Autofill with Resume":
 *                   your tailored CV is uploaded, then Continue
 *   My Information  how you heard, previous employee, country FIRST (it
 *                   redraws the address and phone), name, address, phone
 *   My Experience   entries Workday invented are deleted, then your jobs,
 *                   education, languages, skills and websites from your
 *                   profile; each job's description is that role's
 *                   bullets from the CV tailored for this job; the
 *                   tailored CV and cover letter replace any old files
 *   Questions       saved answers first, then your profile; written
 *                   questions from this job's CV and cover letter
 *   Disclosures     your saved choices only, else "decline to answer";
 *                   the terms box ticked
 *   Self Identify   your name, today's date, your saved choice or decline
 *   Review          Submit only when Job Genie's rule allows it
 *
 * After Save and Continue, a field Workday marks as an error is filled
 * again once; if the page still does not move, it is left for you with
 * the fields named.
 *
 * window.JGWorkday
 */
(function (global) {
  'use strict';
  if (global.JGWorkday && global.JGWorkday.__v >= 1) return;
  const D = () => global.JGWorkdayDom;

  const isWorkday = () => /(^|\.)(myworkdayjobs|myworkdaysite|workday)\.com$/i.test(location.hostname);

  // McKesson's active step reads "current step 5 of 5Review": a screen
  // reader count before the name (13 Dec 2026). With it, "^review" never
  // matched, the Review page was filled as a questions page and its footer
  // button, Submit, was pressed as Save and Continue with submitting off.
  // The count is left out of the name.
  const STEP_COUNT = /^\s*(current step|step|schritt|aktueller schritt|étape|étape actuelle|paso|paso actual|etapa|passo|stap|krok)\s+\d+\s*(of|von|sur|de|di|van|z)\s+\d+\s*/i;
  function activeStepName() {
    const d = D();
    const a = d.byAid('progressActive');
    if (a) return d.text(a).replace(STEP_COUNT, '').trim();
    const h = d.byAid('pageHeader') || d.qa('h2').find(d.isVisible);
    return h ? d.text(h) : '';
  }
  function nextButton() {
    const d = D();
    const byId = d.byAid('next');
    if (byId) return byId;
    const footer = d.q('footer') || document;
    return d.qa('button, [role="button"]', footer).find((b) => d.isVisible(b) && (d.NEXT_RX.test(d.text(b)) || d.SUBMIT_RX.test(d.text(b)))) || null;
  }
  const isSubmitButton = (b) => !!b && D().SUBMIT_RX.test(D().text(b));

  // THE ACCOUNT STEP IS NOT THE APPLICATION (McKesson, 13 Dec 2026): the
  // step bar names "Create Account/Sign In" as step 1 and is drawn before
  // the password boxes, so that page was filled as a wizard page and the run
  // stopped with "2 required fields to fill: Password, Verify New Password".
  const ACCOUNT_STEP = /^(create account|sign in|create account\s*\/\s*sign in|sign in\s*\/\s*create account|konto erstellen|anmelden|cr[ée]er un compte|se connecter)\b/i;
  function onAccountStep() {
    // McKesson's active step reads "current step 1 of 6Create Account/Sign In":
    // the screen-reader count comes first.
    try { return isWorkday() && ACCOUNT_STEP.test(activeStepName().replace(/^\s*current step \d+ of \d+\s*/i, '').trim()); } catch (e) { return false; }
  }

  /** The wizard: a progress bar or a footer Next, with fields, and no password box. */
  function isWizard() {
    if (!isWorkday()) return false;
    const d = D();
    if (onAccountStep()) return false;
    if (d.qa('input[type="password"]').some(d.isVisible)) return false;
    // Workday's own site (6 Dec 2026): the sign-in choice (Candidate
    // Profile, Apple, Google, "Sign in with email") sits under the step bar.
    if (d.qa('[data-automation-id="SignInWithEmailButton"],[data-automation-id="signInWithEmailButton"],[data-automation-id="GoogleSignInButton"],[data-automation-id="AppleSignInButton"]').some(d.isVisible)) return false;
    if (d.anyAid('progressBar') || d.anyAid('progressActive')) return true;
    return !!d.byAid('next') && d.qa('[data-automation-id^="formField-"]').some(d.isVisible);
  }

  function pageKind() {
    const d = D();
    const name = activeStepName();
    for (const [re, kind] of d.STEP) if (re.test(name)) return kind;
    // Renamed steps: what is on the page.
    if (d.anyAid('firstName') || d.anyAid('address1') || d.anyAid('phoneNumber')) return 'myInformation';
    if (d.anyAid('workSection') || d.anyAid('eduSection')) return 'myExperience';
    if (d.anyAid('gender') || d.anyAid('ethnicity') || d.anyAid('veteran')) return 'voluntaryDisclosures';
    if (d.anyAid('disability') || d.anyAid('selfIdDate')) return 'selfIdentify';
    const b = nextButton();
    if (b && isSubmitButton(b) && !d.qa('input:not([type="hidden"]), textarea, button[aria-haspopup="listbox"]').some((e) => d.isVisible(e) && !e.closest('footer'))) return 'review';
    return 'questions';
  }

  // ── YOUR PROFILE, IN THE SHAPE WORKDAY ASKS FOR ────────────────────────
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    januar: 1, februar: 2, märz: 3, maerz: 3, mai: 5, juni: 6, juli: 7, okt: 10, dez: 12, janvier: 1, février: 2, mars: 3, avril: 4, juin: 6, juillet: 7, août: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12 };
  /** "January 2023", "Jan 2023", "2023-01", "01/2023", "2023" -> "2023-01" or "2023". */
  function ym(s) {
    const t = String(s || '').trim().toLowerCase();
    if (!t) return '';
    let m = t.match(/^(\d{4})-(\d{1,2})/);
    if (m) return m[1] + '-' + m[2].padStart(2, '0');
    m = t.match(/^(\d{1,2})[/.](\d{4})$/);
    if (m) return m[2] + '-' + m[1].padStart(2, '0');
    m = t.match(/([a-zäéûè]+)\.?\s+(\d{4})/i);
    if (m) {
      const k = Object.keys(MONTHS).find((x) => m[1].indexOf(x) === 0);
      if (k) return m[2] + '-' + String(MONTHS[k]).padStart(2, '0');
    }
    m = t.match(/\b(19|20)\d{2}\b/);
    return m ? m[0] : '';
  }
  const ONGOING = /present|current|now|ongoing|heute|aujourd|actualidad|presente|attuale|heden|obecnie/i;
  function rangeOf(job) {
    const start = job.start_date || job.startDate || job.start || job.from || '';
    const end = job.end_date || job.endDate || job.end || job.to || '';
    if (start) return { start: ym(start), end: ONGOING.test(String(end)) ? '' : ym(end), current: !end || ONGOING.test(String(end)) || job.is_current === true || job.current === true };
    const r = String(job.dateRange || job.dates || job.date_range || job.period || job.duration || '');
    const parts = r.split(/\s+(?:-|\u2013|\u2014|to|bis|à|a|al|tot)\s+|\s*[-\u2013\u2014]\s*/i).filter(Boolean);
    const cur = ONGOING.test(r) || job.is_current === true || job.current === true;
    return { start: ym(parts[0] || ''), end: cur ? '' : ym(parts[1] || ''), current: cur };
  }
  const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/\n+/)).map((x) => String((x && (x.text || x.bullet || x)) || '').replace(/^[\s•\-*▪◦]+/, '').trim()).filter(Boolean);
  const first = (o, keys) => { for (const k of keys) if (o && o[k] != null && String(o[k]).trim()) return String(o[k]).trim(); return ''; };

  // A saved bullet ending in keyword asides ("...in parallel (MLOps)
  // (distributed systems at scale, model serving, latency p99)") reads as
  // the sentence alone: those asides are not what the role did (PTC, 6 Dec 2026).
  function plainBullet(b) {
    let x = String(b || '').trim();
    for (let i = 0; i < 4; i++) {
      const y = x.replace(/\s*\([^()]{2,160}\)\s*([.;]?)\s*$/, '$1');
      if (y === x) break;
      x = y;
    }
    return x.replace(/\s+([.;])$/, '$1');
  }
  function degreeKind(t) {
    const x = String(t || '');
    if (/\b(?:m\.?sc|b\.?sc|m\.s\.|b\.s\.|ms|bs|science)\b/i.test(x)) return 'science';
    if (/\b(?:m\.?a\.?|b\.?a\.?|arts)\b/i.test(x)) return 'arts';
    return '';
  }
  function degreeForms(degree, level) {
    const x = String(degree || ''), k = degreeKind(x);
    const master = /\bm\.?sc\b|\bm\.?a\b|\bm\.s\.|master/i.test(x), bachelor = /\bb\.?sc\b|\bb\.?a\b|\bb\.s\.|bachelor/i.test(x);
    const named = k === 'science' ? (master ? ['Master of Science (M.S.)', 'Master of Science', 'MSc'] : bachelor ? ['Bachelor of Science (B.S.)', 'Bachelor of Science', 'BSc'] : [])
      : k === 'arts' ? (master ? ['Master of Arts (M.A.)', 'Master of Arts', 'MA'] : bachelor ? ['Bachelor of Arts (B.A.)', 'Bachelor of Arts', 'BA'] : []) : [];
    return named.concat([x, level, String(level || '').replace(/'s degree$/i, '')]).filter((v, i, a) => v && a.indexOf(v) === i);
  }
  /** Your degree in a list of short codes (Salesforce: BA, BS, MA, MS, MBA,
   *  PhD). '' when no code says it: an MEng is not an MS. */
  function degreeCode(degree) {
    const x = String(degree || ''), k = degreeKind(x);
    if (/\bph\.?\s?d\b|doctor of philosophy/i.test(x)) return 'PhD';
    if (/\bm\.?b\.?a\b|business administration/i.test(x) && !/bachelor|\bb\.?(?:sc|a|s|ba)\b/i.test(x)) return 'MBA';
    const master = /\bm\.?sc\b|\bm\.?[as]\b|master/i.test(x), bachelor = /\bb\.?sc\b|\bb\.?[as]\b|bachelor/i.test(x);
    if (!k || master === bachelor) return '';
    return (master ? 'M' : 'B') + (k === 'science' ? 'S' : 'A');
  }
  /** "Add up to 10 hard and/or soft skills": 10. 0 when no limit is stated. */
  function skillLimit(t) {
    const m = /\b(?:up to|maximum(?: of)?|max\.?|no more than|at most)\s+(\d{1,2})\b[^.]{0,40}\bskills?\b/i.exec(String(t || ''));
    return m ? Number(m[1]) : 0;
  }
  /** Each role's bullets as written in the CV tailored for this job. */
  function tailoredBullets(cvText, company, title) {
    const lines = String(cvText || '').split('\n');
    const f = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const co = f(company), ti = f(title);
    if (!co) return [];
    // The role's heading in the experience section, never the summary line
    // that names every employer ("...at Meta, Solim Health, Accenture"):
    // that sent PTC the profile's old bullets (6 Dec 2026). Two roles at
    // one employer (Citi) are told apart by the title under the heading.
    const expAt = lines.findIndex((l) => /^\s*(?:professional |work |relevant )?(?:experience|employment(?: history)?)\s*$/i.test(l));
    const heads = [];
    lines.forEach((l, i) => { if (i > expAt && !/^\s*[•\-*▪◦]/.test(l) && f(l).indexOf(co) === 0) heads.push(i); });
    const titled = heads.find((i) => ti && lines.slice(i, i + 3).some((x) => f(x).indexOf(ti) !== -1 && !/^\s*[•\-*▪◦]/.test(x)));
    const at = titled != null ? titled : (heads.length ? heads[0] : -1);
    if (at < 0) return [];
    const out = [];
    for (let i = at + 1; i < lines.length && i < at + 40; i++) {
      const l = lines[i];
      if (/^\s*[•\-*▪◦]\s+/.test(l)) { out.push(l.replace(/^\s*[•\-*▪◦]\s+/, '').trim()); continue; }
      if (!l.trim()) continue;
      if (out.length) break;                         // the next role or section
      if (ti && f(l).indexOf(ti) !== -1) continue;    // the title line under the company
      if (/^[A-Z][A-Z &/-]{3,}$/.test(l.trim())) break;
    }
    return out;
  }
  /** The skills list of the tailored CV, in its order. */
  function tailoredSkills(cvText) {
    const lines = String(cvText || '').split('\n');
    const at = lines.findIndex((l) => /^\s*(?:(?:technical|core|key)\s+)?skills\b/i.test(l.trim()) && l.trim().length < 30);
    if (at < 0) return [];
    const out = [];
    for (let i = at + 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l) continue;
      if (/^[A-Z][A-Z &/-]{3,}$/.test(l)) break;
      const m = l.match(/^([^:]{2,40}):\s*(.+)$/);
      if (m && /^(languages?|spoken languages|citizenship|work authori[sz]ation)$/i.test(m[1].trim())) continue;
      for (const s of (m ? m[2] : l).split(/\s*[,;|]\s*/)) if (s && s.length <= 40) out.push(s.trim());
    }
    return Array.from(new Set(out));
  }

  const PHONE_CODES = { ireland: '353', 'united kingdom': '44', 'united states': '1', canada: '1', germany: '49', france: '33', netherlands: '31', spain: '34',
    italy: '39', portugal: '351', belgium: '32', switzerland: '41', austria: '43', sweden: '46', denmark: '45', norway: '47', finland: '358', poland: '48',
    luxembourg: '352', 'czech republic': '420', czechia: '420', estonia: '372', lithuania: '370', latvia: '371', nigeria: '234', india: '91' };

  // WORKDAY TAKES THE NUMBER DIGITS ONLY, with the country code in its own
  // field: never "+353 087 426 1508" ("Enter a valid format"). Your
  // Workday guide (27 Oct 2026, Autodesk, Mastercard, Workday, Salesforce)
  // enters it without the trunk 0, "874261508" with Ireland (+353); the
  // NVIDIA tenant took "0874261508". The guide's form goes first, and the
  // form with the 0 is the fallback when a tenant marks the number wrong.
  const TRUNK0 = new Set(['353', '44', '49', '33', '31', '32', '41', '43', '46', '47', '45', '358', '64', '61', '27', '234', '91', '81', '82', '90', '380', '40', '36', '420', '421']);
  function workdayPhone(national, cc) {
    const d = String(national || '').replace(/\D/g, '');
    if (!d) return { phone: '', alt: '' };
    const bare = d.replace(/^0+/, '');
    if (!TRUNK0.has(String(cc || ''))) return { phone: d, alt: '' };
    return { phone: bare, alt: '0' + bare };
  }

  async function profileFor(o) {
    const C = D().C();
    const raw = Object.assign({}, await C.loadProfile(), { _company: (o.docs && o.docs.company) || '', _jobLocation: (o.docs && o.docs.location) || '' });
    const P = C.normaliseProfile ? C.normaliseProfile(raw) : raw;
    const ask = (label) => { try { return String(C.answerFor(label, P, {}) || '').trim(); } catch (e) { return ''; } };
    const country = ask('Country') || first(P, ['country', 'country_name']);
    const phoneRaw = first(P, ['phone', 'phone_number', 'mobile']);
    const cc = PHONE_CODES[String(country).toLowerCase()] || ((phoneRaw.match(/^\+(\d{1,3})/) || [])[1] || '');
    const national = workdayPhone(C._nationalPhone ? C._nationalPhone(phoneRaw, cc) : phoneRaw.replace(/^\+\d+\s*/, ''), cc);
    const city = ask('City') || first(P, ['city']);
    const exp = P.professional_experience || P.professionalExperience || P.work_experience || P.experience || [];
    const work = (Array.isArray(exp) ? exp : []).map((j) => {
      const title = first(j, ['title', 'role', 'position', 'job_title', 'jobTitle']);
      const company = first(j, ['company', 'employer', 'organisation', 'organization', 'companyName']);
      const tb = tailoredBullets(o.docs && o.docs.cv, company, title);
      return Object.assign({ title, company: C.employerInFull ? C.employerInFull(company) : company, short: company, location: first(j, ['location', 'city']),
        bullets: tb.length ? tb : listOf(j.bullets || j.achievements || j.responsibilities || j.description || j.highlights).map(plainBullet) }, rangeOf(j));
    }).filter((w) => w.title && w.company);
    const edu = (Array.isArray(P.education) ? P.education : []).map((e) => {
      const r = rangeOf(e);
      const grad = ym(first(e, ['graduation_year', 'graduationYear', 'graduation_date', 'year']));
      return { school: first(e, ['school', 'institution', 'university', 'college', 'name']), degree: first(e, ['degree', 'qualification', 'level']),
        field: first(e, ['field_of_study', 'fieldOfStudy', 'major', 'subject', 'discipline']) || (C._fieldOfStudy ? C._fieldOfStudy(first(e, ['degree', 'qualification'])) || '' : ''),
        gpa: first(e, ['gpa', 'grade', 'result', 'classification']), start: (r.start || '').slice(0, 4), end: (r.end || grad || '').slice(0, 4) };
    }).filter((e) => e.school || e.degree);
    const rawLangs = P.languages != null && P.languages !== '' ? P.languages : (P.spoken_languages || '');
    const languages = (Array.isArray(rawLangs) ? rawLangs : String(rawLangs || '').split(/[,;\n]+/)).map((it) => {
      if (it && typeof it === 'object') return { language: first(it, ['language', 'name', 'lang']), level: first(it, ['proficiency', 'level', 'fluency']) };
      const m = String(it || '').trim().match(/^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]*?)\s*(?:[(:\-\u2013]\s*([^)]*)\)?)?$/);
      return m ? { language: m[1].trim(), level: (m[2] || '').trim() } : null;
    }).filter((l) => l && l.language);
    // A skill saved as an object ({ name }, { label }, { value }...) is its
    // name, never "[object Object]".
    const skillName = (s) => (s && typeof s === 'object') ? String(s.name || s.skill || s.label || s.value || s.title || s.keyword || s.text || '') : String(s || '');
    const profileSkills = Array.isArray(P.skills) ? P.skills.map(skillName) : String(P.skills || '').split(/\s*[,;\n]\s*/);
    const skills = Array.from(new Set(tailoredSkills(o.docs && o.docs.cv).concat(profileSkills).map((s) => String(s).trim()).filter((s) => s && s.length <= 40 && !/\[object /i.test(s)))).slice(0, 25);
    return {
      P, ask,
      first: ask('First Name') || first(P, ['first_name', 'firstName']),
      last: ask('Last Name') || first(P, ['last_name', 'lastName']),
      email: first(P, ['email']),
      phone: national.phone, phoneAlt: national.alt, phoneCountry: country, phoneCode: PHONE_CODES[String(country).toLowerCase()] || cc,
      phoneType: first(P, ['phone_device_type', 'phone_type', 'phoneType']),
      address1: ask('Address Line 1') || first(P, ['address', 'address_line1', 'street']),
      city,
      region: first(P, ['state', 'region', 'county', 'province']),
      postal: ask('Postal Code') || first(P, ['postal_code', 'zip']),
      country, work, edu, languages, skills,
      linkedin: first(P, ['linkedin', 'linkedin_url']),
      sites: [first(P, ['portfolio', 'website']), first(P, ['github'])].filter(Boolean),
    };
  }

  // ── ONE PAGE ───────────────────────────────────────────────────────────
  function newCtx(o, me) {
    return { o, me, filled: 0, flags: [], handled: new WeakSet(), attached: { cv: false, cover: false } };
  }
  const flag = (ctx, label, reason, required) => { if (required !== false) ctx.flags.push({ label: String(label).slice(0, 120), reason }); };
  const pace = () => D().sleep(15);

  async function fill(ctx, key, value, root) {
    const d = D();
    const el = d.field(key, root);
    if (!el) return false;
    const c = d.containerOf(el);
    ctx.handled.add(c);
    if (!value) return false;
    await pace();
    const target = d.kindOf(c) === 'none' ? el : c;
    const ok = await d.writeValue(target, value).catch(() => false);
    if (ok) ctx.filled++;
    else flag(ctx, d.labelOf(c) || key, 'could not set "' + String(value).slice(0, 40) + '"', d.isRequired(c));
    return ok;
  }

  async function myInformation(ctx) {
    const d = D(), me = ctx.me;
    const src = d.field('source');
    if (src) {
      const c = d.containerOf(src);
      ctx.handled.add(c);
      if (!d.readValue(c)) {
        const said = me.ask('How did you hear about us?');
        let ok = false;
        // Folder-style lists (Mastercard, Autodesk): LinkedIn sits under
        // Social Media or Job Board, and searching for it finds nothing.
        const via = { LinkedIn: ['Socially', 'Social', 'Social Media', 'Social Network', 'Social Networking', 'Job Board', 'Online Job Board', 'Internet'],
          'Job Board': ['Online Job Board', 'Job Boards', 'Internet', 'Online'] };
        // A board for another country is not how you heard (Citi, 25 Dec
        // 2026: "104 Job Board (Taiwan)" taken for "Job Board").
        const home = String(me.P && me.P.country || '').toLowerCase();
        const elsewhere = (s) => { const m = String(s || '').match(/\(([^)]+)\)\s*$/); if (!m) return false; const t = m[1].toLowerCase(); return !/global|international|worldwide|europe|emea|online|other/.test(t) && !(home && t.indexOf(home) !== -1); };
        const accept = (w, s) => d.similarity(w, s) >= 0.7 && !elsewhere(s);
        for (const w of [said, 'LinkedIn', 'Job Board', 'Company Website', 'Career Site', 'Careers Website', 'Website', 'Other'].filter(Boolean)) {
          await pace();
          ok = d.kindOf(c) === 'dropdown' ? await d.selectDropdown(c, w, 0.7) : await d.multiselectPick(c, w, { min: 0.7, accept, via: via[w] || (/linkedin/i.test(w) ? via.LinkedIn : []) });
          if (ok) break;
        }
        // Nothing close in this employer's list: its first choice, as a
        // person in a hurry would pick, rather than a page that cannot be saved.
        if (!ok && d.kindOf(c) !== 'dropdown') ok = await d.multiselectPick(c, '', { min: 1.1, fallbackFirst: true, avoid: elsewhere });
        if (ok) ctx.filled++; else flag(ctx, d.labelOf(c) || 'How did you hear about us', 'no option that fits', d.isRequired(c));
      }
    }
    const prev = d.field('previousWorker');
    if (prev) {
      const c = d.containerOf(prev);
      ctx.handled.add(c);
      if (!d.readValue(c)) {
        const a = me.ask(d.labelOf(c) || 'Have you previously worked for this company?') || 'No';
        if (await d.selectRadio(c, a)) ctx.filled++; else flag(ctx, d.labelOf(c), 'could not choose ' + a, d.isRequired(c));
      }
    }
    // Country first: it redraws the address and phone fields. A tenant
    // that defaults to United States of America is changed, not trusted.
    if (await fill(ctx, 'country', me.country)) await d.waitStable(500, 8000);
    await fill(ctx, 'firstName', me.first);
    await fill(ctx, 'lastName', me.last);
    await fill(ctx, 'address1', me.address1);
    // ADDRESS LINES 2 AND 3 (McKesson, 6 Dec 2026): line 3 was answered with
    // line 1 again. Your address has one line; the others stay empty, and a
    // copy of line 1 left in one is taken out.
    for (const box of d.qa('[data-automation-id="formField-addressLine2"], [data-automation-id="formField-addressLine3"], [data-automation-id="formField-address--addressLine2"], [data-automation-id="formField-address--addressLine3"], [data-automation-id^="addressSection_addressLine2"], [data-automation-id^="addressSection_addressLine3"]')) {
      const c = d.containerOf(box.querySelector('input') || box) || box;
      ctx.handled.add(c);
      const inp = c.querySelector ? c.querySelector('input') : null;
      if (inp && me.address1 && d.similarity(inp.value, me.address1) >= 0.9) { await d.writeValue(c, '').catch(() => false); if (inp.value) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); } }
    }
    await fill(ctx, 'city', me.city);
    {
      // County / Region: yours, else (Dublin, Ireland) the county the
      // city names, when the employer requires one.
      const r = d.field('region');
      if (me.region) await fill(ctx, 'region', me.region);
      else if (r) {
        const c = d.containerOf(r);
        ctx.handled.add(c);
        if (me.city && d.isRequired(c) && !d.readValue(c) && d.kindOf(c) !== 'text') {
          await pace();
          if (await d.writeValue(c, me.city).catch(() => false)) ctx.filled++;
          else flag(ctx, d.labelOf(c) || 'County / Region', 'no option like "' + me.city + '"');
        }
      }
    }
    await fill(ctx, 'postal', me.postal);
    // Device type: yours, else Mobile, as the guide enters it.
    {
      const pt = d.field('phoneType');
      if (pt) {
        const c = d.containerOf(pt);
        ctx.handled.add(c);
        if (!d.readValue(c)) {
          let ok = false;
          for (const w of [me.phoneType, 'Mobile', 'Cell', 'Personal', 'Home'].filter(Boolean)) { await pace(); if ((ok = await d.writeValue(c, w).catch(() => false))) break; }
          if (ok) ctx.filled++; else flag(ctx, d.labelOf(c) || 'Phone Device Type', 'no option to choose', d.isRequired(c));
        }
      }
    }
    const code = d.field('phoneCode');
    if (code) {
      const c = d.containerOf(code);
      ctx.handled.add(c);
      const cc = me.phoneCode ? '+' + me.phoneCode : '';
      if (me.phoneCountry && !d.readValue(c)) {
        await pace();
        // "Ireland (+353)", by the country's name, else by its code.
        const ok = d.kindOf(c) === 'dropdown'
          ? (await d.selectDropdown(c, me.phoneCountry)) || (cc ? await d.selectDropdown(c, me.phoneCountry + ' (' + cc + ')') : false)
          : (await d.multiselectPick(c, me.phoneCountry)) || (cc ? await d.multiselectPick(c, cc) : false);
        if (ok) ctx.filled++; else flag(ctx, 'Country Phone Code', 'no option like "' + me.phoneCountry + '"', d.isRequired(c));
      }
    }
    {
      // The number Workday refused last time ("Enter a valid format") is
      // written again in the tenant's other form.
      const pn = d.field('phoneNumber');
      const refused = pn && me.phoneAlt && d.fieldErrors(d.containerOf(pn)).length > 0;
      const now = pn ? d.readValue(d.containerOf(pn)) : '';
      await fill(ctx, 'phoneNumber', refused ? (now === me.phoneAlt ? me.phone : me.phoneAlt) : me.phone);
    }
    // An extension is for a desk phone: left empty.
    const ext = d.field('phoneExt');
    if (ext) ctx.handled.add(d.containerOf(ext));
    const email = d.field('email');
    if (email && !d.readValue(d.containerOf(email))) await fill(ctx, 'email', me.email);
  }

  // Repeated entries (jobs, schools): the smallest boxes each holding one anchor field.
  function blocks(sectionEl, anchor) {
    const d = D();
    const all = d.qa(d.anyOf(anchor), sectionEl).filter(d.isVisible);
    const anchors = all.filter((a) => !all.some((o) => o !== a && o.contains(a)));
    const count = (el) => anchors.filter((a) => el.contains(a)).length;
    const out = [];
    for (const a of anchors) {
      let b = a;
      while (b.parentElement && b.parentElement !== sectionEl && count(b.parentElement) === 1) b = b.parentElement;
      if (out.indexOf(b) === -1) out.push(b);
    }
    return out;
  }
  function section(key, heading) {
    const d = D();
    const byId = d.byAid(key);
    if (byId) return byId;
    const h = d.qa('h2, h3, h4, legend, [role="heading"]').find((e) => d.isVisible(e) && heading.test(d.text(e)));
    return h ? h.closest('section, fieldset, [role="group"], div[data-automation-id]') || h.parentElement : null;
  }
  async function deleteBlock(b) {
    const d = D();
    const del = d.qa(d.sel('deleteBlock'), b).find(d.isVisible) || d.buttonByText(d.DELETE_RX, b);
    if (!del) return false;
    await d.humanClick(del);
    await d.sleep(300);
    await d.waitStable(300, 5000);
    return true;
  }
  /**
   * Entries the CV parser or an earlier application left, that match none
   * of yours, go; then entries are added until there is one per item.
   */
  async function ensureBlocks(ctx, sectionEl, anchor, items, sameAs) {
    const d = D();
    let bs = blocks(sectionEl, anchor);
    for (let guard = 0; guard < 12; guard++) {
      const junk = bs.find((b) => !items.some((it) => sameAs(b, it)));
      if (!junk || bs.length <= 0) break;
      if (bs.length <= items.length && bs.every((b) => !d.readValue(d.containerOf(d.field(anchor, b) || b)))) break;
      if (!(await deleteBlock(junk))) break;
      bs = blocks(sectionEl, anchor);
    }
    while (bs.length > items.length) { if (!(await deleteBlock(bs[bs.length - 1]))) break; bs = blocks(sectionEl, anchor); }
    for (let guard = 0; bs.length < items.length && guard < items.length + 2; guard++) {
      const add = d.qa(d.sel('addButton'), sectionEl).filter(d.isVisible).pop() || d.buttonByText(d.ADD_RX, sectionEl);
      if (!add) { flag(ctx, d.text(sectionEl.querySelector('h2,h3,h4,legend')) || anchor, 'no Add button'); break; }
      const before = bs.length;
      await d.humanClick(add);
      await d.waitFor(() => blocks(sectionEl, anchor).length > before, 6000);
      await d.waitStable(300, 5000);
      bs = blocks(sectionEl, anchor);
    }
    return bs;
  }
  function dateBox(block, which) {
    const d = D();
    const byId = which === 'start' ? d.field('startDateF', block) : d.field('endDateF', block);
    if (byId) return d.containerOf(byId);
    const re = which === 'start' ? /^(from|start|first year|von|beginn|du|début|desde|inicio|início|dal|inizio|van|begin|od)/iu : /^(to|end|last year|graduation|bis|ende|au|fin|hasta|até|al|fine|tot|eind|do)/iu;
    return d.qa('[data-automation-id^="formField-"]', block).find((c) => d.isVisible(c) && re.test(d.labelOf(c)) && d.kindOf(c) === 'date') || null;
  }
  const valueIn = (key, b) => { const d = D(); const el = d.field(key, b); return el ? d.readValue(d.containerOf(el)) : ''; };

  async function myExperience(ctx) {
    const d = D(), me = ctx.me;
    // Salesforce heads it "Work History (Optional)" (24 Dec 2026): not found, no job was added.
    const work = section('workSection', /work experience|(?:work|job|career|employment) history|professional experience|berufserfahrung|expérience professionnelle|experiencia (laboral|profesional)|experiência profissional|esperienza (lavorativa|professionale)|werkervaring|doświadczenie zawodowe/iu);
    if (work && me.work.length) {
      const same = (b, w) => d.similarity(valueIn('companyF', b), w.company) >= 0.6 || d.similarity(valueIn('jobTitleF', b), w.title) >= 0.8;
      const bs = await ensureBlocks(ctx, work, 'jobTitleF', me.work, same);
      for (let i = 0; i < Math.min(bs.length, me.work.length); i++) {
        const b = bs[i], w = me.work[i];
        await fill(ctx, 'jobTitleF', w.title, b);
        await fill(ctx, 'companyF', w.company, b);
        await fill(ctx, 'locationF', w.location, b);
        const cur = d.field('currentlyF', b);
        if (cur) { ctx.handled.add(d.containerOf(cur)); await d.setCheckbox(d.containerOf(cur), !!w.current); await d.waitStable(250, 3000); }
        const s = dateBox(b, 'start');
        if (s) { ctx.handled.add(s); if (w.start && !(await d.setDate(s, w.start))) flag(ctx, w.company + ' start date', 'the date did not stick'); }
        if (!w.current) {
          const e = dateBox(b, 'end');
          if (e) { ctx.handled.add(e); if (w.end && !(await d.setDate(e, w.end))) flag(ctx, w.company + ' end date', 'the date did not stick'); }
        }
        if (w.bullets.length) await fill(ctx, 'descriptionF', w.bullets.map((x) => '• ' + x).join('\n'), b);
        else { const de = d.field('descriptionF', b); if (de) ctx.handled.add(d.containerOf(de)); }
      }
    }

    const edu = section('eduSection', /^(education|ausbildung|bildung|formation|educación|formación|educação|formação|istruzione|formazione|opleiding|wykształcenie)/iu);
    if (edu && me.edu.length) {
      const anchor = d.q(d.anyOf('schoolF'), edu) ? 'schoolF' : 'degreeF';
      const same = (b, e) => d.similarity(valueIn('schoolF', b), e.school) >= 0.6;
      const bs = await ensureBlocks(ctx, edu, anchor, me.edu, same);
      const fieldForms = (f) => {
        const x = String(f || '').trim();
        const out = [x];
        if (/artificial intelligence|machine learning|data science|software engineering|computing|informatics|cyber ?security|computer science/i.test(x)) out.push('Computer Science', 'Computer and Information Science', 'Computer Science and Engineering');
        return out.filter((v, i, a) => v && a.indexOf(v) === i);
      };
      for (let i = 0; i < Math.min(bs.length, me.edu.length); i++) {
        const b = bs[i], e = me.edu[i];
        const sc = d.field('schoolF', b);
        if (sc && e.school) {
          const c = d.containerOf(sc);
          ctx.handled.add(c);
          await pace();
          // The school as the employer's list may name it: "Imperial College
          // London" is "Imperial College" on McKesson's (6 Dec 2026).
          const forms = [e.school, e.school.replace(/[,\s]+(?:london|dublin|paris|berlin|new york|cambridge|oxford|uk|ireland|usa)$/i, ''),
            e.school.replace(/^the\s+/i, '')].filter((x, i, a) => x && x.length > 3 && a.indexOf(x) === i);
          const mine = (picked) => forms.some((f) => d.similarity(f, picked) >= 0.6 || picked.toLowerCase().includes(f.toLowerCase()) || f.toLowerCase().includes(picked.toLowerCase()));
          if (d.kindOf(c) === 'multiselect' && d.unpick) await d.unpick(c, mine);
          let ok = false;
          for (const f of forms) { if ((ok = await d.writeValue(c, f).catch(() => false))) break; }
          // Whatever is selected must be your school, never another one.
          if (ok && d.kindOf(c) === 'multiselect') {
            const picked = d.readValue(c);
            if (picked && !picked.split(/,\s*/).every(mine)) { ok = false; if (d.unpick) await d.unpick(c, mine); }
          }
          if (!ok && d.kindOf(c) === 'multiselect') {
            for (const other of ['Other', 'Andere', 'Sonstige', 'Autre', 'Otro', 'Outro', 'Altro', 'Overig', 'Inne']) if ((ok = await d.multiselectPick(c, other, { min: 0.8 }))) break;
          }
          if (ok) ctx.filled++; else flag(ctx, 'School: ' + e.school, 'not in this employer\'s school list', d.isRequired(c));
        }
        // "BSc Computer Science" is not on the list; "Bachelor's Degree"
        // ("Bachelor" on a German tenant) is.
        const deg = d.field('degreeF', b);
        if (deg && e.degree) {
          const c = d.containerOf(deg);
          ctx.handled.add(c);
          const level = D().C()._degreeLevel ? D().C()._degreeLevel(e.degree) : '';
          let ok = false;
          // An MSc is a Master of Science, never "Master of Arts (M.A.)"
          // (PTC, 6 Dec 2026): the named form first, and a pick of the other
          // kind is not taken.
          const kind = degreeKind(e.degree);
          // A list of codes: "Master's Degree" was read as "MA", which it
          // starts with (Salesforce, 24 Dec 2026). The exact code or none.
          const listed = d.kindOf(c) === 'dropdown' ? await d.dropdownOptions(c) : [];
          const coded = ['BA', 'BS', 'MA', 'MS'].filter((x) => listed.includes(x)).length >= 2;
          if (coded) {
            const code = degreeCode(e.degree);
            await pace();
            ok = !!code && listed.includes(code) && await d.selectDropdown(c, code, 1).catch(() => false);
          }
          for (const v of coded ? [] : degreeForms(e.degree, level)) {
            await pace();
            if (!(ok = await d.writeValue(c, v).catch(() => false))) continue;
            const picked = String(d.readValue(c) || '');
            if (!kind || !picked || degreeKind(picked) !== (kind === 'science' ? 'arts' : 'science')) break;
            ok = false;
          }
          if (ok) ctx.filled++; else flag(ctx, 'Degree: ' + e.degree, 'not in this employer\'s list', d.isRequired(c));
        }
        const fos = d.field('fieldF', b);
        if (fos) {
          const c = d.containerOf(fos);
          ctx.handled.add(c);
          // "Artificial Intelligence and Machine Learning" is not on PTC's
          // list (6 Dec 2026); its parent field, Computer Science, is. Never
          // a field that adds a subject you did not study ("... and Robotics").
          if (e.field) {
            const forms = fieldForms(e.field);
            const mine = (picked) => forms.some((f) => String(picked).trim().toLowerCase() === f.toLowerCase());
            let ok = false;
            for (const f of forms) {
              await pace();
              if (!(ok = await d.writeValue(c, f).catch(() => false))) continue;
              const picked = d.readValue ? String(d.readValue(c) || '') : f;
              if (!picked || picked.split(/,\s*/).every(mine)) break;
              ok = false;
              if (d.kindOf(c) === 'multiselect' && d.unpick) await d.unpick(c, mine);
            }
            if (ok) ctx.filled++; else flag(ctx, 'Field of study: ' + e.field, 'not in this employer\'s list', d.isRequired(c));
          }
        }
        if (e.gpa) await fill(ctx, 'gpaF', e.gpa, b);
        const s = dateBox(b, 'start'); if (s) { ctx.handled.add(s); if (e.start) await d.setDate(s, e.start); }
        const en = dateBox(b, 'end'); if (en) { ctx.handled.add(en); if (e.end) await d.setDate(en, e.end); }
      }
    }

    const langs = section('langSection', /^(languages?|sprachen?|langues?|idiomas?|lingue|talen|języki)/iu);
    if (langs && me.languages.length && d.q(d.anyOf('langF'), langs)) {
      const same = (b, l) => d.similarity(valueIn('langF', b), l.language) >= 0.8;
      const bs = await ensureBlocks(ctx, langs, 'langF', me.languages, same);
      for (let i = 0; i < Math.min(bs.length, me.languages.length); i++) {
        const l = me.languages[i];
        await fill(ctx, 'langF', l.language, bs[i]);
        const native = /native|mother|muttersprach|langue maternelle|nativ/i.test(l.level);
        const nb = d.field('nativeF', bs[i]);
        if (nb) { ctx.handled.add(d.containerOf(nb)); await d.setCheckbox(d.containerOf(nb), native); }
        for (const c of d.qa('[data-automation-id^="formField-"]', bs[i])) {
          if (ctx.handled.has(c) || d.kindOf(c) !== 'dropdown' || !/proficien|reading|writing|speaking|comprehension|overall|kenntnis|niveau|nivel|nível|livello|lesen|schreiben|sprechen|poziom/iu.test(d.labelOf(c))) continue;
          ctx.handled.add(c);
          const want = native ? 'Native' : (l.level || 'Fluent');
          (await d.selectDropdown(c, want, 0.5)) || (await d.selectDropdown(c, 'Fluent', 0.5)) || (await d.selectDropdown(c, 'Advanced', 0.5));
        }
      }
    }

    const sk = d.field('skills');
    if (sk) {
      const c = d.containerOf(sk);
      ctx.handled.add(c);
      let added = 0;
      // The page may cap them ("Add up to 10", Salesforce, 24 Dec 2026; 24
      // went in): your first ones, the tailored CV's order, are kept.
      const group = c.closest('[role="group"], section, fieldset');
      const cap = skillLimit(d.text(group || c));
      if (cap && d.selectedItems(c).length > cap) {
        const keep = me.skills.slice(0, cap);
        for (const x of d.selectedItems(c)) {
          if (keep.some((s) => skillFits(s, x)) || !me.skills.some((s) => skillFits(s, x))) continue;
          const pill = d.qa('[data-automation-id="selectedItem"]', c).find((p) => d.text(p) === x);
          if (pill && d.removePill) { await pace(); await d.removePill(pill); }
        }
      }
      // Pills an earlier, looser match put in (FASTA for FastAPI) come out:
      // only one that looks like one of your skills and is none of them.
      for (const x of d.selectedItems(c)) {
        if (me.skills.some((s) => skillFits(s, x))) continue;
        if (!me.skills.some((s) => d.similarity(s, x) >= 0.6)) continue;
        const pill = d.qa('[data-automation-id="selectedItem"]', c).find((p) => d.text(p) === x);
        if (pill && d.removePill) { await pace(); await d.removePill(pill); }
      }
      for (const s of me.skills) {
        if (cap && d.selectedItems(c).length >= cap) break;
        if (d.selectedItems(c).some((x) => skillFits(s, x))) continue;
        // Nothing for "Amazon Web Services (AWS)": "AWS", then "Amazon Web
        // Services" (the guide: a shorter word finds it).
        for (const v of skillVariants(s)) {
          await pace();
          if (await d.multiselectPick(c, v, { min: 0.75, accept: (w, x) => skillFits(w, x) || skillFits(s, x) })) { added++; break; }
        }
      }
      ctx.filled += added;
    }

    await uploadDocuments(ctx);

    const web = section('webSection', /^(websites?|webseiten?|sites? web|sitios web|siti web|strony)/iu);
    // NO LINKEDIN BOX (Analog Devices, 25 Dec 2026): the form has Websites
    // but no LinkedIn field, so your LinkedIn went nowhere. It goes first in
    // Websites then.
    const sites = me.linkedin && !d.field('linkedin') && !me.sites.some((u) => /linkedin\./i.test(u)) ? [me.linkedin].concat(me.sites) : me.sites;
    if (web && sites.length) {
      const putSites = async () => {
        const bs = await ensureBlocks(ctx, web, 'urlF', sites, (b, u) => d.similarity(valueIn('urlF', b), u) >= 0.9);
        for (let i = 0; i < Math.min(bs.length, sites.length); i++) await fill(ctx, 'urlF', sites[i], bs[i]);
      };
      await putSites();
      // "You can't add duplicate website URLs." (AVEVA, 6 Dec 2026): a
      // draft saved by an earlier run kept entries Workday still counts,
      // so two different addresses were both refused. Every entry goes,
      // then the addresses are added once more.
      await d.sleep(600);
      const dup = () => /duplicate (?:website|url)/i.test(d.text(web)) || d.qa('[data-automation-id="errorHeading"], [data-automation-id="errorMessage"]').some((e) => /duplicate (?:website|url)/i.test(d.text(e)));
      if (dup()) {
        for (let guard = 0; guard < 8; guard++) { const b = blocks(web, 'urlF')[0]; if (!b || !(await deleteBlock(b))) break; }
        await d.waitStable(300, 4000);
        await putSites();
      }
    }
    await fill(ctx, 'linkedin', me.linkedin);
  }

  // WHEN A WORKDAY SKILL IS YOUR SKILL (McKesson, 13 Dec 2026: "FASTA" went
  // in for FastAPI and "SAP Frontend" for Frontend). The same name, its
  // bracketed short form ("Amazon Web Services (AWS)" for AWS), or your
  // words with only generic ones around them ("Python (Programming
  // Language)", "C++ Programming Language", "React (Software)"). Never a
  // longer word ("JavaScript" is not Java) or another product's name.
  const SKILL_GENERIC = new Set(['programming', 'language', 'languages', 'software', 'framework', 'library', 'platform', 'database', 'tool', 'tools', 'the', 'and', 'development', 'computer', 'cloud', 'services', 'service', 'system', 'systems']);
  const skillWords = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+#.\s]/g, ' ').replace(/\.(?=\s|$)/g, ' ').split(/\s+/).filter(Boolean);
  function skillFits(mine, theirs) {
    const a = String(mine || '').trim(), b = String(theirs || '').trim();
    if (!a || !b) return false;
    const n = (x) => skillWords(x).join(' ');
    if (n(a) === n(b)) return true;
    const inB = (b.match(/\(([^)]+)\)/) || [])[1] || '';
    const outB = b.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const inA = (a.match(/\(([^)]+)\)/) || [])[1] || '';
    const outA = a.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    for (const x of [a, outA, inA].filter(Boolean)) for (const y of [inB, outB].filter(Boolean)) if (n(x) === n(y)) return true;
    const mw = skillWords(outA || a), tw = skillWords(outB || b);
    if (!mw.length || !mw.every((w) => tw.includes(w))) return false;
    return tw.filter((w) => !mw.includes(w)).every((w) => SKILL_GENERIC.has(w));
  }

  /** A skill, then its shorter spellings: the bracketed short form, the words outside it, a version dropped. */
  function skillVariants(s) {
    const t = String(s || '').trim();
    const inBrackets = (t.match(/\(([^)]{2,20})\)/) || [])[1] || '';
    const outside = t.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const noVersion = outside.replace(/\s+v?\d+(\.\d+)*\+?$/i, '').trim();
    return [t, inBrackets, outside, noVersion].filter((x, i, a) => x && x.length >= 2 && a.indexOf(x) === i);
  }

  /** The tailored CV and cover letter, replacing anything left from before. */
  // The form's own upload fields only. 14 Dec 2026, UPS My Information
  // (LazyApply run): 4 hidden file inputs that other extensions keep on the
  // page counted as an upload field, so My Information looked like the CV
  // step, the tailored CV was "missing" there and Save and Continue was held
  // until LazyApply gave up on the job ("no progress for 45 s").
  function uploadInputs() {
    const d = D();
    const own = d.qa(d.sel('fileInput'));
    const UP = /file|upload|attach|resume|document|drop/i;
    const rest = d.qa('input[type="file"]').filter((i) => {
      if (own.includes(i)) return false;
      if (d.isVisible(i)) return true;
      const box = i.parentElement && i.parentElement.closest('[data-automation-id]');
      return !!box && UP.test(box.getAttribute('data-automation-id') || '') && d.isVisible(box);
    });
    return own.concat(rest);
  }
  // The file box as it is now: the same one if still on the page, else the
  // one Workday drew in its place.
  async function freshInput(was, pick) {
    const d = D();
    if (was && was.isConnected) return was;
    const found = await d.waitFor(() => { const all = uploadInputs(); return all.length ? (pick(all) || null) : null; }, 6000, 200);
    return found || null;
  }
  async function uploadDocuments(ctx) {
    const d = D();
    const files = (ctx.o.docs && Array.isArray(ctx.o.docs.files) ? ctx.o.docs.files : []).filter((f) => f && f.base64 && f.name);
    const inputs = uploadInputs();
    if (!inputs.length) return;
    const cv = files.find((f) => f.kind === 'cv') || null;
    const cl = files.find((f) => f.kind === 'cover') || null;
    const labelFor = (i) => d.labelOf(d.containerOf(i)) || d.text((i.closest('section, fieldset') || i.parentElement || document.body).querySelector('h2,h3,h4,legend'));
    const clInput = inputs.find((i) => /cover|anschreiben|motivation|lettre/i.test(labelFor(i)));
    const cvInput = inputs.find((i) => i !== clInput && /resume|cv|lebenslauf|attach|curriculum/i.test(labelFor(i) + ' resume')) || inputs[0];
    for (const i of inputs) ctx.handled.add(d.containerOf(i));
    if (cv && cvInput) {
      const root = cvInput.closest('section, fieldset, [data-automation-id^="formField-"]') || document;
      // The whole name: the CV and the letter share their first words.
      const stem = (f) => f.name.replace(/\.[a-z]+$/i, '').toLowerCase();
      // ONLY THIS JOB'S PDFs STAY (PTC, 6 Dec 2026): an old
      // "..._CV.docx" with the same stem passed for the tailored CV and
      // went out beside it. Any other file is removed, by its own delete.
      const wanted = [cv, cl].filter(Boolean).map((f) => f.name.toLowerCase());
      const fileOf = (el) => ((d.text(el).match(/[^\s\/\\]+\.(?:pdf|docx?|rtf|txt|odt|pages)\b/i) || [])[0] || '').toLowerCase();
      const items = () => { const inRoot = d.qa('[data-automation-id="file-upload-item"]', root).filter(d.isVisible); return inRoot.length ? inRoot : d.qa('[data-automation-id="file-upload-item"]').filter(d.isVisible); };
      for (const it of items()) {
        const n = fileOf(it);
        if (!n || wanted.includes(n)) continue;
        const del = d.q(d.sel('fileDelete'), it);
        if (del) { await d.humanClick(del); await d.sleep(400); await d.waitStable(300, 4000); }
      }
      // Either design of the file list (25 Dec 2026): only the CV was looked
      // for in the plain one, so the letter went in twice.
      const have = (f) => items().some((it) => fileOf(it) === f.name.toLowerCase())
        || d.uploadedNames(root).some((n) => n.toLowerCase().includes(stem(f) + '.pdf'));
      if (!have(cv) && !d.uploadedNames(root).some((n) => n.toLowerCase().includes(stem(cv) + '.pdf'))) {
        for (const del of d.qa(d.sel('fileDelete'), root).filter(d.isVisible)) { await d.humanClick(del); await d.sleep(300); }
        // A delete redraws the drop zone and its file box (Pfizer, 15 Dec
        // 2026): the box found before it is no longer on the page, so a file
        // put there never reached Workday. The box is looked up again.
        const live = await freshInput(cvInput, (all) => all.find((i) => i !== clInput && /resume|cv|lebenslauf|attach|curriculum/i.test(labelFor(i) + ' resume')) || all[0]);
        if (live && await d.uploadFile(live, cv)) { ctx.attached.cv = true; ctx.filled++; }
        else flag(ctx, 'Resume/CV', 'the upload did not confirm');
        await d.waitStable(400, 10000);
      } else ctx.attached.cv = true;
      if (cl) {
        let target = clInput || (cvInput.multiple ? cvInput : null);
        if (target && !target.isConnected) target = await freshInput(target, (all) => clInput ? all.find((i) => /cover|anschreiben|motivation|lettre/i.test(labelFor(i))) : all.find((i) => i.multiple));
        if (target && !have(cl)) {
          if (await d.uploadFile(target, cl)) { ctx.attached.cover = true; ctx.filled++; }
          await d.waitStable(400, 10000);
        } else if (target) ctx.attached.cover = true;
      }
    } else if (cvInput && !d.uploadedNames().length) {
      flag(ctx, 'Resume/CV', 'no tailored CV for this job yet: open the job ad, tailor it in Job Genie, then come back to this step');
    }
  }

  // A question in another language, asked of Job Genie's answers in
  // English (they only read English): the common screening questions,
  // with the country or skill they name kept.
  const ASK = [
    [/authori[sz]ed|eligible to work|right to work|berechtigt|arbeitsberechtigung|arbeiten zu dürfen|autorisé|droit de travailler|autorizad[oa]|derecho a trabajar|autorizzat[oa]|diritto di lavorare|bevoegd|recht om te werken|uprawnion|prawo do pracy/iu, (c) => 'Are you legally authorized to work in ' + (c || 'this country') + '?'],
    [/sponsor|visum|visa|arbeitserlaubnis|aufenthaltstitel|parrainage|permis de travail|patrocinio|permiso de trabajo|patrocínio|sponsorizzazione|permesso di lavoro|werkvergunning|pozwolenie na pracę/iu, () => 'Will you now or in the future require sponsorship for employment visa status?'],
    [/salary|compensation|gehalt|vergütung|salaire|rémunération|salario|sueldo|salário|stipendio|retribuzione|salaris|wynagrodzeni/iu, () => 'What are your salary expectations?'],
    [/notice period|kündigungsfrist|préavis|preaviso|aviso prévio|preavviso|opzegtermijn|okres wypowiedzenia/iu, () => 'What is your notice period?'],
    [/start date|available to start|when can you start|eintrittstermin|verfügbar ab|date de début|fecha de (inicio|incorporación)|data de início|data di inizio|startdatum|data rozpoczęcia/iu, () => 'When can you start?'],
    [/relocat|umzug|umziehen|déménag|reubica|traslad|realoca|mudar|trasferi|verhuiz|relokac|przeprowadz/iu, () => 'Are you willing to relocate?'],
    [/previously (been )?(worked|employed)|former (employee|worker)|bereits (bei|für) .* gearbeitet|déjà travaillé|trabajado anteriormente|trabalhou anteriormente|lavorato in precedenza|eerder gewerkt|wcześniej pracował/iu, () => 'Have you previously worked for this company?'],
    [/wie viele jahre|jahre (an |berufs)?erfahrung|combien d'années|années d'expérience|cuántos años|años de experiencia|quantos anos|anos de experiência|quanti anni|anni di esperienza|hoeveel jaar|jaar (werk)?ervaring|ile lat|lat doświadczenia/iu,
      (c, label) => { const m = String(label).match(/(?:mit|avec|con|com|met|z)\s+([\p{L}0-9+#./ -]{1,30}?)(?:\s+(?:haben|avez|tiene|tem|ha|heeft|masz)|\?|$)/iu); return 'How many years of experience do you have with ' + (m ? m[1].trim() : 'this') + '?'; }],
  ];
  const ENGLISH_ONLY = /^[\x00-\x7F]*$/;
  function asEnglish(label) {
    const d = D();
    if (ENGLISH_ONLY.test(label) && /\b(the|you|your|are|do|have|will|what|how)\b/i.test(label)) return label;
    for (const [re, make] of ASK) {
      if (!re.test(label)) continue;
      // The country it names, in English ("Vereinigten Königreich" -> "united kingdom").
      const n = d.norm(label);
      const country = ['united kingdom', 'united states', 'ireland', 'germany', 'france', 'netherlands', 'spain', 'italy', 'switzerland', 'austria', 'belgium', 'poland', 'canada', 'sweden', 'denmark', 'norway', 'portugal', 'luxembourg']
        .find((c) => n.indexOf(c) !== -1);
      return make(country ? country.replace(/\b\w/g, (x) => x.toUpperCase()) : '', label);
    }
    return label;
  }
  // Options as English words for the answer logic ("Ja" -> "Yes"); the
  // option written on the page is what gets picked.
  const englishOption = (t) => { const v = D().norm(t); return v === 'yes' ? 'Yes' : v === 'no' ? 'No' : t; };

  const CONSENT = /agree|accept|consent|acknowledge|privacy|terms|einverstanden|zustimm|akzeptier|bedingungen|j'accepte|acepto|aceito|accetto|ga akkoord|akceptuj/i;
  const MARKETING = /marketing|newsletter|subscribe|job alerts?|offers|promotions/i;
  // Sensitive in general, but answered in your own Knockout Questions document.
  const DOCUMENTED = /non-?compete|non-?solicit|restrictive covenant|non-?disclosure agreement|\brelatives?\b|related to|family member|government (official|employee|contract)|employee of .{0,40}government|politically exposed|attest|certify|acknowledge|signature|true and (complete|correct|accurate)/i;
  const SIGNATURE = /signature|sign (your|with your) (full )?name|type your (full |legal )?name|electronic(ally)? sign|e-?signature/i;

  /** Any other question: your saved answers, then your profile, then the job's own documents. */
  async function questions(ctx) {
    const d = D(), C = d.C(), P = ctx.me.P;
    const saved = P.application_answers || {};
    const api = ctx.o.api || {};
    const all = d.qa('[data-automation-id^="formField-"]').filter(d.isVisible);
    for (const c of all) {
      if (ctx.handled.has(c) || all.some((o) => o !== c && o.contains(c) && ctx.handled.has(o))) continue;
      ctx.handled.add(c);
      const kind = d.kindOf(c);
      if (kind === 'none' || kind === 'file' || d.readValue(c)) continue;
      const label = d.labelOf(c);
      if (!label) continue;
      const required = d.isRequired(c);
      const fromSaved = api.savedAnswerFor ? api.savedAnswerFor(label, saved) : '';
      let answer = fromSaved || '';
      // Your own written answers (Knockout Questions, 27 Oct 2026) cover the
      // non-compete, relatives, government and attestation questions: those
      // go to the profile's answers like any other. A signature box takes
      // your full name. Criminal record, dismissal, drug tests and
      // conflicts of interest still wait for an answer you saved yourself.
      if (!answer && d.SENSITIVE_RX.test(label) && !(kind === 'checkbox' && CONSENT.test(label)) && !DOCUMENTED.test(label)) {
        // Your own saved answer to the criminal-record question counts.
        if (/convict|criminal|felony|offen[cs]e|vorstraf|straftat|verurteilt|casier|condamn|antecedentes|precedenti|strafblad|karaln/iu.test(label) && P.criminal_record) answer = String(P.criminal_record);
        else { flag(ctx, label, 'a question only you can answer', required); continue; }
      }
      if (!answer && (kind === 'text' || kind === 'textarea') && SIGNATURE.test(label)) answer = (ctx.me.first + ' ' + ctx.me.last).trim();
      const en = asEnglish(label);
      if (!answer && kind === 'checkbox') answer = CONSENT.test(label) && !MARKETING.test(label) ? 'yes' : '';
      if (!answer && (kind === 'dropdown' || kind === 'radio' || kind === 'checkboxGroup')) {
        const options = await d.optionsOf(c);
        const english = options.map(englishOption);
        let want = '';
        try { want = C.isYesNoOptions && C.isYesNoOptions(english) ? C.yesNoFor(en, P) : C.answerFor(en, P, {}); } catch (e) {}
        // "Yes, I work for a partner..." / "No, I do not use the Workday
        // system" (Workday, 6 Dec 2026): a yes/no question with long
        // options. Taken only when one option alone starts with the answer.
        if (!want) {
          try {
            const yn = C.yesNoFor(en, P);
            const starts = (w) => english.filter((o) => new RegExp('^' + w + '\\b', 'i').test(String(o).trim()));
            if (yn && starts('yes').length && starts('no').length && starts(yn).length === 1) { want = starts(yn)[0]; }
          } catch (e) {}
        }
        let pick = '';
        try { pick = citizenshipStatusOption(en, english, P); } catch (e) {}
        if (!pick) { try { pick = (C.chooseOption && C.chooseOption(en, english, P, want || '')) || ''; } catch (e) {} }
        const at = pick ? english.indexOf(pick) : -1;
        answer = at !== -1 ? options[at] : (pick || want || '');
      }
      if (!answer && (kind === 'text' || kind === 'textarea' || kind === 'multiselect')) {
        try { answer = String(C.answerFor(en, P, {}) || ''); } catch (e) {}
        if (!answer && (kind === 'textarea' || /why|tell us|describe|motivation|cover letter|warum|pourquoi|por qué/i.test(label))) {
          const W = global.WrittenAnswers;
          const inp = c.querySelector('textarea, input');
          const max = inp && Number(inp.maxLength) > 0 ? Number(inp.maxLength) : 1500;
          if (W && ctx.o.docs) answer = W.compose(label, ctx.o.docs, { max, required }) || '';
          if (answer) ctx.composed = (ctx.composed || 0) + 1;
        }
      }
      if (!answer) { if (required) flag(ctx, label, 'needs your answer'); continue; }
      await pace();
      if (await d.writeValue(c, answer).catch(() => false)) ctx.filled++;
      else flag(ctx, label, 'could not set "' + String(answer).slice(0, 40) + '"', required);
    }
  }

  function eeoWanted(ctx, label) {
    const a = ctx.me.ask(label);
    const C = D().C();
    if (!a || (C._isDecline && C._isDecline(a)) || D().DECLINE_RX.test(a)) return 'decline';
    return a;
  }

  /**
   * WORKDAY "CITIZENSHIP STATUS" (McKesson, 6 Dec 2026): one option per
   * country and status, "Citizen (Ireland)", "EU Citizen (Lithuania)",
   * "Permanent Resident (Ireland)". A profile that says only "EU Citizen"
   * names no country, so the field was left blank. The country is the one
   * the profile names ("Irish", "Ireland"); when it only says EU/EEA
   * citizen, it is the home country of the address, and only when that
   * country is itself in the EU/EEA. The plain "Citizen (X)" comes before
   * "EU Citizen (X)"; nothing is picked when no country can be told.
   */
  const NAT_COUNTRY = { irish: 'Ireland', british: 'United Kingdom', english: 'United Kingdom', scottish: 'United Kingdom', welsh: 'United Kingdom', american: 'United States', canadian: 'Canada', german: 'Germany', french: 'France', dutch: 'Netherlands', spanish: 'Spain', italian: 'Italy', portuguese: 'Portugal', belgian: 'Belgium', austrian: 'Austria', swedish: 'Sweden', danish: 'Denmark', finnish: 'Finland', polish: 'Poland', greek: 'Greece', czech: 'Czechia', hungarian: 'Hungary', romanian: 'Romania', bulgarian: 'Bulgaria', croatian: 'Croatia', slovak: 'Slovakia', slovenian: 'Slovenia', lithuanian: 'Lithuania', latvian: 'Latvia', estonian: 'Estonia', maltese: 'Malta', cypriot: 'Cyprus', luxembourgish: 'Luxembourg', nigerian: 'Nigeria', indian: 'India', norwegian: 'Norway', swiss: 'Switzerland', icelandic: 'Iceland' };
  const EEA_NAMES = ['Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czechia', 'Czech Republic', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Norway', 'Iceland', 'Liechtenstein'];
  const ISO_NAME = { IE: 'Ireland', GB: 'United Kingdom', UK: 'United Kingdom', US: 'United States', DE: 'Germany', FR: 'France', NL: 'Netherlands', ES: 'Spain', IT: 'Italy', PT: 'Portugal', BE: 'Belgium', PL: 'Poland', SE: 'Sweden', DK: 'Denmark', FI: 'Finland', AT: 'Austria', CA: 'Canada', NG: 'Nigeria', IN: 'India' };
  function citizenshipCountry(P) {
    P = P || {};
    const listed = P.citizenships || (P.learned_preferences && P.learned_preferences.citizenships);
    if (listed && listed.length) P = Object.assign({}, P, { citizenship: '', citizenships: listed });
    const stated = [P.citizenship, P.citizenships, P.nationality, P.nationalities, P.citizenship_status, P.citizenshipStatus].flat().filter((v) => typeof v === 'string' && v.trim());
    for (const v of stated) {
      for (const piece of v.split(/[,/;]|\band\b|\bor\b/i)) {
        const t = piece.replace(/\b(citizen(ship)?|national(ity)?|passport|holder|status|dual)\b/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!t || /^(eu|eea|european( union| economic area)?)$/.test(t)) continue;
        if (NAT_COUNTRY[t]) return NAT_COUNTRY[t];
        if (/^[a-z]{2}$/.test(t) && ISO_NAME[t.toUpperCase()]) return ISO_NAME[t.toUpperCase()];
        const name = EEA_NAMES.concat(Object.values(NAT_COUNTRY)).find((n) => n.toLowerCase() === t);
        if (name) return name;
      }
    }
    if (!stated.some((v) => /\b(eu|eea|european)\b/i.test(v))) return '';
    let home = String(P.country || '').trim();
    if (home.includes(',')) home = home.split(',').pop().trim();
    if (/^[A-Za-z]{2}$/.test(home)) home = ISO_NAME[home.toUpperCase()] || '';
    const hit = EEA_NAMES.find((n) => n.toLowerCase() === home.toLowerCase());
    return hit || '';
  }
  function citizenshipStatusOption(label, options, P) {
    if (!/citizenship|nationality/i.test(String(label || ''))) return '';
    const list = (options || []).map((o) => String(o || '').trim());
    const perCountry = list.filter((o) => /\([^()]+\)\s*$/.test(o)).length;
    if (list.length && perCountry < 2) return '';
    let country = citizenshipCountry(P);
    if (!country) return '';
    // A second citizenship, when the list has no line for the first.
    const all = P && (P.citizenships || (P.learned_preferences && P.learned_preferences.citizenships));
    if (list.length && Array.isArray(all)) country = all.find((c) => list.some((o) => o.toLowerCase().endsWith('(' + String(c).toLowerCase() + ')'))) || country;
    const esc = country.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mine = list.filter((o) => new RegExp('\\(' + esc + '\\)\\s*$', 'i').test(o) && /citizen|national/i.test(o) && !/^(?:non|not|no)\b|\bnon[- ]/i.test(o));
    const plain = mine.find((o) => /^(?:citizen|national)\s*\(/i.test(o));
    if (plain || mine.length) return plain || mine[0];
    // A long list Workday loads as you type: the option is typed to find it.
    return list.length ? '' : 'Citizen (' + country + ')';
  }
  function closestEeoOption(wanted, options) {
    const STOP = /^(?:or|and|of|the|a|an|american|background|any|other|origin|descent|ireland|irish|uk|us|usa)$/i;
    const words = (t) => String(t || '').toLowerCase().match(/[a-z]+/g) || [];
    const want = words(wanted).filter((w) => !STOP.test(w));
    if (!want.length) return '';
    const scored = (options || []).map((o) => {
      const ow = words(o);
      let n = want.filter((w) => ow.includes(w)).length;
      if (n && /\b(?:any other|other)\b/i.test(o)) n -= 0.5;
      if (/decline|prefer not|not wish|rather not/i.test(o)) n = 0;
      return [o, n];
    }).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (!scored.length || (scored[1] && scored[1][1] === scored[0][1])) return '';
    return scored[0][0];
  }
  async function eeo(ctx, key, label) {
    const d = D();
    const el = d.field(key);
    if (!el) return;
    const c = d.containerOf(el);
    ctx.handled.add(c);
    if (d.readValue(c)) return;
    const wanted = eeoWanted(ctx, d.labelOf(c) || label);
    await pace();
    let ok = false;
    if (d.kindOf(c) === 'multiselect') {
      for (const w of wanted === 'decline' ? ['decline', 'not wish', 'prefer not', 'do not want', 'keine angabe'] : [wanted]) if ((ok = await d.multiselectPick(c, w, { min: 0.5 }))) break;
    } else ok = await d.writeValue(c, wanted).catch(() => false);
    // The saved answer is worded for a US form ("Black or African
    // American") but the list is another country's (McKesson Ireland:
    // "African (Ireland)", "Any other black background (Ireland)"). Take
    // the one option that shares the most words with it, a specific
    // option before an "any other" one; nothing when it is a tie.
    if (!ok && wanted !== 'decline') {
      try {
        const best = closestEeoOption(wanted, await d.optionsOf(c));
        if (best) ok = await d.writeValue(c, best).catch(() => false);
      } catch (e) {}
    }
    if (ok) ctx.filled++;
    else flag(ctx, label, 'could not choose ' + (wanted === 'decline' ? '"decline to answer"' : '"' + wanted + '"'), d.isRequired(c));
  }
  async function voluntaryDisclosures(ctx) {
    const d = D();
    await eeo(ctx, 'gender', 'Gender');
    await eeo(ctx, 'hispanic', 'Hispanic or Latino');
    await eeo(ctx, 'ethnicity', 'Ethnicity');
    await eeo(ctx, 'veteran', 'Veteran status');
    const terms = d.field('agreement');
    if (terms) {
      const c = d.containerOf(terms);
      ctx.handled.add(c);
      // Ticked last, after the pick lists have re-drawn the page, and read
      // again: a box that came back unticked is ticked once more.
      let ok = await d.setCheckbox(c, true);
      if (ok) { await new Promise((r) => setTimeout(r, 600)); ok = await d.setCheckbox(d.containerOf(d.field('agreement') || terms), true); }
      if (ok) ctx.filled++; else flag(ctx, 'Terms and conditions', 'could not tick it', true);
    }
  }
  async function selfIdentify(ctx) {
    const d = D();
    await fill(ctx, 'selfIdName', (ctx.me.first + ' ' + ctx.me.last).trim());
    const dt = d.field('selfIdDate');
    if (dt) {
      const c = d.containerOf(dt);
      ctx.handled.add(c);
      const n = new Date();
      if (!d.readValue(c)) await d.setDate(c, n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'));
    }
    const dis = d.field('disability');
    if (dis) {
      const c = d.containerOf(dis);
      ctx.handled.add(c);
      if (!d.readValue(c)) {
        const pref = eeoWanted(ctx, 'disability status');
        const wanted = /^yes/i.test(pref) ? 'Yes, I have a disability' : /^no/i.test(pref) ? 'No, I do not have a disability' : 'decline';
        const ok = (await d.checkInGroup(c, wanted)) || (await d.selectRadio(c, wanted)) || (await d.selectDropdown(c, wanted));
        if (ok) ctx.filled++; else flag(ctx, 'Disability status', 'could not choose your saved answer');
      }
    }
  }

  function errorsShown() {
    const d = D();
    const banner = d.qa(d.sel('errorBanner')).filter(d.isVisible).map(d.text);
    const msgs = d.qa(d.sel('errorMessage')).filter(d.isVisible).map(d.text);
    return Array.from(new Set(banner.concat(msgs).map((t) => t.replace(/^errors?:?\s*/i, '').slice(0, 140)).filter(Boolean))).slice(0, 8);
  }

  /** Press Save and Continue; wait for the next step, or for Workday's errors. */
  async function clickNext() {
    const d = D();
    const btn = nextButton();
    if (!btn) return { moved: false, errors: ['no Save and Continue button'] };
    // NEVER SUBMIT FROM HERE. Only the Review branch of step() presses
    // Submit, and only with submitting on.
    if (isSubmitButton(btn)) return { moved: false, isSubmit: true, errors: [] };
    const before = activeStepName();
    // A PICKER LEFT OPEN EATS THE PRESS (McKesson My Information, 13 Dec
    // 2026): with Country Phone Code's list still open, Save and Continue
    // only closed the list. The page did not move and showed no error, and
    // the run stopped with "the page did not move on". Open lists are
    // closed first, and a press that moved nothing, with no error shown, is
    // made once more.
    const closeLists = () => {
      try {
        const a = document.activeElement;
        if (a && a !== document.body) {
          a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
          if (a.blur) a.blur();
        }
      } catch (e) {}
    };
    let res = null;
    for (let press = 0; press < 2 && res !== 'moved' && res !== 'errors'; press++) {
      closeLists();
      await d.sleep(press ? 600 : 150);
      if (press && activeStepName() !== before) { res = 'moved'; break; }
      const b = press ? (nextButton() || btn) : btn;
      if (isSubmitButton(b)) break;
      await d.humanClick(b);
      res = await d.waitFor(() => {
        if (activeStepName() !== before) return 'moved';
        if (errorsShown().length) return 'errors';
        return null;
      }, press ? 15000 : 12000, 100);
    }
    await d.waitStable(300, 10000);
    if (res === 'moved') return { moved: true };
    return { moved: false, errors: errorsShown() };
  }

  const check = (ctx, finalPage, errors) => ({
    missing: ctx.flags.map((f) => f.label + ' (' + f.reason + ')').slice(0, 12),
    errors: (errors || []).slice(0, 6), written: [], captcha: false, finalPage: !!finalPage, composed: new Array(ctx.composed || 0).fill('written answer'),
  });

  async function runPage(ctx, kind) {
    if (kind === 'myInformation') await myInformation(ctx);
    else if (kind === 'myExperience') await myExperience(ctx);
    else if (kind === 'voluntaryDisclosures') await voluntaryDisclosures(ctx);
    else if (kind === 'selfIdentify') await selfIdentify(ctx);
    await questions(ctx);
  }

  /** Review: the summary still shows your name and jobs. */
  function reviewGaps(me) {
    const body = D().text(document.body).toLowerCase();
    const shown = (v) => body.indexOf(String(v).toLowerCase()) !== -1;
    // An account filled before may still list "Meta" for Meta Platforms Inc.
    return [me.first, me.last].filter((v) => v && !shown(v)).concat(me.work.filter((w) => w.company && !shown(w.company) && !(w.short && shown(w.short))).map((w) => w.company));
  }

  // THIS JOB'S TAILORED CV AND LETTER (6 Dec 2026). Tailored on the ad,
  // kept against the job (JobKey.saveWorkdayDocs): page autofill passed no
  // documents at all, and Apply for me from the popup passed the text
  // without the files, so My Experience uploaded nothing tailored. Now
  // whatever drives the form, the files for THIS job are used, and the
  // job descriptions on My Experience come from the tailored CV.
  async function withJobDocs(o) {
    o = o || {};
    const has = o.docs && Array.isArray(o.docs.files) && o.docs.files.some((f) => f && f.base64);
    if (has && o.docs.location && o.docs.company) return o;
    const K = global.JobKey;
    let saved = null;
    try { saved = K && K.workdayDocsFor ? await K.workdayDocsFor(location.href) : null; } catch (e) {}
    if (!saved) return o;
    const own = o.docs || {};
    // The run's own files stay; the job's place and employer fill what it
    // lacks ("work in the country where this position is based", McKesson).
    if (has) return Object.assign({}, o, { docs: Object.assign({}, own, { company: own.company || saved.company || '', location: own.location || saved.location || '' }) });
    return Object.assign({}, o, { docs: Object.assign({}, saved, own, {
      cv: own.cv || saved.cv || '', files: saved.files || [],
      company: own.company || saved.company || '', location: own.location || saved.location || '' }) });
  }

  // THE TAILORED FILES WHILE ANOTHER TOOL FILLS (14 Dec 2026, Ferrovial Risk
  // Manager, LazyApply job 28 of 476): My Experience held LazyApply's stored
  // "Maxmilliam_Okafor_CV.pdf" twice and no cover letter, because step()
  // stands aside for LazyApply. Only the files are handled here: the tailored
  // CV and letter replace whatever else is in the upload, no field is typed.
  function wantedFiles(o) {
    const files = o && o.docs && Array.isArray(o.docs.files) ? o.docs.files.filter((f) => f && f.base64 && f.name) : [];
    const cv = files.find((f) => f.kind === 'cv') || null;
    return { cv, cl: cv ? files.find((f) => f.kind === 'cover') || null : null };
  }
  const uploadedHere = () => {
    const d = D();
    const items = d.qa('[data-automation-id="file-upload-item"]').filter(d.isVisible);
    const names = (items.length ? items : d.qa(d.sel('fileUploaded')).filter(d.isVisible)).map((el) => ((d.text(el).match(/[^\s\/\\]+\.(?:pdf|docx?|rtf|txt|odt|pages)\b/i) || [])[0] || '').toLowerCase()).filter(Boolean);
    return names;
  };
  /** 'none' (no files kept for this job), 'no-field', 'ok' or 'missing'. */
  async function filesInPlace(o) {
    if (!isWizard()) return 'no-field';
    const d = D();
    const inputs = uploadInputs();
    if (!inputs.length) return 'no-field';
    const { cv, cl } = wantedFiles(await withJobDocs(o || {}));
    if (!cv) return 'none';
    const have = uploadedHere();
    const want = [cv, cl].filter(Boolean).map((f) => f.name.toLowerCase());
    // The letter goes in only where there is room for it (its own field, or
    // one field taking several files).
    const room = inputs.length > 1 || inputs.some((i) => i.multiple);
    const need = room ? want : want.slice(0, 1);
    return need.every((n) => have.includes(n)) && have.every((n) => want.includes(n)) ? 'ok' : 'missing';
  }
  async function uploadOnly(o) {
    if (!isWizard()) return { state: 'no-field' };
    o = await withJobDocs(o || {});
    if (!wantedFiles(o).cv) return { state: 'none' };
    const d = D();
    if (!uploadInputs().length) return { state: 'no-field' };
    const ctx = newCtx(o, { P: {}, ask: () => '' });
    await uploadDocuments(ctx);
    return { state: ctx.flags.length ? 'needs-you' : 'done', attached: ctx.attached, flags: ctx.flags };
  }

  async function step(o) {
    if (global.JGLazy && global.JGLazy.running()) return { state: 'needs-you', filled: 0, reason: 'LazyApply is filling this application.' };
    o = await withJobDocs(o);
    const d = D();
    await d.waitStable(350, 20000);
    const me = await profileFor(o || {});
    const ctx = newCtx(o || {}, me);
    const kind = pageKind();
    if (kind === 'review') {
      // THE SUMMARY DRAWS IN PARTS (Fidelity, 25 Dec 2026): Review showed
      // My Information first and the jobs a moment later, so a correct
      // summary was flagged "not on the summary: Meta, Solim Health,
      // Accenture". Up to 8 s for it to finish before anything is flagged.
      let gaps = reviewGaps(me);
      for (let i = 0; gaps.length && i < 16; i++) { await d.sleep(500); gaps = reviewGaps(me); }
      const btn = nextButton();
      if (gaps.length) return { state: 'needs-you', filled: 0, page: kind, check: Object.assign(check(ctx, true), { missing: gaps.map((g) => 'not on the summary: ' + g) }) };
      // Never while Job Genie is still tailoring this job (11 Dec 2026).
      if (o.submit === true && btn && isSubmitButton(btn) && global.JGLazy && global.JGLazy.tailoring && global.JGLazy.tailoring()) {
        return { state: 'tailoring', filled: 0, page: kind, check: check(ctx, true), reason: 'Job Genie is still tailoring your CV and cover letter for this job.' };
      }
      if (o.submit === true && btn && isSubmitButton(btn)) {
        setTimeout(() => d.humanClick(btn), 60);
        return { state: 'submitting', filled: 0, page: kind, check: check(ctx, true), label: d.text(btn).slice(0, 40) };
      }
      return { state: 'ready', filled: 0, page: kind, check: check(ctx, true) };
    }
    await runPage(ctx, kind);
    // The last page, whatever its name: its button is Submit. Never pressed
    // here; with questions answered it is ready for you (or for Submit,
    // with submitting on, on the next step as Review).
    const last = nextButton();
    if (last && isSubmitButton(last) && !(o && o.fillOnly)) {
      if (ctx.flags.length) return { state: 'needs-you', filled: ctx.filled, page: kind, attached: ctx.attached, check: check(ctx, true) };
      if (o && o.submit === true && !(global.JGLazy && global.JGLazy.tailoring && global.JGLazy.tailoring())) {
        setTimeout(() => D().humanClick(last), 60);
        return { state: 'submitting', filled: ctx.filled, page: kind, check: check(ctx, true), label: D().text(last).slice(0, 40) };
      }
      return { state: 'ready', filled: ctx.filled, page: kind, check: check(ctx, true) };
    }
    // Page autofill (the AI ATS Page Autofill switch): this page filled,
    // and left for you to check and press Save and Continue yourself.
    if (o && o.fillOnly) return { state: ctx.flags.length ? 'needs-you' : 'filled', filled: ctx.filled, page: kind, attached: ctx.attached, check: check(ctx, false) };
    if (ctx.flags.length) return { state: 'needs-you', filled: ctx.filled, page: kind, attached: ctx.attached, check: check(ctx, false) };
    let r = await clickNext();
    if (!r.moved && r.errors && r.errors.length) {
      // Once more, for the fields Workday says are wrong.
      ctx.handled = new WeakSet();
      await runPage(ctx, kind);
      if (!ctx.flags.length) r = await clickNext();
    }
    if (r.moved) return { state: 'next', filled: ctx.filled, page: kind, attached: ctx.attached, label: 'Save and Continue', check: check(ctx, false) };
    return { state: 'needs-you', filled: ctx.filled, page: kind, attached: ctx.attached, check: check(ctx, false, r.errors && r.errors.length ? r.errors : ['the page did not move on after Save and Continue']) };
  }

  // "Something went wrong. Please refresh the page and try again"
  // (Mastercard, at sign-in): the page is reloaded, twice at most for one
  // address, then it is left for you.
  const WENT_WRONG = /something went wrong[.!]?\s*(please )?(refresh|reload|try again)|etwas ist schiefgelaufen|une erreur (s'est produite|est survenue)|algo sali[oó] mal/i;
  function recover() {
    if (!isWorkday()) return null;
    const d = D();
    const shown = d.qa('[role="alert"], [role="dialog"], ' + d.sel('errorBanner') + ', [data-automation-id="errorMessage"], h1, h2, p, div[data-automation-id]')
      .filter(d.isVisible).slice(0, 200).some((e) => e.children.length < 6 && WENT_WRONG.test(d.text(e)));
    if (!shown) return null;
    // A banner over a form you already filled ("Errors Found: Something
    // went wrong"): a reload would throw the answers away, so Save and
    // Continue is pressed once more first (LazyApply, 8 Dec 2026: 8 of the
    // 43 error pages of the 7 Dec run were this kind).
    const filledForm = d.qa('[data-automation-id^="formField-"]').filter(d.isVisible).length >= 2;
    const nextBtn0 = filledForm && d.byAid('next');
    // Never a second Submit: on the last page this button submits.
    const nextBtn = nextBtn0 && !isSubmitButton(nextBtn0) ? nextBtn0 : null;
    if (nextBtn && d.isVisible(nextBtn)) {
      const k2 = 'jg_wd_retry_next|' + location.pathname + '|' + (d.text(d.byAid('pageHeader') || document.body).slice(0, 40));
      let tried = false;
      try { tried = !!sessionStorage.getItem(k2); sessionStorage.setItem(k2, '1'); } catch (e) { tried = true; }
      if (!tried) {
        setTimeout(() => { try { d.humanClick(nextBtn); } catch (e) {} }, 60);
        return { state: 'next', label: 'Save and Continue again (Workday: Something went wrong)' };
      }
    }
    const key = 'jg_wd_reload|' + location.pathname;
    let n = 0;
    try { n = Number(sessionStorage.getItem(key) || 0); sessionStorage.setItem(key, String(n + 1)); } catch (e) { n = 2; }
    if (n >= 2) return { state: 'needs-you', code: 'workday-error', reason: 'Workday keeps saying "Something went wrong" on this page. Refresh the tab, press Apply again and carry on.' };
    setTimeout(() => location.reload(), 60);
    return { state: 'opening', label: 'Reload (Workday: Something went wrong)' };
  }

  /** The CV page of "Autofill with Resume": no wizard steps yet, one upload, Continue. */
  function onResumePage() {
    if (!isWorkday()) return false;
    const d = D();
    return d.anyAid('resumePage') || (!d.anyAid('progressBar') && d.anyAid('fileInput') && !!d.byAid('next')
      && !d.qa('input[type="password"]').some(d.isVisible) && !d.anyAid('firstName'));
  }
  /** Pages whose documents this engine uploads itself. */
  const ownsUploads = () => isWizard() || onResumePage();

  /**
   * Before the wizard: Workday's own choices. Returns a step result, or
   * null when this page is not one of them.
   */
  async function preStep(o) {
    if (!isWorkday()) return null;
    const d = D();
    // Apply Manually, never "Autofill with Resume" or "Use My Last
    // Application": by its id, its link, or its words, dialog or not.
    const manual = d.byAid('applyManually') || d.qa('a[href*="applyManually" i]').find(d.isVisible) || d.buttonByText(d.MANUAL_RX);
    if (manual) { await d.humanClick(manual); return { state: 'opening', label: 'Apply Manually' }; }
    // "Sign in with email" before the email box appears.
    const withEmail = d.byAid('signInWithEmail') || d.buttonByText(/^(sign in|log ?in|continue|apply) with (e-?mail|email address)$|^mit e-?mail anmelden$|^se connecter avec (l'|un )?e-?mail|^iniciar sesión con (el )?correo/iu);
    if (withEmail && !d.qa('input[type="password"]').some(d.isVisible)) { await d.humanClick(withEmail); return { state: 'opening', label: 'Sign in with email' }; }
    if (onResumePage()) {
      o = await withJobDocs(o);
      const ctx = newCtx(o || {}, { P: {}, ask: () => '' });
      await uploadDocuments(ctx);
      if (ctx.flags.length) return { state: 'needs-you', filled: ctx.filled, check: check(ctx, false) };
      await d.waitStable(700, 30000);
      const btn = d.byAid('next');
      if (btn && !isSubmitButton(btn)) { await d.humanClick(btn); return { state: 'next', filled: ctx.filled, attached: ctx.attached, label: 'Continue' }; }
    }
    return null;
  }

  global.JGWorkday = { __v: 1, uploadOnly, filesInPlace, clickNext, skillFits, onAccountStep, plainBullet, degreeKind, degreeForms, degreeCode, skillLimit, withJobDocs, isWorkday, isWizard, ownsUploads, onResumePage, pageKind, activeStepName, preStep, step, recover, profileFor, closestEeoOption, citizenshipStatusOption, citizenshipCountry, tailoredBullets, tailoredSkills, skillVariants, ym, rangeOf, workdayPhone };
})(typeof window !== 'undefined' ? window : globalThis);
