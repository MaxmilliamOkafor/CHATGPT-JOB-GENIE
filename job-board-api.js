/* Job board APIs -- the boards' own, not Google's index.
 *
 * Greenhouse, Lever and Ashby each publish an unauthenticated job-board
 * API. A Google search of site:greenhouse.io returns whatever Google
 * happens to have crawled, clustered and capped; the board's own
 * endpoint returns every live posting, with its real posted date.
 *
 *   https://boards-api.greenhouse.io/v1/boards/<token>/jobs?content=true
 *   https://api.lever.co/v0/postings/<company>?mode=json
 *   https://api.ashbyhq.com/posting-api/job-board/<token>
 *
 * The one thing they need is the COMPANY, which is the part a keyword
 * search is actually good at finding. So Google is used once to discover
 * which companies exist, their tokens are kept, and the daily run is
 * API calls that return everything.
 *
 * Rippling has no equivalent public endpoint, so it is not here. Those
 * postings stay on the search path.
 *
 * WHAT IS AND IS NOT VERIFIED. Every URL shape and response field below
 * is from the published documentation. NONE of it has been checked
 * against a live response: this sandbox cannot reach those hosts. The
 * parsers therefore read several spellings of each field and drop a
 * record they cannot make sense of rather than inventing one, and
 * parseJobs reports what it could not read.
 *
 * Pure functions, no network. The caller fetches; this builds the URLs
 * and reads the replies.
 */
(function (root) {
  'use strict';

  const BOARDS = {
    greenhouse: {
      label: 'Greenhouse',
      // boards.greenhouse.io/acme/jobs/123, job-boards.greenhouse.io/acme/jobs/123,
      // job-boards.eu.greenhouse.io/acme/jobs/123 (European accounts),
      // and the embedded form, which carries the token in ?for=
      token: [
        /(?:job-)?boards\.(?:eu\.)?greenhouse\.io\/embed\/job_app\?[^#]*\bfor=([A-Za-z0-9_-]+)/i,
        /(?:job-)?boards\.(?:eu\.)?greenhouse\.io\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
      ],
      // European accounts answer on their own address, like Lever's.
      api: (t, eu) => 'https://boards-api.' + (eu ? 'eu.' : '') + 'greenhouse.io/v1/boards/' + encodeURIComponent(t) + '/jobs?content=true',
      skip: ['embed'],
    },
    lever: {
      label: 'Lever',
      token: [/jobs\.(?:eu\.)?lever\.co\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i],
      // European Lever accounts (jobs.eu.lever.co) live on api.eu.lever.co;
      // asked on the US address they returned nothing.
      api: (t, eu) => 'https://api.' + (eu ? 'eu.' : '') + 'lever.co/v0/postings/' + encodeURIComponent(t) + '?mode=json',
      skip: [],
    },
    ashby: {
      label: 'Ashby',
      token: [/jobs\.ashbyhq\.com\/([A-Za-z0-9_.-]+)(?:\/|$|\?)/i],
      api: (t) => 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(t),
      skip: [],
    },
    // WORKDAY. Most large employers (Salesforce, NVIDIA, Mastercard, Dell)
    // post here, one careers site per employer:
    //   nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/...
    //   wd3.myworkdaysite.com/en-US/recruiting/acme/Careers/job/...
    // The site answers its own careers page at /wday/cxs/<tenant>/<site>:
    // POST .../jobs lists postings (20 at a time, searchable), GET
    // .../job/<path> is one posting with its description. The token is
    // "<host>/<tenant>/<site>", everything needed to ask it.
    workday: {
      label: 'Workday',
      token: [],
      api: (t) => { const w = workdayParts(t); return w ? 'https://' + w.host + '/wday/cxs/' + encodeURIComponent(w.tenant.replace(/-/g, '_')) + '/' + encodeURIComponent(w.site) + '/jobs' : ''; },
      skip: [],
      post: true,
    },
  };

  const WD_SKIP = /^(?:wday|job|jobs|login|apply|details|userhome|en|search)$/i;
  /** { host, tenant, site } from a Workday token or any Workday URL. */
  function workdayParts(v) {
    const raw = String(v || '').trim();
    if (!raw) return null;
    let host, parts;
    if (/^https?:\/\//i.test(raw)) {
      let u;
      try { u = new URL(raw); } catch (_) { return null; }
      host = u.hostname.toLowerCase();
      parts = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (_) { return x; } });
      if (/^[a-z]{2}(?:-[A-Za-z]{2,4})?$/.test(parts[0] || '')) parts.shift();
      if (parts[0] === 'wday' && parts[1] === 'cxs') parts = parts.slice(2);
      else if (/\.myworkdayjobs\.com$/.test(host)) parts = [host.split('.')[0]].concat(parts);
      else if (parts[0] === 'recruiting') parts = parts.slice(1);
    } else {
      parts = raw.split('/');
      host = String(parts.shift() || '').toLowerCase();
    }
    if (!/^(?:[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com|wd\d+\.myworkdaysite\.com)$/.test(host)) return null;
    const tenant = String(parts[0] || '').toLowerCase();
    const site = String(parts[1] || '');
    if (!/^[a-z0-9_-]+$/i.test(tenant) || !/^[A-Za-z0-9_.-]+$/.test(site) || WD_SKIP.test(site)) return null;
    return { host, tenant, site, token: host + '/' + tenant + '/' + site };
  }
  /** The posting's own page, from the path the list gives ("/job/Dublin/Title_R1"). */
  function workdayPostingUrl(token, externalPath) {
    const w = workdayParts(token);
    const path = String(externalPath || '');
    if (!w || !/^\/job\//.test(path)) return '';
    return 'https://' + w.host + (/myworkdaysite/.test(w.host) ? '/recruiting/' + w.tenant : '') + '/' + w.site + path;
  }
  /** The posting's description, as the site serves it. */
  function workdayDetailUrl(token, externalPath) {
    const w = workdayParts(token);
    const path = String(externalPath || '');
    if (!w || !/^\/job\//.test(path)) return '';
    return 'https://' + w.host + '/wday/cxs/' + encodeURIComponent(w.tenant.replace(/-/g, '_')) + '/' + encodeURIComponent(w.site) + path;
  }
  /** "Posted Today", "Posted 3 Days Ago", "Posted 30+ Days Ago", as a date. */
  function workdayPosted(text, now) {
    const t = String(text || '').toLowerCase();
    const n = Number(now) || Date.now();
    const day = 86400000;
    if (/today|heute|aujourd|hoy|oggi|vandaag|hoje|dzisiaj/.test(t)) return new Date(n).toISOString();
    if (/yesterday|gestern|hier\b|ayer|ieri|gisteren|ontem|wczoraj/.test(t)) return new Date(n - day).toISOString();
    const m = t.match(/(\d+)\s*\+?\s*(?:days?|tagen?|jours?|d[ií]as|giorni|dagen|dias|dni)/);
    if (m) return new Date(n - (Number(m[1]) + (/\+/.test(t) ? 1 : 0)) * day).toISOString();
    return '';
  }

  function boardOf(url) {
    const u = String(url || '');
    if (/(?:job-)?boards\.(?:eu\.)?greenhouse\.io/i.test(u)) return 'greenhouse';
    if (/jobs\.(?:eu\.)?lever\.co/i.test(u)) return 'lever';
    if (/jobs\.ashbyhq\.com/i.test(u)) return 'ashby';
    if (/\.myworkdayjobs\.com|\.myworkdaysite\.com/i.test(u)) return 'workday';
    return '';
  }

  /**
   * The company's board token, from any posting URL on that board.
   * Returns { board, token } or null.
   */
  function tokenFromUrl(url) {
    const u = String(url || '');
    const board = boardOf(u);
    if (!board) return null;
    if (board === 'workday') { const w = workdayParts(u); return w ? { board, token: w.token } : null; }
    for (const re of BOARDS[board].token) {
      const m = u.match(re);
      if (!m || !m[1]) continue;
      const token = m[1];
      // "embed" is a path segment on Greenhouse, never a company.
      if (BOARDS[board].skip.indexOf(token.toLowerCase()) !== -1) continue;
      const eu = board === 'lever' ? /jobs\.eu\.lever\.co/i.test(u) : board === 'greenhouse' && /boards\.eu\.greenhouse\.io/i.test(u);
      return eu ? { board, token, eu: true } : { board, token };
    }
    return null;
  }

  // A POSTING IS NOT A BOARD.
  //
  // jobs.lever.co/acme is the company's careers page; jobs.lever.co/acme/123
  // is a job. Only the second one can be applied to, and a queue full of
  // the first is a queue full of dead ends.
  const POSTING_PATH = {
    greenhouse: /^\/[A-Za-z0-9_-]+\/jobs\/\d+/i,
    lever: /^\/[A-Za-z0-9_-]+\/[A-Za-z0-9-]{6,}/i,
    ashby: /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9-]{6,}/i,
    workday: /\/job\/[^/]+/i,
  };

  function isPostingUrl(url) {
    const board = boardOf(url);
    if (!board) return false;
    let path;
    try { path = new URL(String(url)).pathname; } catch (_) { return false; }
    if (/^\/embed\//i.test(path)) return false;
    return POSTING_PATH[board].test(path);
  }

  /**
   * One spelling per posting, so the same job seen three times is queued
   * once. http and https, a trailing slash, and the tracking parameters
   * the boards hang off shared links are all the same posting.
   */
  const TRACKING = /^(?:gh_src|gh_jid|utm_[a-z]+|ref|source|lever-source(?:\[\])?|ashby_jid)$/i;

  function canonicalPostingUrl(url) {
    let u;
    try { u = new URL(String(url)); } catch (_) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    u.protocol = 'https:';
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING.test(key)) u.searchParams.delete(key);
    }
    u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString();
  }

  /**
   * Real postings out of whatever links a page happened to carry.
   *
   * Search engines wrap results in their own redirector, so a link is
   * unwrapped before it is judged: google.com/url?q=<the real one> is
   * the real one.
   */
  function unwrapRedirect(url) {
    let u;
    try { u = new URL(String(url)); } catch (_) { return String(url || ''); }
    // DuckDuckGo's results link through duckduckgo.com/l/?uddg=<address>.
    for (const key of ['q', 'url', 'u', 'uddg', 'target', 'r']) {
      const v = u.searchParams.get(key);
      if (v && /^https?:\/\//i.test(v)) return v;
    }
    // Bing's link through bing.com/ck/a?...&u=a1<the address in base64>.
    const b = u.searchParams.get('u');
    if (b && /^a1[A-Za-z0-9_-]+=*$/.test(b) && /(^|\.)bing\.com$/i.test(u.hostname)) {
      try {
        const s = b.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const text = typeof atob === 'function' ? atob(s + '==='.slice((s.length + 3) % 4))
          : Buffer.from(s, 'base64').toString('binary');
        if (/^https?:\/\//i.test(text)) return text;
      } catch (_) { /* not an address */ }
    }
    return u.toString();
  }

  /**
   * Every posting in a file of any shape: a scraper's export, a page of
   * results saved as text, a list pasted from anywhere. Addresses are
   * read wherever they are, including inside another link
   * (google.com/url?q=, duckduckgo.com/l/?uddg=) or written %3A%2F%2F.
   */
  // A comma ends an address here: in a CSV it is the next cell.
  const _ANY_URL = /https?:\/\/[^\s"'<>|\\,]+/gi;
  function postingsInText(text) {
    const raw = String(text || '');
    const found = raw.match(_ANY_URL) || [];
    let decoded = '';
    try { decoded = decodeURIComponent(raw.replace(/%(?![0-9a-f]{2})/gi, '%25')); } catch (_) { decoded = raw.replace(/%3A/gi, ':').replace(/%2F/gi, '/'); }
    if (decoded !== raw) found.push.apply(found, decoded.match(_ANY_URL) || []);
    // A posting needs nothing after its path; what a search engine or a
    // wrapper left there (&rut=, &sa=) would make one job look like two.
    const seen = new Set();
    return harvestPostings(found.map((x) => x.replace(/[),.;\]]+$/, ''))).filter((j) => {
      try { const u = new URL(j.url); u.search = ''; j.url = u.toString(); } catch (_) { return false; }
      const k = j.url.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function harvestPostings(urls) {
    const seen = new Set();
    const out = [];
    for (const raw of Array.isArray(urls) ? urls : []) {
      const url = canonicalPostingUrl(unwrapRedirect(raw));
      if (!url || !isPostingUrl(url)) continue;
      const key = url.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const hit = tokenFromUrl(url);
      out.push({ url, board: (BOARDS[hit && hit.board] || {}).label || '',
        company: (hit && hit.token) || '' });
    }
    return out;
  }

  /**
   * Every distinct company across a list of posting URLs.
   *
   * This is the whole point of the Google pass: one run over yesterday's
   * search results yields the boards worth polling every day after.
   */
  function harvestTokens(urls) {
    const seen = new Set();
    const out = [];
    for (const url of Array.isArray(urls) ? urls : []) {
      const hit = tokenFromUrl(url);
      if (!hit) continue;
      const key = hit.board + ':' + hit.token.toLowerCase() + (hit.eu ? ':eu' : '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(hit);
    }
    return out;
  }

  function apiUrlFor(board, token, eu) {
    const b = BOARDS[board];
    if (!b || !String(token || '').trim()) return '';
    return b.api(String(token).trim(), !!eu);
  }

  function _text(v) {
    // A field that is absent reads as blank, never as "false" or "true"
    // (an empty `a && b` chain yields false).
    if (v == null || typeof v === 'boolean') return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'object') return _text(v.name || v.text || v.label || v.location || '');
    return String(v).trim();
  }

  // Greenhouse returns the description as escaped HTML. A filter asking
  // whether the posting says "visa sponsorship" should not be defeated
  // by a <strong> in the middle of it.
  function _strip(s) {
    return String(s || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(?:nbsp|amp|lt|gt|quot|#39|#x27);/gi, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function _iso(v) {
    if (v == null || v === '') return '';
    // Lever gives epoch milliseconds; the others give ISO strings.
    const d = typeof v === 'number' ? new Date(v) : new Date(String(v));
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  }

  /**
   * One board's reply, as a flat list.
   *
   * Returns { jobs, skipped }. A record with no title or no URL is
   * skipped and counted rather than emitted half-formed: a CSV row that
   * links nowhere is worse than one fewer row.
   */
  function parseJobs(board, payload, token, opts) {
    if (board === 'workday') return parseWorkday(payload, token, opts);
    const label = (BOARDS[board] || {}).label || board;
    const company = String(token || '').trim();
    let rows = [];
    if (Array.isArray(payload)) rows = payload;                       // Lever
    else if (payload && Array.isArray(payload.jobs)) rows = payload.jobs;  // Greenhouse, Ashby
    else if (payload && Array.isArray(payload.results)) rows = payload.results;

    const jobs = [];
    let skipped = 0;
    for (const r of rows) {
      if (!r || typeof r !== 'object') { skipped++; continue; }
      const title = _text(r.title || r.text || r.name);
      const url = _text(r.absolute_url || r.hostedUrl || r.jobUrl || r.applyUrl || r.url);
      if (!title || !/^https?:\/\//i.test(url)) { skipped++; continue; }
      // EVERY PLACE THE JOB IS OFFERED. Lever lists them in allLocations,
      // Ashby in secondaryLocations, Greenhouse in offices; only the first
      // was read, so "Berlin, also London" never matched London.
      const places = [];
      const addPlace = (v) => { const t = _text(v); if (t && places.indexOf(t) === -1) places.push(t); };
      addPlace(r.location || (r.categories && r.categories.location) || r.locationName);
      for (const x of (r.categories && Array.isArray(r.categories.allLocations) ? r.categories.allLocations : [])) addPlace(x);
      for (const x of (Array.isArray(r.secondaryLocations) ? r.secondaryLocations : [])) addPlace(x && (x.location || x.locationName || x));
      for (const x of (Array.isArray(r.offices) ? r.offices : [])) { addPlace(x && x.name); addPlace(x && x.location); }
      const country = r.address && r.address.postalAddress && r.address.postalAddress.addressCountry;
      if (country) addPlace(country);
      const workplace = String(r.workplaceType || '').toLowerCase();
      jobs.push({
        board: label,
        company,
        title,
        location: _text(r.location || (r.categories && r.categories.location) || r.locationName
          || (Array.isArray(r.offices) && r.offices[0] && r.offices[0].name)),
        department: _text(r.department || (r.categories && r.categories.team)
          || (Array.isArray(r.departments) && r.departments[0] && r.departments[0].name)),
        locations: places,
        // The boards say so themselves: Ashby's isRemote and workplaceType,
        // Lever's workplaceType. The word "remote" in a location is the
        // fallback, not the only test.
        remote: r.isRemote === true || r.remote === true || workplace === 'remote'
          || places.some((p) => /\bremote\b/i.test(p)),
        // WHEN IT WAS POSTED, NOT WHEN IT WAS LAST TOUCHED. Greenhouse's
        // updated_at moves every time an employer edits or re-saves a
        // listing, so a job posted weeks ago read as new every day and
        // passed "last 24 hours" again. first_published is the real date;
        // updated_at is used only when a board gives nothing else.
        postedAt: _iso(r.first_published || r.published_at || r.publishedAt || r.publishedDate
          || r.createdAt || r.created_at || r.updated_at || r.updatedAt),
        id: _text(r.id || r.jobId),
        url,
        // Everything a filter can be asked about, in one field. Kept off
        // CSV_COLUMNS on purpose: a job description in a spreadsheet
        // cell is not something anyone reads, but "must mention visa
        // sponsorship" is a question only the description can answer.
        text: _strip([title, places.join(' '), _text(r.department),
          r.content || r.descriptionPlain || r.description || r.descriptionHtml || '']
          .filter(Boolean).join(' ')).slice(0, 20000),
      });
    }
    return { jobs, skipped };
  }

  // A Workday list: titles, places and how long ago, no descriptions
  // (fillWorkday in daily-job-fetch.js reads those for the jobs that
  // match). opts.places: the countries the list was narrowed to, for a
  // job that says only "3 Locations".
  function parseWorkday(payload, token, opts) {
    const o = opts || {};
    const w = workdayParts(token);
    const rows = payload && Array.isArray(payload.jobPostings) ? payload.jobPostings : [];
    const jobs = [];
    let skipped = 0;
    const company = String(o.company || '').trim() || (w ? w.tenant : String(token || ''));
    for (const r of rows) {
      const title = _text(r && r.title);
      const url = workdayPostingUrl(token, r && r.externalPath);
      if (!title || !url) { skipped++; continue; }
      const where = _text(r.locationsText);
      const many = /^\d+\s+\S+$/.test(where) && !/[,]/.test(where);   // "3 Locations", "3 Standorte"
      const places = many ? (o.places || []).slice() : (where ? [where] : []);
      const remote = /\bremote\b|home[- ]based/i.test(_text(r.remoteType) + ' ' + where);
      jobs.push({
        board: 'Workday', company, title, location: many ? '' : where, department: '', locations: places, remote,
        postedAt: workdayPosted(r.postedOn, o.now), id: _text((Array.isArray(r.bulletFields) && r.bulletFields[0]) || ''),
        url, wdPath: String(r.externalPath), wdToken: w ? w.token : String(token || ''),
        // No description yet: an unknown, not the title (fillWorkday).
        text: '',
      });
    }
    return { jobs, skipped, total: Number(payload && payload.total) || 0 };
  }

  /** One Workday posting's reply, folded into the job from the list. */
  function workdayDetail(job, payload) {
    const p = (payload && payload.jobPostingInfo) || null;
    if (!p) return job;
    const out = Object.assign({}, job);
    const locs = [_text(p.location)].concat(Array.isArray(p.additionalLocations) ? p.additionalLocations.map(_text) : []).filter(Boolean);
    const country = _text(p.country && (p.country.descriptor || p.country));
    if (locs.length) { out.location = locs[0]; out.locations = locs.concat(country ? [country] : []); }
    if (_text(p.remoteType) && /remote/i.test(_text(p.remoteType))) out.remote = true;
    const started = _iso(p.startDate);
    if (started) out.postedAt = started;
    const name = _text(payload.hiringOrganization && payload.hiringOrganization.name);
    if (name && name.length < 120) out.company = out.company && !/^[a-z0-9-]+$/.test(out.company) ? out.company : name;
    out.text = _strip([out.title, out.locations.join(' '), _text(p.timeType), p.jobDescription || ''].join(' ')).slice(0, 20000);
    out.described = true;
    return out;
  }

  function _csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const CSV_COLUMNS = ['board', 'company', 'title', 'location', 'department',
    'remote', 'postedAt', 'id', 'url'];

  function toCsv(jobs) {
    const rows = (Array.isArray(jobs) ? jobs : [])
      .map((j) => CSV_COLUMNS.map((c) => _csvCell(j[c])));
    return [CSV_COLUMNS.join(',')].concat(rows.map((r) => r.join(',')))
      .join('\r\n') + '\r\n';
  }

  /**
   * A CSV that Ultimate Web Scraper can actually import.
   *
   * Its importer tokenises every row with
   *
   *   /(".*?"|[^",\s]+)(?=\s*,|\s*$)/g
   *
   * which understands neither a doubled "" escape nor a space inside an
   * unquoted field. Our ordinary CSV has both, in the query column, so
   * the columns misalign: fed the 114-search export, the importer
   * decided the QUERY column held the URLs and imported 36 fragments.
   *
   * So this writer never produces anything that tokeniser can trip on.
   * No commas, no quotes, no spaces in any cell; the URL goes first and
   * is the only field that can look like a URL, so the column detector
   * cannot pick anything else. A URL carrying one of those characters is
   * percent-encoded rather than dropped.
   *
   * Checked against a copy of the importer's own parser, not by eye.
   */
  function _scraperCell(v) {
    const s = String(v == null ? '' : v)
      .replace(/[",]/g, ' ')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '');
    return s || '-';
  }

  function _scraperUrl(url) {
    const u = String(url == null ? '' : url).trim();
    if (!/^https?:\/\//i.test(u)) return '';
    return u.replace(/,/g, '%2C').replace(/"/g, '%22').replace(/\s/g, '%20');
  }

  function toScraperCsv(rows, columns) {
    const cols = ['url'].concat((Array.isArray(columns) ? columns : [])
      .filter((c) => c && c !== 'url'));
    const out = [cols.join(',')];
    for (const r of Array.isArray(rows) ? rows : []) {
      const url = _scraperUrl(r && r.url);
      if (!url) continue;                     // a row with no URL is not a row
      out.push(cols.map((c) => (c === 'url' ? url : _scraperCell(r[c]))).join(','));
    }
    return out.join('\r\n') + '\r\n';
  }

  /** Newest first, and one row per posting URL. */
  function dedupe(jobs) {
    const seen = new Set();
    const out = [];
    for (const j of Array.isArray(jobs) ? jobs : []) {
      const key = String(j && j.url || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(j);
    }
    out.sort((a, b) => String(b.postedAt || '').localeCompare(String(a.postedAt || '')));
    return out;
  }

  /** Postings first seen within the last `hours`, by the board's own date. */
  function since(jobs, hours, now) {
    const cutoff = (now ? now.getTime() : Date.now()) - Math.max(0, Number(hours) || 0) * 3600000;
    return (Array.isArray(jobs) ? jobs : []).filter((j) => {
      if (!j || !j.postedAt) return false;       // no date is not "recent"
      const t = new Date(j.postedAt).getTime();
      return !Number.isNaN(t) && t >= cutoff;
    });
  }

  // The page's "Posted" dropdown, in hours. "Older than" is a way of
  // reading Google's index and means nothing to a board that returns
  // every live posting, so it cuts nothing.
  const WINDOW_HOURS = {
    '1hour': 1, '4hours': 4, '8hours': 8, '12hours': 12,
    '24hours': 24, '48hours': 48, '72hours': 72, week: 168, month: 720,
  };

  function hoursFor(timeFilter) {
    return WINDOW_HOURS[timeFilter] || 0;        // 0 means no cut
  }

  /** The same dropdown applied to a list, with "all time" left alone. */
  function recentOnly(jobs, timeFilter, now) {
    const hours = hoursFor(timeFilter);
    if (!hours) return Array.isArray(jobs) ? jobs.slice() : [];
    return since(jobs, hours, now);
  }

  // ONE PASS, ONE ALLOCATION.
  //
  // This lowercased, then stripped punctuation, then collapsed runs of
  // whitespace: three walks of the string and three copies of it, for
  // every posting. Whitespace is already outside the kept set, so a
  // single "runs of anything not kept become one space" does the same
  // job, and the patterns carry /i instead of the string being lowered.
  function _norm(s) {
    return String(s == null ? '' : s).replace(/[^A-Za-z0-9+#.-]+/g, ' ').trim();
  }

  function _esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /**
   * Whether a field contains any of these phrases as whole words.
   *
   * Word-bounded so "Data" does not match "Datadog", and a trailing "s"
   * is allowed so "Analyst" finds "Analysts". An empty list is not a
   * filter, so everything passes.
   */
  // COMPILED ONCE, NOT ONCE PER JOB.
  //
  // This built a fresh RegExp inside the loop, so a hundred keywords
  // against two thousand postings compiled two hundred thousand
  // identical patterns -- the single slowest thing in a fetch. The
  // pattern for a phrase never changes, so it is built once and kept.
  const _reCache = new Map();
  const _RE_CACHE_MAX = 2000;

  function _phraseRe(phrase) {
    let re = _reCache.get(phrase);
    if (!re) {
      re = new RegExp('(?<![\\w-])' + _esc(phrase) + 's?(?![\\w-])', 'i');
      // A keyword list is small and stable; this only grows if something
      // feeds it unbounded input, and then it starts over rather than
      // holding the lot.
      if (_reCache.size >= _RE_CACHE_MAX) _reCache.clear();
      _reCache.set(phrase, re);
    }
    return re;
  }

  /**
   * A whole phrase list as ONE pattern.
   *
   * "does any of these hundred keywords appear" was a hundred separate
   * scans of the same description. An alternation answers it in one,
   * and the engine's own prefix search is far better at skipping than a
   * JavaScript loop is.
   *
   * Returns null for an empty list, which means "no filter".
   */
  function _compileAny(phrases) {
    const list = (Array.isArray(phrases) ? phrases : []).map(_norm).filter(Boolean);
    if (!list.length) return null;
    if (list.length === 1) return _phraseRe(list[0]);
    const key = '\u0000any\u0000' + list.join('\u0000');
    let re = _reCache.get(key);
    if (!re) {
      re = new RegExp('(?<![\\w-])(?:' + list.map(_esc).join('|') + ')s?(?![\\w-])', 'i');
      if (_reCache.size >= _RE_CACHE_MAX) _reCache.clear();
      _reCache.set(key, re);
    }
    return re;
  }

  /** Each phrase separately, for "all of these must appear". */
  function _compileEach(phrases) {
    return (Array.isArray(phrases) ? phrases : []).map(_norm).filter(Boolean).map(_phraseRe);
  }

  function _anyOn(hay, re) {
    if (!re) return true;
    return !!hay && re.test(hay);
  }

  function matchesAny(field, phrases) {
    const re = _compileAny(phrases);
    return re ? _anyOn(_norm(field), re) : true;
  }

  // ── THE SAME JOB, HOWEVER IT IS WORDED ────────────────────────────────
  // "Third-Party Risk" and "Third Party Risk", "Risk & Compliance" and
  // "Risk and Compliance", "Analyst, Third-Party Risk" and "Third Party
  // Risk Analyst" are the same job. A posting counts when every word of a
  // keyword is in its title, in any order; written-out forms of the usual
  // acronyms count; and Manager, Head, Lead and Director are one level of
  // the same role, as are Analyst and Specialist.
  const _FAMILY = { head: 'manager', lead: 'manager', director: 'manager', manager: 'manager', specialist: 'analyst', analyst: 'analyst' };
  const _LONG = [
    [/\bgovernance,? risk,? (?:and |& )?compliance\b/g, ' grc '],
    [/\bthird[- ]party risk management\b/g, ' tprm third party risk '],
    [/\b3rd[- ]party\b/g, ' third party '],
    [/\bartificial intelligence\b/g, ' ai '],
    [/\binfo ?sec\b/g, ' information security '],
    [/\bcyber[- ]?security\b/g, ' cyber security '],
  ];
  function _words(s) {
    let t = ' ' + String(s == null ? '' : s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9+#]+/g, ' ') + ' ';
    for (const [re, to] of _LONG) t = t.replace(re, to);
    return t.split(' ').filter(Boolean).map((w) => _FAMILY[w] || w.replace(/(?<=[a-z]{3})s$/, ''));
  }
  const _STOP = new Set(['and', 'of', 'the', 'for', 'in', 'a', 'an', 'to', 'with']);
  function _compileTitles(phrases) {
    const list = (Array.isArray(phrases) ? phrases : []).map((p) => _words(p).filter((w) => !_STOP.has(w))).filter((w) => w.length);
    if (!list.length) return null;
    // Another kind of job named in the title: "Engineering Manager, Risk
    // Platform" has both words of "Risk Manager" and is not that job. The
    // keyword as a phrase still counts ("Security Compliance Engineer").
    const OTHER_JOB = /\b(?:engineer(?:ing)?|developer|designer|design|sales|account executive|recruit\w*|marketing|nurse|driver|chef|teacher|software|frontend|backend|scientist|architect|devops|sre|support|customer success|product designer)\b/;
    // Indexed by each keyword's first word, so a title is only checked
    // against keywords it could match: a thousand keywords stay fast.
    const byFirst = new Map();
    for (const need of list) { const k = need[0]; if (!byFirst.has(k)) byFirst.set(k, []); byFirst.get(k).push(need); }
    return (title) => {
      const words = _words(title);
      const line = ' ' + words.join(' ') + ' ';
      const have = new Set(words);
      const candidates = [];
      for (const w of have) { const hit = byFirst.get(w); if (hit) candidates.push.apply(candidates, hit); }
      return candidates.some((need) => {
        if (line.indexOf(' ' + need.join(' ') + ' ') !== -1) return true;
        if (!need.every((w) => have.has(w))) return false;
        // Read on the title's own words: "Sales" trimmed to "sale" must still read as sales.
        const rest = String(title || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').split(' ')
          .filter((w) => w && need.indexOf(_words(w)[0]) === -1).join(' ');
        return !OTHER_JOB.test(rest);
      });
    };
  }

  // ── PLACES: A COUNTRY COUNTS FOR ITS CITIES ──────────────────────────
  // A posting in "Ireland", "Germany" or "United Kingdom" names no city,
  // and was dropped for not saying "Dublin". It counts when you listed a
  // city in that country, unless it names a city of its own you did not
  // list ("Cork, Ireland"). "EMEA" and "Europe" count for European places.
  const _COUNTRY = [
    ['GB', /^(?:uk|u\.k\.|united kingdom|great britain|britain|gb|england|scotland|wales|northern ireland)$/],
    ['IE', /^(?:ireland|ie|republic of ireland|eire)$/], ['DE', /^(?:germany|deutschland|de)$/],
    ['CH', /^(?:switzerland|schweiz|suisse|svizzera|ch)$/], ['NL', /^(?:netherlands|the netherlands|holland|nl)$/],
    ['LU', /^(?:luxembourg|lu)$/], ['BE', /^(?:belgium|belgique|belgie|be)$/], ['FR', /^(?:france|fr)$/],
    ['SE', /^(?:sweden|sverige|se)$/], ['DK', /^(?:denmark|danmark|dk)$/], ['NO', /^(?:norway|norge|no)$/],
    ['FI', /^(?:finland|suomi|fi)$/], ['AT', /^(?:austria|osterreich|österreich|at)$/], ['ES', /^(?:spain|espana|españa|es)$/],
    ['PT', /^(?:portugal|pt)$/], ['IT', /^(?:italy|italia|it)$/], ['PL', /^(?:poland|polska|pl)$/],
    ['CZ', /^(?:czechia|czech republic|cz)$/], ['EE', /^(?:estonia|ee)$/], ['LT', /^(?:lithuania|lt)$/], ['LV', /^(?:latvia|lv)$/],
    ['US', /^(?:us|usa|u\.s\.|u\.s\.a\.|united states|united states of america|america)$/], ['CA', /^(?:canada)$/],
    ['IN', /^(?:india)$/], ['SG', /^(?:singapore)$/], ['AU', /^(?:australia)$/],
  ];
  const _CITY_COUNTRY = {
    london: 'GB', manchester: 'GB', edinburgh: 'GB', cambridge: 'GB', oxford: 'GB', bristol: 'GB', leeds: 'GB', birmingham: 'GB',
    glasgow: 'GB', reading: 'GB', belfast: 'GB', 'milton keynes': 'GB', liverpool: 'GB', newcastle: 'GB', cardiff: 'GB', sheffield: 'GB', nottingham: 'GB',
    dublin: 'IE', cork: 'IE', galway: 'IE', limerick: 'IE',
    zurich: 'CH', 'zürich': 'CH', geneva: 'CH', 'genève': 'CH', geneve: 'CH', basel: 'CH', zug: 'CH', lausanne: 'CH', bern: 'CH',
    berlin: 'DE', munich: 'DE', 'münchen': 'DE', munchen: 'DE', frankfurt: 'DE', hamburg: 'DE', cologne: 'DE', 'köln': 'DE', koln: 'DE',
    'düsseldorf': 'DE', dusseldorf: 'DE', stuttgart: 'DE', amsterdam: 'NL', rotterdam: 'NL', 'the hague': 'NL', eindhoven: 'NL', utrecht: 'NL',
    luxembourg: 'LU', brussels: 'BE', paris: 'FR', lyon: 'FR', stockholm: 'SE', copenhagen: 'DK', oslo: 'NO', helsinki: 'FI',
    vienna: 'AT', wien: 'AT', barcelona: 'ES', madrid: 'ES', lisbon: 'PT', porto: 'PT', milan: 'IT', rome: 'IT', warsaw: 'PL',
    'kraków': 'PL', krakow: 'PL', 'wrocław': 'PL', wroclaw: 'PL', prague: 'CZ', tallinn: 'EE', vilnius: 'LT', riga: 'LV',
  };
  const _EUROPE = new Set(['GB', 'IE', 'DE', 'CH', 'NL', 'LU', 'BE', 'FR', 'SE', 'DK', 'NO', 'FI', 'AT', 'ES', 'PT', 'IT', 'PL', 'CZ', 'EE', 'LT', 'LV']);
  const _US_STATE = /^(?:al|ak|az|ar|ca|co|ct|de|dc|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)$/;
  const _GENERIC_PLACE = /^(?:remote|hybrid|on ?site|onsite|in office|office|hq|headquarters|anywhere|flexible|multiple locations|various|home based|work from home|wfh)$/;
  const _REGION = /^(?:emea|europe|eu|european union|eea|dach|nordics|benelux|western europe|central europe|ukie|uk and ireland|uk & ireland)$/;
  function _countryOfPart(p, last) {
    for (const [cc, re] of _COUNTRY) if (re.test(p)) return cc;
    if (last && _US_STATE.test(p)) return 'US';
    return '';
  }
  function _parts(loc) {
    return String(loc || '').toLowerCase().split(/[,;|/()]|\s[-–]\s|\bor\b/).map((x) => x.replace(/^\s*(?:remote|hybrid)\s*[-–:]?\s*/, (m) => (x.trim() === m.trim() ? m : '')).trim()).filter(Boolean);
  }
  /** The countries a list of places is in (cities and countries), as codes. */
  function placeCountries(places) {
    const out = new Set();
    for (const raw of Array.isArray(places) ? places : []) {
      const p = String(raw || '').toLowerCase().replace(/^(?:remote|hybrid)\s+/, '').trim();
      const cc = _CITY_COUNTRY[p] || _countryOfPart(p, false);
      if (cc) out.add(cc);
    }
    return out;
  }
  /** The country one place names ("Dublin, Ireland", "Germany", "London"), or ''. */
  function countryOfPlace(text) {
    const parts = _parts(text);
    for (let i = parts.length - 1; i >= 0; i--) { const c = _countryOfPart(parts[i], false) || _CITY_COUNTRY[parts[i]]; if (c) return c; }
    return '';
  }

  function _compilePlaces(places) {
    const list = (Array.isArray(places) ? places : []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    if (!list.length) return null;
    const phrase = _compileAny(list);
    const countries = new Set();
    for (const p of list) {
      const cc = _CITY_COUNTRY[p] || _countryOfPart(p.replace(/^(?:remote|hybrid)\s+/, ''), true);
      if (cc) countries.add(cc);
    }
    const european = [...countries].some((c) => _EUROPE.has(c));
    const cityOk = (p) => _CITY_COUNTRY[p] && countries.has(_CITY_COUNTRY[p]) && list.indexOf(p) !== -1;
    // A remote posting tied only to countries you did not list ("Remote -
    // US", "Remote, Canada") is not one you can take from here.
    const elsewhereOnly = (locs) => {
      const named = [];
      for (const loc of locs) { const parts = _parts(loc); parts.forEach((p, i) => { const c = _countryOfPart(p, i === parts.length - 1 && parts.length > 1); if (c) named.push(c); }); }
      return !!countries.size && named.length > 0 && !named.some((c) => countries.has(c));
    };
    const test = (locs) => {
      for (const loc of locs) {
        const parts = _parts(loc);
        const named = parts.map((p, i) => _countryOfPart(p, i === parts.length - 1 && parts.length > 1)).filter(Boolean);
        // A city you listed, in no other country than its own:
        // "Cambridge, MA" is not Cambridge, England.
        if (phrase && _anyOn(_norm(loc), phrase)) {
          const cities = parts.filter((p) => _CITY_COUNTRY[p] && list.indexOf(p) !== -1);
          if (!cities.length || !named.length || cities.some((c) => named.indexOf(_CITY_COUNTRY[c]) !== -1)) return true;
        }
        const rest = parts.filter((p) => !_countryOfPart(p, false) && !_GENERIC_PLACE.test(p) && !_REGION.test(p) && !_US_STATE.test(p));
        // Only a country (and words like "Remote"): any of your cities there.
        if (named.length && !rest.length && named.some((c) => countries.has(c))) return true;
        // Only a region: EMEA, Europe.
        if (european && !named.length && parts.length && parts.every((p) => _REGION.test(p) || _GENERIC_PLACE.test(p)) && parts.some((p) => _REGION.test(p))) return true;
        if (rest.length && rest.every(cityOk) && (!named.length || rest.every((p) => named.indexOf(_CITY_COUNTRY[p]) !== -1))) return true;
      }
      return false;
    };
    test.elsewhereOnly = elsewhereOnly;
    return test;
  }

  /**
   * The board returns everything the company has open. This keeps the
   * ones the search was actually about.
   *
   * `remote` is 'remote', 'onsite' or anything else for both. A remote
   * posting has no city to compare, so when remote is wanted it passes
   * the location filter rather than being dropped for not saying
   * "Dublin".
   */
  function matchJobs(jobs, opts) {
    const o = opts || {};
    // Every pattern built once, here, instead of once per posting.
    const titles = _compileTitles(o.titles);
    const locations = _compilePlaces(o.locations);
    const exclude = _compileAny(o.exclude);
    // Required terms are checked one at a time -- ALL of them must hit,
    // not any -- so they cannot share an alternation.
    const require = _compileEach(o.require);
    const remote = o.remote;
    const remoteWanted = remote !== 'onsite';
    return (Array.isArray(jobs) ? jobs : []).filter((j) => {
      if (!j) return false;
      // Cheapest test first: a boolean beats normalising a string.
      if (remote === 'remote' && !j.remote) return false;
      if (remote === 'onsite' && j.remote) return false;
      if (titles && !titles(j.title)) return false;
      const locs = [j.location].concat(Array.isArray(j.locations) ? j.locations : []).filter(Boolean);
      if (locations && !locations(locs) && !(j.remote && remoteWanted && !locations.elsewhereOnly(locs))) return false;
      // An exclusion reads the whole posting where there is one, and the
      // title where there is not: "-senior" should catch a Senior role
      // whichever board it came from.
      // The description is the long field, and normalising it is the
      // expensive part. Done once per posting and shared by both the
      // exclusions and every required term, instead of once per term.
      let norm = null;
      const body = () => (norm === null ? (norm = _norm(j.text || j.title)) : norm);
      if (exclude && _anyOn(body(), exclude)) return false;
      // A required term is the one filter that can be asked a question
      // the data cannot answer. All three boards normally send a
      // description; when one does not, the honest answer is "unknown",
      // and dropping the job on an unknown empties the list for a reason
      // nothing on screen explains. Unknown keeps it.
      if (require.length && j.text && !require.every((re) => re.test(body()))) return false;
      return true;
    });
  }

  // WHAT YOU ALREADY TOOK IS NOT FRESH.
  //
  // A daily run over the same boards returns the same postings until
  // they close. Without a memory of what has already gone into the
  // queue, day two is day one again, and the same job gets applied to
  // twice from the same address -- which the employer can see.
  //
  // The memory is keyed on the canonical URL, so the same posting behind
  // a different tracking tag is still recognised as taken.
  function markExported(taken, urls, now) {
    const at = (now ? new Date(now) : new Date()).toISOString();
    const out = Object.assign({}, taken || {});
    for (const u of Array.isArray(urls) ? urls : []) {
      const key = canonicalPostingUrl(u).toLowerCase();
      if (key && !out[key]) out[key] = at;     // keep the FIRST time it went out
    }
    return out;
  }

  function wasExported(taken, url) {
    const key = canonicalPostingUrl(url).toLowerCase();
    return !!(key && taken && taken[key]);
  }

  /** The ones that have never been exported. */
  // ── SEEN BEFORE ─────────────────────────────────────────────────────
  // When each posting was first seen, so what was shown on an earlier day
  // is not shown as new again. A posting stays "new" for NEW_FOR_MS after
  // it first appears, so fetching twice in one sitting does not hide it.
  const NEW_FOR_MS = 12 * 3600 * 1000;
  const _seenKey = (url) => String(url || '').split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
  /** Stamps each job with firstSeen; returns the updated map. */
  function markSeen(seen, jobs, now) {
    const map = Object.assign({}, seen || {});
    const t = Number(now) || Date.now();
    for (const j of Array.isArray(jobs) ? jobs : []) {
      if (!j || !j.url) continue;
      const k = _seenKey(j.url);
      if (!map[k]) map[k] = t;
      j.firstSeen = map[k];
    }
    // Forget what was seen over 60 days ago; it is long closed.
    for (const k of Object.keys(map)) if (t - map[k] > 60 * 86400000) delete map[k];
    return map;
  }
  function isNew(seen, url, now) {
    const at = (seen || {})[_seenKey(url)];
    return !at || (Number(now) || Date.now()) - at < NEW_FOR_MS;
  }

  function freshOnly(jobs, taken) {
    return (Array.isArray(jobs) ? jobs : []).filter((j) => j && !wasExported(taken, j.url));
  }

  /**
   * Drop what is too old to still be open.
   *
   * A posting harvested five weeks ago is usually filled, and a list
   * that only ever grows turns a daily run into an archive crawl.
   */
  function pruneOlderThan(rows, days, now, field) {
    const key = field || 'seenAt';
    const cutoff = (now ? now.getTime() : Date.now()) - Math.max(0, Number(days) || 0) * 86400000;
    return (Array.isArray(rows) ? rows : []).filter((r) => {
      if (!r) return false;
      // No date is not evidence of being old. `new Date(undefined || 0)`
      // is the epoch, which is older than any cutoff, so the obvious
      // spelling of this silently dropped every row written before the
      // field existed.
      if (!r[key]) return true;
      const t = new Date(r[key]).getTime();
      return Number.isNaN(t) ? true : t >= cutoff;
    });
  }

  function pruneExported(taken, days, now) {
    const cutoff = (now ? now.getTime() : Date.now()) - Math.max(0, Number(days) || 0) * 86400000;
    const out = {};
    for (const [url, at] of Object.entries(taken || {})) {
      const t = new Date(at).getTime();
      if (Number.isNaN(t) || t >= cutoff) out[url] = at;
    }
    return out;
  }

  const api = {
    BOARDS, CSV_COLUMNS, WINDOW_HOURS,
    markExported, wasExported, freshOnly, pruneOlderThan, pruneExported, markSeen, isNew, NEW_FOR_MS,
    boardOf, tokenFromUrl, harvestTokens, apiUrlFor, parseJobs, toCsv, toScraperCsv, dedupe, since,
    workdayParts, workdayPostingUrl, workdayDetailUrl, workdayPosted, workdayDetail, placeCountries, countryOfPlace,
    isPostingUrl, canonicalPostingUrl, unwrapRedirect, harvestPostings, postingsInText,
    hoursFor, recentOnly, matchesAny, matchJobs,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobBoardApi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
