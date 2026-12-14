/**
 * Job Genie - Who owns this job (Max, 14 Dec 2026)
 *
 * The follow-up for Elastic "Software Engineer II - Platform Observability
 * & Analytics" (Greenhouse 8477762) went to Alessandro Steidel, a Senior
 * Technical Recruiter at Elastic, who answered: "I'm actually not the
 * recruiter assigned to this role". The pick was a ranking of every
 * Elastic recruiter by desk and country: a guess, sent as if it were
 * the person who owns the job.
 *
 * This module asks the places that NAME the owner, before any ranking:
 *   1. the job site's own data: a Greenhouse custom field called
 *      "Recruiter" / "Hiring Manager" / "Talent Partner", the
 *      SmartRecruiters posting's creator;
 *   2. LinkedIn's public job page for the same job ("message the job
 *      poster"), read without signing in, so the account is never used.
 * It also returns the job's TEAM as the job site files it ("Platform -
 * SRE"), so the ranking prefers a recruiter who hires for that team.
 *
 * When nobody is named, { person: null }: the caller ranks, and the email
 * says it is a best match (see FollowupEmail routing_line).
 */
(function (global) {
  'use strict';

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norm = (s) => clean(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();

  // ---- a person's name, never a sentence, an address or a team ----------
  function personName(v) {
    if (!v) return '';
    if (Array.isArray(v)) { for (const x of v) { const n = personName(x); if (n) return n; } return ''; }
    if (typeof v === 'object') return personName(v.name || [v.first_name || v.firstName, v.last_name || v.lastName].filter(Boolean).join(' '));
    const t = clean(v);
    if (!t || t.length > 60 || /[@\d/\\:]|https?/i.test(t)) return '';
    if (/\b(?:team|talent|recruit\w*|hiring|people|hr|n\/a|none|tbd|tbc|other|confidential|department)\b/i.test(t)) return '';
    return /^[\p{Lu}][\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){1,3}$/u.test(t) ? t : '';
  }

  const OWNER_FIELD = /\b(?:recruit(?:er|ing (?:lead|partner|owner))|talent (?:acquisition|partner)|sourcer|ta (?:partner|lead|owner)|hiring (?:manager|lead))\b/i;
  const roleOfField = (label) => (/\bhiring (?:manager|lead)\b/i.test(label) ? 'hiring-manager' : 'recruiter');

  // Team names that say nothing about which desk hires: left out.
  const GENERIC_TEAM = /^(?:engineering|technology|tech|r ?& ?d|research and development|product|general|other|global|corporate|it|information technology|operations|business|all|default|n\/?a)$/i;
  function teamWords(list) {
    const out = [];
    for (const raw of list || []) {
      for (const part of clean(raw).split(/\s*(?:[-–|/>,]|\band\b|&)\s*/i)) {
        const p = clean(part);
        if (p.length < 2 || p.length > 40 || GENERIC_TEAM.test(p) || /\d{3,}/.test(p)) continue;
        if (!out.some((x) => x.toLowerCase() === p.toLowerCase())) out.push(p);
      }
    }
    return out.slice(0, 6);
  }

  // ---- 1. the job site's own data ----------------------------------------

  /** Greenhouse job JSON: { person, team }. */
  function fromGreenhouse(json) {
    const res = { person: null, team: [] };
    if (!json || typeof json !== 'object') return res;
    for (const m of Array.isArray(json.metadata) ? json.metadata : []) {
      const label = clean(m && m.name);
      if (!OWNER_FIELD.test(label)) continue;
      const name = personName(m.value);
      if (name) { res.person = { name, role: roleOfField(label), source: 'greenhouse', why: 'the job’s ' + label + ' on Greenhouse' }; break; }
    }
    res.team = teamWords((Array.isArray(json.departments) ? json.departments : []).map((d) => d && d.name));
    res.location = clean(json.location && json.location.name);
    return res;
  }

  /** SmartRecruiters posting JSON: { person, team }. */
  function fromSmartRecruiters(json) {
    const res = { person: null, team: [] };
    if (!json || typeof json !== 'object') return res;
    const creator = personName(json.creator && json.creator.name);
    if (creator) res.person = { name: creator, role: 'recruiter', source: 'smartrecruiters', why: 'posted this job on SmartRecruiters' };
    const teams = [json.department && json.department.label];
    for (const f of Array.isArray(json.customField) ? json.customField : []) {
      if (/\b(?:function|department|team|division)\b/i.test(clean(f && f.fieldLabel))) teams.push(f.valueLabel);
    }
    res.team = teamWords(teams);
    const l = json.location || {};
    res.location = clean(l.fullLocation || [l.city, l.region].filter(Boolean).join(', '));
    return res;
  }

  /** Lever posting JSON: { person: null, team }. Lever publishes no owner. */
  function fromLever(json) {
    const c = (json && json.categories) || {};
    return { person: null, team: teamWords([c.team, c.department]), location: clean(c.location) };
  }

  const slug = (s) => norm(s).replace(/\b(?:inc|ltd|limited|llc|gmbh|plc|corp|corporation|co)\b/g, '').replace(/[^a-z0-9]+/g, '');

  /** The job site feeds to ask for this job, best first. */
  function atsRequests(job) {
    const out = [];
    let u;
    try { u = new URL(String((job && (job.url || job.jobUrl)) || '')); } catch (e) { return out; }
    const host = u.hostname.toLowerCase();
    let m;
    // Greenhouse: the board's own page, the embedded form, or a careers
    // site with ?gh_jid= (Elastic). The board token is guessed from the
    // company only for the last, and the answer must carry the same id.
    let board = '', id = '';
    if (/(^|\.)greenhouse\.io$/.test(host)) {
      if ((m = u.pathname.match(/^\/([^/]+)\/jobs\/(\d{4,})/)) && m[1] !== 'embed') { board = m[1]; id = m[2]; }
      else if (/^\/embed\/job_app\/?$/.test(u.pathname)) { board = u.searchParams.get('for') || ''; id = u.searchParams.get('token') || u.searchParams.get('gh_jid') || ''; }
    }
    if (!id && u.searchParams.get('gh_jid')) id = u.searchParams.get('gh_jid');
    if (/^\d{4,}$/.test(id)) {
      const boards = [board].concat(board ? [] : [slug(job.company), (host.replace(/^www\.|^jobs\.|^careers\./, '').split('.')[0])]).filter((b, i, a) => b && /^[A-Za-z0-9_-]+$/.test(b) && a.indexOf(b) === i);
      for (const b of boards) out.push({ kind: 'greenhouse', id, url: 'https://boards-api.greenhouse.io/v1/boards/' + b + '/jobs/' + id });
    }
    if (/(^|\.)smartrecruiters\.com$/.test(host)) {
      const oc = u.pathname.match(/^\/oneclick-ui\/company\/([^/]+)\/publication\/([0-9a-f-]{36})/i);
      const ad = u.pathname.match(/^\/([^/]+)\/(\d{6,})(?:-[^/]*)?(?:\/|$)/);
      const co = oc ? oc[1] : ad && !/^oneclick-ui$/i.test(ad[1]) ? ad[1] : '';
      const pid = oc ? oc[2] : ad ? ad[2] : '';
      if (co && pid) out.push({ kind: 'smartrecruiters', url: 'https://api.smartrecruiters.com/v1/companies/' + encodeURIComponent(co) + '/postings/' + pid });
    }
    if (/^jobs\.(?:eu\.)?lever\.co$/.test(host) && (m = u.pathname.match(/^\/([^/]+)\/([0-9a-f-]{36})/i))) {
      out.push({ kind: 'lever', url: 'https://api.' + (host.includes('.eu.') ? 'eu.' : '') + 'lever.co/v0/postings/' + m[1] + '/' + m[2] });
    }
    return out;
  }

  async function fromAts(job, fetchImpl) {
    const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!f) return { person: null, team: [] };
    for (const req of atsRequests(job)) {
      try {
        const r = await f(req.url, { headers: { Accept: 'application/json' }, credentials: 'omit' });
        if (!r || !r.ok) continue;
        const json = await r.json();
        if (req.kind === 'greenhouse') {
          if (String(json && json.id) !== String(req.id)) continue;   // a guessed board that is not this job's
          return fromGreenhouse(json);
        }
        if (req.kind === 'smartrecruiters') return fromSmartRecruiters(json);
        if (req.kind === 'lever') return fromLever(json);
      } catch (e) { /* the next feed */ }
    }
    return { person: null, team: [] };
  }

  // ---- 2. LinkedIn's public page for the same job ------------------------

  const decode = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const words = (s) => norm(s).split(' ').filter((w) => w.length > 1 && !/^(?:the|and|of|for|in|at|to|a|an|ii|iii|iv|remote|hybrid)$/.test(w));
  function titleMatch(a, b) {
    const A = new Set(words(a)), B = new Set(words(b));
    if (!A.size || !B.size) return 0;
    let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
    return n / Math.max(A.size, B.size);
  }
  function sameCompany(a, b) {
    const x = slug(a), y = slug(b);
    return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x))));
  }

  /** The job cards of a LinkedIn guest search page: [{ id, title, company }]. */
  function parseSearchCards(html) {
    const out = [];
    const parts = String(html || '').split(/<li[\s>]/i).slice(1);
    for (const p of parts) {
      const id = (/urn:li:jobPosting:(\d{6,})/.exec(p) || /\/jobs\/view\/[^"?]*?-(\d{6,})(?:[?"])/.exec(p) || [])[1];
      const title = decode((/class="[^"]*base-search-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i.exec(p) || [])[1]);
      const company = decode((/class="[^"]*base-search-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i.exec(p) || [])[1]);
      if (id && title) out.push({ id, title, company });
    }
    return out;
  }

  /** The poster on a LinkedIn guest job page, or null. */
  function parsePoster(html) {
    const h = String(html || '');
    const at = h.search(/class="[^"]*message-the-recruiter[^"]*"/i);
    if (at < 0) return null;
    const block = h.slice(at, at + 6000);
    // Display names carry emoji and badges ("Emily Audsley \u2728", live 14 Dec).
    const shown = decode((/class="[^"]*base-main-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i.exec(block) || [])[1])
      .replace(/[^\p{L}\p{M}\s'\u2019.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    const name = personName(shown);
    if (!name) return null;
    // "Direct message the job poster from Randstad Digital": whose staff they are.
    const from = decode((/job poster from\s+([\s\S]*?)<\/p>/i.exec(block) || [])[1]);
    const title = decode((/class="[^"]*base-main-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i.exec(block) || [])[1]).slice(0, 120);
    const href = (/href="([^"]*linkedin\.com\/in\/[^"]+)"/i.exec(block) || [])[1] || '';
    const handle = decodeURIComponent((/\/in\/([^/?#"]+)/.exec(href) || [])[1] || '');
    return { name, title, company: from, linkedin_url: handle ? 'https://www.linkedin.com/in/' + encodeURIComponent(handle) : '', public_identifier: handle };
  }

  // Small on purpose: two public requests per job, none once LinkedIn says
  // slow down (429/999), none at all after 20 in a session.
  const LI = { used: 0, max: 20, blocked: false };

  /** Places to search LinkedIn in, best first: the job's own, then Worldwide. */
  function searchPlaces(location) {
    const loc = clean(location)
      .replace(/\b(?:remote|hybrid|on-?site|in-?office|anywhere|multiple locations|various locations|worldwide|global)\b/ig, ' ')
      .replace(/[()|/;]+/g, ' ').replace(/\s*,\s*(?=,|$)/g, '').replace(/^[\s,–-]+|[\s,–-]+$/g, '').replace(/\s+/g, ' ').trim();
    return (/[a-z]{2}/i.test(loc) ? [loc] : []).concat('Worldwide');
  }
  const liCache = new Map();

  async function fromLinkedIn(job, fetchImpl) {
    const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    const title = clean(job && job.title), company = clean(job && job.company);
    if (!f || !title || !company || LI.blocked) return null;
    const key = norm(company) + '|' + norm(title) + '|' + norm(job.location);
    if (liCache.has(key)) return liCache.get(key);
    const get = async (url) => {
      if (LI.used >= LI.max) { LI.blocked = true; return ''; }
      LI.used++;
      const r = await f(url, { credentials: 'omit', headers: { Accept: 'text/html' } });
      if (!r) return '';
      if (r.status === 429 || r.status === 999) { LI.blocked = true; return ''; }
      return r.ok ? r.text() : '';
    };
    let out = null;
    try {
      // With no place LinkedIn guesses one from the server (US results, live
      // 14 Dec) and misses the job; "Worldwide" finds it. So: the job's own
      // place first, then Worldwide when that place found nothing.
      const places = searchPlaces(job.location);
      let cards = [];
      for (const place of places) {
        if (LI.blocked) break;
        const q = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=' + encodeURIComponent(title + ' ' + company)
          + '&location=' + encodeURIComponent(place) + '&start=0';
        cards = parseSearchCards(await get(q))
          .filter((c) => sameCompany(c.company, company))
          .map((c) => Object.assign(c, { fit: titleMatch(c.title, title) }))
          .filter((c) => c.fit >= 0.75)
          .sort((a, b) => b.fit - a.fit);
        if (cards.length) break;
      }
      if (cards.length) {
        let p = parsePoster(await get('https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/' + cards[0].id));
        // A poster from another firm (an agency) does not own the employer's job.
        if (p && p.company && !sameCompany(p.company, company)) p = null;
        if (p) out = Object.assign(p, { role: /recruit|talent|sourc|people/i.test(p.title) || !p.title ? 'recruiter' : 'hiring-manager',
          source: 'linkedin-poster', why: 'posted this job on LinkedIn', linkedinJobId: cards[0].id });
      }
    } catch (e) { out = null; }
    liCache.set(key, out);
    return out;
  }

  /**
   * Who owns this job, from the sources that name them.
   * { person: { name, role, source, why, linkedin_url? } | null, team: [] }
   */
  const findCache = new Map();
  async function find(job, opts = {}) {
    const key = [norm(job && job.company), norm(job && job.title), clean(job && job.url).split('#')[0]].join('|');
    if (!opts.fetchImpl && findCache.has(key)) return findCache.get(key);
    const ats = await fromAts(job, opts.fetchImpl).catch(() => ({ person: null, team: [] }));
    let person = ats.person;
    // A colleague's reply that named the owner ("please reach out to Sarah").
    if (!person) person = await hintFor(job).catch(() => null);
    if (!person && opts.linkedin !== false) {
      const place = clean(job && job.location) || ats.location || '';
      person = await fromLinkedIn(Object.assign({}, job, { location: place }), opts.fetchImpl).catch(() => null);
    }
    const out = { person: person || null, team: ats.team || [], location: ats.location || '' };
    if (!opts.fetchImpl) findCache.set(key, out);
    return out;
  }

  // ---- owners named in replies, kept per company + job title -------------
  const HINTS = 'jg_owner_hints';
  const hintKey = (job) => norm(job && job.company) + '|' + norm(job && job.title);
  const store = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  async function saveHint(job, name, from) {
    const st = store(); const n = personName(name) || (/^[A-Z][a-z]{2,}$/.test(clean(name)) ? clean(name) : '');
    if (!st || !n || !norm(job && job.company)) return false;
    const all = (await st.get(HINTS))[HINTS] || {};
    all[hintKey(job)] = { name: n, from: clean(from).toLowerCase(), at: Date.now() };
    await st.set({ [HINTS]: all });
    return true;
  }
  async function hintFor(job) {
    const st = store(); if (!st) return null;
    const all = (await st.get(HINTS))[HINTS] || {};
    const h = all[hintKey(job)];
    if (!h || !h.name) return null;
    return { name: h.name, role: 'recruiter', source: 'reply', why: 'named as the owner by ' + (h.from || 'a colleague') + ' in a reply' };
  }

  /** Is this the same person? Full names match, or first + last name do. */
  function samePerson(a, b) {
    const x = norm(a).split(' ').filter(Boolean), y = norm(b).split(' ').filter(Boolean);
    if (!x.length || !y.length) return false;
    if (x.join(' ') === y.join(' ')) return true;
    if (x.length < 2 || y.length < 2) return x[0] === y[0] && (x.length === 1 || y.length === 1);
    return x[0] === y[0] && x[x.length - 1] === y[y.length - 1];
  }

  /** How a found contact relates to the job's named owner. */
  function label(contactName, owner) {
    const o = owner && owner.name ? owner.name : '';
    if (o && samePerson(contactName, o)) return { confirmed: true, ownerName: '' };
    return { confirmed: false, ownerName: o };
  }

  // ---- 3. a reply that says "not me" -------------------------------------

  /**
   * "I'm actually not the recruiter assigned to this role" and the like.
   * { notOwner, redirect } where redirect is a name they point to, or ''.
   */
  function ownerReply(text) {
    const t = clean(text).replace(/[’]/g, "'");
    const notOwner = /\b(?:i'?m|i am)\s+(?:actually\s+)?not\s+(?:the\s+)?(?:right\s+person|recruiter|person|one)\b[^.]{0,60}\b(?:role|position|job|req\w*|this)\b/i.test(t)
      || /\bnot\s+(?:the\s+)?recruiter\s+(?:assigned|responsible|for|on)\b/i.test(t)
      || /\b(?:i\s+)?(?:don'?t|do not)\s+(?:handle|cover|look after|recruit for|manage|own)\s+(?:this|that|the)\s+(?:role|position|job|req\w*)\b/i.test(t)
      || /\b(?:this|that|the)\s+(?:role|position|job)\s+is\s+(?:handled|managed|owned|covered)\s+by\b/i.test(t);
    let redirect = '';
    const m = /\b(?:reach out to|contact|speak (?:to|with)|forwarded (?:it|this|your \w+) to|handled by|managed by|owned by|covered by|my colleague|cc'?(?:ing|ed)?)\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+){0,2})/u.exec(clean(text));
    if (m) redirect = personName(m[1]) || (m[1].split(' ').length === 1 && /^[A-Z][a-z]{2,}$/.test(m[1]) ? m[1] : '');
    return { notOwner, redirect };
  }

  global.RecruiterOwner = {
    find, fromAts, fromLinkedIn, searchPlaces, ownerReply, saveHint, hintFor, samePerson, label,
    _internal: { findCache, personName, teamWords, fromGreenhouse, fromSmartRecruiters, fromLever, atsRequests, parseSearchCards, parsePoster, titleMatch, sameCompany, LI, liCache },
  };
})(typeof window !== 'undefined' ? window : globalThis);
