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
  const titleCase = (s) => String(s || '').replace(/\b[a-z]/g, (c) => c.toUpperCase());

  /** The job's country as LeadOcean wants it, or ''. */
  function countryCode(location) {
    const F = Flow();
    const where = F && F.placeOf ? F.placeOf(location) : { country: '' };
    const byName = ISO[clean(where.country).toLowerCase()];
    if (byName) return byName;
    const text = clean(location).toLowerCase();
    for (const name of Object.keys(ISO).sort((a, b) => b.length - a.length)) {
      if (name.length > 3 && new RegExp('(?:^|[^a-z])' + name + '(?![a-z])').test(text)) return ISO[name];
    }
    return '';
  }

  // What a recruiter is called, as a job title.
  const RECRUITER_TITLES = ['recruiter', 'talent acquisition', 'talent partner', 'sourcer', 'recruiting', 'recruitment', 'people partner'];
  const LEADER_TITLES = {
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
  const emailable = (r) => r.has_email && r.email_type !== 'personal' && !/^(?:invalid|bounced|undeliverable)$/i.test(r.email_status);

  const found = new Map();

  /**
   * Who to write to for this job, or { person: null, reason }.
   * 1. The person the posting names, at the employer.
   * 2. Recruiters there in the job's country, ranked by desk.
   * 3. Recruiters there anywhere.
   * 4. Nobody recruits there: the lead of the job's own area.
   * Each step runs only when the one before found nobody.
   */
  async function findPerson({ job, contact, domain, fetchImpl, call } = {}) {
    const F = Flow();
    if (!F || !F.pickPerson) return { person: null, reason: 'The LinkedIn ranking is not loaded.' };
    const jk = jobKey(job);
    if (found.has(jk)) return found.get(jk);
    const cfg = await loadConfig();
    call = call || client(cfg.apiKey, fetchImpl);
    const company = clean(job && job.company);
    const d = clean(domain).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    // The employer by its own domain when we have it; by its exact name
    // otherwise, never a phrase match ("Meta" is not "Metabase").
    const at = d ? { domain: d } : { companyName: '[' + company + ']' };
    const named = clean(contact && contact.contactName);
    const opts = { company, named, jobTitle: job.title, jobLocation: job.location, filtered: true };
    const cc = countryCode(job.location);
    const search = async (params) => {
      const r = await call('/v1/people/search', Object.assign({ slim: true }, at, params));
      return (Array.isArray(r.data) ? r.data : []).map(toRow).filter((x) => x.name && x.public_identifier);
    };
    const best = (rows, pick, extra) => {
      const o = Object.assign({}, opts, extra || {});
      return pick(rows.filter(emailable), o) || pick(rows, o);
    };
    let out;
    const seen = [];
    if (named) {
      const rows = await search({ q: named, limit: 5 });
      const want = named.toLowerCase();
      const p = rows.find((r) => r.name.toLowerCase() === want);
      if (p) out = { person: p, role: /recruit|talent|sourc|people/i.test(p.title) ? 'recruiter' : 'hiring-manager' };
    }
    if (!out && cc) {
      const rows = await search({ title: RECRUITER_TITLES, country: cc, limit: 10 });
      seen.push(...rows);
      const p = best(rows, F.pickPerson);
      if (p) out = { person: p, role: 'recruiter', pool: rows };
    }
    if (!out) {
      const rows = await search({ title: RECRUITER_TITLES, limit: 15 });
      seen.push(...rows);
      const p = best(rows, F.pickPerson);
      if (p) out = { person: p, role: 'recruiter', pool: rows };
    }
    if (!out && F.pickLeader) {
      const desk = F.deskOfJob ? F.deskOfJob(job.title) : 'other';
      const rows = await search(Object.assign({ title: LEADER_TITLES[desk] || LEADER_TITLES.other, limit: 10 }, cc ? { country: cc } : {}));
      const p = best(rows.concat(seen), F.pickLeader, { small: rows.length + seen.length <= 5 });
      if (p) out = { person: p, role: 'hiring-manager' };
    }
    out = out || { person: null, reason: 'LeadOcean holds no recruiter or team lead at ' + company + '.' };
    found.set(jk, out);
    return out;
  }

  /**
   * The person and their work email for this job.
   * { email, person, name, headline, role, verified, status } or { email: '', reason, person? }.
   */
  async function findEmail(args = {}) {
    const out = await findEmailInner(args);
    if (out && out.reason !== 'off') {
      await note(args.job, out.email
        ? 'Found ' + out.name + (out.headline ? ' (' + clean(out.headline).slice(0, 60) + ')' : '') + ' and their work email' + (out.verified ? ', checked.' : ', not checked, so you see it first.')
        : (out.person ? 'Found ' + out.person.name + ' for the LinkedIn note. ' : '') + (out.reason || 'Nobody found.'), !!(out.email || out.person));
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
      await note(job, got.person ? 'Found ' + got.person.name + (got.person.headline ? ' (' + clean(got.person.headline).slice(0, 60) + ')' : '') + ' for the LinkedIn note.' : (got.reason || 'Nobody found.'), !!got.person);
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

  async function findEmailInner({ job, contact, domain, fetchImpl } = {}) {
    if (!(await isOn())) return { email: '', reason: 'off' };
    if (!job || !clean(job.company)) return { email: '', reason: 'No employer to search.' };
    const cfg = await loadConfig();
    const call = client(cfg.apiKey, fetchImpl);
    try {
      const got = await findPerson({ job, contact, domain, call });
      if (!got.person) return { email: '', reason: got.reason };
      const F = Flow();
      const want = clean(domain).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
      const opts = { company: clean(job.company), named: '', jobTitle: job.title, jobLocation: job.location, filtered: true };
      // The first choice, then up to two more recruiters from the same
      // search: one whose address turns out to be unusable does not end it.
      const tried = [];
      let person = got.person, why = '';
      for (let n = 0; n < 3 && person; n++) {
        tried.push(person);
        if (!person.has_email || !person.person_id) why = 'LeadOcean has no email on record for ' + person.name + '.';
        else {
          const r = await call('/v2/people/email/work', { contact_id: person.person_id });
          const rec = r && r.data;
          const email = clean(rec && rec.email).toLowerCase();
          const host = email.split('@')[1] || '';
          // AT THE EMPLOYER'S OWN DOMAIN, OR NOT AT ALL. The "current work
          // email" of a Stripe recruiter came back at a bank she had left
          // (10 Nov). A note about your Stripe application sent there
          // reaches nobody, or the wrong company.
          const homes = [want, person.domain].filter(Boolean);
          const theirs = homes.some((h) => host === h || host.endsWith('.' + h));
          if (!email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) why ='LeadOcean has no checked work email for ' + person.name + '.';
          else if (!theirs) why = 'The address LeadOcean holds for ' + person.name + ' is at another employer (' + host + '), so it was not used.';
          else {
            const status = clean(rec.status);
            // Sent unseen only when the address was checked: LeadOcean sent
            // to it and it was accepted, or the mailbox was confirmed on a
            // catch-all domain. A plain catch-all cannot be checked, so you
            // see it first.
            const verified = status === 'verified' || status === 'catch_all_valid';
            await remember(job, person, got.role, email);
            return { email, person, role: got.role || 'recruiter', name: person.name, headline: person.headline, personal: false, verified, status };
          }
        }
        const rest = (got.pool || []).filter((x) => !tried.includes(x) && emailable(x));
        person = rest.length && F && F.pickPerson ? F.pickPerson(rest, opts) : null;
      }
      // No usable address: the first choice still gets the LinkedIn note.
      await remember(job, got.person, got.role);
      return { email: '', person: got.person, reason: why };
    } catch (e) {
      return { email: '', reason: clean(e && e.message) };
    }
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

  const api = { findEmail, findPerson, ensurePerson, activity, ACTIVITY, personFor, toRow, countryCode, isKey, isOn, loadConfig, saveConfig, clearKey, testKey, jobKey,
    RECRUITER_TITLES, LEADER_TITLES, KEY, FOUND, _found: found };
  global.LeadOcean = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
