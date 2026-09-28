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
      // and the embedded form, which carries the token in ?for=
      token: [
        /(?:job-)?boards\.greenhouse\.io\/embed\/job_app\?[^#]*\bfor=([A-Za-z0-9_-]+)/i,
        /(?:job-)?boards\.greenhouse\.io\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
      ],
      api: (t) => 'https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(t) + '/jobs?content=true',
      skip: ['embed'],
    },
    lever: {
      label: 'Lever',
      token: [/jobs\.(?:eu\.)?lever\.co\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i],
      api: (t) => 'https://api.lever.co/v0/postings/' + encodeURIComponent(t) + '?mode=json',
      skip: [],
    },
    ashby: {
      label: 'Ashby',
      token: [/jobs\.ashbyhq\.com\/([A-Za-z0-9_.-]+)(?:\/|$|\?)/i],
      api: (t) => 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(t),
      skip: [],
    },
  };

  function boardOf(url) {
    const u = String(url || '');
    if (/(?:job-)?boards\.greenhouse\.io/i.test(u)) return 'greenhouse';
    if (/jobs\.(?:eu\.)?lever\.co/i.test(u)) return 'lever';
    if (/jobs\.ashbyhq\.com/i.test(u)) return 'ashby';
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
    for (const re of BOARDS[board].token) {
      const m = u.match(re);
      if (!m || !m[1]) continue;
      const token = m[1];
      // "embed" is a path segment on Greenhouse, never a company.
      if (BOARDS[board].skip.indexOf(token.toLowerCase()) !== -1) continue;
      return { board, token };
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
    for (const key of ['q', 'url', 'u', 'target', 'r']) {
      const v = u.searchParams.get(key);
      if (v && /^https?:\/\//i.test(v)) return v;
    }
    return u.toString();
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
      const key = hit.board + ':' + hit.token.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(hit);
    }
    return out;
  }

  function apiUrlFor(board, token) {
    const b = BOARDS[board];
    if (!b || !String(token || '').trim()) return '';
    return b.api(String(token).trim());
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
  function parseJobs(board, payload, token) {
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
      jobs.push({
        board: label,
        company,
        title,
        location: _text(r.location || (r.categories && r.categories.location) || r.locationName
          || (Array.isArray(r.offices) && r.offices[0] && r.offices[0].name)),
        department: _text(r.department || (r.categories && r.categories.team)
          || (Array.isArray(r.departments) && r.departments[0] && r.departments[0].name)),
        remote: r.isRemote === true || r.remote === true
          || /\bremote\b/i.test(_text(r.location || (r.categories && r.categories.location))),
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
        text: _strip([title, _text(r.location), _text(r.department),
          r.content || r.descriptionPlain || r.description || r.descriptionHtml || '']
          .filter(Boolean).join(' ')).slice(0, 20000),
      });
    }
    return { jobs, skipped };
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
    const titles = _compileAny(o.titles);
    const locations = _compileAny(o.locations);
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
      if (titles && !_anyOn(_norm(j.title), titles)) return false;
      if (locations && !_anyOn(_norm(j.location), locations)
        && !(j.remote && remoteWanted)) return false;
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
    isPostingUrl, canonicalPostingUrl, unwrapRedirect, harvestPostings,
    hoursFor, recentOnly, matchesAny, matchJobs,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobBoardApi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
