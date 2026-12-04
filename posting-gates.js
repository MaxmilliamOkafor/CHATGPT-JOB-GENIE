/**
 * Job Genie - Can you apply for this job at all?
 *
 * Three things the posting itself says that no CV can get past:
 *
 *   Who may apply. "Must be a US citizen", "SC clearance required",
 *   "we cannot offer sponsorship" for a country you have no right to
 *   work in. Read from your own profile (citizenship and the countries
 *   you can work in), the same answers the forms are given.
 *
 *   Languages. "Fluent German required" when your profile does not list
 *   German is a no. A language you list, at a level below the one asked
 *   ("native English" against your "B2"), is only flagged: bars like
 *   "fluent" vary, and a recruiter may be flexible.
 *
 *   The closing date. A posting whose deadline has passed is not worth a
 *   tailored CV; one closing within a week goes first.
 *
 * Only what the posting says outright counts. A requirement that is
 * "a plus", an equal-opportunity statement that mentions citizenship, or
 * a country that cannot be worked out is never a reason to leave a job
 * out. Each verdict quotes the posting, so you can see why.
 *
 * globalThis.PostingGates = { check, eligibility, language, deadline, roleKey, countriesOf }
 */
(function (root) {
  'use strict';

  const DAY = 86400000;
  const SOON_DAYS = 7;

  const core = () => root.AutofillCore || null;

  // ── WHERE THE JOB IS ──────────────────────────────────────────────
  // Boards often give only a city. The common hubs, so "London" is the
  // United Kingdom without a city database in the background worker.
  const CITY = {
    GB: ['london', 'manchester', 'edinburgh', 'glasgow', 'birmingham', 'bristol', 'leeds', 'cambridge', 'oxford', 'belfast', 'cardiff', 'reading', 'newcastle', 'liverpool', 'sheffield', 'nottingham', 'brighton'],
    IE: ['dublin', 'cork', 'galway', 'limerick', 'waterford', 'athlone', 'sligo', 'kilkenny', 'dundalk', 'shannon'],
    DE: ['berlin', 'munich', 'münchen', 'hamburg', 'frankfurt', 'cologne', 'köln', 'stuttgart', 'düsseldorf', 'dusseldorf', 'leipzig', 'dresden', 'nuremberg', 'hannover', 'karlsruhe'],
    FR: ['paris', 'lyon', 'marseille', 'toulouse', 'bordeaux', 'lille', 'nantes', 'nice'],
    NL: ['amsterdam', 'rotterdam', 'utrecht', 'the hague', 'eindhoven', 'den haag'],
    ES: ['madrid', 'barcelona', 'valencia', 'seville', 'sevilla', 'malaga', 'málaga', 'bilbao'],
    PT: ['lisbon', 'lisboa', 'porto', 'braga'],
    IT: ['milan', 'milano', 'rome', 'roma', 'turin', 'torino', 'bologna'],
    BE: ['brussels', 'antwerp', 'ghent'], AT: ['vienna', 'wien', 'graz'], CH: ['zurich', 'zürich', 'geneva', 'basel', 'lausanne', 'bern'],
    SE: ['stockholm', 'gothenburg', 'malmö', 'malmo'], DK: ['copenhagen'], NO: ['oslo'], FI: ['helsinki'],
    PL: ['warsaw', 'krakow', 'kraków', 'wroclaw', 'wrocław', 'gdansk', 'poznan'], CZ: ['prague', 'brno'], HU: ['budapest'],
    RO: ['bucharest', 'cluj'], GR: ['athens'], EE: ['tallinn'], LT: ['vilnius'], LV: ['riga'], LU: ['luxembourg'],
    US: ['new york', 'nyc', 'san francisco', 'seattle', 'austin', 'boston', 'chicago', 'los angeles', 'denver', 'atlanta', 'miami', 'washington dc', 'san jose', 'palo alto', 'mountain view', 'menlo park', 'sunnyvale', 'portland', 'philadelphia', 'dallas', 'houston', 'pittsburgh', 'san diego'],
    CA: ['toronto', 'vancouver', 'montreal', 'montréal', 'ottawa', 'calgary', 'waterloo'],
    AU: ['sydney', 'melbourne', 'brisbane', 'perth', 'canberra'], NZ: ['auckland', 'wellington'],
    SG: ['singapore'], IN: ['bangalore', 'bengaluru', 'hyderabad', 'pune', 'mumbai', 'chennai', 'gurgaon', 'gurugram', 'noida'],
    AE: ['dubai', 'abu dhabi'], IL: ['tel aviv'], JP: ['tokyo'],
  };
  const CITY_RE = Object.keys(CITY).map((iso) => [new RegExp('(?:^|[^a-zà-ÿ])(?:' + CITY[iso].join('|') + ')(?![a-zà-ÿ])', 'i'), iso]);

  /** The countries a location (or a list of them) names, as ISO codes. */
  function countriesOf(where) {
    const out = new Set();
    for (const part of [].concat(where || []).map(String)) {
      for (const piece of part.split(/[;|/]| or /i)) {
        if (!piece.trim() || /^\s*(?:remote|anywhere|worldwide|global)\s*$/i.test(piece)) continue;
        const C = core();
        let iso = C && C.countryInQuestion ? C.countryInQuestion(piece) : '';
        if (!iso) for (const [re, c] of CITY_RE) if (re.test(piece)) { iso = c; break; }
        if (iso) out.add(iso === 'UK' ? 'GB' : iso);
      }
    }
    return Array.from(out);
  }

  // ── WHO MAY APPLY ─────────────────────────────────────────────────
  const NATION = {
    american: 'US', 'u.s.': 'US', us: 'US', usa: 'US', 'united states': 'US', british: 'GB', uk: 'GB', 'united kingdom': 'GB',
    irish: 'IE', ireland: 'IE', canadian: 'CA', canada: 'CA', australian: 'AU', australia: 'AU', german: 'DE', germany: 'DE',
    french: 'FR', france: 'FR', dutch: 'NL', swiss: 'CH', switzerland: 'CH', israeli: 'IL', singaporean: 'SG', singapore: 'SG',
    indian: 'IN', 'new zealand': 'NZ', eu: 'EU', 'european union': 'EU', eea: 'EU', european: 'EU',
  };
  const NATION_RE = new RegExp('(?:^|[^a-z.])(' + Object.keys(NATION).sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.]/g, '\\.')).join('|') + ')(?![a-z])', 'i');

  // A statement about not discriminating, or a welcome, is not a requirement.
  const NOT_A_RULE = /\b(?:regardless of|without regard to|discriminat\w*|on the basis of|basis of|protected (?:characteristic|status|class)|equal (?:employment )?opportunit\w*|all nationalities|any nationality|corporate citizenship|global citizen|citizen (?:developer|science|data)|good citizen|digital citizen|we (?:can |will |do |are able to |are happy to )?(?:offer |provide )?(?:visa )?sponsor(?:ship)?\b(?! is not| not)|sponsorship (?:is |may be |can be )?(?:available|offered|provided|possible)|visa support|relocation (?:and|&) visa|happy to sponsor)\b/i;
  const NOT_REQUIRED = /\b(?:a plus|an advantage|advantageous|nice to have|desirable|preferred|bonus|beneficial|ideally|would be great|helpful|optional|not required|not essential|not necessary|(?:does|do|will) not (?:require|need)|no (?:citizenship|nationality|clearance) (?:requirements?|needed|required))\b/i;
  // A basic employment check anyone can pass is not a security clearance.
  const BASIC_CHECK = /\b(?:bpss|baseline personnel security|dbs|garda vett\w*|background (?:check|screening)|credit check|criminal record check|right to work check)\b/i;
  const REAL_CLEARANCE = /\b(?:sc|dv|developed vetting|ctc|ts\/sci|top secret|secret|nv1|nv2|public trust|security clearance|active clearance|current clearance)\b/i;
  // The posting offers sponsorship somewhere: no right-to-work rule is final.
  const SPONSORS = /\b(?:we (?:can |will |do |are able to |are happy to |also )?(?:offer |provide |support )?(?:visa )?sponsor(?:ship| visas?| work permits?)?\b(?! is not| not)|(?:visa )?sponsorship (?:is |may be |can be |will be )?(?:available|offered|provided|possible|considered)|happy to sponsor|international applicants (?:are )?welcome|visa holders (?:are )?considered|relocation (?:and|&) visa support|visa support)\b/i;

  const CITIZEN = /\b(?:citizens?(?:hip)?|nationals?(?:ity)?|permanent residen(?:t|ts|cy|ce)|green card(?: holders?)?|u\.?s\.? persons?|itar)\b/i;
  const MUST = /\b(?:must|required|requires?|requirement|mandatory|only|need(?:ed|s)? to|have to|restricted to|limited to|eligib\w*|open to)\b/i;
  const CLEARANCE = /\b(?:security clearance|(?:sc|dv|nv1|nv2|ctc|baseline|secret|top secret|ts\/sci|ts|public trust) (?:level )?clear(?:ance|ed)|developed vetting|clearance (?:is |will be )?required|active clearance|current clearance|cleared to (?:sc|dv)|ts\/sci|sc cleared|dv cleared)\b/i;
  const NO_SPONSOR = /\b(?:(?:unable|not able|cannot|can ?not|do(?:es)? not|will not|won't|are not in a position) to (?:offer|provide|support|sponsor)\b[^.]{0,50}?\b(?:sponsor\w*|visas?|work permits?)|no (?:visa |work permit |immigration )?sponsorship|sponsorship[\s:-]+(?:is )?(?:not|un)available|not (?:offer|provide|support)(?:ing)? (?:visa |work permit |immigration )?sponsorship|without (?:the need for |requiring |needing )?(?:(?:current or future|now or in the future|any|visa|work permit|immigration) )*sponsorship|(?:does|do|will|cannot|can ?not) not sponsor|(?:does|do|will) not sponsor|not (?:eligible|able) (?:for|to receive) (?:visa |immigration )?sponsorship)\b/i;
  const RIGHT_TO_WORK = /\b(?:must|need to|needs to|required to|should|will need to|you(?:'ll| will)? (?:need to )?)(?: already)? (?:have|hold|possess|be|already have)\b[^.]{0,30}?\b(?:right to work|work(?:ing)? (?:authori[sz]ation|permit|rights|visa)|eligib(?:le|ility) to work|legal(?:ly)? (?:right|authori[sz]ed|entitled|eligible) to work|authori[sz]ed to work|entitled to work|permitted to work)\b/i;

  // "U.S. persons" and "e.g. Python" do not end a sentence.
  function sentences(text) {
    return String(text || '').replace(/\s+/g, ' ').split(/(?<!\b[A-Za-z]\.)(?<=[.!?;])\s+|\s*[•·▪●]\s*/).map((s) => s.trim()).filter(Boolean);
  }
  const quote = (s) => { const t = String(s).trim(); return t.length > 180 ? t.slice(0, 177).replace(/\s+\S*$/, '') + '...' : t; };

  function nationIn(s) {
    const m = String(s).toLowerCase().match(NATION_RE);
    if (m) return NATION[m[1].toLowerCase()];
    const C = core();
    return C && C.countryInQuestion ? (C.countryInQuestion(s) || '').replace(/^UK$/, 'GB') : '';
  }

  function profileFacts(profile) {
    const C = core();
    const P = profile || {};
    const auth = C && C.authorisedCountries ? C.authorisedCountries(P).map((x) => (x === 'UK' ? 'GB' : x)) : [];
    const cit = C && C._citizenshipCodes ? C._citizenshipCodes(P).map((x) => (x === 'UK' ? 'GB' : x)) : [];
    return { auth: new Set(auth), cit: new Set(cit), known: auth.length > 0 || cit.length > 0 };
  }
  const EEA_ANY = (set) => ['IE', 'DE', 'FR', 'NL', 'ES', 'IT', 'PT', 'BE', 'AT', 'SE', 'DK', 'FI', 'PL'].some((c) => set.has(c));
  const NAMES = { US: 'the US', GB: 'the UK', IE: 'Ireland', AU: 'Australia', CA: 'Canada', DE: 'Germany', FR: 'France', NL: 'the Netherlands',
    CH: 'Switzerland', IL: 'Israel', SG: 'Singapore', IN: 'India', NZ: 'New Zealand', EU: 'the EU' };
  const place = (iso) => NAMES[iso] || iso;
  const places = (list) => list.map(place).join(' or ');
  const holds = (set, iso) => (iso === 'EU' ? EEA_ANY(set) : set.has(iso));

  /**
   * Whether the posting lets you apply. { ok, why, said } where ok is
   * false only for a requirement the posting states outright that your
   * profile does not meet.
   */
  function eligibility(text, profile, jobCountries) {
    const me = profileFacts(profile);
    if (!me.known) return { ok: true };
    const where = (jobCountries || []).filter(Boolean);
    // A job offered in several countries is open to you if one of them is.
    const anyWhere = (set) => where.length > 0 && where.some((c) => set.has(c));
    const sponsors = SPONSORS.test(String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+/).filter((x) => !NO_SPONSOR.test(x)).join(' '));
    for (const s of sentences(text)) {
      if (s.length > 600 || NOT_A_RULE.test(s)) continue;
      if (CLEARANCE.test(s) && !(BASIC_CHECK.test(s) && !REAL_CLEARANCE.test(s.replace(/\bsecurity clearance\b/gi, ' '))) && !NOT_REQUIRED.test(s) && /\b(?:must|required|requires?|need|hold|holding|obtain|eligible|ability to|able to|active|current|cleared)\b/i.test(s)) {
        const iso = nationIn(s.replace(CLEARANCE, ' ')) || (/\b(?:sc|dv|developed vetting|ctc|bpss)\b/i.test(s) ? 'GB' : /\b(?:ts\/sci|top secret|public trust)\b/i.test(s) ? 'US' : /\bnv[12]\b|\bbaseline\b/i.test(s) ? 'AU' : '');
        const countries = iso ? [iso] : where;
        if (countries.length && !countries.some((c) => holds(me.cit, c))) {
          return { ok: false, why: 'needs a security clearance, which is given to citizens' + (countries.length ? ' of ' + places(countries) : ''), said: quote(s) };
        }
        continue;
      }
      if (CITIZEN.test(s) && MUST.test(s) && !NOT_REQUIRED.test(s)) {
        const iso = nationIn(s) || (/\bu\.?s\.? persons?|itar\b/i.test(s) ? 'US' : '');
        const pr = /\bpermanent residen|green card/i.test(s);
        const countries = iso ? [iso] : where;
        if (!countries.length) continue;
        // "Citizen or permanent resident" accepts a right to live and work
        // there; "citizen" alone needs the citizenship.
        const ok = countries.some((c) => holds(me.cit, c) || (pr && holds(me.auth, c)));
        if (!ok) return { ok: false, why: 'is only open to ' + (pr ? 'citizens or permanent residents' : 'citizens') + ' of ' + places(countries), said: quote(s) };
        continue;
      }
      const noSponsor = NO_SPONSOR.test(s);
      if (sponsors) continue;
      if (noSponsor || (RIGHT_TO_WORK.test(s) && !NOT_REQUIRED.test(s))) {
        const iso = nationIn(s);
        const countries = iso && iso !== 'EU' ? [iso] : where;
        if (!countries.length) continue;
        if (iso === 'EU' ? !EEA_ANY(me.auth) : !(iso ? me.auth.has(iso) : anyWhere(me.auth))) {
          return { ok: false, why: noSponsor ? 'offers no visa sponsorship, and you have no right to work in ' + places(countries) : 'needs the right to work in ' + places(countries), said: quote(s) };
        }
      }
    }
    return { ok: true };
  }

  // ── LANGUAGES ─────────────────────────────────────────────────────
  const LANGS = ['english', 'irish', 'spanish', 'german', 'french', 'italian', 'portuguese', 'dutch', 'flemish', 'polish', 'czech',
    'slovak', 'swedish', 'danish', 'norwegian', 'finnish', 'greek', 'turkish', 'arabic', 'hebrew', 'russian', 'ukrainian',
    'romanian', 'hungarian', 'bulgarian', 'croatian', 'serbian', 'lithuanian', 'latvian', 'estonian', 'mandarin', 'cantonese',
    'chinese', 'japanese', 'korean', 'hindi', 'urdu', 'bengali', 'punjabi', 'tamil', 'telugu', 'malay', 'indonesian',
    'vietnamese', 'thai', 'tagalog', 'filipino', 'swahili', 'persian', 'farsi', 'afrikaans', 'icelandic', 'slovenian'];
  const LANG_KEY = { mandarin: 'chinese', filipino: 'tagalog', farsi: 'persian', flemish: 'dutch' };
  const keyOfLang = (n) => LANG_KEY[n] || n;
  const LANG_RE = new RegExp('\\b(' + LANGS.join('|') + ')\\b', 'gi');

  // How high a bar each word sets, low to high.
  const LEVEL = [
    [5, /\b(?:native|mother[- ]tongue|first language|c2|bilingual)\b/i],
    [4, /\b(?:fluen\w*|c1|full professional|excellent|advanced|perfect|impeccable)\b/i],
    [3, /\b(?:business(?:[- ]level| fluent| proficiency)?|professional(?: working)?(?: proficiency| level)?|proficien\w*|b2|strong|very good|upper[- ]intermediate)\b/i],
    [2, /\b(?:good|conversational|working knowledge|b1|intermediate|solid)\b/i],
    [1, /\b(?:basic|a1|a2|elementary|beginner)\b/i],
  ];
  const levelOf = (s) => { for (const [n, re] of LEVEL) if (re.test(s)) return n; return 0; };
  const LEVEL_WORD = { 5: 'native', 4: 'fluent', 3: 'professional', 2: 'conversational', 1: 'basic' };

  const ASKS = /\b(?:fluen\w*|native|mother[- ]tongue|proficien\w*|business[- ]level|professional (?:working )?proficiency|excellent|strong|very good|advanced|c1|c2|b2|b1|written and (?:verbal|spoken|oral)|spoken and written|verbal and written|oral and written|command of|speak(?:s|ing)?|communicat\w* in|working language)\b/i;
  const REQUIRED_AFTER = /^\W{0,3}(?:\([^)]*\)\s*)?(?:language\s*)?(?:skills\s*)?(?:is |are )?(?:a )?(?:required|essential|mandatory|a must|must|necessary|needed|compulsory)\b/i;
  const REQUIRED_BEFORE = /\b(?:required|essential|mandatory|must (?:have|be|speak)|must be able to speak|you (?:speak|are fluent)|requirements?:?)\b[^.]{0,40}$/i;

  function declaredLanguages(profile) {
    const P = profile || {};
    const raw = P.languages != null && P.languages !== '' ? P.languages : (P.spoken_languages || '');
    const items = Array.isArray(raw) ? raw : String(raw || '').split(/[,;\n]+/);
    const out = {};
    for (const it of items) {
      let name = '', level = '';
      if (it && typeof it === 'object') { name = it.language || it.name || it.lang || ''; level = it.proficiency || it.level || it.fluency || ''; }
      else { const m = String(it || '').trim().match(/^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]*?)\s*(?:[(:\-]\s*([^)]*)\)?)?$/); if (m) { name = m[1]; level = m[2] || ''; } }
      const n = keyOfLang(String(name).trim().toLowerCase());
      if (LANGS.indexOf(n) === -1 && !LANG_KEY[n]) continue;
      out[n] = Math.max(out[n] || 0, levelOf(String(level)));
    }
    // The CV and every form are in English: a list that leaves it out
    // (as too obvious to write) does not mean you cannot speak it.
    if (Object.keys(out).length && out.english == null) out.english = 0;
    return out;
  }

  /**
   * The languages the posting requires for the job. { ok, flags[], why, said }:
   * ok is false for a required language your profile does not list;
   * flags are listed languages asked for at a higher level than yours.
   */
  function language(text, profile) {
    const mine = declaredLanguages(profile);
    if (!Object.keys(mine).length) return { ok: true, flags: [] };
    const flags = [];
    const seen = new Set();
    for (const s of sentences(text)) {
      if (s.length > 500) continue;
      LANG_RE.lastIndex = 0;
      let m;
      while ((m = LANG_RE.exec(s))) {
        const lang = keyOfLang(m[1].toLowerCase());
        const before = s.slice(Math.max(0, m.index - 45), m.index);
        const after = s.slice(m.index + m[0].length, m.index + m[0].length + 45);
        // "German-speaking customers", "Irish market", "Dutch company": a
        // language named next to a requirement word is a requirement, not
        // one named anywhere.
        const asked = (ASKS.test(before) || ASKS.test(after.slice(0, 30)) || REQUIRED_AFTER.test(after) || REQUIRED_BEFORE.test(before));
        if (!asked) continue;
        if (/^\s*(?:-speaking|speaking|market|customers|company|office|team|clients?|citizens?|nationals?|law|government)\b/i.test(after) && !REQUIRED_AFTER.test(after)) continue;
        if (NOT_REQUIRED.test(after.slice(0, 40)) || /\b(?:ideally|bonus|plus|preferably|nice to have)\W*$/i.test(before)) continue;
        if (/\b(?:other|another|additional|second|further|any)\s+(?:european\s+)?languages?\b/i.test(before) && NOT_REQUIRED.test(s)) continue;
        if (seen.has(lang)) continue;
        seen.add(lang);
        if (mine[lang] == null) {
          return { ok: false, flags, why: 'asks for ' + m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ', which your profile does not list', said: quote(s) };
        }
        const need = levelOf(before.slice(-30) + ' ' + after.slice(0, 30));
        if (mine[lang] && need > mine[lang]) {
          flags.push({ language: lang, need: LEVEL_WORD[need], have: LEVEL_WORD[mine[lang]], said: quote(s) });
        }
      }
    }
    return { ok: true, flags };
  }

  // ── THE CLOSING DATE ──────────────────────────────────────────────
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
  const TRIGGER = /\b(?:closing date|(?:vacancy|position|role|job|advert|posting|applications?|competition|this (?:role|vacancy|position|job)) (?:will )?(?:close|closes|closing)(?: date)?(?: on| at)?|closes on|deadline(?: for applications)?|application deadline|apply (?:by|before|no later than)|applications? (?:must|should) be (?:received|submitted|in) (?:by|before|no later than)|last (?:date|day) (?:to apply|for applications|for applying)|accepting applications until|open until|submit (?:your application )?(?:by|before)|bewerbungsfrist|date limite)\b[^0-9a-z]{0,6}(?:(?:is|on|at|the|of|:)\s*){0,3}/gi;

  function dateAfter(s, usFirst, now) {
    let m, d, mo, y;
    const t = String(s).slice(0, 60).replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '');
    if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; }
    else if ((m = t.match(new RegExp('^(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + ',?(?:\\s+(\\d{4}))?', 'i')))) { d = +m[1]; mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); y = m[3] ? +m[3] : 0; }
    else if ((m = t.match(new RegExp('^' + MON + '\\s+(\\d{1,2})(?:st|nd|rd|th)?,?(?:\\s+(\\d{4}))?', 'i')))) { mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); d = +m[2]; y = m[3] ? +m[3] : 0; }
    else if ((m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/))) {
      let a = +m[1], b = +m[2];
      if (a > 12 || (!usFirst && b <= 12)) { d = a; mo = b - 1; } else { mo = a - 1; d = b; }
      y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    } else return null;
    if (mo < 0 || mo > 11 || !d || d > 31) return null;
    const ref = new Date(Number(now) || Date.now());
    if (!y) {
      // No year: this year, unless that was months ago.
      y = ref.getFullYear();
      if (new Date(y, mo, d, 23, 59, 59).getTime() < ref.getTime() - 120 * DAY) y += 1;
    }
    if (y < 2000 || y > 2100) return null;
    return { at: new Date(y, mo, d, 23, 59, 59).getTime(), len: m[0].length + (String(s).slice(0, 60).length - t.length) };
  }

  /** { at, passed, soon, said } for a closing date the posting states, else null. */
  function deadline(text, now, opts) {
    const t = Number(now) || Date.now();
    const usFirst = !!(opts && opts.usDates);
    const body = String(text || '').replace(/\s+/g, ' ');
    TRIGGER.lastIndex = 0;
    let m;
    while ((m = TRIGGER.exec(body))) {
      const found = dateAfter(body.slice(m.index + m[0].length), usFirst, t);
      if (found == null) continue;
      const at = found.at;
      const said = quote(body.slice(m.index, m.index + m[0].length + found.len).replace(/[\s,]+$/, ''));
      return { at, passed: at < t, soon: at >= t && at - t <= SOON_DAYS * DAY, said };
    }
    return null;
  }

  // ── ONE ROLE, MANY CITIES ─────────────────────────────────────────
  const PLACE_WORD = /^(?:remote|hybrid|on[- ]?site|onsite|in[- ]office|emea|europe|eu|uk|us|usa|apac|americas|anywhere|worldwide|global|home[- ]based|flexible)$/i;
  /**
   * A title with its place taken out: "Data Analyst - Berlin" and
   * "Data Analyst (London, Hybrid)" are the same role.
   */
  function roleKey(title) {
    let t = String(title || '').replace(/\((?:[^)]*)\)|\[(?:[^\]]*)\]/g, ' ').replace(/\b[mwfdx]\s*\/\s*[mwfdx](?:\s*\/\s*[mwfdx])?\b/gi, ' ');
    const parts = t.split(/\s+[-|@,]\s+|\s*,\s+|\s+[-|]\s*$/);
    const keep = [parts[0]];
    for (const p of parts.slice(1)) {
      const words = p.trim();
      if (!words) continue;
      const placey = words.split(/\s*[,/&]\s*|\s+or\s+|\s+and\s+/).every((w) => !w || PLACE_WORD.test(w.trim()) || countriesOf(w).length > 0);
      if (!placey) keep.push(words);
    }
    return keep.join(' ').toLowerCase().replace(/\b(?:remote|hybrid)\b/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').trim();
  }

  /**
   * Everything above for one posting. job: { text, title, location, locations }.
   * { skip, why, said, flags[], deadline }
   */
  function check(job, profile, now) {
    const j = job || {};
    const text = String(j.text || j.description || '');
    const where = countriesOf([].concat(j.locations || [], j.location || []));
    const out = { skip: false, why: '', said: '', flags: [], deadline: null };
    if (!text) return out;
    const el = eligibility(text, profile, where);
    if (!el.ok) return Object.assign(out, { skip: true, kind: 'eligibility', why: el.why, said: el.said });
    const la = language(text, profile);
    out.flags = la.flags || [];
    if (!la.ok) return Object.assign(out, { skip: true, kind: 'language', why: la.why, said: la.said });
    const dl = deadline(text, now, { usDates: where.length > 0 && where.every((c) => c === 'US') });
    out.deadline = dl;
    if (dl && dl.passed) return Object.assign(out, { skip: true, kind: 'deadline', why: 'closed on ' + new Date(dl.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), said: dl.said });
    return out;
  }

  const api = { check, eligibility, language, deadline, roleKey, countriesOf, declaredLanguages, SOON_DAYS };
  root.PostingGates = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
