/* Daily Job Search (Boolean) -- query engine.
 *
 * Builds search-engine URLs that find fresh postings on ATS job boards,
 * the same way briansjobsearch.com does it:
 *
 *   "<job title>" site:<ats domain> [remote] [location]   + time filter
 *
 * e.g.  "Risk Analyst" site:greenhouse.io remote switzerland  &tbs=qdr:d
 *
 * On top of that it adds a Boolean mode that packs many keywords into one
 * OR-group per search, so a 100-keyword list becomes a few dozen URLs
 * instead of hundreds:
 *
 *   ("Risk Analyst" OR "GRC Analyst" OR "IT Auditor") site:ashbyhq.com remote
 *
 * No network calls happen here. The output is a list of URLs to open or to
 * hand to a scraper. Pure functions only, so the same file runs in the
 * extension page and under `node --test`.
 */
(function (root) {
  'use strict';

  // Site operators copied from briansjobsearch.com so results match it.
  // Lever carries -jobgether there because Jobgether mirrors Lever posts.
  const PLATFORMS = {
    greenhouse: { label: 'Greenhouse', sites: ['greenhouse.io'], extra: [] },
    lever: { label: 'Lever', sites: ['lever.co'], extra: ['-jobgether'] },
    ashby: { label: 'Ashby', sites: ['ashbyhq.com'], extra: [] },
    rippling: { label: 'Rippling', sites: ['rippling.com', 'rippling-ats.com'], extra: [] },
    // Most large employers (Salesforce, NVIDIA, Mastercard, Dell) post here.
    workday: { label: 'Workday', sites: ['myworkdayjobs.com'], extra: [] },
  };

  const TIME_FILTERS = {
    all: 'All time',
    '1hour': 'Past hour',
    '4hours': 'Past 4 hours',
    '8hours': 'Past 8 hours',
    '12hours': 'Past 12 hours',
    '24hours': 'Past 24 hours',
    '48hours': 'Past 48 hours',
    '72hours': 'Past 72 hours',
    week: 'Past week',
    month: 'Past month',
    older1month: 'Older than 1 month',
    older3months: 'Older than 3 months',
    older6months: 'Older than 6 months',
  };

  const ENGINES = {
    google: 'Google',
    bing: 'Bing',
    duckduckgo: 'DuckDuckGo',
    brave: 'Brave',
  };

  // Country names recognised inside the keyword list. When
  // "treat countries as locations" is on, these leave the keyword list and
  // become location words appended to the query, as Brian's site does when
  // a title contains a country.
  const COUNTRIES = [
    'united states', 'usa', 'us', 'united kingdom', 'uk', 'england', 'scotland', 'wales',
    'northern ireland', 'ireland', 'canada', 'germany', 'france', 'switzerland', 'austria',
    'netherlands', 'belgium', 'luxembourg', 'spain', 'portugal', 'italy', 'poland',
    'czech republic', 'denmark', 'sweden', 'norway', 'finland', 'estonia', 'latvia',
    'lithuania', 'greece', 'hungary', 'romania', 'bulgaria', 'croatia', 'serbia', 'slovakia',
    'slovenia', 'ukraine', 'turkey', 'israel', 'united arab emirates', 'uae', 'dubai',
    'saudi arabia', 'qatar', 'kuwait', 'bahrain', 'oman', 'egypt', 'morocco', 'nigeria',
    'ghana', 'kenya', 'south africa', 'india', 'pakistan', 'bangladesh', 'sri lanka',
    'singapore', 'malaysia', 'indonesia', 'philippines', 'vietnam', 'thailand', 'japan',
    'south korea', 'china', 'hong kong', 'taiwan', 'australia', 'new zealand', 'mexico',
    'brazil', 'argentina', 'chile', 'colombia', 'peru', 'uruguay', 'europe', 'emea', 'apac',
  ];
  const COUNTRY_SET = new Set(COUNTRIES);

  const MAX_GOOGLE_WORDS = 32; // Google ignores terms past the 32nd.

  function clean(s) {
    return String(s == null ? '' : s)
      .replace(/[“”„«»"]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Split pasted text on commas, semicolons, pipes or new lines; dedupe case-insensitively. */
  function parseKeywords(text) {
    const seen = new Set();
    const out = [];
    for (const raw of String(text == null ? '' : text).split(/[,;|\n\r\t]+/)) {
      const kw = clean(raw);
      if (!kw) continue;
      const key = kw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(kw);
    }
    return out;
  }

  function isCountry(kw) {
    return COUNTRY_SET.has(clean(kw).toLowerCase());
  }

  /** Separate country names from job keywords. */
  function splitLocations(keywords) {
    const titles = [];
    const locations = [];
    for (const kw of keywords) (isCountry(kw) ? locations : titles).push(kw);
    return { titles, locations };
  }

  function quote(kw) {
    return '"' + clean(kw) + '"';
  }

  // Seniority is the filter that pays for itself fastest: ninety
  // keywords aimed at one level return four other levels of the same
  // job. Each key is one or two terms, deliberately, because every term
  // spends part of the 32-word budget the keywords need.
  const SENIORITY = {
    intern: { label: 'Intern', terms: ['intern', 'internship'] },
    junior: { label: 'Junior / Graduate', terms: ['junior', 'graduate'] },
    mid: { label: 'Mid-level', terms: ['mid-level'] },
    senior: { label: 'Senior', terms: ['senior'] },
    lead: { label: 'Lead / Staff', terms: ['lead', 'staff'] },
    principal: { label: 'Principal', terms: ['principal'] },
    director: { label: 'Director / VP / Head', terms: ['director', 'vp'] },
  };

  /** Every term a seniority selection stands for. */
  function seniorityTerms(keys) {
    const out = [];
    for (const key of Array.isArray(keys) ? keys : []) {
      for (const term of (SENIORITY[key] || { terms: [] }).terms) {
        if (!out.includes(term)) out.push(term);
      }
    }
    return out;
  }

  /** A term as a search operator, quoted only when it has to be. */
  function operand(term, negated) {
    const t = clean(term);
    if (!t) return '';
    return (negated ? '-' : '') + (/\s/.test(t) ? '"' + t + '"' : t);
  }

  function siteClause(platformKey) {
    const p = PLATFORMS[platformKey];
    if (!p) throw new Error('Unknown platform: ' + platformKey);
    const sites = p.sites.map((s) => 'site:' + s);
    return sites.length === 1 ? sites[0] : '(' + sites.join(' OR ') + ')';
  }

  /**
   * Every selected board in ONE site: clause.
   *
   *   (site:greenhouse.io OR site:lever.co OR site:ashbyhq.com OR
   *    site:rippling.com OR site:rippling-ats.com)
   *
   * Nine words of the 32-word budget, against four separate searches
   * costing one or two words each. Fewer keywords fit per search, but the
   * URL count divides by four, which is the thing that was unusable.
   */
  function combinedSiteClause(platformKeys) {
    const sites = [];
    for (const key of platformKeys) {
      for (const site of (PLATFORMS[key] || { sites: [] }).sites) {
        if (!sites.includes(site)) sites.push(site);
      }
    }
    if (!sites.length) return '';
    const ops = sites.map((x) => 'site:' + x);
    return ops.length === 1 ? ops[0] : '(' + ops.join(' OR ') + ')';
  }

  /**
   * Everything after the keyword part: site, remote, platform extras,
   * location, and the filters.
   *
   * The filters live here rather than beside the keywords because this
   * is what chunkKeywords measures. Every term added costs part of the
   * 32-word budget, so a heavily filtered run fits fewer keywords per
   * search and produces more searches. That is the honest trade and it
   * happens automatically.
   */
  function tailTerms(platformKey, scope, location, strictOnsite, opts) {
    const o = opts || {};
    // platformKey may be an array, for the combined-board mode.
    const keys = Array.isArray(platformKey) ? platformKey : [platformKey];
    const terms = [Array.isArray(platformKey)
      ? combinedSiteClause(keys) : siteClause(platformKey)];
    if (scope === 'remote') terms.push('remote');
    else if (scope === 'onsite' && strictOnsite) terms.push('-remote');
    for (const key of keys) {
      for (const x of (PLATFORMS[key] || { extra: [] }).extra) {
        if (!terms.includes(x)) terms.push(x);
      }
    }
    if (location) terms.push(clean(location).toLowerCase());

    for (const term of parseKeywords(o.requireTerms)) {
      const op = operand(term, false);
      if (op && !terms.includes(op)) terms.push(op);
    }
    for (const term of parseKeywords(o.excludeTerms)
      .concat(seniorityTerms(o.excludeSeniority))) {
      const op = operand(term, true);
      if (op && !terms.includes(op)) terms.push(op);
    }
    return terms.filter(Boolean);
  }

  function wordCount(s) {
    // Parentheses are syntax, not words. OR, site: and -x all count.
    return String(s).replace(/[()]/g, ' ').split(/\s+/).filter(Boolean).length;
  }

  /**
   * The keyword group.
   *
   * titleOnly wraps each phrase in intitle:, which both Google and Bing
   * honour. It is the strongest filter here by a distance: a posting
   * page mentions "Risk Analyst" in its sidebar of other openings, in
   * its footer and in its breadcrumbs, and only one of those is the job.
   * It costs no extra words, because the operator attaches to a phrase
   * that was already being paid for.
   */
  function keywordPart(keywords, titleOnly) {
    const one = (kw) => (titleOnly ? 'intitle:' : '') + quote(kw);
    if (keywords.length === 1) return one(keywords[0]);
    return '(' + keywords.map(one).join(' OR ') + ')';
  }

  /**
   * Group keywords into OR-batches that keep each full query within the
   * word budget and the per-batch keyword cap. A keyword that is too long
   * on its own still gets its own search rather than being dropped.
   */
  function chunkKeywords(keywords, tailWordCount, opts) {
    const maxWords = Math.max(8, Number(opts && opts.maxWords) || MAX_GOOGLE_WORDS);
    const maxPer = Math.max(1, Number(opts && opts.maxPerQuery) || 50);
    const batches = [];
    let cur = [];
    let words = tailWordCount;
    for (const kw of keywords) {
      const kwWords = wordCount(quote(kw));
      const cost = kwWords + (cur.length ? 1 : 0); // +1 for the OR joining it
      if (cur.length && (words + cost > maxWords || cur.length >= maxPer)) {
        batches.push(cur);
        cur = [];
        words = tailWordCount;
      }
      words += kwWords + (cur.length ? 1 : 0);
      cur.push(kw);
    }
    if (cur.length) batches.push(cur);
    return batches;
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function pastDate(monthsBack, now) {
    const d = new Date(now ? now.getTime() : Date.now());
    d.setMonth(d.getMonth() - monthsBack);
    return d;
  }

  function monthsBackFor(time) {
    return { older1month: 1, older3months: 3, older6months: 6 }[time] || 0;
  }

  function timeParams(engine, time, now) {
    const months = monthsBackFor(time);
    if (engine === 'google') {
      const map = {
        '1hour': 'qdr:h', '4hours': 'qdr:h4', '8hours': 'qdr:h8', '12hours': 'qdr:h12',
        '24hours': 'qdr:d', '48hours': 'qdr:h48', '72hours': 'qdr:h72',
        week: 'qdr:w', month: 'qdr:m',
      };
      if (map[time]) return { tbs: map[time] };
      if (months) {
        const d = pastDate(months, now);
        return { tbs: 'cdr:1,cd_max:' + (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() };
      }
      return {};
    }
    if (engine === 'bing') {
      const map = { '24hours': 'ez1', week: 'ez2', month: 'ez3' };
      return map[time] ? { filters: 'ex1:"' + map[time] + '"' } : {};
    }
    if (engine === 'duckduckgo') {
      const map = { '1hour': 'd', '4hours': 'd', '8hours': 'd', '12hours': 'd', '24hours': 'd', '48hours': 'w', '72hours': 'w', week: 'w', month: 'm' };
      return map[time] ? { df: map[time] } : {};
    }
    if (engine === 'brave') {
      const map = { '1hour': 'pd', '4hours': 'pd', '8hours': 'pd', '12hours': 'pd', '24hours': 'pd', '48hours': 'pw', '72hours': 'pw', week: 'pw', month: 'pm' };
      return map[time] ? { tf: map[time] } : {};
    }
    return {};
  }

  /** Engines without a native "older than" filter get Google's before: operator. */
  function queryForEngine(engine, query, time, now) {
    const months = monthsBackFor(time);
    if (engine !== 'google' && months) {
      const d = pastDate(months, now);
      return query + ' before:' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    return query;
  }

  function buildUrl(engine, query, time, page, now, opts) {
    const q = queryForEngine(engine, query, time, now);
    // Same encoding as briansjobsearch.com: the query through
    // encodeURIComponent, filter values left readable (tbs=qdr:d).
    const parts = ['q=' + encodeURIComponent(q)];
    const tp = timeParams(engine, time, now);
    for (const k of Object.keys(tp)) parts.push(k + '=' + encodeURI(tp[k]).replace(/"/g, '%22'));
    const p = Math.max(0, Number(page) || 0);
    let base;
    switch (engine) {
      case 'bing':
        base = 'https://www.bing.com/search';
        if (p) parts.push('first=' + (p * 10 + 1));
        break;
      case 'duckduckgo':
        base = 'https://duckduckgo.com/html/';
        if (p) parts.push('s=' + p * 30);
        break;
      case 'brave':
        base = 'https://search.brave.com/search';
        if (p) parts.push('offset=' + p);
        break;
      default:
        base = 'https://www.google.com/search';
        if (p) parts.push('start=' + p * 10);
        // filter=0 stops Google folding "very similar" results away,
        // which on job boards hides other postings from the same company.
        if (opts && opts.showOmitted) parts.push('filter=0');
    }
    return base + '?' + parts.join('&');
  }

  const DEFAULTS = {
    keywords: '',
    platforms: ['greenhouse', 'lever', 'ashby', 'rippling', 'workday'],
    scopes: ['remote', 'any'],        // remote = adds "remote"; any = no remote filter (Brian's "Exclude remote")
    strictOnsite: false,              // when true, non-remote searches use -remote (on-site/hybrid only)
    time: 'week',                     // a day hid most open jobs; still selectable
    engine: 'google',
    mode: 'boolean',                  // boolean = OR-batches, exact = one keyword per search
    combineBoards: true,              // all boards in one site: clause, quartering the URL count
    countriesAsLocations: true,
    extraLocations: '',
    includeNoLocation: true,
    // FILTERS. All off by default: a filter that is on before you asked
    // for it silently loses jobs, and a search that returns nothing is
    // indistinguishable from a search that is broken.
    requireTerms: '',                 // every one of these must appear
    excludeTerms: '',                 // none of these may appear
    excludeSeniority: [],             // keys of SENIORITY
    titleOnly: false,                 // intitle: -- the phrase must be in the title
    maxWords: MAX_GOOGLE_WORDS,
    maxPerQuery: 50,
    // THREE PAGES AND filter=0, BOTH ON BY DEFAULT.
    //
    // A live run of batch 1 returned SIX results and the notice "we have
    // omitted some entries very similar to the 6 already displayed".
    // That is Google collapsing near-identical results from one host,
    // which every query here is, because every query carries site:.
    //
    // Paging past that is pointless: there was no page 2 to fetch. The
    // filter has to come off first, and then the extra pages have
    // something to page through.
    pages: 3,
    showOmitted: true,              // Google only: filter=0, so clustered results are not hidden
  };

  function scopeLabel(scope, strictOnsite) {
    if (scope === 'remote') return 'Remote';
    return strictOnsite ? 'On-site / hybrid' : 'Non-remote (any)';
  }

  /**
   * Build every search for the given options. Returns
   * { searches: [...], titles, locations, stats }.
   * Each search: { platform, platformLabel, scope, scopeLabel, location,
   *                keywords, query, url, page, engine, time }.
   */
  function generate(options, now) {
    const o = Object.assign({}, DEFAULTS, options || {});
    const parsed = parseKeywords(o.keywords);
    let titles = parsed;
    let locations = [];
    if (o.countriesAsLocations) {
      const split = splitLocations(parsed);
      titles = split.titles;
      locations = split.locations;
    }
    for (const loc of parseKeywords(o.extraLocations)) {
      if (!locations.some((l) => l.toLowerCase() === loc.toLowerCase())) locations.push(loc);
    }
    const locationRuns = [];
    if (!locations.length || o.includeNoLocation) locationRuns.push('');
    locationRuns.push(...locations);

    const platforms = (o.platforms || []).filter((p) => PLATFORMS[p]);
    const scopes = (o.scopes || []).filter((s) => s === 'remote' || s === 'any' || s === 'onsite');
    const pages = Math.min(10, Math.max(1, Number(o.pages) || 1));
    const engine = ENGINES[o.engine] ? o.engine : 'google';
    const time = TIME_FILTERS[o.time] ? o.time : '24hours';

    const searches = [];
    const seenUrls = new Set();
    // REMOTE IS A SUBSET OF NO-FILTER, so running both is running the
    // first one twice. A search without the word "remote" returns remote
    // AND on-site postings; adding it only narrows. Both were on by
    // default and half of every run was redundant. When they are both
    // selected and non-remote is not the strict -remote form, the plain
    // one covers it.
    const scopeRuns = (!o.strictOnsite && scopes.includes('remote') && scopes.includes('any'))
      ? ['any'] : scopes;
    const boardRuns = o.combineBoards && platforms.length > 1 ? [platforms] : platforms;
    for (const platform of boardRuns) {
      for (const rawScope of scopeRuns) {
        const scope = rawScope === 'any' && o.strictOnsite ? 'onsite' : rawScope;
        for (const location of locationRuns) {
          const tail = tailTerms(platform, scope, location, o.strictOnsite, o);
          const tailStr = tail.join(' ');
          const batches = o.mode === 'exact'
            ? titles.map((t) => [t])
            : chunkKeywords(titles, wordCount(tailStr), o);
          for (const batch of batches) {
            const query = keywordPart(batch, o.titleOnly) + ' ' + tailStr;
            for (let page = 0; page < pages; page++) {
              const url = buildUrl(engine, query, time, page, now, o);
              if (seenUrls.has(url)) continue;
              seenUrls.add(url);
              searches.push({
                platform: Array.isArray(platform) ? platform.join('+') : platform,
                platformLabel: Array.isArray(platform)
                  ? platform.map((k) => PLATFORMS[k].label).join(' + ')
                  : PLATFORMS[platform].label,
                scope,
                scopeLabel: scopeLabel(scope, o.strictOnsite),
                location: location || '',
                keywords: batch.slice(),
                query,
                url,
                page: page + 1,
                engine,
                time,
              });
            }
          }
        }
      }
    }
    return {
      searches,
      titles,
      locations,
      stats: {
        keywords: titles.length,
        locations: locations.length,
        locationRuns: locationRuns.length,
        platforms: platforms.length,
        scopes: scopeRuns.length,
        searches: searches.length,
      },
    };
  }

  function csvCell(v) {
    const s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(searches) {
    const head = ['platform', 'scope', 'location', 'time', 'engine', 'page', 'keyword_count', 'keywords', 'query', 'url'];
    const rows = searches.map((s) => [
      s.platformLabel, s.scopeLabel, s.location, TIME_FILTERS[s.time] || s.time, ENGINES[s.engine] || s.engine,
      s.page, s.keywords.length, s.keywords.join(' | '), s.query, s.url,
    ]);
    return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  function toText(searches) {
    return searches.map((s) => s.url).join('\n') + (searches.length ? '\n' : '');
  }

  const api = {
    PLATFORMS, TIME_FILTERS, ENGINES, DEFAULTS, MAX_GOOGLE_WORDS, SENIORITY,
    seniorityTerms, operand,
    parseKeywords, splitLocations, isCountry, siteClause, combinedSiteClause, tailTerms, wordCount,
    keywordPart, chunkKeywords, timeParams, buildUrl, generate, toCsv, toText, scopeLabel,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DailyJobSearch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
