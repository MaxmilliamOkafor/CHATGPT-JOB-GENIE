// flow-linkedin.js: THE RECRUITER, THEIR EMAIL AND ONE LINKEDIN NOTE, THROUGH YOUR FLOW ACCOUNT.
//
// Flow (chooseflow.ai) searches LinkedIn from the account you connected in
// Flow. For each application it:
//   1. finds the recruiter for the posting at that employer: the person the
//      posting names when there is one, otherwise the recruiter whose
//      headline, place and field fit the job best;
//   2. finds their work email (only when the posting and Apollo found
//      nobody), which the follow-up email then uses;
//   3. after the site confirms the application, queues one connection
//      request with a short note, or a message when you are already
//      connected. Flow sends it at a human pace inside its daily limits.
// Job Genie never signs in to LinkedIn.
//
// Off until a Flow API key is saved in Settings (Flow: Settings, API Keys).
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

  const RECRUITER = /\b(?:recruit\w*|talent (?:acquisition|partner|lead|sourcer|scout|team)|sourcer|sourcing|hiring (?:partner|lead|specialist|coordinator)|human resources|hr (?:manager|director|business partner|generalist|lead)|people (?:operations|partner|and culture|& culture))\b/i;
  // Where nobody recruits (a 16-person contractor), the person who leads
  // the team the job sits in. Never a sales, marketing or finance lead.
  const LEADER = /\b(?:director|head of|vp|vice president|chief|cto|cio|ceo|coo|president|founder|co.founder|owner|general manager|manager|lead)\b/i;
  const NOT_LEADER_DESK = /\b(?:sales|business development|marketing|finance|accounting|partnerships?|account|revenue|growth|investor)\b/i;
  const TOP = /\b(?:ceo|(?<!vice )president|founder|co.founder|owner|managing director|general manager)\b/i;
  const STOP = new Set(['and', 'the', 'for', 'with', 'senior', 'junior', 'lead', 'principal', 'staff', 'remote', 'hybrid', 'full', 'time', 'role', 'position', 'opportunity', 'level']);
  const stems = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)));
  const NEVER = /\b(?:sales (?:manager|director|executive|representative|rep)|account (?:executive|manager)|business development|bdr|sdr|legal|counsel|attorney|lawyer|privacy|press|public relations|customer (?:support|success|service)|support (?:engineer|specialist|agent)|accessibility)\b/i;
  const LEFT = /\b(?:former(?:ly)?|ex|previously|retired|open to work|seeking)\b/i;
  // Recruiters for another kind of role.
  const NON_TECH_DESK = /\b(?:gtm|go.to.market|sales|professional services|pubsec|public sector|executive search|campus|university|early careers|g&a|finance|legal) (?:recruit|hiring|talent)|\b(?:gtm|sales|g&a|executive|campus) recruiter/i;
  const TECH_DESK = /\b(?:technical|tech|engineering|software|product|data|r&d|infrastructure|security) (?:recruit\w*|talent|hiring|sourc\w*)|\b(?:recruit\w*|talent)[^|]{0,30}\b(?:engineering|technical|tech|data|infrastructure|security)\b/i;
  const TECH_JOB = /\b(?:engineer\w*|developer|software|data|devops|sre|cloud|security|machine learning|ml|ai|architect|platform|infrastructure|it|technical|analyst|scientist|qa|test)\b/i;

  const US = /\b(?:us|usa|u s|united states|america)\b|,\s*(?:a[klrz]|c[aot]|d[ce]|fl|ga|hi|i[adln]|k[sy]|la|m[adeinost]|n[cdehjmvy]|o[hkr]|pa|ri|s[cd]|t[nx]|ut|v[at]|w[aivy])\b/i;
  const UK = /\b(?:uk|united kingdom|england|scotland|wales|london)\b/i;
  function place(s) {
    const t = clean(s);
    const words = new Set(norm(t).split(' ').filter((w) => w.length > 2 && !/^(?:area|greater|metropolitan|remote|hybrid|region|city)$/.test(w)));
    return { words, us: US.test(t), uk: UK.test(t) };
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
    const tech = TECH_JOB.test(o.jobTitle || '');
    const where = place(o.jobLocation);
    let best = null, bestScore = -Infinity;
    for (const r of rows || []) {
      if (!r || (!r.provider_id && !r.public_identifier)) continue;
      if (r.pending_invitation === true) continue;
      const head = clean(r.headline);
      const isNamed = !!want && norm(r.name).replace(/\s+(?:assoc|cipd|mba|phd|msc|bsc)\b.*$/, '') === want;
      const recruits = RECRUITER.test(head);
      if (!isNamed && !recruits) continue;
      if (NEVER.test(head) && !recruits) continue;
      if (LEFT.test(head) && !isNamed) continue;
      if (!o.filtered && !atEmployer(r, o.company)) continue;
      if (atAnother(r, o.company)) continue;
      let score = (isNamed ? 1000 : 0) + (recruits ? 10 : 0);
      if (tech) {
        if (TECH_DESK.test(head)) score += 6;
        if (NON_TECH_DESK.test(head)) score -= 8;
      }
      const there = place(r.location);
      if (where.us && there.us) score += 4;
      else if (where.uk && there.uk) score += 4;
      for (const w of where.words) if (there.words.has(w)) { score += 4; break; }
      if (/\b(?:senior|lead|principal)\b/i.test(head)) score += 1;
      if (/\b(?:head of|director|vp|vice president|chief)\b/i.test(head)) score -= 2;   // leads the team, rarely owns the req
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
      if (!LEADER.test(head) || NOT_LEADER_DESK.test(head) || NEVER.test(head) || LEFT.test(head)) continue;
      if (!o.filtered && !atEmployer(r, o.company)) continue;
      if (atAnother(r, o.company)) continue;
      let fit = 0;
      for (const w of stems(head)) if (job.has(w)) fit++;
      if (TECH_JOB.test(o.jobTitle || '') && /\b(?:engineering|technology|technical|it|delivery|operations|quality|platform|infrastructure|security|data|software)\b/i.test(head)) fit++;
      const top = TOP.test(head);
      if (!fit && !(o.small && top)) continue;
      let score = fit * 5 + (/\b(?:director|head of|manager)\b/i.test(head) ? 3 : 0) + (/\b(?:vp|vice president)\b/i.test(head) ? 2 : 0) + (top ? 1 : 0);
      if (score > bestScore) { best = r; bestScore = score; }
    }
    return best;
  }

  // ---- the words ----------------------------------------------------------

  const firstName = (n) => {
    const f = clean(n).split(' ')[0] || '';
    return /^[A-Za-z][A-Za-z'\-]+$/.test(f) ? f : '';
  };

  /** Under 300 characters, no dashes, nothing you did not give it. */
  function connectNote({ name, jobTitle, company, myName }) {
    const hi = firstName(name) ? 'Hi ' + firstName(name) + ',' : 'Hello,';
    const role = noDashes(jobTitle);
    const at = noDashes(company);
    const sign = firstName(myName);
    const parts = [
      hi + ' I have just applied for the ' + role + ' role at ' + at + '.',
      'I would value connecting, as I think my background fits what the team needs.',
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

  /** To someone you are already connected to. */
  function connectedMessage({ name, jobTitle, company, myName }) {
    const hi = firstName(name) ? 'Hi ' + firstName(name) + ',' : 'Hello,';
    const sign = firstName(myName);
    return [hi, 'I have just applied for the ' + noDashes(jobTitle) + ' role at ' + noDashes(company) + '.',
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
    if (status === 401) return 'Flow did not accept the API key. Save a new one from Flow, Settings, API Keys.';
    if (status === 403) return 'Flow refused: ' + (m || 'check that your Flow subscription is active and LinkedIn is connected in Flow') + '.';
    if (status === 423) return 'Flow\'s LinkedIn limit for now is used up' + (m ? ' (' + m.replace(/\.$/, '') + ')' : '') + '.';
    if (status === 429) return 'LinkedIn or Flow asked to slow down, so nothing was sent this time.';
    return 'Flow answered ' + status + (m ? ': ' + m.replace(/\.$/, '') : '') + '.';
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
    const warn = u.company_active === false ? 'your Flow subscription is not active'
      : u.linkedin_connected === false ? 'LinkedIn is not connected in Flow (Flow, Settings, Team)' : '';
    return { ok: true, who: clean(u.display_name || u.name || u.email || ''), warn };
  }

  async function companyId(call, company) {
    const rows = rowsOf(await call('GET', '/search/parameters?type=COMPANY&service=CLASSIC&limit=10&keywords=' + encodeURIComponent(clean(company))));
    const c = norm(company);
    const exact = rows.find((x) => norm(x.title) === c);
    return exact ? String(exact.id) : '';
  }

  // One search per job: the email step and the LinkedIn step share it.
  const found = new Map();

  /** The person for this job, searched once. { person, reason } */
  async function findPerson({ job, contact, fetchImpl, call }) {
    const jk = jobKey(job);
    if (found.has(jk)) return found.get(jk);
    const cfg = await loadConfig();
    call = call || client(cfg.apiKey, fetchImpl);
    const company = clean(job.company);
    const named = clean(contact && contact.contactName);
    const opts = { company, named, jobTitle: job.title, jobLocation: job.location, filtered: true };
    let out;
    const cid = await companyId(call, company);
    if (!cid) {
      // Without the employer's own LinkedIn page, only a named person found
      // with the company in their headline is safe to write to.
      if (named) {
        const r = await call('POST', '/search', { surface: 'classic', category: 'people', keywords: named + ' ' + company, limit: 10 });
        const p = pickPerson(rowsOf(r), Object.assign({}, opts, { filtered: false }));
        if (p) out = { person: p, role: 'recruiter' };
      }
      out = out || { person: null, reason: 'Flow could not match ' + company + ' to a LinkedIn company page.' };
    } else {
      const searches = [];
      if (named) searches.push(named);
      searches.push(TECH_JOB.test(job.title || '') ? 'technical recruiter' : 'recruiter', 'recruiter', 'talent acquisition');
      const seen = [];
      let total = 0;
      for (const keywords of [...new Set(searches)]) {
        const r = await call('POST', '/search', { surface: 'classic', category: 'people', keywords, company: cid, limit: 25 });
        const rows = rowsOf(r);
        seen.push(...rows);
        total = Math.max(total, Number((r && r.paging && r.paging.total_count_raw) || 0), rows.length);
        const p = pickPerson(rows, opts);
        if (p) { out = { person: p, role: 'recruiter' }; break; }
        // A small employer: LinkedIn returned everyone there, so another
        // wording of "recruiter" finds no one new.
        if (total && total <= 25) break;
      }
      if (!out) {
        const lead = pickLeader(seen, Object.assign({}, opts, { small: total <= 50 }));
        if (lead) out = { person: lead, role: 'hiring-manager' };
      }
      out = out || { person: null, reason: 'Flow found no recruiter or team lead at ' + company + ' on LinkedIn.' };
    }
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
      if (!leadId) return { email: '', reason: 'Flow did not keep ' + clean(person.name) + ' as a lead.' };
      let lead = await call('GET', '/leads/' + leadId);
      if (!lead.email && !lead.email_lookup_at) {
        for (let i = 0; i < 3; i++) {
          const r = await call('POST', '/lists/' + listId + '/enrich-emails', { limit: 100 });
          if (!r || !r.remaining) break;
        }
        lead = await call('GET', '/leads/' + leadId);
      }
      const email = clean(lead.email).toLowerCase();
      if (!email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return { email: '', person, reason: 'Flow has no email on record for ' + clean(person.name) + '.' };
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
  async function afterApplication({ job, contact, myName, fetchImpl } = {}) {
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
      const words = { name: p.name, jobTitle: job.title, company: job.company, myName };
      const connected = /FIRST|DISTANCE_1\b/i.test(String(p.network_distance || ''));
      const res = connected
        ? await call('POST', '/scheduled/messages', { items: [Object.assign({}, addr, { text: connectedMessage(words), target })] })
        : await call('POST', '/scheduled/invitations', { items: [Object.assign({}, addr, { note: connectNote(words), target })] });
      if (res && Array.isArray(res.failed) && res.failed.length) {
        const f = res.failed[0] || {};
        const m = clean((f.error && f.error.message) || f.message || 'Flow refused it');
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
      return { state: 'queued', message: what + entry.who + (entry.headline ? ' (' + entry.headline.slice(0, 80) + ')' : '') + ' is queued in Flow and goes out at a human pace.' };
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
      if (!isKey(c.apiKey)) status('Off: no Flow key saved.');
      else if (c.enabled === false) status('Key saved, switched off.');
      else status('On, ahead of Apollo: the recruiter is found for each job, emailed when the posting gives no address, and sent one LinkedIn note after the site confirms your application.', true);
    };
    $('flowSaveBtn').addEventListener('click', async () => {
      const k = clean($('flowApiKey') && $('flowApiKey').value);
      if (!isKey(k)) { status('That is not a Flow API key. It starts with flow_live_.', false); return; }
      status('Checking the key with Flow...');
      try {
        const t = await testKey(k);
        await saveConfig({ apiKey: k });
        await refresh();
        status('Saved. Flow account: ' + (t.who || 'connected') + '.' + (t.warn ? ' But ' + t.warn + ', so nothing sends yet.' : ''), !t.warn);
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

  const api = { afterApplication, findEmail, findPerson, pickPerson, pickLeader, connectNote, connectedMessage, atEmployer, isKey, isOn,
    loadConfig, saveConfig, clearKey, testKey, jobKey, noDashes, NOTE_MAX, LOG, KEY, LIST_NAME, _found: found };
  global.FlowLinkedIn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
