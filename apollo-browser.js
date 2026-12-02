/* Job Genie: no-key Apollo lookup using the signed-in website's visible UI.
 * No cookies, session tokens, private APIs, extension messaging or plan changes.
 * The worker owns its tab; it never navigates a user's existing Apollo tab.
 */
(function (root) {
  'use strict';
  const STORE = 'jg_apollo_browser_jobs';
  const TTL = 24 * 60 * 60 * 1000;
  // People found at each employer, kept 90 days: a second job at the same
  // company reuses the recruiter already found, with no search and no credit.
  const PEOPLE = 'jg_apollo_company_contacts';
  const PEOPLE_TTL = 90 * 24 * 60 * 60 * 1000;
  const BIG_COUNTRY = /^(?:united states|united kingdom|germany|canada|india|australia)$/;
  const LIMIT_MS = 120000;
  const LOGIN_GRACE_MS = 8000;
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  const companyKey = v => clean(v).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\b(ltd|limited|inc|incorporated|llc|plc|corp|corporation)\b/g, '').replace(/\s+/g, ' ').trim();
  // "The Advocates - Driggs, Bills & Day": Apollo lists the firm under
  // either part, so each part counts as the employer's name, exactly.
  const companyNames = v => {
    const full = clean(v);
    const parts = full.split(/\s+[-|\u2013\u2014]\s+|\s*\(|\)/).map(clean).filter(p => companyKey(p).length >= 3);
    return [...new Set([full, ...parts])];
  };
  const sameEmployer = (a, ctxCompany) => companyNames(ctxCompany).some(n => companyKey(n) === companyKey(a));
  // "Perplexity AI" on the posting is "Perplexity" in Apollo. Accepted only
  // when the employer's domain is known, because the email must then be at
  // that domain before it is used: "Acme" can never borrow "Acme Robotics".
  const SUFFIX = /^(?:ai|labs?|technologies|technology|tech|software|group|holdings|hq|io|app|careers|jobs|global|international|systems|solutions|company|co)$/;
  const looseEmployer = (a, ctxCompany) => companyNames(ctxCompany).some(n => {
    const x = companyKey(n).split(' '), y = companyKey(a).split(' ');
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return short[0] && short.every((w, i) => long[i] === w) && long.slice(short.length).every(w => SUFFIX.test(w));
  });
  const jobKey = c => JSON.stringify([c.url, c.jobId, c.company, c.title, c.location, c.domain].map(v => clean(v).toLowerCase()));
  const fail = reason => ({ ok: false, results: [], reason, source: 'apollo-browser' });
  // The employer's bare domain, never a job board's or a careers host's.
  const BOARD = /(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com|myworkdayjobs\.com|myworkdaysite\.com|icims\.com|jobvite\.com|bamboohr\.com|teamtailor\.com|recruitee\.com|personio\.(?:de|com)|rippling\.com|breezy\.hr|linkedin\.com|indeed\.com|glassdoor\.[a-z.]+|wellfound\.com|workatastartup\.com|ycombinator\.com|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com|jazzhr\.com|applytojob\.com|dover\.com|gem\.com|pinpointhq\.com)$/i;
  const employerDomain = d => {
    let h = clean(d).toLowerCase();
    if (!h) return '';
    try { h = new URL(h.includes('://') ? h : 'https://' + h).hostname; } catch (_) { return ''; }
    h = h.replace(/^www\./, '').replace(/^(?:careers?|jobs?|apply|recruiting|talent|join|work)\./, '');
    return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(h) && !BOARD.test(h) ? h : '';
  };
  const DOMAIN_OFF = 'jg_apollo_domain_search_off';
  // WHO GETS THE NOTE, in order: someone in the job's country (or where
  // the place cannot be told) before anyone elsewhere; within that, the
  // hiring manager before the recruiter (the owner's choice); then the
  // score. A manager abroad is often not this job's manager; a recruiter
  // in the job's country usually handles it.
  const prefRank = (p, ctx) => {
    const E = root.ContactEnrichment;
    const r = E && E.relevance ? E.relevance(p, ctx) : { role: 'other', country: 'unknown' };
    if (r.role !== 'hiring-manager' && r.role !== 'recruiter') return 9;   // cannot act on this job: last
    return (r.country === 'other' ? 2 : 0) + (r.role === 'hiring-manager' ? 0 : 1);
  };
  const byPreference = ctx => (a, b) => (prefRank(a, ctx) - prefRank(b, ctx)) || (b.score - a.score);
  // The job's country first, the whole company after. Page one of a
  // worldwide search at a large employer is often all head office; the
  // recruiter for a Dublin role is found by asking for Ireland.
  function searchUrls(ctx) {
    const E = root.ContactEnrichment;
    const specialized = E.buildQueries(ctx)[0]?.titles || ['recruiter'];
    // The hiring manager's titles are searched first: the search stops as
    // soon as someone suitable in the job's country shows, so a group asked
    // for last is often never asked at all.
    const groups = [E.functionTitles(ctx.title), specialized, ['recruiter', 'talent acquisition', 'talent partner']].filter(g => g.length);
    const country = E.countryOf ? E.countryOf(ctx.location) : '';
    const place = country.replace(/\b\w/g, c => c.toUpperCase());
    // BIG COUNTRIES, CITY FIRST. A United States search at a large employer
    // returns the head office first; the recruiter for a New York role is
    // found by asking for New York. Then the country, then everywhere.
    const raw = E.cityOf ? E.cityOf(ctx.location) : '';
    const city = BIG_COUNTRY.test(country) && raw.length >= 3 && !/remote|anywhere|multiple|various|location|flexible/.test(raw)
      && !(E.countryOf && E.countryOf(raw) === raw) && !/^(?:usa?|uk|u\.s\.a?\.?)$/.test(raw) ? raw.replace(/\b\w/g, c => c.toUpperCase()) : '';
    const names = companyNames(ctx.company);
    const url = (titles, where) => {
      const params = new URLSearchParams({ page: '1', qKeywords: names[1] || names[0] });
      titles.slice(0, 8).forEach(title => params.append('personTitles[]', title));
      if (where) params.append('personLocations[]', where);
      return 'https://app.apollo.io/#/people?' + params;
    };
    // THE EMPLOYER'S OWN WEBSITE FIRST. "Acme" also finds Acme Robotics and
    // Acme Legal; acme.com finds Acme. Rows are still checked against the
    // employer's name, so a search Apollo does not filter wastes a search,
    // never a credit.
    const site = employerDomain(ctx.domain);
    const byDomain = (titles, where) => {
      const params = new URLSearchParams({ page: '1' });
      params.append('qOrganizationDomainsList[]', site);
      titles.slice(0, 8).forEach(title => params.append('personTitles[]', title));
      if (where) params.append('personLocations[]', where);
      return 'https://app.apollo.io/#/people?' + params;
    };
    // Each group in the job's place, the last (any recruiter) worldwide.
    const domainFirst = site && !ctx.noDomainSearch ? groups.map((g, i) => byDomain(g, i < groups.length - 1 ? city || place : '')) : [];
    return [...new Set([...domainFirst, ...(city ? groups.slice(0, 2).map(g => url(g, city)) : []), ...(place ? groups.map(g => url(g, place)) : []), ...groups.map(g => url(g, ''))])];
  }
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function bounded(promise, ms = 6000) {
    let timer;
    try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('apollo-timeout')), ms); })]); }
    finally { clearTimeout(timer); }
  }

  // Serialized by Chrome into an isolated world. Read only rendered contact
  // rows; a page-wide email regex could pick up the signed-in user's mailbox.
  function pageStep(action, expected) {
    if (location.origin !== 'https://app.apollo.io') return { reason: 'apollo-navigation-changed' };
    const visible = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const text = e => String(e?.innerText || '').replace(/\s+/g, ' ').trim();
    const body = text(document.body);
    if (/\/login|\/sign_in|\/signin/.test(location.hash + location.pathname)
        || [...document.querySelectorAll('input[type="password"]')].some(visible)) return { reason: 'apollo-login-required' };
    if ([...document.querySelectorAll('iframe')].some(e => visible(e) && /captcha|challenge/i.test(e.title + ' ' + e.src))
        || /verify (?:that )?you(?:'re| are) human|unusual activity|verify your identity/i.test(body)) return { reason: 'apollo-verification-required' };
    if (/not enough credits|out of credits|credit limit reached|insufficient credits/i.test(body)) return { reason: 'apollo-credits-required' };
    if (/too many requests|rate limit exceeded/i.test(body)) return { reason: 'apollo-rate-limited' };
    if (action === 'status') return { ready: !!document.querySelector('a[href="#/people"]'), reason: '' };
    if (!location.hash.startsWith('#/people')) return { reason: 'apollo-navigation-changed' };
    // Once a particular person is being read (same profile link, name,
    // employer and title are checked on every row), the address Apollo
    // shows no longer matters. Before that, the search must be ours.
    if (expected?.query && action !== 'reveal' && !expected.person && !expected.revealing && !expected.hovering) {
      const params = q => { const out = new URLSearchParams(); for (const [k, v] of new URLSearchParams(q)) out.append(k.toLowerCase(), v); return out; };
      const actual = params(location.hash.split('?')[1]);
      const desired = params(expected.query.startsWith('https://') ? new URL(expected.query).hash.split('?')[1] : new URLSearchParams({ qKeywords: expected.query }).toString());
      // Apollo re-writes its own address after loading (titles lowercased,
      // a sort added), so the search is compared by what it asks for, not
      // by spelling.
      const norm = (vals) => JSON.stringify(vals.map(v => String(v).toLowerCase().replace(/\s+/g, ' ').trim()).sort());
      const same = ['qkeywords', 'persontitles[]', 'qorganizationdomainslist[]'].every(k => norm(actual.getAll(k)) === norm(desired.getAll(k)));
      if (!same) return action === 'snapshot' ? { rows: [], ready: false, mismatch: true } : { reason: 'apollo-navigation-changed' };
    }

    // WHICH ADDRESS IN A CELL IS THE WORK ONE.
    // After "Access email" Apollo can show a work and a personal address
    // side by side. Either used to blank the row. The employer's own
    // domain wins, then the one address that is not a personal mailbox.
    const PERSONAL = /@(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|yandex|zoho|hey|fastmail)\.[a-z.]+$/i;
    const domain = String(expected?.domain || '').toLowerCase().replace(/^www\./, '');
    const atEmployer = e => { const at = e.split('@')[1].toLowerCase(); return !!domain && (at === domain || at.endsWith('.' + domain) || domain.endsWith('.' + at)); };
    const pickEmail = list => {
      const all = [...new Set(list.map(e => e.replace(/[.,;:]+$/, '')))];
      const own = all.filter(atEmployer);
      if (own.length === 1) return own[0];
      const work = all.filter(e => !PERSONAL.test(e));
      if (work.length === 1) return work[0];
      return all.length === 1 ? all[0] : '';
    };
    const EMAIL_RE = /[A-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
    // Everything a status badge can carry: Apollo marks a verified address
    // with an icon whose words live in a tooltip, a class or an SVG title.
    const badgeWords = el => [el, ...el.querySelectorAll('*')].map(e => [e.getAttribute && e.getAttribute('aria-label'), e.getAttribute && e.getAttribute('title'),
      e.getAttribute && e.getAttribute('data-tooltip'), e.getAttribute && e.getAttribute('data-tip'), e.getAttribute && e.getAttribute('data-testid'),
      e.getAttribute && e.getAttribute('alt'), typeof e.className === 'string' ? e.className : (e.className && e.className.baseVal) || '',
      e.tagName && e.tagName.toLowerCase() === 'title' ? e.textContent : ''].filter(Boolean).join(' ')).join(' ');
    // Apollo's verified mark is an envelope with a tick: its name says so
    // ("email-check", "mail-verified") even when no word is on screen.
    const NOT_VERIFIED = /unverified|not[ _-]?verified|unavailable|invalid|catch[ _-]?all|guess|extrapolat|risky|alert|warning|question|error|bounce/i;
    const isVerified = words => (/(?:^|[^a-z])verified/i.test(words) || /(?:e-?mail|envelope|message)[ _-]?(?:check|ok|success|valid)|check[ _-]?(?:circle|mark|badge)|(?:^|[^a-z])valid(?:ated)?(?:[^a-z]|$)/i.test(words)) && !NOT_VERIFIED.test(words);
    const REVEAL = /\b(?:access|get|reveal|show|view|unlock)\s+(?:work\s+|business\s+)?e-?mails?\b/i;

    // Any link to a person's page, however Apollo writes it: "#/people/x",
    // "/#/people/x" or the full address.
    const PERSON = /#\/people\/[^/?#]+/;
    const rows = [];
    const bindings = new Map();
    // An address shown as text, or only as a mailto link behind an icon.
    const emailsOf = cell => [...(text(cell).match(EMAIL_RE) || []),
      ...[...cell.querySelectorAll('a[href^="mailto:" i]')].map(a => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0])].filter(Boolean);
    // At the employer: its known domain, or a domain carrying its name
    // ("shift-technology.com" for "Shift Technology") when the domain is unknown.
    const atCompany = (e, company) => {
      if (atEmployer(e)) return true;
      if (domain) return false;
      const label = e.split('@')[1].toLowerCase().split('.')[0].replace(/[^a-z0-9]/g, '');
      const co = String(company || '').toLowerCase().replace(/\b(?:inc|ltd|limited|llc|plc|gmbh|corp|group|the)\b/g, '').replace(/[^a-z0-9]/g, '');
      return label.length >= 3 && co.length >= 3 && (co.startsWith(label) || label.startsWith(co));
    };
    const addRow = (href, name, title, company, place, emailCell) => {
      if (!href || bindings.has(href) || !name || !title || !company || !emailCell) return;
      const email = pickEmail(emailsOf(emailCell));
      const words = text(emailCell) + ' ' + badgeWords(emailCell);
      // SHOWN BY APOLLO AT THE EMPLOYER, WITH NO WARNING: good to send.
      // Apollo marks a verified address with an icon only, whose name the page
      // may not give away, and an address held back as unverified, guessed or
      // risky with a warning. So an address at the employer's own domain with
      // no warning on it counts; one with a warning still waits for you.
      const marked = isVerified(words);
      const warned = NOT_VERIFIED.test(words);
      const verified = !!email && (marked || (!warned && atCompany(email, company)));
      const buttons = [...emailCell.querySelectorAll('button,[role="button"]')].filter(visible);
      const reveal = buttons.filter(b => { const label = (text(b) + ' ' + (b.getAttribute('aria-label') || '')).trim();
        return REVEAL.test(label) && !/mobile|phone|number|export|sequence|send/i.test(label) && !b.disabled && b.getAttribute('aria-disabled') !== 'true'; });
      const p = { id: href, name, title, company, location: place, email,
        verified, verificationStatus: marked ? 'verified' : verified ? 'shown-by-apollo' : warned ? 'warned' : 'unknown', canReveal: reveal.length === 1,
        sourceUrl: new URL(href, location.href).href };
      rows.push(p); bindings.set(p.id, { p, button: reveal[0], cell: emailCell });
    };
    // APOLLO'S OWN COLUMN LABELS FIRST. Each cell carries what it holds
    // (data-id="contact.emails", "contact.job_title", "contact.account",
    // "contact.location"), which stays right when columns are renamed,
    // reordered or hidden. The headings are the fallback below.
    for (const row of document.querySelectorAll('[role="row"]')) {
      const emailCell = row.querySelector('[data-id="contact.emails"]');
      if (!emailCell || !visible(row)) continue;
      const anchor = [...row.querySelectorAll('a[href]')].find(a => PERSON.test(a.getAttribute('href') || ''));
      if (!anchor) continue;
      const account = row.querySelector('[data-id="contact.account"]');
      const companyAnchor = [...(account?.querySelectorAll('a[href]') || [])].find(e => text(e));
      addRow(anchor.getAttribute('href'), text(anchor), text(row.querySelector('[data-id="contact.job_title"]')),
        text(companyAnchor || account).replace(/\s*\b(?:Save|Access)\b.*$/i, '').trim(), text(row.querySelector('[data-id="contact.location"]')), emailCell);
    }

    const tables = [...document.querySelectorAll('table,[role="table"],[role="grid"],[role="treegrid"]')].filter(visible);
    for (const table of tables) {
      const headers = [...table.querySelectorAll('th,[role="columnheader"]')].map(e => text(e).toLowerCase());
      const index = re => headers.findIndex(h => re.test(h));
      // Headings by meaning, not exact wording: "Job Title", "Title",
      // "Position"; "Company", "Organization", "Account"; "Emails",
      // "Work email".
      const ni = index(/^(?:full )?name\b|^contact\b|^person\b/), ti = index(/^(?:job |current )?title\b|^position\b|^role\b/);
      const ci = index(/^(?:current )?company\b|^organi[sz]ation\b|^account\b|^employer\b/), li = index(/^location\b|^(?:city|country|region)\b/);
      const ei = index(/^(?:work |business |contact )?e-?mails?\b/);
      if ([ni, ti, ci, ei].some(i => i < 0)) continue; // UI changed: do not infer columns by position.
      for (const row of table.querySelectorAll('tbody tr,[role="row"]')) {
        if (!visible(row)) continue;
        const allCells = [...row.querySelectorAll('td,[role="cell"],[role="gridcell"]')];
        const raw = allCells.filter(c => !allCells.some(parent => parent !== c && parent.contains(c)));
        if (!raw.length) continue;
        // A select-row checkbox column with no heading shifts every cell by
        // one, and the name was then read from the checkbox. The column is
        // re-anchored on the one cell holding the person's own link, and
        // only a whole-row shift is accepted.
        const personCell = raw.findIndex(c => [...c.querySelectorAll('a[href]')].some(a => PERSON.test(a.getAttribute('href') || '')));
        const shift = personCell < 0 ? 0 : personCell - ni;
        if (Math.abs(shift) > 2) continue;
        const cells = shift > 0 ? raw.slice(shift) : shift < 0 ? [...Array(-shift).fill(null), ...raw] : raw;
        const anchor = cells[ni]?.querySelector('a[href]');
        const href = anchor?.getAttribute('href') || '';
        if (!PERSON.test(href)) continue;
        const companyAnchor = [...(cells[ci]?.querySelectorAll('a[href]') || [])].find(e => text(e));
        addRow(href, text(anchor), text(cells[ti]), text(companyAnchor || cells[ci]), li < 0 ? '' : text(cells[li]), cells[ei]);
      }
    }
    // Right after "Access email" for this person, Apollo may show the address
    // in a small popup rather than in the row. Read there too, but only an
    // address at the employer, or one carrying the person's own name: the
    // account menu's address is never taken for theirs.
    if (action === 'snapshot' && expected?.revealing) {
      const match = bindings.get(expected.revealing);
      // Some accounts ask to confirm after "Access email". Pressed once, for
      // the person Job Genie just asked about, and never on a popup about
      // upgrading, buying or a plan.
      if (match && !match.p.email) {
        const done = (globalThis.__jgConfirmed = globalThis.__jgConfirmed || new Set());
        if (!done.has(expected.revealing)) {
          for (const dlg of [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].filter(visible)) {
            const words = text(dlg);
            if (!/e-?mail|credit|reveal|access/i.test(words) || /upgrade|purchase|\bbuy\b|billing|subscri|pricing|\bplan\b|trial|payment/i.test(words)) continue;
            // Apollo's own "access emails on LinkedIn: Continue" pop-up
            // took the tab to LinkedIn's feed and the lookup ended with no
            // address (2 Nov). Never one about LinkedIn, the extension,
            // installing or connecting, and never a control that leaves
            // Apollo.
            if (/linkedin|extension|chrome|install|connect|integrat|\bsync\b|download/i.test(words)) continue;
            const offSite = b => { const a = b.closest('a[href]'); if (!a) return false; try { return new URL(a.getAttribute('href'), location.href).origin !== location.origin; } catch (_) { return true; } };
            const ok = [...dlg.querySelectorAll('button,[role="button"]')].filter(visible)
              .find(b => /^(?:access(?: email)?|reveal(?: email)?|confirm|continue|yes)\b/i.test(text(b)) && !offSite(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
            if (ok) { done.add(expected.revealing); ok.click(); break; }
          }
        }
      }
      if (match && !match.p.email) {
        const pops = [...document.querySelectorAll('[role="dialog"],[role="menu"],[role="tooltip"],[role="listbox"],[data-radix-popper-content-wrapper],[class*="popover" i],[class*="dropdown" i],[class*="tippy" i]')].filter(visible);
        const names = match.p.name.toLowerCase().split(/\s+/).map(n => n.replace(/[^a-z]/g, '')).filter(n => n.length >= 3);
        const ok = e => atEmployer(e) || (!domain && !PERSONAL.test(e) && names.some(n => e.split('@')[0].toLowerCase().includes(n)));
        const seen = pops.flatMap(p => text(p).match(EMAIL_RE) || []).filter(ok);
        const email = pickEmail(seen);
        if (email) {
          const pop = pops.find(p => text(p).includes(email));
          match.p.email = email;
          const pw = text(pop) + ' ' + badgeWords(pop);
          const pm = isVerified(pw), pwarn = NOT_VERIFIED.test(pw);
          match.p.verified = pm || (!pwarn && atCompany(email, match.p.company));
          match.p.verificationStatus = pm ? 'verified' : match.p.verified ? 'shown-by-apollo' : pwarn ? 'warned' : 'unknown';
        }
      }
    }
    // The status word lives in a tooltip shown on hover: point at the icon
    // beside the address, as you would, and read what it says.
    if (action === 'hover') {
      const match = bindings.get(expected.id);
      if (!match || !match.p.email) return { hovered: false };
      const icons = [...match.cell.querySelectorAll('svg,i,img,[class*="icon" i],[data-icon]')].slice(0, 3);
      for (const el of icons.length ? icons : [match.cell]) {
        for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove']) {
          const win = el.ownerDocument.defaultView;
          try { el.dispatchEvent(new win.MouseEvent(type, { bubbles: type !== 'mouseenter' && type !== 'pointerenter', cancelable: true, view: win })); } catch (_) {}
        }
      }
      return { hovered: true };
    }
    if (action === 'snapshot' && expected?.hovering) {
      const match = bindings.get(expected.hovering);
      // Read for every address not explicitly marked verified: a warning in
      // the tooltip ("Unverified email") always wins over "no warning shown".
      if (match && match.p.email && match.p.verificationStatus !== 'verified') {
        const tips = [...document.querySelectorAll('[role="tooltip"],[class*="tooltip" i],[class*="tippy" i],[data-radix-popper-content-wrapper],[class*="popover" i]')].filter(visible);
        const words = tips.map(t => text(t) + ' ' + badgeWords(t)).join(' ');
        if (words.trim()) {
          if (NOT_VERIFIED.test(words)) { match.p.verified = false; match.p.verificationStatus = 'warned'; }
          else if (isVerified(words)) { match.p.verified = true; match.p.verificationStatus = 'verified'; }
          match.p.tooltip = words.slice(0, 120);
        }
      }
    }
    if (action === 'reveal') {
      const match = bindings.get(expected.id);
      if (!match || match.p.name !== expected.name || match.p.company !== expected.company || match.p.title !== expected.title) return { reason: 'apollo-contact-changed' };
      if (match.p.email) return { rows: [match.p] };
      if (!match.p.canReveal) return { reason: 'apollo-email-unavailable' };
      // Only the single email control, never phone, export, sequence or send.
      match.button.click();
      return { clicked: true };
    }
    const empty = /no (?:people|results|contacts|records|matches) (?:found|match)|couldn.t find any (?:people|results)|try adjusting your filters|\b0 (?:people|results|contacts|records)\b|no records match/i.test(body);
    return { rows, empty, ready: rows.length > 0 || empty,
      hasSearch: [...document.querySelectorAll('input')].some(e => /search people/i.test(e.getAttribute('aria-label') || e.placeholder || '')) };
  }

  function rank(rows, ctx) {
    const E = root.ContactEnrichment;
    const discipline = E.disciplineOf(ctx.title);
    return rows.filter(p => {
      if (!sameEmployer(p.company, ctx.company) && !looseEmployer(p.company, ctx.company)) return false;
      const recruiter = /recruit|talent acquisition|talent partner|hiring/i.test(p.title);
      // A recruiter who hires for another field is out; one who hires this
      // field, the teams beside it, or anyone at all stays in to be ranked.
      if (recruiter) return E.coverageFit ? E.coverageFit(p.title, ctx.title) !== 'other' : true;
      return E.isHiringManagerFor ? E.isHiringManagerFor(p.title, ctx.title) : discipline && E.disciplineOf(p.title) === discipline && /\b(manager|director|head|chief|vp|lead)\b/i.test(p.title);
    }).map(p => ({ ...p, loose: !sameEmployer(p.company, ctx.company), score: E.scoreCandidate(p, {}, ctx) })).sort((a, b) => b.score - a.score);
  }
  function resultFor(p, ctx) {
    const E = root.ContactEnrichment;
    if (!E.isRealEmail(p.email) || E.isPersonalEmail(p.email)) return null;
    let domain = clean(ctx.domain).toLowerCase().replace(/^www\./, '');
    if (domain) {
      try { domain = new URL(domain.includes('://') ? domain : 'https://' + domain).hostname.replace(/^www\./, ''); }
      catch (_) { return null; }
    }
    // aoife@acme.com is Acme's, whether the job was on acme.com or
    // careers.acme.com; an address on some other domain is not.
    const at = p.email.split('@')[1].toLowerCase();
    // A near-match name ("Acme" for "Acme AI") with no website to check
    // against: the address itself must carry the employer's name.
    if (!domain && p.loose) {
      const label = at.split('.')[0].replace(/[^a-z0-9]/g, '');
      const names = companyNames(ctx.company).map(n => companyKey(n).replace(/ /g, '')).filter(n => n.length >= 3);
      if (!label || label.length < 3 || !names.some(n => n.startsWith(label) || label.startsWith(n))) { if (ctx) ctx._otherFirm = true; return null; }
    }
    if (domain && at !== domain && !domain.endsWith('.' + at) && !at.endsWith('.' + domain)) {
      // Same name, other firm: noted so the reason says so.
      if (ctx) ctx._otherFirm = true;
      return null;
    }
    return { ...p, firstName: p.name.replace(/^(?:(?:mr|mrs|ms|miss|dr|prof)\.?\s+)+/i, '').split(/\s+/)[0],
      provider: 'apollo-browser', source: 'apollo-browser', requiresReview: true,
      matchReasons: ['Employer matches the contact row', 'Role: ' + p.title,
        'Location: ' + (p.location || 'not reported'), 'Email status: ' + p.verificationStatus,
        'Ownership of this vacancy is not confirmed'] };
  }

  // THE SAME RECRUITER, REMEMBERED. Only people whose work email was read
  // at the employer are kept, per employer, with the date they were found.
  const memoryKey = ctx => companyKey(companyNames(ctx.company)[0]) || companyKey(ctx.company);
  async function rememberPeople(ctx, people) {
    const keep = (people || []).filter(p => p && p.email && p.name && p.title);
    if (!keep.length) return;
    const stored = (await chrome.storage.local.get(PEOPLE))[PEOPLE] || {};
    const now = Date.now();
    const key = memoryKey(ctx);
    const prior = (stored[key] || []).filter(p => now - p.at < PEOPLE_TTL && !keep.some(k => k.id === p.id || k.email === p.email));
    const fresh = keep.map(p => ({ id: p.id, name: p.name, title: p.title, company: p.company, location: p.location || '',
      email: p.email, verified: !!p.verified, verificationStatus: p.verificationStatus || 'unknown', sourceUrl: p.sourceUrl || '', at: now }));
    const next = {};
    for (const [k, v] of Object.entries(stored)) { const live = (v || []).filter(p => now - p.at < PEOPLE_TTL); if (live.length) next[k] = live; }
    next[key] = [...fresh, ...prior].slice(0, 12);
    // At most 300 employers, the most recent kept.
    const keys = Object.keys(next).sort((a, b) => Math.max(...next[b].map(p => p.at)) - Math.max(...next[a].map(p => p.at)));
    await chrome.storage.local.set({ [PEOPLE]: Object.fromEntries(keys.slice(0, 300).map(k => [k, next[k]])) });
  }
  // A remembered person is used only when they fit THIS job as well: the
  // same filter and score as a fresh search, the work email still at the
  // employer's domain, and a role that recruits or manages this field.
  async function recallPeople(ctx) {
    const E = root.ContactEnrichment;
    const now = Date.now();
    const list = (((await chrome.storage.local.get(PEOPLE))[PEOPLE] || {})[memoryKey(ctx)] || []).filter(p => now - p.at < PEOPLE_TTL);
    if (!list.length) return [];
    const out = [];
    const avoid = new Set((ctx.avoid || []).map(e => String(e).toLowerCase()));
    for (const p of rank(list, ctx).sort(byPreference(ctx))) {
      // Written to before and no reply: someone else this time.
      if (avoid.has(String(p.email || '').toLowerCase())) continue;
      const r = E.relevance ? E.relevance(p, ctx) : { role: 'recruiter', country: 'unknown' };
      if (r.role === 'other' || r.country === 'other') continue;
      // A place neither side can name ("Tokyo, Japan") is not a match: the
      // person's own country must appear in the job's location, unless the
      // job is remote or gives no place.
      const jobLoc = clean(ctx.location).toLowerCase();
      const theirs = clean(String(p.location || '').split(',').pop()).toLowerCase();
      if (r.country !== 'same' && jobLoc && !/remote|anywhere/.test(jobLoc) && !(theirs && jobLoc.includes(theirs))) continue;
      const hit = resultFor(p, { ...ctx });
      if (hit) out.push({ ...hit, remembered: true, foundAt: new Date(p.at).toISOString(),
        matchReasons: [...hit.matchReasons, 'Found at ' + p.company + ' on ' + new Date(p.at).toLocaleDateString('en-GB') + ' (no new search or credit)'] });
    }
    return out;
  }

  let active = null;
  let queue = Promise.resolve();
  const inFlight = new Map();
  async function save(key, entry) {
    const stored = await chrome.storage.local.get(STORE);
    const entries = Object.entries(stored[STORE] || {}).filter(([k, v]) => k !== key && Date.now() - v.at < TTL).slice(-49);
    await chrome.storage.local.set({ [STORE]: { ...Object.fromEntries(entries), [key]: { ...entry, at: Date.now() } } });
  }
  async function lookup(ctx) {
    const cfg = await root.ContactEnrichment.loadConfig();
    if (!cfg.enabled || cfg.provider !== 'apollo-browser') return fail('disabled');
    if (!ctx || !clean(ctx.company) || !clean(ctx.title)) return fail('no-company-or-title');
    const key = jobKey(ctx);
    if (inFlight.has(key)) return inFlight.get(key);
    // ONE AT A TIME, IN TURN. Bulk Apply tailors the next job while the
    // last one's follow-up is still looking: the second lookup used to be
    // refused as "busy" and that job went without a contact. It now waits
    // its turn (one Apollo tab at a time is still the rule).
    const turn = queue;
    const task = turn.then(() => { active = key; return run(ctx, key); }).finally(() => { if (active === key) active = null; inFlight.delete(key); });
    queue = task.catch(() => {});
    inFlight.set(key, task);
    return task;
  }
  async function run(ctx, key) {
    const previous = (await chrome.storage.local.get(STORE))[STORE]?.[key];
    if (previous && Date.now() - previous.at < TTL && previous.result?.results?.length) return { ...previous.result, cached: true };
    // Nobody right for this job yesterday is nobody right today: the same
    // search is not run again (and no credit spent) for a day. A sign-in,
    // a timeout or a busy page is not remembered, so those are tried again.
    if (previous && previous.state === 'complete' && Date.now() - previous.at < TTL
      && /^(?:no-match|apollo-email-unavailable|apollo-other-firm)$/.test(previous.result?.reason || '')) return { ...previous.result, cached: true };
    // Persist reveals before clicking. A popup close or worker restart must
    // not spend again on the same person within the same application.
    const revealed = previous && Date.now() - previous.at < TTL ? previous.revealed || [] : [];
    if (previous?.state === 'running' && Date.now() - previous.at < LIMIT_MS) return fail('apollo-busy');
    // Someone already found at this employer, who fits this job: no tab,
    // no search, no credit.
    try {
      const known = await recallPeople(ctx);
      if (known.length) {
        const memo = { ok: true, results: known.slice(0, 5), source: 'apollo-browser', remembered: true,
          trace: ['Used ' + known[0].name + ', found at ' + ctx.company + ' on ' + new Date(known[0].foundAt).toLocaleDateString('en-GB') + '. No search, no credit.'] };
        await save(key, { state: 'complete', revealed, company: ctx.company, title: ctx.title, location: ctx.location, result: memo });
        return memo;
      }
    } catch (_) { /* memory unreadable: search as usual */ }
    let tab, result = fail('apollo-timeout');
    const started = Date.now();
    const deadline = started + LIMIT_MS;
    const found = new Map();
    let readable = 0;
    const results = [];
    const trace = [];
    const status = async state => save(key, { state, revealed, company: ctx.company, title: ctx.title, location: ctx.location, result });
    await status('running');
    try {
      // A domain search Apollo dropped is not tried again for a week.
      const off = (await chrome.storage.local.get(DOMAIN_OFF))[DOMAIN_OFF];
      const noDomainSearch = !!(off && Date.now() - off < 7 * 24 * 60 * 60 * 1000);
      let domainDropped = false;
      const queries = searchUrls({ ...ctx, noDomainSearch });
      let domain = clean(ctx.domain).toLowerCase();
      try { domain = domain ? new URL(domain.includes('://') ? domain : 'https://' + domain).hostname.replace(/^www\./, '') : ''; } catch (_) { domain = ''; }
      // In Job Genie's minimised window, out of your tab bar (quiet-tab.js).
      tab = root.QuietTab ? await root.QuietTab.open('https://app.apollo.io/#/people') : await chrome.tabs.create({ url: 'https://app.apollo.io/#/people', active: false });
      const step = async (action, expected) => {
        const current = await bounded(chrome.tabs.get(tab.id));
        const cfg = await root.ContactEnrichment.loadConfig();
        if (!cfg.enabled || cfg.provider !== 'apollo-browser') throw new Error('apollo-cancelled');
        // Right after a navigation the tab reads "loading, about:blank" and
        // the address is only in pendingUrl: wait, do not call it moved.
        const url = current.pendingUrl || current.url || '';
        const loading = current.status === 'loading' || !url || url === 'about:blank';
        if (action === 'snapshot' && loading) return { rows: [], ready: false };
        if (!url.startsWith('https://app.apollo.io/')) throw new Error('apollo-navigation-changed');
        const response = await bounded(chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageStep, args: [action, expected || null] }));
        const value = response?.[0]?.result;
        if (!value) throw new Error('apollo-ui-changed');
        // A freshly opened Apollo tab can pass through its sign-in page
        // while it restores your session. Only a sign-in page that is
        // still there after a few seconds means you are signed out.
        if (value.reason === 'apollo-login-required' && action === 'snapshot' && Date.now() - started < LOGIN_GRACE_MS) return { rows: [], ready: false };
        if (value.reason) throw new Error(value.reason);
        return value;
      };
      let skipScoped = false;
      const E = root.ContactEnrichment;
      // TIME FOR THE EMAIL, NOT ONLY THE SEARCH. Every search used to run
      // first, each waiting up to 20s, and with no Location column nothing
      // ever counted as "enough": the time was gone before an address was
      // read or revealed ("no usable work email within the two-contact
      // limit", with the emails sitting in the table). Searching stops with
      // 45s still left, and as soon as the best person is in hand.
      const searchUntil = deadline - 45000;
      const where = q => { try { return new URLSearchParams(new URL(q).hash.split('?')[1]).get('personLocations[]') || ''; } catch (_) { return ''; } };
      // The same person seen again: keep the sighting that shows an email,
      // and the country Apollo filtered by when the table shows no location.
      const take = (p, query) => {
        const prev = found.get(p.id);
        const next = { ...p, query: prev && !p.email ? prev.query : query };
        if (!next.location && (prev?.location || where(query))) next.location = prev?.location || where(query);
        next.score = E.scoreCandidate(next, {}, ctx);
        if (!prev || (!prev.email && next.email) || (!prev.location && next.location)) found.set(p.id, next);
      };
      const avoidList = new Set((ctx.avoid || []).map(e => String(e).toLowerCase()));
      const usable = p => !!resultFor(p, { ...ctx }) && !avoidList.has(String(p.email || '').toLowerCase());
      for (const query of queries) {
        if (Date.now() >= searchUntil) break;
        const isDomain = /qOrganizationDomainsList/.test(query);
        if (isDomain && domainDropped) continue;
        if (skipScoped && !isDomain && /personLocations/.test(query)) continue;
        await chrome.tabs.update(tab.id, { url: query, active: false });
        let snapshot;
        const began = Date.now();
        const until = Math.min(searchUntil, Date.now() + 15000);
        do {
          snapshot = await step('snapshot', { query, domain });
          if (snapshot.ready) break;
          // Apollo rewrote the address without the domain: it does not take
          // that search. Back to the name search at once, and for a week.
          if (isDomain && snapshot.mismatch && Date.now() - began > 4000) {
            domainDropped = true;
            try { await chrome.storage.local.set({ [DOMAIN_OFF]: Date.now() }); } catch (_) {}
            break;
          }
          await delay(800);
        } while (Date.now() < until);
        if (isDomain && domainDropped) { trace.push('Apollo does not search by website here; searched by name.'); continue; }
        // One search that shows nothing readable (a country with nobody in
        // it, worded in a way not recognised) must not end the lookup: the
        // next search may well work. Only if none does is the page unreadable.
        if (!snapshot.ready) {
          trace.push('One search showed no readable results; trying the next.');
          // The other searches in the same country will read the same way:
          // go straight to the worldwide ones.
          if (/personLocations/.test(query) && !isDomain) skipScoped = true;
          continue;
        }
        readable++;
        for (const p of rank(snapshot.rows || [], ctx)) take(p, query);
        trace.push('Compared ' + (snapshot.rows || []).length + ' contact rows for ' + ctx.company + '.');
        // Enough to choose well: someone in the job's country who can act on
        // it and whose work email is already showing, or three such people
        // to compare.
        const fit = [...found.values()].filter(p => { const r = E.relevance(p, ctx); return r.role !== 'other' && r.country !== 'other'; });
        if (fit.some(p => usable(p) && E.relevance(p, ctx).country === 'same') || fit.filter(usable).length >= 2 || fit.length >= 3) break;
      }
      if (!readable) throw new Error('apollo-ui-changed');
      // People already written to without a reply are not chosen again, and
      // no credit is spent revealing them: their Apollo id is known from
      // when they were found.
      const avoid = new Set((ctx.avoid || []).map(e => String(e).toLowerCase()));
      const avoidIds = new Set();
      if (avoid.size) {
        try {
          const all = (await chrome.storage.local.get(PEOPLE))[PEOPLE] || {};
          for (const list of Object.values(all)) for (const p of list || []) if (avoid.has(String(p.email || '').toLowerCase())) avoidIds.add(p.id);
        } catch (_) {}
      }
      const avoided = p => avoidIds.has(p.id) || avoid.has(String(p.email || '').toLowerCase());
      if (avoid.size) trace.push('Not choosing ' + [...avoid].join(', ') + ': written to before with no reply.');
      const ranked = [...found.values()].filter(p => !avoided(p)).sort(byPreference(ctx));
      const waitFor = async (candidate, ms, revealing) => {
        const until = Math.min(deadline, Date.now() + ms);
        do {
          const s = await step('snapshot', { query: candidate.query, domain, person: candidate.id, revealing: revealing ? candidate.id : '' });
          const p = (s.rows || []).find(p => p.id === candidate.id && p.name === candidate.name && p.company === candidate.company && p.title === candidate.title);
          if (p && (!revealing || p.email)) return p;
          await delay(800);
        } while (Date.now() < until);
        return null;
      };
      for (const candidate of ranked) {
        if (Date.now() >= deadline) break;
        const visibleEmail = resultFor(candidate, ctx);
        if (visibleEmail) { results.push(visibleEmail); continue; }
        // Credits go only on someone better than the best already found:
        // the job's country, then the hiring manager, then the score.
        if (results.length && byPreference(ctx)(candidate, [...results].sort(byPreference(ctx))[0]) >= 0) continue;
        const already = revealed.includes(candidate.id);
        // ONE CREDIT PER JOB, on the best-matched person: the candidates are
        // in score order, so the first one without a free email is the one.
        if (!already && (!candidate.canReveal || revealed.length >= 1)) continue;
        await chrome.tabs.update(tab.id, { url: candidate.query, active: false });
        const current = await waitFor(candidate, 15000, false);
        if (!current) continue;
        let shown = current.email ? current : null;
        if (!shown && !already && current.canReveal) {
          revealed.push(candidate.id);
          await status('running');
          await step('reveal', { ...candidate, query: candidate.query });
          trace.push('Asked Apollo for ' + candidate.name + '\'s email.');
        }
        // Revealed now or on an earlier run: wait for the address to show.
        if (!shown) shown = await waitFor(candidate, 20000, true);
        const hit = shown && resultFor({ ...candidate, ...shown, loose: candidate.loose, score: candidate.score, location: shown.location || candidate.location }, ctx);
        if (hit && avoided(hit)) { trace.push(candidate.name + ' was written to before; not chosen.'); continue; }
        if (hit) {
          results.push(hit);
          result = { ok: true, results: results.slice(), source: 'apollo-browser', trace };
          await status('running');
        } else trace.push('No usable email showed for ' + candidate.name + '.');
      }
      // The best address found, but not marked verified in what is on
      // screen: hover its status icon and read the tooltip, once.
      results.sort(byPreference(ctx));
      const top = results[0];
      if (top && top.verificationStatus !== 'verified' && Date.now() < deadline + 15000) {
        try {
          await chrome.tabs.update(tab.id, { url: top.query, active: false });
          const shown = await waitFor(top, 15000, true);
          if (shown) {
            await step('hover', { id: top.id });
            for (let i = 0; i < 4; i++) {
              await delay(500);
              const s = await step('snapshot', { query: top.query, domain, hovering: top.id });
              const p = (s.rows || []).find(p => p.id === top.id && p.name === top.name);
              if (p && (p.verificationStatus === 'verified' || p.verificationStatus === 'warned')) {
                top.verified = p.verified; top.verificationStatus = p.verificationStatus;
                top.matchReasons = top.matchReasons.map(r => /^Email status/.test(r) ? 'Email status: ' + p.verificationStatus : r);
                break;
              }
            }
          }
        } catch (_) { /* the status stays unknown; the address is still offered for review */ }
      }
      result = { ok: true, results: results.sort(byPreference(ctx)).slice(0, 5),
        source: 'apollo-browser', reason: results.length ? '' : (ctx._otherFirm ? 'apollo-other-firm' : ranked.length ? 'apollo-email-unavailable' : 'no-match'), trace,
        // The people matched when none showed an email: their names let
        // the employer's own email format build the address instead.
        people: results.length || ctx._otherFirm ? [] : ranked.slice(0, 3).map(p => ({ name: p.name, title: p.title || '' })) };
    } catch (e) {
      // Apollo's own page did not load (no connection, the site down): not
      // a sign-in problem, and the message says so.
      const reason = /^apollo-/.test(e.message || '') ? e.message
        : /showing error page|ERR_|net::/i.test(e.message || '') ? 'apollo-offline' : 'apollo-browser-unavailable';
      result = results.length ? { ok: true, results, source: 'apollo-browser', reason, trace: [...trace, reason] } : { ...fail(reason), trace };
    } finally {
      if (tab?.id) { try { await bounded(chrome.tabs.remove(tab.id)); } catch (_) {} }
      await status(result.ok ? 'complete' : 'attention');
      try { if (result.ok && result.results?.length) await rememberPeople(ctx, result.results); } catch (_) {}
    }
    return result;
  }
  root.ApolloBrowser = { lookup, pageStep, rank, byPreference, resultFor, jobKey, searchUrls, companyNames, rememberPeople, recallPeople, employerDomain, PEOPLE, DOMAIN_OFF };
  if (typeof module !== 'undefined') module.exports = root.ApolloBrowser;
})(globalThis);
