/**
 * Job Genie - A named person's work address, from the employer's own
 * published format. Free, no API key, no paid provider.
 *
 * WHEN IT RUNS
 *   Last, and only when the posting, its page data, the careers site and
 *   any provider the user set up all came back empty, but a PERSON is
 *   known: the recruiter or manager named on the posting, the LinkedIn
 *   poster, or someone from the people search the user opened.
 *
 * HOW
 *   1. Addresses the employer itself published on its own domain: its
 *      contact, team, press, newsroom and imprint pages (EU sites must
 *      publish a named contact on the imprint), plus search-result
 *      snippets for "@domain", which is where press releases and
 *      conference pages print "Jane Doe, jane.doe@acme.com".
 *   2. Each address is matched to the name printed beside it, which says
 *      exactly which format produced it: jane.doe = first.last, jdoe =
 *      flast. An address with no name beside it only counts for a shape
 *      that cannot be anything else ("jane.doe" is first.last or
 *      last.first; "jdoe" could be a word, so it counts for nothing).
 *   3. A format is used only when AT LEAST TWO addresses agree on it and
 *      nothing close disagrees. One sighting is a coincidence, not a
 *      format.
 *   4. The domain must accept mail (MX record, over DNS-over-HTTPS, free).
 *
 * WHAT IT DOES NOT CLAIM
 *   A browser cannot ask a mail server whether one mailbox exists, so the
 *   address is FORMAT-MATCHED, not verified. It is always returned with
 *   requiresReview: the note is never sent unattended to it, and the panel
 *   says what it was built from. Bounces cost the sender's reputation, so
 *   a weak format is not used at all rather than tried.
 *
 * window.EmailFormatFinder
 */
(function (global) {
  'use strict';
  const TAG = '[JG-Format]';

  const _fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/['-]/g, '').replace(/\s+/g, ' ').trim();

  // "Dr. Jane van der Berg-Smith, PhD" -> { first: 'jane', last: 'smith', lastFull: 'vanderbergsmith' }
  function splitName(name) {
    const raw = String(name || '').replace(/\([^)]*\)/g, ' ').split(/,/)[0];
    const words = _fold(raw).split(' ').filter(Boolean)
      .filter((w) => !/^(dr|mr|mrs|ms|miss|prof|sir|phd|mba|msc|bsc|jr|sr|ii|iii)$/.test(w));
    if (words.length < 2) return null;
    const first = words[0];
    const tail = words.slice(1);
    return { first, last: tail[tail.length - 1], lastFull: tail.join('') };
  }

  // Every format, as a builder. Ordered by how common each is, which is
  // the tie-break when two fit the same evidence.
  const FORMATS = {
    'first.last': (n) => n.first + '.' + n.lastFull,
    'flast': (n) => n.first[0] + n.lastFull,
    'firstlast': (n) => n.first + n.lastFull,
    'first': (n) => n.first,
    'first_last': (n) => n.first + '_' + n.lastFull,
    'f.last': (n) => n.first[0] + '.' + n.lastFull,
    'first-last': (n) => n.first + '-' + n.lastFull,
    'firstl': (n) => n.first + n.lastFull[0],
    'first.l': (n) => n.first + '.' + n.lastFull[0],
    'last.first': (n) => n.lastFull + '.' + n.first,
    'lastf': (n) => n.lastFull + n.first[0],
    'last': (n) => n.lastFull,
  };
  const ORDER = Object.keys(FORMATS);

  // Mailboxes that belong to a function, never to a person.
  const ROLE_LOCAL = /^(info|hello|hi|contact|enquiries|inquiries|admin|office|team|jobs?|careers?|recruit\w*|talent\w*|hr|people|press|media|pr|news|marketing|sales|support|help|billing|accounts?|finance|legal|privacy|dpo|gdpr|security|abuse|noreply|no-reply|webmaster|postmaster|partners?|investors?|ir|events?|feedback|service|customerservice|orders?|shop|store|general|reception|studio|design|dev|engineering|ops)([._-].*)?$/i;

  const ROLE_WORD = new Set(['care', 'office', 'team', 'desk', 'service', 'services', 'relations',
    'support', 'info', 'enquiries', 'hello', 'jobs', 'careers', 'talent', 'recruiting', 'hr', 'press',
    'media', 'sales', 'marketing', 'billing', 'accounts', 'admin', 'legal', 'privacy', 'events',
    'partners', 'partnerships', 'investor', 'investors', 'customer', 'customers', 'noreply', 'reply',
    'group', 'global', 'emea', 'uk', 'ie', 'eu', 'us', 'apac', 'general', 'contact', 'mail', 'email']);

  /** Which formats turn this name into this local part. */
  function formatsFor(local, name) {
    const n = typeof name === 'string' ? splitName(name) : name;
    if (!n) return [];
    const l = String(local).toLowerCase();
    return ORDER.filter((f) => FORMATS[f](n) === l);
  }

  // Capitalised name-shaped runs in a stretch of text.
  function namesNear(context) {
    const out = [];
    const re = /\b([A-Z][a-zà-ÿ'’-]+(?:\s+(?:van|von|de|der|den|da|di|du|le|la|del|dos|o'|mac|mc)?\s*[A-Z][a-zà-ÿ'’-]+){1,3})\b/g;
    let m;
    // Every two- and three-word window as well: "Contact Sinead Kelly" and
    // "Speaker Sinead Kelly" hold the name, but do not start with it.
    while ((m = re.exec(String(context || '')))) {
      const w = m[1].split(/\s+/);
      out.push(m[1]);
      for (let size = 3; size >= 2; size--) {
        for (let i = 0; i + size <= w.length; i++) {
          const win = w.slice(i, i + size).join(' ');
          if (win !== m[1] && out.indexOf(win) === -1) out.push(win);
        }
      }
    }
    return out;
  }

  /**
   * The employer's format, from addresses it published.
   * @param {Array<{email, context?, name?}>} sightings
   * @param {string} domain
   * @returns {{format, votes, runnerUp, evidence:[], confident}}
   */
  function learnFormat(sightings, domain) {
    const dom = String(domain || '').toLowerCase();
    const votes = {};
    const evidence = {};
    const seen = new Set();
    for (const s of sightings || []) {
      const email = String(s && s.email || '').toLowerCase().trim();
      const [local, host] = email.split('@');
      if (!local || !host || (host !== dom && !host.endsWith('.' + dom))) continue;
      if (seen.has(email) || ROLE_LOCAL.test(local)) continue;
      // "customer.care", "sales.team": two words, neither a name.
      if (local.split(/[._-]/).some((w) => ROLE_WORD.has(w))) continue;
      seen.add(email);
      // A printed name that produces this address is the strongest evidence.
      const names = [].concat(s.name ? [s.name] : [], namesNear(s.context));
      let fits = [];
      for (const nm of names) {
        fits = formatsFor(local, nm);
        if (fits.length) break;
      }
      let weight = 1;
      if (!fits.length) {
        // No name to test against. Only a shape that can be nothing but a
        // person's full name counts, and at half weight.
        if (/^[a-z]{2,}\.[a-z]{2,}$/.test(local)) fits = ['first.last'];
        else if (/^[a-z]{2,}_[a-z]{2,}$/.test(local)) fits = ['first_last'];
        else if (/^[a-z]{2,}-[a-z]{2,}$/.test(local)) fits = ['first-last'];
        else if (/^[a-z]\.[a-z]{2,}$/.test(local)) fits = ['f.last'];
        else continue;
        weight = 0.5;
      }
      // "jane" fits both 'first' and nothing else; "jdoe" can fit flast
      // only. Where one address fits several formats, it is split between
      // them, so it cannot outvote an address that fits only one.
      for (const f of fits) {
        votes[f] = (votes[f] || 0) + weight / fits.length;
        (evidence[f] = evidence[f] || []).push(email);
      }
    }
    const ranked = Object.keys(votes).sort((a, b) => (votes[b] - votes[a]) || (ORDER.indexOf(a) - ORDER.indexOf(b)));
    const format = ranked[0] || '';
    const top = format ? votes[format] : 0;
    const runnerUp = ranked[1] ? votes[ranked[1]] : 0;
    return {
      format, votes: top, runnerUp,
      evidence: format ? evidence[format].slice(0, 5) : [],
      // Two agreeing addresses, and clearly ahead of any other reading.
      confident: !!format && top >= 2 && top >= runnerUp * 2,
    };
  }

  function buildAddress(format, name, domain) {
    const n = splitName(name);
    if (!n || !FORMATS[format] || !domain) return '';
    return FORMATS[format](n) + '@' + String(domain).toLowerCase();
  }

  // ---- gathering the evidence ---------------------------------------------
  const PAGES = ['', '/contact', '/contact-us', '/about', '/about-us', '/team', '/our-team',
    '/people', '/leadership', '/press', '/newsroom', '/news', '/media', '/impressum', '/imprint',
    '/legal', '/careers'];
  const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;

  const _plain = (html) => {
    let h = String(html || '');
    const RV = (typeof EmailReveal !== 'undefined' ? EmailReveal : global.EmailReveal) || null;
    if (RV) h = RV.revealHtml(h);
    return h.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/[ \t]+/g, ' ');
  };

  function sightingsIn(html, domain) {
    const text = _plain(html);
    const out = [];
    let m;
    const re = new RegExp(EMAIL.source, 'gi');
    while ((m = re.exec(text))) {
      const email = m[0].toLowerCase();
      const host = email.split('@')[1] || '';
      if (host !== domain && !host.endsWith('.' + domain)) continue;
      out.push({ email, context: text.slice(Math.max(0, m.index - 90), m.index + m[0].length + 40) });
    }
    return out;
  }

  async function _get(fetchFn, url, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, ms || 5000);
    try {
      const r = await fetchFn(url, { signal: ctl ? ctl.signal : undefined, credentials: 'omit',
        headers: { Accept: 'text/html,application/xhtml+xml' } });
      if (!r || !r.ok) return '';
      return await r.text();
    } catch (e) { return ''; }
    finally { clearTimeout(timer); }
  }

  async function hasMx(domain, fetchFn) {
    const f = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return null;
    for (const url of ['https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(domain) + '&type=MX',
      'https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=MX']) {
      try {
        const r = await f(url, { headers: { Accept: 'application/dns-json' }, credentials: 'omit' });
        if (!r || !r.ok) continue;
        const j = await r.json();
        return Array.isArray(j.Answer) && j.Answer.some((a) => a && a.type === 15);
      } catch (e) { /* try the next resolver */ }
    }
    return null;
  }

  // ---- more places the employer's addresses are printed -----------------
  // Its sitemap leads to team, leadership, press and contact pages the
  // fixed list misses. Its public GitHub organisation holds commits signed
  // with work addresses, each beside the person's name. The Wayback
  // Machine keeps old copies of team and contact pages that have since
  // been taken down. All free and public; each only while the format is
  // still unconfirmed.
  async function sitemapPages(domain, fetchFn) {
    const xml = await _get(fetchFn, 'https://' + domain + '/sitemap.xml', 4000);
    const urls = (xml.match(/<loc>\s*([^<\s]+)\s*<\/loc>/gi) || []).map((x) => x.replace(/<\/?loc>/gi, '').trim());
    return urls.filter((u) => /\/(?:team|our-team|people|leadership|management|about|contact|press|newsroom|media|staff|board|imprint|impressum)(?:[/?#]|$)/i.test(u)).slice(0, 4);
  }
  async function githubSightings(domain, fetchFn) {
    const org = domain.split('.')[0];
    const out = [];
    try {
      const o = await fetchFn('https://api.github.com/orgs/' + encodeURIComponent(org), { credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
      if (!o || !o.ok) return out;
      const info = await o.json();
      // The organisation must be this employer's: its site or email names the domain.
      if (!String((info.blog || '') + ' ' + (info.email || '')).toLowerCase().includes(domain)) return out;
      const rr = await fetchFn('https://api.github.com/orgs/' + encodeURIComponent(org) + '/repos?sort=pushed&per_page=3', { credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
      const repos = rr && rr.ok ? await rr.json() : [];
      for (const r of (Array.isArray(repos) ? repos : []).slice(0, 3)) {
        const cr = await fetchFn('https://api.github.com/repos/' + encodeURIComponent(org) + '/' + encodeURIComponent(r.name) + '/commits?per_page=100', { credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
        const commits = cr && cr.ok ? await cr.json() : [];
        for (const c of Array.isArray(commits) ? commits : []) {
          const a = c && c.commit && c.commit.author;
          const email = String((a && a.email) || '').toLowerCase();
          if (email.endsWith('@' + domain) && a.name) out.push({ email, name: a.name });
        }
      }
    } catch (e) {}
    return out;
  }
  async function waybackPages(domain, fetchFn) {
    const out = [];
    for (const path of ['team', 'about', 'contact', 'leadership', 'people']) {
      try {
        const r = await fetchFn('https://web.archive.org/cdx/search/cdx?url=' + encodeURIComponent(domain + '/' + path) + '&output=json&limit=-1&filter=statuscode:200', { credentials: 'omit' });
        if (!r || !r.ok) continue;
        const rows = await r.json();
        const last = Array.isArray(rows) && rows.length > 1 ? rows[rows.length - 1] : null;
        if (last && last[1] && last[2]) out.push('https://web.archive.org/web/' + last[1] + 'id_/' + last[2]);
      } catch (e) {}
      if (out.length >= 2) break;
    }
    return out;
  }

  // ---- does this address belong to someone? ------------------------------
  // Gravatar answers for any address that has a profile, by its SHA-256
  // hash: an address someone registered exists. No answer is not proof it
  // does not; only "yes" is used.
  async function gravatarHas(email, fetchFn) {
    try {
      const subtle = (global.crypto && global.crypto.subtle) || (typeof crypto !== 'undefined' && crypto.subtle);
      if (!subtle) return null;
      const buf = await subtle.digest('SHA-256', new TextEncoder().encode(String(email || '').trim().toLowerCase()));
      const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      const r = await fetchFn('https://gravatar.com/avatar/' + hex + '?d=404&s=1', { credentials: 'omit' });
      if (!r) return null;
      if (r.status === 200) return true;
      if (r.status === 404) return false;
      return null;
    } catch (e) { return null; }
  }

  /**
   * @param {{domain, people:[{name,title?,tier?}], fetchFn?, budgetMs?}} o
   * @returns {{email, name, title, tier, format, evidence, votes, mx, status, requiresReview}}
   */
  async function find(o) {
    const domain = String(o && o.domain || '').toLowerCase().replace(/^www\./, '').trim();
    const people = ((o && o.people) || []).filter((p) => p && splitName(p.name));
    const fetchFn = (o && o.fetchFn) || (typeof fetch !== 'undefined' ? fetch.bind(global) : null);
    const empty = (status) => ({ email: '', status, requiresReview: true });
    if (!domain || !/\.[a-z]{2,}$/.test(domain)) return empty('no-domain');
    if (!people.length) return empty('no-person');
    if (!fetchFn) return empty('no-network');

    const deadline = Date.now() + ((o && o.budgetMs) || 12000);
    const sightings = [].concat((o && o.known) || []);
    const learned = () => learnFormat(sightings, domain);

    // Search snippets first: one request often carries several named
    // addresses, where a site page usually carries none.
    const q = encodeURIComponent('"@' + domain + '"');
    for (const url of ['https://html.duckduckgo.com/html/?q=' + q, 'https://www.bing.com/search?q=' + q]) {
      if (Date.now() > deadline || learned().confident) break;
      sightings.push(...sightingsIn(await _get(fetchFn, url, 5000), domain));
    }
    for (const p of PAGES) {
      if (Date.now() > deadline || learned().confident) break;
      sightings.push(...sightingsIn(await _get(fetchFn, 'https://' + domain + p, 4000), domain));
    }
    if (!learned().confident && Date.now() < deadline) {
      for (const u of await sitemapPages(domain, fetchFn)) {
        if (Date.now() > deadline || learned().confident) break;
        sightings.push(...sightingsIn(await _get(fetchFn, u, 4000), domain));
      }
    }
    if (!learned().confident && Date.now() < deadline) sightings.push(...await githubSightings(domain, fetchFn));
    if (!learned().confident && Date.now() < deadline) {
      for (const u of await waybackPages(domain, fetchFn)) {
        if (Date.now() > deadline || learned().confident) break;
        sightings.push(...sightingsIn(await _get(fetchFn, u, 6000), domain));
      }
    }

    const who = people[0];
    const fmt = learned();
    if (!fmt.confident) {
      // Not two agreeing addresses. Gravatar can still say which of the
      // likely formats belongs to this person: exactly one with a profile.
      const tries = [...new Set([fmt.format, 'first.last', 'flast', 'first', 'firstlast'].filter(Boolean))].slice(0, 4);
      const hits = [];
      for (const f of tries) {
        const e = buildAddress(f, who.name, domain);
        if (e && (await gravatarHas(e, fetchFn)) === true) hits.push({ f, e });
      }
      if (hits.length === 1 && (await hasMx(domain, fetchFn)) !== false) {
        try { console.log(TAG, domain, 'gravatar ->', hits[0].e); } catch (e) {}
        return {
          email: hits[0].e, name: who.name, title: who.title || '', tier: who.tier || '',
          format: hits[0].f, evidence: fmt.evidence, votes: fmt.votes, gravatar: true,
          status: 'gravatar-matched', verification: 'gravatar-matched', requiresReview: true,
        };
      }
      return Object.assign(empty(fmt.format ? 'format-not-confirmed' : 'no-format-evidence'),
        { format: fmt.format, votes: fmt.votes, evidence: fmt.evidence });
    }
    const mx = await hasMx(domain, fetchFn);
    if (mx === false) return Object.assign(empty('domain-takes-no-mail'), { format: fmt.format });

    const email = buildAddress(fmt.format, who.name, domain);
    const gravatar = await gravatarHas(email, fetchFn);
    try { console.log(TAG, domain, fmt.format, '->', email, 'from', fmt.evidence.join(', '), gravatar ? '(gravatar)' : ''); } catch (e) {}
    return {
      email, name: who.name, title: who.title || '', tier: who.tier || '',
      format: fmt.format, evidence: fmt.evidence, votes: fmt.votes, mx, gravatar,
      status: 'format-matched', verification: 'format-matched', requiresReview: true,
    };
  }

  const api = { splitName, formatsFor, namesNear, learnFormat, buildAddress, sightingsIn, hasMx, gravatarHas, sitemapPages, githubSightings, waybackPages, find, FORMATS };
  global.EmailFormatFinder = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
