// leadocean.js: THE RIGHT PERSON AT THE EMPLOYER, AND THEIR WORK EMAIL, THROUGH YOUR LEADOCEAN ACCOUNT.
//
// LeadOcean (leadocean.io) is a people and company database with an API.
// For each application it:
//   1. finds the person to write to at that employer: whoever the posting
//      names when there is one, otherwise the recruiter whose title, desk
//      and country fit the job best, otherwise the lead of the job's area;
//   2. asks for that person's current work email. Only an address LeadOcean
//      checked itself ("verified"), or confirmed on a catch-all domain, goes
//      out unseen; a plain catch-all opens in Gmail for you to check;
//   3. remembers who it was, so the LinkedIn note Flow sends after the
//      application goes to the SAME person the email went to.
// LeadOcean does not send anything. The email goes from your own Gmail and
// the LinkedIn note from your own account through Flow, as before.
//
// Off until a LeadOcean API key is saved in Settings. The key stays on this
// device. A usual job spends ten to twenty-five search records and one
// email record of your LeadOcean allowance.
(function (global) {
  'use strict';

  const API = 'https://api.leadocean.io';
  const KEY = 'leadocean';              // { apiKey, enabled }
  const FOUND = 'leadocean_found';      // { [jobKey]: person }
  const KEEP = 200;
  const ACTIVITY = 'leadocean_activity'; // the last 30 things it did, newest first

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const Flow = () => global.FlowLinkedIn || null;

  // LeadOcean takes a country as two letters.
  const ISO = { ireland: 'IE', 'united kingdom': 'GB', uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB',
    'united states': 'US', usa: 'US', us: 'US', canada: 'CA', germany: 'DE', deutschland: 'DE', france: 'FR', spain: 'ES', portugal: 'PT',
    italy: 'IT', netherlands: 'NL', belgium: 'BE', luxembourg: 'LU', switzerland: 'CH', austria: 'AT', sweden: 'SE', norway: 'NO',
    denmark: 'DK', finland: 'FI', poland: 'PL', 'czech republic': 'CZ', czechia: 'CZ', romania: 'RO', hungary: 'HU', greece: 'GR',
    bulgaria: 'BG', croatia: 'HR', estonia: 'EE', latvia: 'LV', lithuania: 'LT', ukraine: 'UA', turkey: 'TR', israel: 'IL',
    'united arab emirates': 'AE', uae: 'AE', 'saudi arabia': 'SA', india: 'IN', singapore: 'SG', japan: 'JP', 'south korea': 'KR',
    china: 'CN', 'hong kong': 'HK', australia: 'AU', 'new zealand': 'NZ', 'south africa': 'ZA', nigeria: 'NG', kenya: 'KE', egypt: 'EG',
    brazil: 'BR', mexico: 'MX', argentina: 'AR', colombia: 'CO', chile: 'CL', philippines: 'PH', malaysia: 'MY', indonesia: 'ID',
    thailand: 'TH', vietnam: 'VN', pakistan: 'PK', cyprus: 'CY', malta: 'MT', serbia: 'RS', slovakia: 'SK', slovenia: 'SI' };
  const NAME_OF = {};
  for (const [name, code] of Object.entries(ISO)) if (!NAME_OF[code] || name.length > NAME_OF[code].length) NAME_OF[code] = name;
  Object.assign(NAME_OF, { GB: 'united kingdom', US: 'united states', AE: 'united arab emirates', CZ: 'czech republic', DE: 'germany' });
  const titleCase = (s) => String(s || '').replace(/\b[a-z]/g, (c) => c.toUpperCase());

  /** The job's country as LeadOcean wants it, or ''. */
  function countryCode(location) {
    const F = Flow();
    const where = F && F.placeOf ? F.placeOf(location) : { country: '' };
    const byName = ISO[clean(where.country).toLowerCase()];
    if (byName) return byName;
    // A bare code, as boards write it: "GB", "Paris, FR", "Remote - UK".
    const codes = clean(location).split(/[\s,|/()-]+/).filter((x) => /^[A-Z]{2}$/.test(x)).map((x) => (x === 'UK' ? 'GB' : x));
    const code = codes.reverse().find((x) => NAME_OF[x]);
    if (code) return code;
    const text = clean(location).toLowerCase();
    for (const name of Object.keys(ISO).sort((a, b) => b.length - a.length)) {
      if (name.length > 3 && new RegExp('(?:^|[^a-z])' + name + '(?![a-z])').test(text)) return ISO[name];
    }
    return '';
  }

  // What a recruiter is called, as a job title.
  const CAMPUS_TITLES = ['university', 'campus', 'early careers', 'early talent', 'graduate recruit', 'emerging talent'];
  const RECRUITER_TITLES = ['recruiter', 'talent acquisition', 'talent partner', 'sourcer', 'recruiting', 'recruitment', 'people partner'];
  const LEADER_TITLES = {
    product: ['head of product', 'vp product', 'director of product', 'chief product officer', 'cpo', 'head of growth', 'group product manager', 'co-founder', 'founder'],
    data: ['head of data', 'director of data', 'head of ai', 'head of machine learning', 'chief data officer', 'cto', 'co-founder'],
    security: ['ciso', 'head of security', 'director of security', 'security manager', 'cto'],
    tech: ['engineering manager', 'head of engineering', 'director of engineering', 'vp engineering', 'cto', 'head of data', 'head of it', 'technical director'],
    gtm: ['head of sales', 'sales director', 'head of marketing', 'vp sales', 'head of customer success'],
    finance: ['finance director', 'head of finance', 'financial controller', 'cfo'],
    people: ['head of people', 'hr director', 'hr manager', 'head of hr', 'chief people officer'],
    other: ['managing director', 'general manager', 'head of operations', 'director', 'founder', 'ceo'],
  };

  // ---- storage ------------------------------------------------------------

  const store = () => (global.chrome && global.chrome.storage && global.chrome.storage.local) || null;
  async function get(k) { const s = store(); if (!s) return undefined; try { return (await s.get([k]))[k]; } catch (e) { return undefined; } }
  async function set(k, v) { const s = store(); if (!s) return; try { await s.set({ [k]: v }); } catch (e) {} }
  const isKey = (k) => /^lo_(?:live|test)_[A-Za-z0-9]{16,}$/.test(clean(k));
  async function loadConfig() { return Object.assign({ apiKey: '', enabled: true }, (await get(KEY)) || {}); }
  async function saveConfig(patch) { const c = Object.assign(await loadConfig(), patch || {}); await set(KEY, c); return c; }
  async function clearKey() { const c = await loadConfig(); await set(KEY, { apiKey: '', enabled: c.enabled !== false }); }
  async function isOn() { const c = await loadConfig(); return isKey(c.apiKey) && c.enabled !== false; }

  const jobKey = (job) => {
    const F = Flow();
    if (F && F.jobKey) return F.jobKey(job);
    return (clean(job && job.company) + '|' + clean(job && job.title)).toLowerCase();
  };

  // ---- the API ------------------------------------------------------------

  function why(status, body) {
    const e = body && body.error;
    const m = clean((e && typeof e.message === 'string' && e.message) || (typeof e === 'string' && e) || '');
    const d = e && Array.isArray(e.details) && e.details[0] ? clean(e.details[0].path + ': ' + e.details[0].message) : '';
    if (status === 401) return 'LeadOcean did not accept the API key. Save a new one from your LeadOcean account.';
    if (status === 403) return 'LeadOcean refused: this key lacks the search or enrich permission.';
    if (status === 429) return 'LeadOcean asked to slow down, so nobody was looked up this time.';
    return 'LeadOcean answered ' + status + (m ? ': ' + m.replace(/\.$/, '') : '') + (d ? ' (' + d + ')' : '') + '.';
  }

  function client(apiKey, fetchImpl) {
    const f = fetchImpl || (typeof fetch === 'function' ? fetch.bind(global) : null);
    return async function call(path, params) {
      if (!f) throw new Error('No network in this context.');
      const q = [];
      for (const [k, v] of Object.entries(params || {})) {
        for (const one of [].concat(v)) if (one !== '' && one !== undefined && one !== null) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(one));
      }
      const res = await f(API + path + (q.length ? '?' + q.join('&') : ''), { method: 'GET', headers: { 'x-api-key': clean(apiKey), Accept: 'application/json' } });
      let json = null;
      try { json = await res.json(); } catch (e) {}
      if (!res.ok || (json && json.success === false)) { const err = new Error(why(res.status, json)); err.status = res.status; throw err; }
      return json || {};
    };
  }

  async function testKey(apiKey, fetchImpl) {
    const r = await client(apiKey, fetchImpl)('/v1/account');
    const d = (r && r.data) || {};
    const scopes = (d.key && d.key.scopes) || [];
    const warn = !scopes.includes('search') ? 'this key cannot search' : !scopes.includes('enrich') ? 'this key cannot look up emails' : (d.account && d.account.suspended) ? 'the account is suspended' : '';
    return { ok: true, who: clean((d.account && d.account.email) || ''), plan: clean((d.account && d.account.plan) || ''), warn };
  }

  // ---- who ----------------------------------------------------------------

  /** A LeadOcean record in the shape FlowLinkedIn ranks. */
  function toRow(rec) {
    const p = (rec && rec.profile_data) || {};
    const c = (rec && rec.contact_data) || {};
    const jobs = Array.isArray(c.contact_current_experiences) ? c.contact_current_experiences : [];
    const cur = jobs.find((j) => j && j.current !== false) || jobs[0] || {};
    const url = clean(p.profile_url).split('?')[0].replace(/\/+$/, '');
    const id = (/linkedin\.com\/in\/([^/?#]+)/i.exec(url) || [])[1] || '';
    const addr = p.profile_address || {};
    const country = titleCase(NAME_OF[clean(addr.country_code).toUpperCase()] || '');
    const title = clean(cur.job_title);
    const company = clean(cur.company_name);
    return {
      name: clean(p.profile_full_name || [p.profile_first_name, p.profile_last_name].filter(Boolean).join(' ')),
      // The job they hold, then their own headline: the title is what says
      // which desk they sit on.
      headline: [title && company ? title + ' at ' + company : title, clean(p.profile_headline)].filter(Boolean).join(' | '),
      title, company, domain: clean(cur.company_domain).toLowerCase(),
      location: [clean(addr.city), country].filter(Boolean).join(', '),
      linkedin_url: url, public_identifier: id ? decodeURIComponent(id) : '',
      person_id: clean(rec && rec.meta && rec.meta.source_ids && rec.meta.source_ids.person_id),
      has_email: c.has_email === true, email_status: clean(c.email_status), email_type: clean(c.email_type),
    };
  }

  // A person with an address worth asking for comes before one without.
  const emailable = (r) => r.has_email && r.email_type !== 'personal' && !/^(?:invalid|bounced|undeliverable|verified_previous_company|spam_trap|disposable|abuse)$/i.test(r.email_status);

  const found = new Map();

  // ---- the job, read for who should hear about it --------------------------

  // The areas a job sits in and a recruiter hires for. "tech" on a
  // recruiter covers the whole engineering family.
  const AREAS = [
    ['campus', /\b(?:campus|early careers?|graduates?|internships?|interns?|university)\b/i],
    ['exec', /\b(?:executive search|executive hiring|executive recruit\w*|leadership hiring)\b/i],
    ['gtm', /\b(?:gtm|go.to.market|business recruit\w*|non.?tech(?:nical)?|sales|commercial|revenue|account (?:executive|manager)|business development|bdr|sdr|marketing|customer success|partnerships?|solutions? (?:engineer|consultant|architect)|pre.?sales)\b/i],
    ['security', /\b(?:security|cyber\w*|appsec|infosec)\b/i],
    ['data', /\b(?:data|analytics?|analyst|machine learning|ml|ai|scientists?|research(?:er)?)\b/i],
    ['product', /\b(?:product (?:manager|owner|lead|management|design\w*|ops)|head of product|product|designers?|design|ux|ui)\b/i],
    ['engineering', /\b(?:engineer\w*|developers?|software|platform|infrastructure|devops|sre|backend|back.end|frontend|front.end|full.?stack|mobile|ios|android|tech|technical|technology|r&d|qa)\b/i],
    ['finance', /\b(?:finance|financial|accounting|accountants?|controller|treasury|tax|audit\w*|fp&a|payroll)\b/i],
    ['legal', /\b(?:legal|counsel|paralegal|compliance|privacy)\b/i],
    ['ops', /\b(?:g&a|corporate functions?|business functions?|operations|ops|admin\w*|office|facilities|people|hr|human resources)\b/i],
  ];
  const TECH = new Set(['engineering', 'data', 'security', 'product']);
  // "Sales Engineering", "Solutions Engineers" and "Pre-sales" are GTM
  // desks: a recruiter for them never hires software engineers (Klaviyo,
  // 19 Dec).
  const GTM_ENG = /\b(?:sales|solutions?|pre.?sales|customer|support|field)\s+engineer\w*/gi;
  const areasIn = (s) => { const t = String(s || '').replace(GTM_ENG, ' sales '); return AREAS.filter(([, re]) => re.test(t)).map(([a]) => a); };

  /** The job's own area: the first one its title names. */
  function areaOfJob(title) {
    const t = clean(title);
    for (const [a, re] of AREAS) {
      if (a === 'campus' || a === 'exec') continue;   // a level, not an area: levelOfJob
      if (re.test(t)) return a;
    }
    return 'other';
  }

  function levelOfJob(title) {
    const t = clean(title);
    if (/\b(?:intern|internship|graduate|new grad|apprentice|trainee)\b/i.test(t)) return 'entry';
    if (/\b(?:chief|vp|vice president|svp|evp|head of|director|general manager)\b/i.test(t)) return 'leader';
    if (/\b(?:staff|principal|senior|sr\.?|lead|manager|architect)\b/i.test(t)) return 'senior';
    return 'mid';
  }

  /** Who the posting says the hire reports to ("reporting to the VP of Engineering"). */
  function reportsTo(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const out = [];
    const re = /\b[Rr]eport(?:s|ing)?\s+(?:directly\s+)?(?:in)?to\s+(?:the|our|a|an)?\s*([A-Z][A-Za-z&/,' -]{2,60}?)(?=\s*(?:[.;:(\n]|,\s|\bwho\b|\band\b|\bwith\b|\bin\b|\bon\b|\bat\b|$))/g;
    let m;
    while ((m = re.exec(t))) {
      const v = clean(m[1]).replace(/^(?:the|our)\s+/i, '');
      if (/\b(?:head|director|vp|vice president|chief|cto|ceo|cfo|coo|cpo|manager|lead|founder)\b/i.test(v) && v.split(' ').length <= 7 && !out.includes(v)) out.push(v);
    }
    return out.slice(0, 2);
  }

  /** Who should hear about this job: area, level, place and reporting line. */
  function briefOf(job) {
    const F = Flow();
    const title = clean(job && job.title);
    const loc = clean(job && job.location);
    const jd = String((job && (job.description || job.jdText)) || '');
    const where = F && F.placeOf ? F.placeOf(loc) : { country: '', region: '' };
    const remote = /\bremote\b/i.test(loc) || /\bremote\b/i.test(clean(job && (job.work_arrangement || job.workArrangement || job.remote)))
      || /\bremote[- ]first\b|\bfully remote\b|\b100% remote\b|\bwe(?:'re| are) hiring remotely\b/i.test(jd);
    const cc = countryCode(loc);
    const city = clean(loc.split(/[,|/(]/)[0]);
    const isPlace = city && !/^(?:remote|hybrid|anywhere|worldwide|global|europe|emea|eu)$/i.test(city) && clean(NAME_OF[cc] || '').toLowerCase() !== city.toLowerCase() && !ISO[city.toLowerCase()] && !(/^[A-Z]{2}$/.test(city) && (NAME_OF[city] || city === 'UK'));
    const continent = cc ? (CONTINENT[cc] || '') : /\b(?:europe|emea|eu)\b/i.test(loc + ' ' + jd.slice(0, 4000)) ? 'Europe' : /\b(?:north america|usa|united states)\b/i.test(loc) ? 'North America' : '';
    // The team the job site files the job under ("Platform - SRE"): a
    // recruiter whose profile names it hires for it (Elastic, 14 Dec).
    const team = (Array.isArray(job && job.team) ? job.team : []).map(clean).filter((t) => t.length >= 2 && t.length <= 40).slice(0, 6);
    return { title, area: areaOfJob(title), level: levelOfJob(title), cc, country: where.country || '', city: isPlace ? city : '', continent, remote, reportsTo: reportsTo(jd), team };
  }

  const CONTINENT = {};
  ['IE', 'GB', 'DE', 'FR', 'ES', 'PT', 'IT', 'NL', 'BE', 'LU', 'CH', 'AT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'RO', 'HU', 'GR', 'BG', 'HR', 'EE', 'LV', 'LT', 'UA', 'CY', 'MT', 'RS', 'SK', 'SI'].forEach((c) => { CONTINENT[c] = 'Europe'; });
  ['US', 'CA', 'MX'].forEach((c) => { CONTINENT[c] = 'North America'; });
  ['BR', 'AR', 'CO', 'CL'].forEach((c) => { CONTINENT[c] = 'South America'; });
  ['IN', 'SG', 'JP', 'KR', 'CN', 'HK', 'PH', 'MY', 'ID', 'TH', 'VN', 'PK', 'IL', 'AE', 'SA', 'TR'].forEach((c) => { CONTINENT[c] = 'Asia'; });
  ['AU', 'NZ'].forEach((c) => { CONTINENT[c] = 'Oceania'; });
  ['ZA', 'NG', 'KE', 'EG'].forEach((c) => { CONTINENT[c] = 'Africa'; });

  // ---- what a recruiter hires for -----------------------------------------

  const HIRE_WORD = /\b(?:hiring|recruit\w*|sourc(?:ing|er)|talent (?:acquisition|partner)|ta)\b/i;
  const NOW_HIRING = /\b(?:currently|now)\s+(?:hiring|recruiting)\b|\bhiring\s+(?:world.class\s+|top\s+|amazing\s+|great\s+)?\w|\brecruiting\s+(?!(?:tools?|software|platforms?|tech(?:nology)?|products?|automation|operations|ops)\b)(?:for\s+)?\w|\b(?:focus(?:ed)? on|supporting|partnering with)\b/i;
  /**
   * The areas a recruiter hires for, from their job title and headline.
   * What they say they hire NOW ("Currently hiring GTM") outranks their
   * background ("for tech start-ups"). { areas, strong }.
   */
  function recruitsFor(row) {
    // Hashtags are topics, not desks: "#devops" made GitLab's EMEA sales
    // recruiter an engineering one (24 Dec).
    const title = clean(String((row && row.title) || '').replace(/#[\w-]+/g, ' '));
    const head = clean(String((row && row.headline) || '').replace(/#[\w-]+/g, ' '));
    const clauses = (title + ' | ' + head).split(/\s*(?:[|•·;]|\s-\s|\s–\s|\(|\))\s*/).filter(Boolean);
    const strong = new Set(), weak = new Set();
    for (const c of clauses) {
      // A clause about hiring, or a bare desk tag ("Tech", "GTM"); never
      // an award or a bio line ("30 Most Influential Voices in Tech").
      const deskTag = (c.split(/\s+/).length <= 6 && /\b(?:roles|positions|openings|hires|requisitions)\s*$/i.test(c.trim()))
        || /^(?:(?:engineering|product|security|design|data|sre|infrastructure|sales|gtm|marketing|finance|legal|ai|ml)(?:\s*(?:,|&|and|\/)\s*|$)){2,5}$/i.test(c.trim());
      if (!HIRE_WORD.test(c) && !deskTag && !(c.split(/\s+/).length <= 3 && /^(?:tech|technical|engineering|gtm|sales|product|data|finance|legal|r&d|security|sre|devops|infrastructure|design|marketing|ai|ml|research|campus|university|early careers)(?:\s*(?:&|and|\/)\s*\w+)?$/i.test(c.trim()))) continue;
      const bare = c.replace(/\b(?:talent acquisition|talent partner|people partner)\b/gi, ' ').replace(/@\s*\S+|\bat\s+\S+/gi, ' ');
      const found = areasIn(bare).filter((a) => a !== 'ops' || /\b(?:g&a|corporate|business functions|operations)\b/i.test(bare));
      if (!found.length) continue;
      const target = deskTag || NOW_HIRING.test(c) || /^\s*(?:tech|technical|engineering|gtm|sales|product|data|finance|legal|security|campus|executive)\b/i.test(c)
        || /\b(?:recruiter|recruiting|hiring)\s*$/i.test(c.trim()) || clauses.indexOf(c) === 0 || /^\(?(?:tech|engineering|gtm|product)\)?$/i.test(c.trim());
      found.forEach((a) => (target ? strong : weak).add(a));
    }
    // A bare "(Tech)" or "- Engineering" after the title is a strong signal.
    if (/\((?:tech|technical|engineering|r&d)\)/i.test(title)) strong.add('engineering');
    // "Technical Sourcer (AI Research)": the brackets name the desk.
    const br = /\(([^)]{2,40})\)/.exec(title);
    if (br) areasIn(br[1]).filter((a) => a !== 'ops').forEach((a) => strong.add(a));
    // THE JOB TITLE SAYS THE DESK. "Senior Gtm Recruiter" hires GTM even
    // when the bio says "Building AI Recruiting Tools", and "Senior Talent
    // Partner, EMEA (Sales + Marketing + Partnerships + Sales Engineering)"
    // hires GTM, not engineering (Klaviyo, 19 Dec: both were ranked level
    // with the general recruiter and one of them won). Only a title that
    // names no desk leaves the headline to decide.
    const tb = title.replace(/\b(?:talent acquisition|talent partner|people partner)\b/gi, ' ').replace(/@\s*\S+|\bat\s+\S+/gi, ' ');
    const own = areasIn(tb).filter((a) => a !== 'ops' || /\b(?:g&a|corporate|business functions|operations)\b/i.test(tb));
    if (own.length) return { areas: own, strong: true };
    const areas = strong.size ? [...strong] : [...weak];
    return { areas, strong: strong.size > 0 };
  }

  const AWAY = /\b(?:maternity|paternity|parental|adoption)\s+leave\b|\bon\s+(?:leave|sabbatical)\b|\bcareer break\b|\bout of office\b/i;
  const LEFT_JOB = /\b(?:former(?:ly)?|ex-|previously|until \d{4}|open to work|seeking new|looking for (?:new|my next))\b/i;

  const RUNS_TOOLS = /\b(?:recruit(?:ing|ment|er)|talent(?: acquisition)?|sourcing|ta)\s+(?:product (?:owner|manager)|operations|ops|systems?|technology|analytics|analyst|enablement|programs?|programmes?|marketing)\b|\bprogram(?:me)? manager\b[^|]*\b(?:recruit\w*|talent)\b/i;
  // "Recruitment Lead, Leadership" fills leadership jobs only.
  const LEADERS_ONLY = /[,|(–-]\s*leadership\)?\s*$|\bleadership\s+(?:hiring|recruit\w*|talent acquisition)\b/i;

  /**
   * How well one recruiter fits the brief, with the reasons in words.
   * { score, why: [...], away } — away means never write to them.
   */
  function scoreRecruiter(row, brief) {
    const why = [];
    const head = clean(row.headline) + ' ' + clean(row.title);
    if (AWAY.test(head)) return { score: -Infinity, why: ['on leave'], away: true };
    if (LEFT_JOB.test(clean(row.headline))) {
      const F = Flow();
      if (F && F.atAnother && F.atAnother(row, row.company)) return { score: -Infinity, why: ['works elsewhere now'], away: true };
    }
    let s = 0, offDesk = false;
    const r0 = recruitsFor(row);
    // Campus and executive search are levels, not desks: an early-careers
    // recruiter hires interns in every area.
    const r = { areas: r0.areas.filter((a) => a !== 'campus' && a !== 'exec'), strong: r0.strong };
    const job = brief.area;
    if (!r.areas.length && r0.areas.includes('campus')) { /* scored by level below */ }
    else if (!r.areas.length) { s += 3; why.push('recruits across the company'); }
    else if (r.areas.includes(job) || (job === 'engineering' && r.areas.some((a) => a === 'engineering'))) { s += 10; why.push('recruits ' + label(job)); }
    else if (TECH.has(job) && r.areas.some((a) => TECH.has(a))) {
      // A specialist for another tech desk (AI research for a security
      // role) fits less than a general technical recruiter.
      const other = r.areas.some((a) => a !== 'engineering' && TECH.has(a) && a !== job);
      s += job === 'product' || r.areas.every((a) => a === 'product') ? 4 : other ? 3 : 6; why.push('recruits ' + r.areas.filter((a) => TECH.has(a)).map(label).join(' and ')); }
    else if (job === 'other') { s += 1; }
    // A technical sales job (Sales Engineer, Solutions Architect, Pre-sales)
    // is hired by technical recruiters too (Fivetran, 19 Dec).
    else if (job === 'gtm' && /\b(?:sales|solutions?|pre.?sales|field|customer)\s+(?:engineer|architect|consultant)\w*|\bpre.?sales\b/i.test(brief.title || '')
      && r.areas.some((a) => TECH.has(a))) { s += 6; why.push('recruits technical roles'); }
    else { s -= 10; why.push('recruits ' + r.areas.map(label).join(' and ') + ', not ' + label(job)); offDesk = true; }
    // THE JOB'S OWN TEAM. Elastic files 8477762 under "Platform - SRE";
    // the EMEA-wide technical recruiter it went to was not assigned. A
    // profile that names the team ("hiring for SRE and Platform") is the
    // closest thing to the owner short of a name on the job.
    const teamHit = (brief.team || []).find((t) => new RegExp('(?:^|[^a-z])' + t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$|[^a-z])', 'i').test(head));
    if (teamHit && s > -5) { s += 5; why.push('hires for the ' + teamHit + ' team'); }
    // Campus and executive search only for the jobs they fill.
    if (r0.areas.includes('campus')) { if (brief.level === 'entry') { s += 14; why.push('hires interns and graduates'); } else s -= 8; }
    if (r0.areas.includes('exec') || /\bexecutive search\b/i.test(head) || LEADERS_ONLY.test(clean(row.title))) { if (brief.level === 'leader') s += 4; else if (!r.areas.includes(job)) s -= 8; }
    // Where they are.
    const F = Flow();
    const there = F && F.placeOf ? F.placeOf(row.location) : { country: '' };
    const theirCc = ISO[clean(there.country).toLowerCase()] || '';
    const theirCont = CONTINENT[theirCc] || '';
    const sameCity = brief.city && new RegExp('\\b' + brief.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(row.location || '');
    if (brief.remote) {
      if (brief.continent && theirCont === brief.continent) { s += 3; why.push('in ' + brief.continent + ', like this remote role'); }
      else if (theirCont && brief.continent) s -= 3;
      if (brief.cc && theirCc === brief.cc) s += 1;
    } else if (sameCity) { s += 7; why.push('in ' + brief.city); }
    else if (brief.cc && theirCc === brief.cc) { s += 5; why.push('in ' + titleCase(NAME_OF[brief.cc] || brief.country)); }
    else if (brief.continent && theirCont === brief.continent) { s += 1; }
    else if (theirCont) s -= 4;
    // Seniority and what they do.
    if (/\bcoordinator|scheduler|scheduling|operations specialist\b/i.test(head)) { s -= 6; why.push('coordinates interviews'); }
    // THE RECRUITING TOOLS, NOT THE HIRING. A "Recruitment Product Owner" was
    // read as the recruiter for product jobs (bunq, 24 Dec).
    else if (RUNS_TOOLS.test(clean(row.title))) { s -= 8; why.push('runs the recruiting tools, not the hiring'); }
    // A People Partner is HR, not the person who owns the opening.
    if (/\bpeople partner|hr business partner|hrbp\b/i.test(clean(row.title)) && !/\b(?:recruit\w*|talent acquisition|hiring)\b/i.test(head)) { s -= 8; why.push('HR, not hiring'); }
    if (/\b(?:head of|director|vp|vice president|chief)\b/i.test(clean(row.title)) && brief.level !== 'leader') s -= 2;
    if (brief.level === 'senior' || brief.level === 'leader') { if (/\b(?:senior|sr|lead|principal|staff|manager)\b/i.test(clean(row.title))) s += 1; }
    if (/\(via [^)]+\)|\bvia\s+\w+/i.test(head)) s -= 1;
    // An address that will reach them at this employer.
    const st = clean(row.email_status).toLowerCase(), ty = clean(row.email_type).toLowerCase();
    // Only a tie-break: the right person keeps the LinkedIn note, and the
    // email walks down this same ranking to the next usable address.
    if (!row.has_email || st === 'none' || !st || /^(?:invalid|bounced|undeliverable)$/.test(st) || ty === 'work_other') s -= 1;
    else if (st === 'verified' || st === 'catch_all_valid') { s += 1; why.push('checked work email'); }
    return { score: s, why, away: false, offDesk };
  }
  const label = (a) => ({ engineering: 'engineering', data: 'data and AI', security: 'security', product: 'product', gtm: 'go-to-market', finance: 'finance', legal: 'legal', ops: 'operations', campus: 'early careers', exec: 'leadership', other: 'this role' })[a] || a;

  /** Recruiters ranked best first, each with its score and reasons. */
  function rankRecruiters(rows, brief) {
    return (rows || []).map((row) => Object.assign({ row }, scoreRecruiter(row, brief)))
      .filter((x) => !x.away && x.score > -Infinity)
      .sort((a, b) => b.score - a.score);
  }
  // Recruits this job's area, or the whole company, and sits where it should.
  const GOOD = 9;

  /**
   * Who to write to for this job, or { person: null, reason }.
   * 1. The person the posting names, at the employer.
   * 2. The recruiter who hires for this job's area, where the job is:
   *    every recruiter there when the employer has a team of up to 40
   *    (one count, then one page), otherwise searched by place and area.
   * 3. No recruiter who fits: the manager the posting says the hire
   *    reports to.
   * 4. Nobody recruits there: the lead of the job's own area.
   * { person, role, pool, why, brief }.
   */
  async function findPerson({ job, contact, domain, fetchImpl, call } = {}) {
    const F = Flow();
    if (!F || !F.pickPerson) return { person: null, reason: 'The LinkedIn ranking is not loaded.' };
    const d = clean(domain).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    // One answer per job AND employer domain: a rebranded employer is
    // looked up under each of its domains (Fin is filed under intercom.com).
    const jk = jobKey(job) + '|' + d;
    if (found.has(jk)) return found.get(jk);
    const cfg = await loadConfig();
    call = call || client(cfg.apiKey, fetchImpl);
    const company = clean(job && job.company);
    // The employer by its own domain when we have it; by its exact name
    // otherwise, never a phrase match ("Meta" is not "Metabase").
    const at = d ? { domain: d } : { companyName: '[' + company + ']' };
    const named = clean(contact && contact.contactName);
    const brief = briefOf(job);
    const search = async (params) => {
      const r = await call('/v1/people/search', Object.assign({ slim: true }, at, params));
      return (Array.isArray(r.data) ? r.data : []).map(toRow).filter((x) => x.name && x.public_identifier);
    };
    const total = async (params) => {
      try {
        const r = await call('/v1/people/search', Object.assign({}, at, params, { limit: 1, count: true }));
        const t = r && r.meta && r.meta.total;
        return typeof t === 'number' ? t : -1;
      } catch (e) { if (e && (e.status === 401 || e.status === 403 || e.status === 429)) throw e; return -1; }
    };
    let out;
    if (named) {
      const rows = await search({ q: named, limit: 5 });
      const want = named.toLowerCase();
      const p = rows.find((r) => r.name.toLowerCase() === want);
      if (p) out = { person: p, role: /recruit|talent|sourc|people/i.test(p.title) ? 'recruiter' : 'hiring-manager', why: [clean(contact && contact.ownerWhy) || 'named in the posting'], confirmed: true };
    }
    const pool = [];
    const add = (rows) => rows.forEach((r) => { if (!pool.some((x) => x.public_identifier === r.public_identifier)) pool.push(r); });
    let ranked = [];
    const rerank = () => { ranked = rankRecruiters(pool, brief); return ranked[0]; };
    if (!out) {
      const n = await total({ title: RECRUITER_TITLES });
      if (n > 0 && n <= 40) {
        // A team this size is read whole and ranked here: the right person
        // is never lost to a country filter or a page break.
        add(await search({ title: RECRUITER_TITLES, limit: n }));
        rerank();
      } else if (n !== 0) {
        const place = brief.remote && brief.continent ? { continent: brief.continent } : brief.cc ? { country: brief.cc } : {};
        const words = KEYWORDS[brief.area];
        // Interns and graduates: the university recruiters first.
        if (brief.level === 'entry') {
          add(await search(Object.assign({ title: CAMPUS_TITLES, limit: 15 }, brief.continent ? { continent: brief.continent } : {})));
          rerank();
        }
        // Every recruiter where the job is, when that team is small enough
        // to read whole; the specialist is never lost to a page break.
        const np = Object.keys(place).length ? await total(Object.assign({ title: RECRUITER_TITLES }, place)) : -1;
        if (np > 0 && np <= 60) { add(await search(Object.assign({ title: RECRUITER_TITLES, limit: np }, place))); rerank(); }
        if (!(ranked[0] && ranked[0].score >= GOOD + 4) && words && Object.keys(place).length) { add(await search(Object.assign({ title: RECRUITER_TITLES, keywords: words, limit: 15 }, place))); }
        if (!(rerank() && ranked[0].score >= GOOD) && Object.keys(place).length) { add(await search(Object.assign({ title: RECRUITER_TITLES, limit: 25 }, place))); }
        if (!(rerank() && ranked[0].score >= GOOD)) { add(await search(Object.assign({ title: RECRUITER_TITLES, limit: 25 }, words ? { keywords: words } : {}))); }
        rerank();
      }
      const top = ranked[0];
      // A leadership hire: the person they will report to decides.
      if (brief.level === 'leader' && brief.reportsTo.length) {
        const rows = await search(Object.assign({ title: brief.reportsTo, limit: 5 }, brief.cc && !brief.remote ? { country: brief.cc } : {}));
        const m = rows.find((r) => !AWAY.test(r.headline) && emailable(r)) || rows.find((r) => !AWAY.test(r.headline));
        if (m) out = { person: m, role: 'hiring-manager', pool: [m].concat(ranked.filter((x) => !x.offDesk).map((x) => x.row)), why: ['the ' + brief.reportsTo[0] + ' this role reports to'] };
      }
      if (!out && top && top.score >= GOOD) out = { person: top.row, role: 'recruiter', pool: ranked.filter((x) => !x.offDesk).map((x) => x.row), why: top.why };
      // The manager the posting names beats a recruiter for another desk.
      if (!out && brief.reportsTo.length) {
        const rows = await search(Object.assign({ title: brief.reportsTo, limit: 5 }, brief.cc && !brief.remote ? { country: brief.cc } : {}));
        const m = rows.find((r) => !AWAY.test(r.headline) && emailable(r)) || rows.find((r) => !AWAY.test(r.headline));
        if (m) out = { person: m, role: 'hiring-manager', pool: ranked.filter((x) => !x.offDesk).map((x) => x.row), why: ['the ' + brief.reportsTo[0] + ' this role reports to'] };
      }
      if (!out && top) out = { person: top.row, role: 'recruiter', pool: ranked.filter((x) => !x.offDesk).map((x) => x.row), why: top.why.concat('the closest fit there') };
    }
    if (!out && F.pickLeader) {
      const desk = LEADER_TITLES[brief.area] ? brief.area : (F.deskOfJob ? F.deskOfJob(job.title) : 'other');
      const titles = [...new Set((LEADER_TITLES[desk] || LEADER_TITLES.other).concat(['co-founder', 'founder']))];
      let rows = await search(Object.assign({ title: titles, limit: 10 }, brief.cc && !brief.remote ? { country: brief.cc } : {}));
      // Nobody there in that country: the team sits elsewhere.
      if (!rows.length && brief.cc) rows = await search({ title: titles, limit: 10 });
      const o = { company, named, jobTitle: job.title, jobLocation: job.location, filtered: true, small: rows.length + pool.length <= 5 };
      const all = rows.concat(pool).filter((r) => !AWAY.test(r.headline));
      const p = F.pickLeader(all.filter(emailable), o) || F.pickLeader(all, o);
      // The next leaders of the same area, best first: one with no address
      // on record never ends the search (Terzo, 19 Dec: the Director of
      // Engineering for Platforms had none; his peer did).
      const next = [];
      // Only leaders of the job's own area: a data director never stands in
      // for the engineering lead.
      const DESK = { tech: /\b(?:engineering|software|platform|technology|technical|cto|developer|infrastructure|devops)\b/i, data: /\b(?:data|ai|machine learning|ml|analytics)\b/i,
        security: /\b(?:security|ciso)\b/i, product: /\b(?:product|cpo)\b/i }[desk === 'engineering' ? 'tech' : desk];
      let left = all.filter((r) => r !== p && emailable(r) && (!DESK || DESK.test(r.headline || '')));
      for (let i = 0; p && i < 4; i++) { const q = F.pickLeader(left, o); if (!q) break; next.push(q); left = left.filter((r) => r !== q); }
      if (p) out = { person: p, role: 'hiring-manager', pool: [p].concat(next), why: ['leads this area; nobody recruits there'] };
    }
    // NOBODY UNDER THAT DOMAIN: THE EXACT COMPANY NAME. LeadOcean files
    // Fivetran's recruiters under another domain (19 Dec): fivetran.com
    // returned nobody while [Fivetran] returned its whole team.
    if (!out && d && company) {
      const alt = await findPerson({ job, contact, domain: '', fetchImpl, call });
      found.set(jk, alt);
      return alt;
    }
    out = out || { person: null, reason: 'LeadOcean holds no recruiter or team lead at ' + company + '.' };
    // Named by the posting, the job site or LinkedIn = the owner. Anything
    // ranked is a best match, and the email says so.
    out.confirmed = out.confirmed === true;
    if (!out.confirmed && named) out.namedOwner = named;
    out.brief = brief;
    found.set(jk, out);
    return out;
  }

  // Profile words that mark a recruiter for each area, for big employers.
  const KEYWORDS = {
    engineering: ['engineering', 'technical', 'tech'], data: ['data', 'machine learning', 'AI'], security: ['security', 'technical'],
    product: ['product', 'design'], gtm: ['sales', 'GTM', 'go-to-market'], finance: ['finance'], legal: ['legal'], campus: ['early careers', 'campus', 'graduate'],
  };

  /** One line saying who was chosen and why, for the activity list. */
  function whyLine(person, why) {
    const head = clean(person.title || person.headline).slice(0, 60);
    return person.name + (head ? ', ' + head : '') + (person.location ? ' (' + person.location + ')' : '') + (why && why.length ? ': ' + why.join(', ') : '');
  }

  /**
   * The person and their work email for this job.
   * { email, person, name, headline, role, verified, status } or { email: '', reason, person? }.
   */
  async function findEmail(args = {}) {
    const out = await findEmailInner(args);
    if (out && out.reason !== 'off') {
      await note(args.job, out.email
        ? 'Chose ' + whyLine(out.person, out.why) + '. Work email ' + out.email + (out.verified ? ', checked.' : ', not checked, so you see it first.')
          + (out.confirmed ? ' Named as this job’s owner.' : ' Best match only: nothing public names who owns this job, so the email asks them to pass it on.')
        : (out.person ? 'Chose ' + whyLine(out.person, out.why) + ' for the LinkedIn note. ' : '') + (out.reason || 'Nobody found.'), !!(out.email || out.person));
    }
    return out;
  }

  /**
   * WHO THIS APPLICATION'S LINKEDIN NOTE GOES TO, FOR EVERY JOB (11 Nov).
   * LeadOcean used to be asked only when the posting published no address,
   * so most applications never used it and nothing showed that. This asks
   * for the person alone (search records, no email record) when the email
   * went to the posting's own address. { person, role } or { person: null, reason }.
   */
  async function ensurePerson({ job, contact, domain, fetchImpl } = {}) {
    if (!(await isOn())) return { person: null, reason: 'off' };
    if (!job || !clean(job.company)) return { person: null, reason: 'No employer to search.' };
    const had = await personFor(job);
    if (had) return { person: had, role: had.role };
    try {
      const got = await findPerson({ job, contact, domain, fetchImpl });
      if (got.person) await remember(job, got.person, got.role);
      await note(job, got.person ? 'Chose ' + whyLine(got.person, got.why) + ' for the LinkedIn note.' : (got.reason || 'Nobody found.'), !!got.person);
      return got;
    } catch (e) {
      const reason = clean(e && e.message);
      await note(job, reason, false);
      return { person: null, reason };
    }
  }

  // ---- what it did, so you can see it working -----------------------------

  async function note(job, message, ok) {
    const list = ((await get(ACTIVITY)) || []).slice(0, 29);
    list.unshift({ at: Date.now(), company: clean(job && job.company), title: clean(job && job.title), message: clean(message), ok: !!ok });
    await set(ACTIVITY, list);
  }
  async function activity() { return (await get(ACTIVITY)) || []; }

  const bareDomain = (x) => clean(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');

  async function findEmailInner({ job, contact, domain, domains, fetchImpl } = {}) {
    if (!(await isOn())) return { email: '', reason: 'off' };
    if (!job || !clean(job.company)) return { email: '', reason: 'No employer to search.' };
    const cfg = await loadConfig();
    const call = client(cfg.apiKey, fetchImpl);
    // EVERY DOMAIN THE EMPLOYER USES. The posting's own site first, then the
    // others the job page links to as theirs (Fin's posting links fin.ai and
    // intercom.com/careers; LeadOcean files its recruiters under intercom.com).
    // With no domain at all, the exact company name.
    const list = [...new Set([domain].concat(Array.isArray(domains) ? domains : []).map(bareDomain).filter((x) => /\.[a-z]{2,}$/.test(x)))];
    if (!list.length) list.push('');
    const homes = list.filter(Boolean);
    let first = null, why = '';
    const tried = [];
    for (const dom of list) {
      let got;
      try { got = await findPerson({ job, contact, domain: dom, call }); }
      catch (e) {
        if (e && (e.status === 401 || e.status === 403 || e.status === 429)) return { email: '', reason: clean(e.message) };
        why = clean(e && e.message); continue;
      }
      if (!got.person) { why = why || got.reason || ''; continue; }
      if (!first) first = got;
      // The first choice, then the next best from the same ranking: one
      // person with no usable address never ends the search (Fin, 13 Dec:
      // a 404 on the first pick stopped it while 6 recruiters had emails).
      const queue = [got.person].concat((got.pool || []).filter((x) => x !== got.person));
      let n = 0;
      for (const person of queue) {
        if (n >= 5) break;
        if (tried.some((t) => t.public_identifier && t.public_identifier === person.public_identifier)) continue;
        if (person !== got.person && (AWAY.test(person.headline || '') || !emailable(person))) continue;
        tried.push(person); n++;
        if (!person.has_email || !person.person_id) { why = 'LeadOcean has no email on record for ' + person.name + '.'; continue; }
        if (!emailable(person)) { why = 'The address LeadOcean holds for ' + person.name + ' is marked ' + (person.email_type === 'personal' ? 'personal' : person.email_status) + ', so it was not used.'; continue; }
        let rec = null;
        try { const r = await call('/v2/people/email/work', { contact_id: person.person_id }); rec = r && r.data; }
        catch (e) {
          if (e && (e.status === 401 || e.status === 403 || e.status === 429)) return { email: '', person: first.person, why: first.why, reason: clean(e.message) };
          why = 'LeadOcean holds no work email for ' + person.name + '.'; continue;
        }
        const email = clean(rec && rec.email).toLowerCase();
        const host = email.split('@')[1] || '';
        // AT ONE OF THE EMPLOYER'S OWN DOMAINS, OR NOT AT ALL. The "current
        // work email" of a Stripe recruiter came back at a bank she had left
        // (10 Nov). A note sent there reaches nobody, or the wrong company.
        const theirs = homes.concat(person.domain ? [bareDomain(person.domain)] : []).some((h) => host === h || host.endsWith('.' + h));
        // THE EMPLOYER'S OWN OLDER DOMAIN. Terzo (terzo.ai) still mails from
        // terzocloud.com (19 Dec). A host whose name starts with the
        // employer's own name (5+ letters) is theirs, but never sent unseen.
        const brand = clean(job.company).toLowerCase().replace(/[^a-z0-9]+/g, '');
        const alias = !theirs && brand.length >= 5 && host.replace(/^(?:mail|email|e)\./, '').split('.')[0].replace(/-/g, '').startsWith(brand);
        if (!email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) { why = 'LeadOcean has no checked work email for ' + person.name + '.'; continue; }
        if (!theirs && !alias) { why = 'The address LeadOcean holds for ' + person.name + ' is at another employer (' + host + '), so it was not used.'; continue; }
        const status = clean(rec.status);
        // Sent unseen only when the address was checked: LeadOcean sent to it
        // and it was accepted, or the mailbox was confirmed on a catch-all
        // domain. A plain catch-all cannot be checked, so you see it first.
        const verified = !alias && (status === 'verified' || status === 'catch_all_valid');
        await remember(job, person, got.role, email);
        return { email, person, role: got.role || 'recruiter', name: person.name, headline: person.headline, personal: false, verified, status, domain: dom,
          why: person === got.person ? got.why : ['next best after ' + got.person.name],
          confirmed: !!(got.confirmed && person === got.person), namedOwner: got.namedOwner || '' };
      }
    }
    if (!first) return { email: '', reason: why || 'LeadOcean holds no recruiter or team lead at ' + clean(job.company) + '.' };
    // No usable address: the first choice still gets the LinkedIn note.
    await remember(job, first.person, first.role);
    return { email: '', person: first.person, why: first.why, reason: why, confirmed: !!first.confirmed, namedOwner: first.namedOwner || '' };
  }

  // ---- the same person, for the LinkedIn note -----------------------------

  async function remember(job, person, role, email) {
    const all = Object.assign({}, (await get(FOUND)) || {});
    const jk = jobKey(job);
    all[jk] = { at: Date.now(), name: person.name, headline: person.headline, location: person.location, linkedin_url: person.linkedin_url,
      public_identifier: person.public_identifier, role: role || 'recruiter', email: email || (all[jk] && all[jk].email) || '' };
    const keys = Object.keys(all);
    if (keys.length > KEEP) for (const k of keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - KEEP)) delete all[k];
    await set(FOUND, all);
  }

  /** Who LeadOcean found for this job, in the shape Flow writes to, or null. */
  async function personFor(job) {
    const p = ((await get(FOUND)) || {})[jobKey(job)];
    if (!p || !p.public_identifier) return null;
    return { name: p.name, headline: p.headline, location: p.location, linkedin_url: p.linkedin_url, public_identifier: p.public_identifier,
      provider_id: null, role: p.role, emailed: p.email || '', via: 'leadocean' };
  }

  // ---- the settings card --------------------------------------------------

  function bind(doc) {
    const $ = (id) => doc.getElementById(id);
    if (!$('leadOceanSaveBtn')) return;
    const status = (msg, ok) => { const el = $('leadOceanStatus'); if (el) { el.textContent = msg; el.style.color = ok === true ? 'var(--success)' : ok === false ? 'var(--error)' : ''; } };
    const refresh = async () => {
      const c = await loadConfig();
      const on = $('leadOceanEnabledToggle'); if (on) on.checked = c.enabled !== false;
      const k = $('leadOceanApiKey'); if (k) { k.value = ''; k.placeholder = isKey(c.apiKey) ? 'Saved: lo_live_...' + c.apiKey.slice(-4) : 'lo_live_...'; }
      if (!isKey(c.apiKey)) status('Off: no LeadOcean key saved.');
      else if (c.enabled === false) status('Key saved, switched off.');
      else status('On, first in line: the right person at the employer is found for each job with their checked work email, and Flow sends its LinkedIn note to that same person.', true);
    };
    $('leadOceanSaveBtn').addEventListener('click', async () => {
      const k = clean($('leadOceanApiKey') && $('leadOceanApiKey').value);
      if (!isKey(k)) { status('That is not a LeadOcean API key. It starts with lo_live_.', false); return; }
      status('Checking the key with LeadOcean...');
      try {
        const t = await testKey(k);
        await saveConfig({ apiKey: k });
        await refresh();
        status('Saved. LeadOcean account: ' + (t.who || 'connected') + (t.plan ? ' (' + t.plan + ')' : '') + '.' + (t.warn ? ' But ' + t.warn + '.' : ''), !t.warn);
      } catch (e) { status(clean(e && e.message), false); }
    });
    if ($('leadOceanClearBtn')) $('leadOceanClearBtn').addEventListener('click', async () => { await clearKey(); await refresh(); });
    if ($('leadOceanEnabledToggle')) $('leadOceanEnabledToggle').addEventListener('change', async (e) => { await saveConfig({ enabled: !!e.target.checked }); await refresh(); });
    refresh();
    // The last few jobs it was used on, under the key.
    const recent = $('leadOceanActivity');
    const draw = async () => {
      if (!recent) return;
      const rows = (await activity()).slice(0, 5);
      recent.textContent = '';
      const head = doc.createElement('div');
      head.className = 'fu-label';
      head.textContent = rows.length ? 'Recent activity' : 'No activity yet. It runs when a follow-up goes out for a job you tailored.';
      recent.appendChild(head);
      for (const r of rows) {
        const line = doc.createElement('div');
        line.className = 'jg-activity-line';
        line.dataset.ok = r.ok ? 'yes' : 'no';
        line.textContent = new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          + '  ' + (r.company || 'Unknown employer') + ': ' + r.message;
        recent.appendChild(line);
      }
    };
    draw();
    try { global.chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[ACTIVITY]) draw(); }); } catch (e) {}
  }
  if (global.document && global.document.addEventListener) {
    const go = () => { try { bind(global.document); } catch (e) {} };
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', go); else go();
  }

  const api = { findEmail, findPerson, briefOf, recruitsFor, scoreRecruiter, rankRecruiters, reportsTo, areaOfJob, ensurePerson, activity, ACTIVITY, personFor, toRow, countryCode, isKey, isOn, loadConfig, saveConfig, clearKey, testKey, jobKey,
    RECRUITER_TITLES, LEADER_TITLES, KEY, FOUND, _found: found };
  global.LeadOcean = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
