// flow-linkedin.js: THE RECRUITER, THEIR EMAIL AND ONE LINKEDIN NOTE, THROUGH YOUR FLOW ACCOUNT.
//
// Flow AI (chooseflow.ai, not flow.ai) searches LinkedIn from the account you connected in
// Flow. For each application it:
//   1. finds the recruiter for the posting at that employer: the person the
//      posting names when there is one, otherwise the recruiter whose
//      headline, place and field fit the job best;
//   2. finds their work email (only when the posting and LeadOcean found
//      nobody; Apollo is tried after Flow AI), which the follow-up email uses;
//   3. after the site confirms the application, queues one connection
//      request with a short note, or a message when you are already
//      connected. Flow sends it at a human pace inside its daily limits.
// Job Genie never signs in to LinkedIn.
//
// Off until a Flow AI API key is saved in Settings, Connections (get it in
// Flow AI: Settings, API Keys).
// The key stays on this device.
//
// Never twice: one note per job, one per person ever, one per employer a
// fortnight. Someone with a request already pending is skipped. Sales,
// legal, press and support people never get one.
(function (global) {
  'use strict';

  const API = 'https://api.chooseflow.ai';
  const KEY = 'flow_linkedin';          // { apiKey, enabled }
  const LOG = 'flow_linkedin_log';      // { jobs, people, companies }
  const LIST_NAME = 'Job Genie contacts';
  const NOTE_MAX = 300;                 // LinkedIn's limit on a connection note
  const COMPANY_GAP_MS = 14 * 24 * 3600 * 1000;

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  // No en or em dashes in anything sent; a spaced hyphen reads as one too.
  const noDashes = (s) => clean(String(s || '').replace(/\s*[–—]\s*/g, ', ').replace(/\s+-\s+/g, ', ')).replace(/,\s*,/g, ',').replace(/,\s*$/, '');
  const norm = (s) => clean(s).toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(?:inc|ltd|llc|plc|gmbh|corp|corporation|company|co|limited|group|holdings|technologies|technology|labs)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();

  // ---- who ----------------------------------------------------------------

  const RECRUITER = /\b(?:recruit\w*|recrut\w*|reclut\w*|rekrut\w*|personalreferent\w*|personalberater\w*|selezione del personale|talent (?:acquisition|partner|lead|sourcer|scout|team)|sourcer|sourcing|hiring (?:partner|lead|specialist|coordinator)|human resources|hr (?:manager|director|business partner|generalist|lead)|people (?:operations|partner|and culture|& culture))\b/i;
  // Where nobody recruits (a 16-person contractor), the person who leads
  // the team the job sits in. Never a sales, marketing or finance lead.
  const LEADER = /\b(?:director|head of|vp|vice president|chief|cto|cio|ceo|coo|president|founder|co.founder|owner|general manager|manager|lead)\b/i;
  const NOT_LEADER_DESK = /\b(?:sales|business development|marketing|finance|accounting|partnerships?|account|revenue|growth|investor)\b/i;
  const TOP = /\b(?:ceo|(?<!vice )president|founder|co.founder|owner|managing director|general manager)\b/i;
  const STOP = new Set(['and', 'the', 'for', 'with', 'senior', 'junior', 'lead', 'principal', 'staff', 'remote', 'hybrid', 'full', 'time', 'role', 'position', 'opportunity', 'level']);
  const stems = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)));
  const NEVER = /\b(?:sales (?:manager|director|executive|representative|rep)|account (?:executive|manager)|business development|bdr|sdr|legal|counsel|attorney|lawyer|privacy|press|public relations|customer (?:support|success|service)|support (?:engineer|specialist|agent)|accessibility)\b/i;
  const LEFT = /\b(?:former(?:ly)?|ex|previously|retired|open to work|seeking)\b/i;
  // LEFT THIS EMPLOYER, NOT A PAST ONE. "Director of Engineering @ Terzo |
  // ex-Freshworks" still works at Terzo: "ex-" names where they were
  // before (Terzo, 19 Dec: both engineering directors were skipped and a
  // data director got the note). Gone only when the marker comes before
  // this employer's name, or the headline never names it.
  const LEFT_ALWAYS = /\b(?:retired|open to work|seeking)\b/i;
  function leftJob(head, company) {
    const h = clean(head);
    if (LEFT_ALWAYS.test(h)) return true;
    if (!LEFT.test(h)) return false;
    const c = norm(company), n = norm(h);
    if (!c) return true;
    const at = n.search(new RegExp('(?:^| )' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: |$)'));
    const was = n.search(/(?:^| )(?:former(?:ly)?|ex|previously)(?: |$)/);
    return !(at >= 0 && (was < 0 || at < was));
  }
  const TECH_JOB = /\b(?:engineer\w*|developer|software|data|devops|sre|cloud|security|machine learning|ml|ai|architect|platform|infrastructure|it|technical|analyst|scientist|qa|test\w*|programmer|sysadmin|administrator)\b/i;

  // WHICH DESK HIRES FOR THE JOB, AND WHICH DESK A RECRUITER SITS ON.
  // A big employer's recruiters each cover one kind of role: a technical
  // recruiter does not own a sales job, and a campus recruiter owns the
  // graduate roles, not the senior ones.
  const DESK_JOB = [
    ['campus', /\b(?:intern(?:ship)?|graduate|new grad|apprentice\w*|entry.level|trainee|working student|werkstudent)\b/i],
    ['gtm', /\b(?:sales|account (?:executive|manager)|business development|bdr|sdr|marketing|customer success|partnerships?|pre.?sales|solutions? (?:consultant|engineer)|revenue|go.to.market)\b/i],
    ['tech', /\b(?:security|cyber\w*|it audit\w*)\b/i],
    ['ga', /\b(?:finance|financial|accounting|accountant|bookkeep\w*|controller|treasury|legal|counsel|paralegal|payroll|procurement|tax|audit\w*|hr|human resources|recruit\w*|talent acquisition)\b/i],
    ['tech', new RegExp(TECH_JOB.source + '|\\b(?:product (?:manager|owner|lead|designer)|head of product|designer|ux|ui)\\b', 'i')],
    ['ga', /\b(?:people|office|operations|admin\w*|assistant|facilities)\b/i],
  ];
  const DESK_HEAD = {
    campus: /\b(?:campus|university|early careers?|graduate|emerging talent|intern)\b/i,
    gtm: /\b(?:gtm|go.to.market|sales|commercial|revenue|marketing|customer success|professional services)\b/i,
    tech: /\b(?:technical|tech|engineering|software|product|data|r&d|infrastructure|security|it|developer|machine learning|ai)\b/i,
    ga: /\b(?:g&a|corporate functions?|business functions?|finance|legal|people|hr|operations)\b/i,
    exec: /\b(?:executive search|executive recruit\w*|leadership hiring)\b/i,
  };
  function deskOfJob(title) {
    for (const [d, re] of DESK_JOB) if (re.test(title || '')) return d;
    return 'other';
  }
  // The desks a headline names, besides "recruiter" itself.
  // Only the words beside "recruiter" say what they recruit for: "AI
  // Certified Talent Professional, Senior GTM Recruiter" recruits for sales.
  const RECRUIT_WORD = /\b(?:recruit\w*|recrut\w*|reclut\w*|rekrut\w*|talent (?:acquisition|partner|sourcer)|sourc(?:er|ing)|hiring)\b/gi;
  function desksOfHead(head) {
    // The clause the word is in ("Senior GTM Recruiter"), and the next one
    // when that clause is only the word ("Recruiter, Finance and Legal").
    const parts = clean(head).split(/\s*(?:[|,;•·]|\s-\s|-\s|\s@\s?|@|\bat\b|\bchez\b|\bbei\b|\ben\b)\s*/i).filter(Boolean);
    let near = '';
    parts.forEach((p, i) => {
      RECRUIT_WORD.lastIndex = 0;
      if (!RECRUIT_WORD.test(p)) return;
      near += ' ' + p;
      const bare = p.replace(RECRUIT_WORD, '').replace(/\b(?:senior|sr|lead|principal|staff|global|associate|junior)\b/gi, '').trim();
      if (!bare && parts[i + 1]) near += ' ' + parts[i + 1];
    });
    near = near.replace(/\b(?:talent acquisition|technical recruit\w*)\b/gi, (x) => /technical/i.test(x) ? 'tech ' : ' ');
    return Object.keys(DESK_HEAD).filter((d) => DESK_HEAD[d].test(near));
  }

  // WHERE: the country of a job or a profile, from what LinkedIn and job
  // boards write ("Dublin, Ireland", "New York, NY", "Greater St. Louis",
  // "Remote - EMEA"). '' when it cannot be told.
  const COUNTRIES = {
    'United States': /\b(?:united states|usa|u\.s\.a?\.?|america)\b|\bus\b|,\s*(?:a[klrz]|c[aot]|d[ce]|fl|ga|hi|i[adln]|k[sy]|la|m[adeinost]|n[cdehjmvy]|o[hkr]|pa|ri|s[cd]|t[nx]|ut|v[at]|w[aivy])\b|\b(?:alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|bay area|san francisco|seattle|austin|boston|chicago|los angeles|atlanta|denver|dallas|houston|st\.? louis|miami|phoenix|san diego|portland|philadelphia|pittsburgh|raleigh|nashville|detroit|minneapolis|salt lake)\b/i,
    'United Kingdom': /\b(?:united kingdom|uk|u\.k\.|england|scotland|wales|northern ireland|london|manchester|edinburgh|glasgow|birmingham|bristol|leeds|cambridge|oxford|belfast|reading)\b/i,
    'Ireland': /\b(?:ireland|eire|dublin|cork|galway|limerick|kerry|waterford|kildare|wicklow|sandyford)\b/i,
    'Germany': /\b(?:germany|deutschland|berlin|munich|m(?:u|ue|ü)nchen|hamburg|frankfurt|cologne|k(?:o|oe|ö)ln|stuttgart|d(?:u|ue|ü)sseldorf)\b/i,
    'France': /\b(?:france|paris|lyon|marseille|toulouse|lille|nantes)\b/i,
    'Netherlands': /\b(?:netherlands|holland|amsterdam|rotterdam|utrecht|eindhoven|the hague)\b/i,
    'Spain': /\b(?:spain|espa(?:n|ñ)a|madrid|barcelona|valencia|malaga|seville)\b/i,
    'Portugal': /\b(?:portugal|lisbon|lisboa|porto)\b/i,
    'Italy': /\b(?:italy|italia|milan|milano|rome|roma|turin|torino)\b/i,
    'Switzerland': /\b(?:switzerland|schweiz|suisse|zurich|z(?:u|ü)rich|geneva|gen(?:e|è)ve|basel|lausanne)\b/i,
    'Poland': /\b(?:poland|polska|warsaw|warszawa|krakow|krak(?:o|ó)w|wroclaw|gdansk)\b/i,
    'Sweden': /\b(?:sweden|sverige|stockholm|gothenburg|malm(?:o|ö))\b/i,
    'Denmark': /\b(?:denmark|copenhagen|k(?:o|ø)benhavn|aarhus)\b/i,
    'Norway': /\b(?:norway|oslo|bergen)\b/i,
    'Finland': /\b(?:finland|helsinki|espoo)\b/i,
    'Belgium': /\b(?:belgium|brussels|antwerp|ghent)\b/i,
    'Austria': /\b(?:austria|vienna|wien)\b/i,
    'Czechia': /\b(?:czech|czechia|prague|brno)\b/i,
    'Romania': /\b(?:romania|bucharest|cluj)\b/i,
    'Greece': /\b(?:greece|athens)\b/i,
    'Estonia': /\b(?:estonia|tallinn)\b/i,
    'Luxembourg': /\bluxembourg\b/i,
    'Canada': /\b(?:canada|toronto|vancouver|montreal|ottawa|calgary|waterloo)\b|,\s*(?:on|bc|qc|ab)\b/i,
    'Australia': /\b(?:australia|sydney|melbourne|brisbane|perth|adelaide|canberra)\b/i,
    'India': /\b(?:india|bangalore|bengaluru|hyderabad|pune|chennai|mumbai|delhi|gurgaon|gurugram|noida)\b/i,
    'Singapore': /\bsingapore\b/i,
    'Israel': /\b(?:israel|tel aviv|haifa)\b/i,
    'United Arab Emirates': /\b(?:united arab emirates|uae|dubai|abu dhabi)\b/i,
  };
  const REGIONS = { EMEA: /\bemea\b/i, Europe: /\b(?:europe|eu|european union)\b/i, APAC: /\b(?:apac|asia.pacific)\b/i, 'North America': /\bnorth america\b|\bnamer\b/i, 'Latin America': /\b(?:latam|latin america)\b/i };
  const EUROPE = new Set(['United Kingdom', 'Ireland', 'Germany', 'France', 'Netherlands', 'Spain', 'Portugal', 'Italy', 'Switzerland', 'Poland', 'Sweden', 'Denmark', 'Norway', 'Finland', 'Belgium', 'Austria', 'Czechia', 'Romania', 'Greece', 'Estonia', 'Luxembourg']);
  function placeOf(s) {
    const t = clean(s);
    // Northern Ireland is in the UK: checked before Ireland.
    if (/\bnorthern ireland\b|\bbelfast\b/i.test(t)) return { country: 'United Kingdom', region: 'Europe' };
    // The last place named is the country ("London, Ontario, Canada").
    let best = '', at = -1;
    for (const [c, re] of Object.entries(COUNTRIES)) {
      const g = new RegExp(re.source, 'gi'); let m;
      while ((m = g.exec(t))) if (m.index >= at) { at = m.index; best = c; }
    }
    let region = best && EUROPE.has(best) ? 'Europe' : '';
    if (!best) for (const [r, re] of Object.entries(REGIONS)) if (re.test(t)) { region = r === 'EMEA' ? 'EMEA' : r; break; }
    return { country: best, region };
  }

  // Works at this employer now, from what the row shows. A search filtered
  // to the employer's own LinkedIn page already means "works there now", so
  // a headline that names no company is fine then.
  function atEmployer(row, company) {
    const c = norm(company);
    if (!c) return false;
    const rc = norm(row && row.company);
    if (rc && (rc === c || rc.startsWith(c + ' ') || c.startsWith(rc + ' '))) return true;
    for (const p of (row && row.current_positions) || []) {
      const pc = norm(p && p.company);
      if (pc && (pc === c || pc.startsWith(c + ' '))) return true;
    }
    const h = ' ' + norm(row && row.headline) + ' ';
    return h.includes(' ' + c + ' ');
  }

  // Names another employer as where they are now ("Recruiter at Acme" on
  // a search for Globex): they moved on and the company filter lags.
  function atAnother(row, company) {
    const h = clean(row && row.headline);
    const m = h.match(/(?:\bat\b|@)\s*([A-Za-z0-9][^|,()]{1,40})/);
    if (!m) return false;
    const other = norm(m[1]);
    const c = norm(company);
    return !!other && !!c && !other.includes(c) && !c.includes(other.split(' ')[0]);
  }

  /**
   * The one person to write to from a page of results, or null.
   * opts: { company, named, jobTitle, jobLocation, filtered }
   */
  function pickPerson(rows, opts) {
    const o = opts || {};
    const want = norm(o.named);
    const desk = deskOfJob(o.jobTitle);
    const where = placeOf(o.jobLocation);
    let best = null, bestScore = -Infinity;
    for (const r of rows || []) {
      if (!r || (!r.provider_id && !r.public_identifier)) continue;
      if (r.pending_invitation === true) continue;
      const head = clean(r.headline);
      const isNamed = !!want && norm(r.name).replace(/\s+(?:assoc|cipd|mba|phd|msc|bsc)\b.*$/, '') === want;
      const recruits = RECRUITER.test(head);
      if (!isNamed && !recruits) continue;
      if (NEVER.test(head) && !recruits) continue;
      if (leftJob(head, o.company) && !isNamed) continue;
      if (!o.filtered && !atEmployer(r, o.company)) continue;
      if (atAnother(r, o.company)) continue;
      let score = (isNamed ? 1000 : 0) + (recruits ? 10 : 0);
      // Their desk: the job's own +6, another one -8 (a sales recruiter for
      // an engineering job), none named 0. Executive search only for a
      // head-of role.
      const desks = desksOfHead(head);
      if (desks.includes(desk)) score += 6;
      else if (desks.some((d) => d !== desk && !(d === 'tech' && desk === 'other'))) score -= 8;
      if (desks.includes('exec') && !/\b(?:head|director|vp|vice president|chief)\b/i.test(o.jobTitle || '')) score -= 8;
      // Their place: the job's country +5, its region +2, elsewhere -3.
      if (where.country || where.region) {
        const there = placeOf(r.location);
        if (where.country && there.country === where.country) score += 5;
        else if (there.region && there.region === (where.region || '')) score += 2;
        else if (there.country) score -= 3;
      }
      if (/\b(?:senior|lead|principal)\b/i.test(head)) score += 1;
      if (/\b(?:head of|director|vp|vice president|chief)\b/i.test(head)) score -= 2;   // leads the team, rarely owns the req
      if (/\bcoordinator\b/i.test(head)) score -= 3;                                     // schedules interviews, does not decide
      if (/\(via [^)]+\)/i.test(head)) score -= 1;                                        // agency contractor placed there
      if (score > bestScore) { best = r; bestScore = score; }
    }
    return best;
  }

  /**
   * No recruiter among the results: the leader of the job's own area, or,
   * at a small employer, its head. Null when nobody fits.
   * opts: as pickPerson, plus small (the employer has few people on LinkedIn).
   */
  function pickLeader(rows, opts) {
    const o = opts || {};
    const job = stems(o.jobTitle);
    let best = null, bestScore = -Infinity;
    for (const r of rows || []) {
      if (!r || (!r.provider_id && !r.public_identifier) || r.pending_invitation === true) continue;
      const head = clean(r.headline);
      if (!LEADER.test(head) || NOT_LEADER_DESK.test(head) || NEVER.test(head) || leftJob(head, o.company)) continue;
      if (!o.filtered && !atEmployer(r, o.company)) continue;
      if (atAnother(r, o.company)) continue;
      let fit = 0;
      for (const w of stems(head)) if (job.has(w)) fit++;
      if (deskOfJob(o.jobTitle) === 'tech' && /\b(?:engineering|technology|technical|it|delivery|operations|quality|platform|infrastructure|security|data|software)\b/i.test(head)) fit++;
      const top = TOP.test(head);
      if (!fit && !(o.small && top)) continue;
      let score = fit * 5 + (/\b(?:director|head of|manager)\b/i.test(head) ? 3 : 0) + (/\b(?:vp|vice president)\b/i.test(head) ? 2 : 0) + (top ? 1 : 0);
      const where = placeOf(o.jobLocation), there = placeOf(r.location);
      if (where.country && there.country === where.country) score += 3;
      else if (where.country && there.country) score -= 2;
      if (score > bestScore) { best = r; bestScore = score; }
    }
    return best;
  }

  // ---- the words ----------------------------------------------------------

  const firstName = (n) => {
    const f = clean(n).split(' ')[0] || '';
    return /^\p{L}[\p{L}'\-]+$/u.test(f) ? f : '';
  };

  /** Under 300 characters, no dashes, nothing you did not give it. */
  function connectNote({ name, jobTitle, company, myName, jobId, emailed }) {
    const hi = firstName(name) ? 'Hi ' + firstName(name) + ',' : 'Hello,';
    const role = noDashes(jobTitle);
    const at = noDashes(company);
    const sign = firstName(myName);
    // WHAT THEY NEED TO FIND THE APPLICATION (10 Nov): the job's own
    // reference and the name it was made under, when you have them, and
    // that the CV is already in their inbox when it is. Only what you
    // gave it, and the first line is always the application.
    const ref = finder({ myName, jobId });
    const parts = [
      hi + ' I have just applied for the ' + role + ' role at ' + at + ref + '.',
      emailed ? 'I have also emailed you my CV and cover letter.' : 'I would value connecting, as I think my background fits what the team needs.',
      'Happy to share anything that helps.',
      sign ? 'Thank you, ' + sign : 'Thank you.',
    ];
    const join = (p) => p.join(' ').replace(/\s+/g, ' ').trim();
    let text = join(parts);
    if (text.length > NOTE_MAX) text = join([parts[0], parts[1], parts[3]]);
    if (text.length > NOTE_MAX) text = join([parts[0], parts[3]]);
    if (text.length > NOTE_MAX) text = join([hi + ' I have just applied for a role at ' + at + '.', parts[3]]);
    return text.slice(0, NOTE_MAX);
  }

  /** " (job ID 12345), as Maxmilliam Okafor": only the parts you have. */
  function finder({ myName, jobId }) {
    // Whole or not at all: a reference cut short ("de2432ad-e1de-4485-a893-",
    // Lever, 3 Dec) finds nothing. A posting's UUID is the board's address,
    // not a reference a recruiter searches by, so it is left out.
    let id = clean(jobId).replace(/[^\w./-]/g, '');
    if (id.length > 24 || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)) id = '';
    const full = clean(myName);
    const named = /^\p{L}[\p{L}'\-]+(?: \p{L}[\p{L}'.\-]*)+$/u.test(full) ? full : '';
    return (id ? ' (job ID ' + id + ')' : '') + (named && id ? ', as ' + named : named ? ' as ' + named : '');
  }

  /** To someone you are already connected to. */
  function connectedMessage({ name, jobTitle, company, myName, jobId, emailed }) {
    const hi = firstName(name) ? 'Hi ' + firstName(name) + ',' : 'Hello,';
    const sign = firstName(myName);
    return [hi, 'I have just applied for the ' + noDashes(jobTitle) + ' role at ' + noDashes(company) + finder({ myName, jobId }) + '.',
      ...(emailed ? ['I have also emailed you my CV and cover letter.'] : []),
      'If you are looking after it, I would welcome a short conversation. If not, I would be grateful if you could point me to whoever is.',
      sign ? 'Thank you, ' + sign : 'Thank you.'].join(' ');
  }

  // ---- storage ------------------------------------------------------------

  const store = () => (global.chrome && global.chrome.storage && global.chrome.storage.local) || null;
  async function get(k) { const s = store(); if (!s) return undefined; try { return (await s.get([k]))[k]; } catch (e) { return undefined; } }
  async function set(k, v) { const s = store(); if (!s) return; try { await s.set({ [k]: v }); } catch (e) {} }

  async function loadConfig() { return Object.assign({ apiKey: '', enabled: true }, (await get(KEY)) || {}); }
  async function saveConfig(patch) { const c = Object.assign(await loadConfig(), patch || {}); await set(KEY, c); return c; }
  async function clearKey() { const c = await loadConfig(); await set(KEY, { apiKey: '', enabled: c.enabled !== false }); }
  const isKey = (k) => /^flow_live_[A-Za-z0-9_\-]{8,}$/.test(clean(k));
  async function isOn() { const c = await loadConfig(); return isKey(c.apiKey) && c.enabled !== false; }

  const jobKey = (job) => clean((job && job.url) || '').split('#')[0].split('?')[0]
    || norm((job && job.company) || '') + '|' + norm((job && job.title) || '');
  const personKey = (p) => clean((p && (p.provider_id || p.public_identifier)) || '').toLowerCase();
  async function readLog() { return Object.assign({ jobs: {}, people: {}, companies: {}, list: '' }, (await get(LOG)) || {}); }

  // ---- the API ------------------------------------------------------------

  function why(status, body) {
    const e = body && body.error;
    const m = clean((body && typeof body.message === 'string' && body.message) || (e && typeof e.message === 'string' && e.message) || (typeof e === 'string' && e) || '');
    if (status === 401) return 'Flow AI did not accept the API key. Save a new one from Flow AI, Settings, API Keys.';
    if (status === 403) return 'Flow AI refused: ' + (m || 'check that your Flow AI subscription is active and LinkedIn is connected in Flow AI') + '.';
    if (status === 423) return 'Flow AI\'s LinkedIn limit for now is used up' + (m ? ' (' + m.replace(/\.$/, '') + ')' : '') + '.';
    if (status === 429) return 'LinkedIn or Flow AI asked to slow down, so nothing was sent this time.';
    return 'Flow AI answered ' + status + (m ? ': ' + m.replace(/\.$/, '') : '') + '.';
  }

  function client(apiKey, fetchImpl) {
    const f = fetchImpl || (typeof fetch === 'function' ? fetch.bind(global) : null);
    return async function call(method, path, body) {
      if (!f) throw new Error('No network in this context.');
      const res = await f(API + path, {
        method,
        headers: Object.assign({ Authorization: 'Bearer ' + clean(apiKey), Accept: 'application/json' }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined,
      });
      let json = null;
      try { json = await res.json(); } catch (e) {}
      if (!res.ok) { const err = new Error(why(res.status, json)); err.status = res.status; throw err; }
      return json || {};
    };
  }
  const rowsOf = (r) => (r && (Array.isArray(r.data) ? r.data : Array.isArray(r.items) ? r.items : Array.isArray(r) ? r : [])) || [];

  async function testKey(apiKey, fetchImpl) {
    const me = await client(apiKey, fetchImpl)('GET', '/auth/me');
    const u = me.user || me;
    const warn = u.company_active === false ? 'your Flow AI subscription is not active'
      : u.linkedin_connected === false ? 'LinkedIn is not connected in Flow AI (Flow AI, Settings, Team)' : '';
    return { ok: true, who: clean(u.display_name || u.name || u.email || ''), warn };
  }

  // THE EMPLOYER'S OWN LINKEDIN PAGE. Exact name first ("G2IT, LLC." is
  // G2IT); then a page whose extra words only say where or that it is the
  // same firm ("Deloitte Ireland", "JPMorganChase" for "JPMorgan Chase &
  // Co."). Never a different firm that shares a word ("G2IT Sarl" is not
  // G2IT when an exact page exists; "GitLab Foundation" is not GitLab).
  const SAME_FIRM = /^(?:global|international|worldwide|careers?|jobs|official|hq|the|and|of|us|usa|uk|eu|emea|europe|ireland|germany|deutschland|france|india|canada|australia|singapore|netherlands|spain|italy|poland|nordics?|apac|americas?|north america|latam|uk and ireland|ie)$/;
  const squash = (s) => norm(s).replace(/\s+and$/, '').replace(/\s+/g, '');
  function companyMatch(rows, company) {
    const c = norm(company).replace(/\s+and$/, '');
    if (!c) return null;
    const exact = rows.find((x) => norm(x.title).replace(/\s+and$/, '') === c) || rows.find((x) => squash(x.title) === squash(company));
    if (exact) return exact;
    return rows.find((x) => {
      const t = norm(x.title);
      if (!t.startsWith(c + ' ')) return false;
      return t.slice(c.length).trim().split(' ').every((w) => SAME_FIRM.test(w));
    }) || null;
  }

  async function cached(kind, key, make) {
    const log = await readLog();
    log.ids = log.ids || {};
    const k = kind + ':' + key;
    if (log.ids[k] !== undefined) return log.ids[k];
    const v = await make();
    const again = await readLog();
    again.ids = Object.assign({}, again.ids || {}, { [k]: v });
    await set(LOG, again);
    return v;
  }

  async function companyId(call, company) {
    return cached('company', norm(company), async () => {
      const rows = rowsOf(await call('GET', '/search/parameters?type=COMPANY&service=CLASSIC&limit=10&keywords=' + encodeURIComponent(clean(company))));
      const m = companyMatch(rows, company);
      return m ? String(m.id) : '';
    });
  }

  async function locationId(call, name) {
    if (!name) return '';
    return cached('place', name.toLowerCase(), async () => {
      const rows = rowsOf(await call('GET', '/search/parameters?type=LOCATION&service=CLASSIC&limit=5&keywords=' + encodeURIComponent(name)));
      const m = rows.find((x) => clean(x.title).toLowerCase() === name.toLowerCase());
      return m ? String(m.id) : '';
    });
  }

  // The words LinkedIn is searched with: everyone who recruits, in one go.
  const RECRUITER_WORDS = 'recruiter OR recruiting OR "talent acquisition" OR sourcer OR "talent partner"';
  const LEADER_WORDS = {
    tech: '"engineering manager" OR "head of engineering" OR "director of engineering" OR "head of IT" OR "IT manager" OR CTO',
    gtm: '"head of sales" OR "sales director" OR "VP sales" OR "head of marketing"',
    ga: '"head of finance" OR "head of operations" OR "head of people" OR "finance director"',
    campus: '"engineering manager" OR "head of engineering" OR "team lead"',
    other: 'director OR "head of" OR manager',
  };

  // One search per job: the email step and the LinkedIn step share it.
  const found = new Map();

  /**
   * The person for this job, searched once: { person, role, reason }.
   *
   * 1. The person the posting names, at this employer.
   * 2. Recruiters at the employer IN THE JOB'S COUNTRY (its region when the
   *    job names only one, as "Remote, EMEA" does), ten at a time.
   * 3. Recruiters at the employer anywhere, ranked by desk and place.
   * 4. Nobody recruits there: the lead of the job's own area (HR counts as
   *    a recruiter), in the job's country first; at a small employer, its
   *    head.
   * Each step runs only when the one before found nobody, so a usual job
   * spends ten search results of the day's allowance.
   */
  async function findPerson({ job, contact, fetchImpl, call }) {
    const jk = jobKey(job);
    if (found.has(jk)) return found.get(jk);
    // THE SAME PERSON THE EMAIL WENT TO. When LeadOcean found someone for
    // this job, the note goes to them: an email to one recruiter and a
    // LinkedIn note to another reads as a mail-merge, and the two together
    // are what gets an application looked at.
    const LO = global.LeadOcean;
    if (LO && typeof LO.personFor === 'function') {
      try {
        const p = await LO.personFor(job);
        if (p && p.public_identifier) { const same = { person: p, role: p.role || 'recruiter' }; found.set(jk, same); return same; }
      } catch (e) {}
    }
    const cfg = await loadConfig();
    call = call || client(cfg.apiKey, fetchImpl);
    const company = clean(job.company);
    const named = clean(contact && contact.contactName);
    const opts = { company, named, jobTitle: job.title, jobLocation: job.location, filtered: true };
    const search = async (body) => {
      const r = await call('POST', '/search', Object.assign({ surface: 'classic', category: 'people' }, body));
      const rows = rowsOf(r);
      return { rows, total: Math.max(Number((r && r.paging && r.paging.total_count_raw) || 0), rows.length) };
    };
    let out;
    const cid = await companyId(call, company);
    if (!cid) {
      // Without the employer's own LinkedIn page, only a named person whose
      // headline names the employer is safe to write to.
      if (named) {
        const { rows } = await search({ keywords: named + ' ' + company, limit: 10 });
        const p = pickPerson(rows, Object.assign({}, opts, { filtered: false }));
        if (p) out = { person: p, role: 'recruiter' };
      }
      out = out || { person: null, reason: 'Flow AI could not match ' + company + ' to a LinkedIn company page.' };
      found.set(jk, out);
      return out;
    }
    if (named) {
      const { rows } = await search({ keywords: named, company: cid, limit: 5 });
      const want = norm(named);
      const p = rows.find((r) => norm(r.name).replace(/\s+(?:assoc|cipd|mba|phd|msc|bsc)\b.*$/, '') === want && !atAnother(r, company));
      if (p) out = { person: p, role: RECRUITER.test(clean(p.headline)) ? 'recruiter' : 'hiring-manager' };
    }
    const where = placeOf(job.location);
    const placeName = where.country || where.region || '';
    const loc = !out && placeName ? await locationId(call, placeName) : '';
    const seen = [];
    let anywhereTotal = 0;
    if (!out && loc) {
      const { rows } = await search({ keywords: RECRUITER_WORDS, company: cid, location: loc, limit: 10 });
      seen.push(...rows);
      const p = pickPerson(rows, opts);
      if (p) out = { person: p, role: 'recruiter' };
    }
    if (!out) {
      const { rows, total } = await search({ keywords: RECRUITER_WORDS, company: cid, limit: 25 });
      anywhereTotal = total;
      seen.push(...rows);
      const p = pickPerson(rows, opts);
      if (p) out = { person: p, role: 'recruiter' };
    }
    if (!out) {
      // A small employer: LinkedIn returns everyone there for any words.
      const small = anywhereTotal > 0 && anywhereTotal <= 50;
      let lead = pickLeader(seen, Object.assign({}, opts, { small }));
      if (!lead && !small) {
        const { rows } = await search(Object.assign({ keywords: LEADER_WORDS[deskOfJob(job.title)] || LEADER_WORDS.other, company: cid, limit: 10 }, loc ? { location: loc } : {}));
        lead = pickLeader(rows, opts);
      }
      if (lead) out = { person: lead, role: 'hiring-manager' };
    }
    out = out || { person: null, reason: 'Flow AI found no recruiter or team lead at ' + company + ' on LinkedIn.' };
    found.set(jk, out);
    return out;
  }

  const PERSONAL = /@(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton(?:mail)?|pm|gmx|mail|yandex|zoho)\.[a-z.]+$/i;

  /** Work email for this job's recruiter, or { email: '' } with a reason. */
  async function findEmail({ job, contact, domain, fetchImpl } = {}) {
    if (!(await isOn())) return { email: '', reason: 'off' };
    if (!job || !clean(job.company)) return { email: '', reason: 'No employer to search.' };
    const cfg = await loadConfig();
    const call = client(cfg.apiKey, fetchImpl);
    try {
      const { person, reason, role } = await findPerson({ job, contact, call });
      if (!person) return { email: '', reason };
      const log = await readLog();
      // The list the leads go on. Created paused, so Flow's own campaign never
      // runs on it: Job Genie decides who hears from you.
      let listId = log.list;
      if (!listId) {
        const lists = rowsOf(await call('GET', '/lists'));
        const mine = lists.find((l) => clean(l.name) === LIST_NAME);
        listId = mine ? mine.id : (await call('POST', '/lists', { name: LIST_NAME, status: 'paused', autopilot_settings: { visitProfile: false, likeRecentPost: false } })).id;
        log.list = listId; await set(LOG, log);
      }
      const url = clean(person.linkedin_url).split('?')[0] || ('https://www.linkedin.com/in/' + person.public_identifier);
      const added = await call('POST', '/lists/' + listId + '/leads', { leads: [{
        linkedin_url: url, name: person.name || null, headline: person.headline || null, company: clean(job.company) || null,
        location: person.location || null, avatar_url: person.avatar_url || null, public_identifier: person.public_identifier || null,
        member_urn: person.member_urn || null, network_distance: person.network_distance || null,
      }] });
      const leadId = (added && added.leads && added.leads[0] && added.leads[0].lead_id) || person.existing_lead_id || '';
      if (!leadId) return { email: '', reason: 'Flow AI did not keep ' + clean(person.name) + ' as a lead.' };
      let lead = await call('GET', '/leads/' + leadId);
      if (!lead.email && !lead.email_lookup_at) {
        for (let i = 0; i < 3; i++) {
          const r = await call('POST', '/lists/' + listId + '/enrich-emails', { limit: 100 });
          if (!r || !r.remaining) break;
        }
        lead = await call('GET', '/leads/' + leadId);
      }
      const email = clean(lead.email).toLowerCase();
      if (!email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return { email: '', person, reason: 'Flow AI has no email on record for ' + clean(person.name) + '.' };
      const personal = PERSONAL.test(email);
      const host = email.split('@')[1];
      const d = clean(domain).toLowerCase().replace(/^www\./, '');
      const companyWord = norm(job.company).split(' ')[0] || '';
      const theirs = d ? (host === d || host.endsWith('.' + d)) : (!!companyWord && companyWord.length > 2 && host.replace(/[^a-z0-9]/g, '').includes(companyWord));
      return { email, person, role: role || 'recruiter', name: clean(person.name), headline: clean(person.headline), personal, verified: !personal && theirs };
    } catch (e) {
      return { email: '', reason: clean(e && e.message) };
    }
  }

  /**
   * After a confirmed application: one note, to one person, once.
   * Returns { state, message }: off | done-before | recent-company |
   * no-person | already-written | queued | failed.
   */
  async function afterApplication({ job, contact, myName, emailed, fetchImpl } = {}) {
    if (!(await isOn())) return { state: 'off', message: '' };
    if (!job || !clean(job.company) || !clean(job.title)) return { state: 'no-person', message: 'LinkedIn note: no employer or job title to search for.' };
    const log = await readLog();
    const jk = jobKey(job);
    if (log.jobs[jk]) return { state: 'done-before', message: 'LinkedIn note already sent for this job to ' + (log.jobs[jk].who || 'the recruiter') + '.' };
    const ck = norm(job.company);
    const last = log.companies[ck];
    if (last && Date.now() - last.at < COMPANY_GAP_MS) {
      return { state: 'recent-company', message: 'No LinkedIn note: ' + (last.who || 'someone') + ' at ' + clean(job.company) + ' heard from you on '
        + new Date(last.at).toLocaleDateString('en-GB') + ', one employer a fortnight.' };
    }
    const cfg = await loadConfig();
    const call = client(cfg.apiKey, fetchImpl);
    try {
      const got = await findPerson({ job, contact, call });
      const p = got.person;
      if (!p) return { state: 'no-person', message: 'No LinkedIn note: ' + got.reason };
      const pk = personKey(p);
      if (log.people[pk]) return { state: 'already-written', message: 'No LinkedIn note: ' + clean(p.name) + ' already heard from you about another role.' };
      const target = { provider_id: p.provider_id || null, public_identifier: p.public_identifier || null, name: p.name || null, headline: p.headline || null,
        profile_url: clean(p.linkedin_url).split('?')[0] || null, avatar_url: p.avatar_url || null };
      const addr = p.provider_id ? { provider_id: p.provider_id } : { identifier: p.public_identifier };
      const words = { name: p.name, jobTitle: job.title, company: job.company, myName, jobId: job.jobId || '', emailed: emailed === true };
      const connected = /FIRST|DISTANCE_1\b/i.test(String(p.network_distance || ''));
      const res = connected
        ? await call('POST', '/scheduled/messages', { items: [Object.assign({}, addr, { text: connectedMessage(words), target })] })
        : await call('POST', '/scheduled/invitations', { items: [Object.assign({}, addr, { note: connectNote(words), target })] });
      if (res && Array.isArray(res.failed) && res.failed.length) {
        const f = res.failed[0] || {};
        const m = clean((f.error && f.error.message) || f.message || 'Flow AI refused it');
        return { state: 'failed', message: 'No LinkedIn note: ' + m.replace(/\.$/, '') + '.' };
      }
      const row = (res && res.data && res.data[0]) || {};
      const entry = { at: Date.now(), who: clean(p.name), headline: clean(p.headline), url: target.profile_url || '', kind: connected ? 'message' : 'invitation',
        job: clean(job.title), company: clean(job.company), runAt: row.run_at || '', id: row.id || '' };
      log.jobs[jk] = entry;
      log.people[pk] = { at: entry.at, job: jk };
      log.companies[ck] = { at: entry.at, who: entry.who };
      await set(LOG, log);
      const what = connected ? 'LinkedIn message to ' : 'LinkedIn connection request with a note to ';
      return { state: 'queued', message: what + entry.who + (entry.headline ? ' (' + entry.headline.slice(0, 80) + ')' : '') + ' is queued in Flow AI and goes out at a human pace.' };
    } catch (e) {
      return { state: 'failed', message: 'No LinkedIn note: ' + clean(e && e.message) };
    }
  }

  // ---- the settings card --------------------------------------------------

  function bind(doc) {
    const $ = (id) => doc.getElementById(id);
    if (!$('flowSaveBtn')) return;
    const status = (msg, ok) => { const el = $('flowStatus'); if (el) { el.textContent = msg; el.style.color = ok === true ? 'var(--success)' : ok === false ? 'var(--error)' : ''; } };
    const refresh = async () => {
      const c = await loadConfig();
      const on = $('flowEnabledToggle'); if (on) on.checked = c.enabled !== false;
      const k = $('flowApiKey'); if (k) { k.value = ''; k.placeholder = isKey(c.apiKey) ? 'Saved: flow_live_...' + c.apiKey.slice(-4) : 'flow_live_...'; }
      if (!isKey(c.apiKey)) status('Off: no Flow AI key saved.');
      else if (c.enabled === false) status('Key saved, switched off.');
      else status('On: when the posting and LeadOcean give no address, Flow AI finds the recruiter and their email (before Apollo), and it sends them one LinkedIn note after the site confirms your application.', true);
    };
    $('flowSaveBtn').addEventListener('click', async () => {
      const k = clean($('flowApiKey') && $('flowApiKey').value);
      if (!isKey(k)) { status('That is not a Flow AI API key. It starts with flow_live_.', false); return; }
      status('Checking the key with Flow AI...');
      try {
        const t = await testKey(k);
        await saveConfig({ apiKey: k });
        await refresh();
        status('Saved. Flow AI account: ' + (t.who || 'connected') + '.' + (t.warn ? ' But ' + t.warn + ', so nothing sends yet.' : ''), !t.warn);
      } catch (e) { status(clean(e && e.message), false); }
    });
    if ($('flowClearBtn')) $('flowClearBtn').addEventListener('click', async () => { await clearKey(); await refresh(); });
    if ($('flowEnabledToggle')) $('flowEnabledToggle').addEventListener('change', async (e) => { await saveConfig({ enabled: !!e.target.checked }); await refresh(); });
    refresh();
  }
  if (global.document && global.document.addEventListener) {
    const go = () => { try { bind(global.document); } catch (e) {} };
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', go); else go();
  }

  const api = { afterApplication, findEmail, findPerson, pickPerson, pickLeader, placeOf, deskOfJob, companyMatch, connectNote, connectedMessage, atEmployer, isKey, isOn,
    loadConfig, saveConfig, clearKey, testKey, jobKey, noDashes, NOTE_MAX, LOG, KEY, LIST_NAME, _found: found };
  global.FlowLinkedIn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
