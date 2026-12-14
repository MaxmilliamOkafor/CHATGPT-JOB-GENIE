/**
 * Job Genie - Is the posting still open, and what does its form ask?
 *
 * Greenhouse, Lever and Ashby all publish their open jobs for free. A
 * posting they no longer list is closed, and finding that out before
 * tailoring means a closed job never spends your AI tailoring credits.
 *
 * Greenhouse also publishes each form's questions: the wording, whether
 * each one is required, and every dropdown choice. apply-engine.js uses
 * that to pick real choices in Greenhouse's custom dropdowns.
 *
 * Only a definite answer counts. A network error, a board this does not
 * know, or an unexpected reply is "unknown", never "closed".
 *
 * Runs in the background worker (cross-origin fetch). globalThis.PostingCheck
 */
(function (root) {
  'use strict';

  /** { board, token, id } for a direct posting URL, else null. */
  function parse(url) {
    let u;
    try { u = new URL(String(url || '')); } catch (e) { return null; }
    const h = u.hostname.toLowerCase();
    let m;
    if (/(^|\.)greenhouse\.io$/.test(h)) {
      m = u.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
      if (m && m[1] !== 'embed') return { board: 'greenhouse', token: m[1], id: m[2] };
      if (u.searchParams.get('for') && u.searchParams.get('token')) return { board: 'greenhouse', token: u.searchParams.get('for'), id: u.searchParams.get('token') };
      return null;
    }
    if (/^jobs\.(eu\.)?lever\.co$/.test(h)) {
      m = u.pathname.match(/^\/([^/]+)\/([0-9a-f-]{20,})/i);
      if (m) return { board: 'lever', token: m[1], id: m[2], eu: /\.eu\./.test(h) };
      return null;
    }
    if (h === 'jobs.ashbyhq.com') {
      m = u.pathname.match(/^\/([^/]+)\/([0-9a-f-]{20,})/i);
      if (m) return { board: 'ashby', token: m[1], id: m[2] };
    }
    // Workday draws its page with a script, so the job's own JSON is asked:
    // /<locale>/<site>/job/<path> is /wday/cxs/<tenant>/<site>/job/<path>.
    if (/\.myworkdayjobs\.com$/.test(h)) {
      m = u.pathname.replace(/\/(?:apply|applyManually)\/?$/i, '').match(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/job\/(.+)$/);
      if (m) return { board: 'workday', api: 'https://' + h + '/wday/cxs/' + h.split('.')[0].replace(/-/g, '_') + '/' + m[1] + '/job/' + m[2] };
      return null;
    }
    if (h === 'apply.workable.com' && /^\/[^/]+\/j\/[A-Za-z0-9]+/.test(u.pathname)) return { board: 'workable', page: u.origin + u.pathname };
    if (/\.bamboohr\.com$/.test(h) && h !== 'www.bamboohr.com') {
      m = u.pathname.match(/^\/careers\/(\d+)/);
      if (m) return { board: 'bamboohr', api: 'https://' + h + '/careers/' + m[1] + '/detail' };
      return null;
    }
    if (h === 'recruiting.paylocity.com' && /^\/recruiting\/jobs\/(?:details|apply)\//i.test(u.pathname)) return { board: 'paylocity', page: u.origin + u.pathname };
    return null;
  }

  // CLOSED, BY THE SITE'S OWN SIGNAL (measured on real open and closed
  // postings): Workday's job JSON answers 403 with errorCode S22; Workable
  // redirects to apply.workable.com/oops; BambooHR's job JSON answers 404
  // or sends you to the list of jobs; Paylocity redirects to JobNotFound.
  // Anything else (a block, a 429, a timeout) is "unknown", never closed.
  async function boardSignal(p, fetchImpl) {
    const go = fetchImpl || ((u, json) => fetch(u, { headers: json ? { Accept: 'application/json' } : {}, credentials: 'omit', signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined), redirect: 'follow' }));
    const finalUrl = (r, fallback) => { try { return new URL(r.url || fallback); } catch (e) { return null; } };
    if (p.board === 'workday') {
      const r = await go(p.api, true);
      const body = await r.text().catch(() => '');
      if (r.status === 200 && /jobPostingInfo/.test(body)) return { live: true, board: p.board };
      let code = '';
      try { code = String((JSON.parse(body) || {}).errorCode || ''); } catch (e) {}
      return r.status === 403 && code === 'S22' ? { live: false, board: p.board, said: 'Workday says this job is no longer posted' } : { live: null };
    }
    if (p.board === 'workable') {
      const r = await go(p.page);
      const f = finalUrl(r, p.page);
      if (f && f.hostname === 'apply.workable.com' && f.pathname.replace(/\/$/, '') === '/oops') return { live: false, board: p.board, said: 'Workable shows its "oops" page for this job' };
      return { live: r.status === 200 ? true : null, board: p.board };
    }
    if (p.board === 'bamboohr') {
      const r = await go(p.api, true);
      const f = finalUrl(r, p.api);
      if (r.status === 404 || (f && (f.hostname === 'www.bamboohr.com' || f.pathname.replace(/\/$/, '') === '/careers'))) return { live: false, board: p.board, said: 'BambooHR no longer lists this job' };
      const body = r.status === 200 ? await r.text().catch(() => '') : '';
      return { live: /"jobOpening"/.test(body) ? true : null, board: p.board };
    }
    if (p.board === 'paylocity') {
      const r = await go(p.page);
      const f = finalUrl(r, p.page);
      if (f && /\/recruiting\/jobs\/jobnotfound/i.test(f.pathname)) return { live: false, board: p.board, said: 'Paylocity says "Job Not Found"' };
      return { live: r.status === 200 ? true : null, board: p.board };
    }
    return { live: null };
  }

  const GH_TYPE = { input_text: 'text', textarea: 'textarea', input_file: 'file', multi_value_single_select: 'select',
    multi_value_multi_select: 'select', multi_select: 'select', single_select: 'select', boolean: 'select' };

  /** Greenhouse's question list as { fieldName: { label, required, type, options } }. */
  function schemaFromGreenhouse(data) {
    const out = {};
    for (const q of (data && data.questions) || []) {
      const label = String(q.label || '').replace(/\s*\*+\s*$/, '').trim();
      for (const f of q.fields || []) {
        if (!f || !f.name) continue;
        out[f.name] = {
          label,
          required: !!q.required,
          type: GH_TYPE[f.type] || 'text',
          options: (f.values || []).map((v) => String((v && v.label) || '').trim()).filter(Boolean),
        };
      }
    }
    return out;
  }

  // ── A POSTING THAT SAYS IT IS CLOSED, ON ANY SITE ──────────────────
  //
  // Any careers site says so in words: "no longer accepting
  // applications", "this position has been filled", "n'est plus
  // disponible", "Stelle ist bereits besetzt". Only wording that names a
  // job, a posting or applications counts, so "this browser is no longer
  // supported" on the same page never closes a job.
  const JOB = '(?:job|position|role|vacancy|posting|opening|listing|requisition|opportunity|advert)';
  const CLOSED = [
    /\bno longer (?:accepting|taking|receiving) (?:applications|applicants|candidates|submissions)\b/i,
    new RegExp('\\b(?:this|the) ' + JOB + ' (?:is|has been|was) (?:now )?(?:closed|filled|expired|removed|taken down|archived|no longer (?:open|active|available|accepting applications))\\b', 'i'),
    new RegExp('\\b' + JOB + ' (?:you(?:\'re| are) looking for|you requested) (?:is no longer|has (?:been )?(?:expired|closed|removed|filled)|no longer exists|does not exist)', 'i'),
    new RegExp('\\b' + JOB + 's? (?:has|have) (?:been )?(?:filled|closed|expired)\\b', 'i'),
    new RegExp('\\b' + JOB + '[^.!?\\n]{0,40}\\bno longer (?:available|open|active|exists?)\\b', 'i'),
    /\bapplications? (?:for this (?:role|position|job|vacancy) )?(?:are|is|have|has) (?:now )?(?:closed|been closed)\b/i,
    /\b(?:this|the) (?:job|position|vacancy|posting) (?:has )?expired\b/i,
    // French, German, Spanish, Italian, Dutch, Portuguese.
    /\b(?:cette offre|ce poste|l'offre|l’offre|cette annonce)[^.!?\n]{0,40}\b(?:n'est plus (?:disponible|en ligne|active)|n’est plus (?:disponible|en ligne|active)|a (?:été )?(?:expiré|pourvue?|clôturée?))/i,
    /\b(?:le poste|ce poste) a été pourvu\b|\boffre (?:expirée|clôturée|pourvue)\b|\bcandidatures? (?:sont |est )?(?:closes?|clôturées?)\b/i,
    /\b(?:diese )?(?:Stelle|Stellenanzeige|Position|Ausschreibung|Anzeige)[^.!?\n]{0,40}\b(?:ist )?(?:bereits besetzt|nicht mehr (?:verfügbar|aktiv|online|vakant|ausgeschrieben)|abgelaufen)\b/i,
    /\bBewerbungsfrist (?:ist )?abgelaufen\b|\bkeine Bewerbungen mehr\b/i,
    /\b(?:esta oferta|la oferta|el puesto|esta vacante|la vacante)[^.!?\n]{0,40}\b(?:ya no está (?:disponible|activa)|ha (?:caducado|expirado|sido cubiert[oa]|cerrado)|está cerrada)\b/i,
    /\bya no (?:acepta|se aceptan) (?:solicitudes|candidaturas|postulaciones)\b/i,
    /\b(?:questa offerta|la posizione|questo annuncio)[^.!?\n]{0,40}\b(?:non è più (?:disponibile|attiv[ao])|è (?:stata )?(?:chiusa|scaduta|coperta))\b/i,
    /\b(?:deze )?vacature[^.!?\n]{0,40}\b(?:is (?:niet meer beschikbaar|gesloten|vervuld|verlopen))\b/i,
    /\b(?:esta )?vaga[^.!?\n]{0,40}\b(?:não está mais disponível|foi (?:encerrada|preenchida)|está encerrada|expirou)\b/i,
  ];
  // A CLOSED MESSAGE THAT IS NOT SHOWING. Phenom career sites
  // (careers.mastercard.com, 2026-11-09) ship "We're sorry...this specific
  // position is no longer available" in the HTML of every live job, inside
  // a block the page hides once the job loads. Read as text, every live
  // Phenom job looked closed. The block is taken out before the words are
  // read; a tab's own text (innerText) never had it.
  const DORMANT_CLOSED = /<([a-z][\w-]*)\b[^>]*(?:data-ph-at-id="job-(?:expire-block|completion-info|completion-suggestion-info)"|key="[^"]*job-expire-view[^"]*")[^>]*>[\s\S]*?<\/\1>/gi;
  const dormantClosedOut = (html) => String(html || '').replace(DORMANT_CLOSED, ' ');

  /** The wording that says this posting is closed, or ''. */
  function closedWording(pageText) {
    const t = String(pageText || '').replace(/\s+/g, ' ');
    for (const re of CLOSED) { const m = t.match(re); if (m) return m[0].trim(); }
    return '';
  }

  async function check(url, fetchImpl, opts) {
    const o = opts || {};
    // Greenhouse sends a closed posting to its board with ?error=true.
    try {
      const u = new URL(String(url || ''));
      if (/(^|\.)greenhouse\.io$/i.test(u.hostname) && u.searchParams.get('error') === 'true') return { live: false, board: 'greenhouse', said: 'Greenhouse sent this posting back to the job board' };
    } catch (e) {}
    const p = parse(url);
    if (p && (p.board === 'workday' || p.board === 'workable' || p.board === 'bamboohr' || p.board === 'paylocity')) {
      const said = closedWording(o.text);
      if (said) return { live: false, board: p.board, said };
      try { return await boardSignal(p, fetchImpl); } catch (e) { return { live: null }; }
    }
    if (!p) {
      // Any other site: the page's own words. The text already read from
      // the tab when there is one, the page itself otherwise.
      const said = closedWording(o.text);
      if (said) return { live: false, board: 'the job site', said };
      if (o.text || !/^https?:/i.test(String(url || ''))) return { live: null };
      try {
        const r = await (fetchImpl || ((u) => fetch(u, { credentials: 'omit', signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined), redirect: 'follow' })))(url);
        // Gone is gone; anything else that is not a page says nothing.
        if (r.status === 404 || r.status === 410) return { live: false, board: 'the job site', said: 'the posting page no longer exists (' + r.status + ')' };
        if (!r.ok) return { live: null };
        const page = htmlToText(dormantClosedOut(await r.text()));
        const w = closedWording(page);
        return w ? { live: false, board: 'the job site', said: w } : { live: null };
      } catch (e) { return { live: null }; }
    }
    const get = fetchImpl || ((u) => fetch(u, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined) }));
    try {
      if (p.board === 'greenhouse') {
        const r = await get('https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(p.token) + '/jobs/' + encodeURIComponent(p.id) + '?questions=true');
        if (r.status === 404) return { live: false, board: p.board };
        if (!r.ok) return { live: null };
        const data = await r.json();
        return { live: true, board: p.board, schema: schemaFromGreenhouse(data) };
      }
      if (p.board === 'lever') {
        const r = await get('https://api.' + (p.eu ? 'eu.' : '') + 'lever.co/v0/postings/' + encodeURIComponent(p.token) + '/' + encodeURIComponent(p.id));
        if (r.status === 404) return { live: false, board: p.board };
        return { live: r.ok ? true : null, board: p.board };
      }
      if (p.board === 'ashby') {
        const r = await get('https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(p.token));
        if (!r.ok) return { live: null };
        const data = await r.json();
        const jobs = (data && data.jobs) || [];
        if (!jobs.length) return { live: null };   // an empty board is a surprise, not proof
        const id = p.id.toLowerCase();
        const found = jobs.some((j) => String(j.id || '').toLowerCase() === id || String(j.jobUrl || j.applyUrl || '').toLowerCase().includes(id));
        return { live: found, board: p.board };
      }
    } catch (e) {
      return { live: null };
    }
    return { live: null };
  }

  // ── THE FULL POSTING, FROM THE BOARD'S OWN FEED ─────────────────────
  //
  // A company careers page often shows the title and location and loads
  // the description late, in an iframe, or behind "show more". The board
  // behind it publishes the whole text for free, so when the page gives
  // too little, this reads it there.
  function htmlToText(html) {
    let t = String(html || '');
    // Greenhouse sends the HTML escaped once more.
    if (/&lt;\/?[a-z]/i.test(t)) t = decode(t);
    // A note hidden in the ad for AI tools is never read (job-ad-guard.js).
    if (typeof JobAdGuard !== 'undefined') t = JobAdGuard.cleanHtml(t).html;
    t = t.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
      .replace(/<\s*li[^>]*>/gi, '\n- ')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\s*\/\s*(p|div|li|ul|ol|h[1-6]|section|tr)\s*>/gi, '\n')
      .replace(/<\s*(h[1-6])[^>]*>/gi, '\n\n')
      .replace(/<[^>]+>/g, ' ');
    t = decode(t);
    t = t.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n{2,}- /g, '\n- ').trim();
    return typeof JobAdGuard !== 'undefined' ? JobAdGuard.cleanText(t).text : t;
  }
  function decode(t) {
    return String(t || '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&');
  }

  /**
   * Which board posting this is: from the page's own URL, from a board
   * link or iframe on it, or from a gh_jid on a company page whose
   * Greenhouse board is named somewhere on the page.
   */
  function locate(url, links) {
    const all = [url].concat(Array.isArray(links) ? links : []).filter(Boolean);
    // Only the boards that publish the full text; a Workday or Workable
    // link is known to the closed check but has no feed here.
    for (const l of all) { const p = parse(l); if (p && /^(?:greenhouse|lever|ashby)$/.test(p.board)) return p; }
    let jid = '';
    try { jid = new URL(String(url || '')).searchParams.get('gh_jid') || ''; } catch (e) {}
    if (/^\d+$/.test(jid)) {
      for (const l of all) {
        const m = String(l).match(/greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=|v1\/boards\/)?([A-Za-z0-9_-]+)/);
        const q = String(l).match(/[?&]for=([A-Za-z0-9_-]+)/);
        const token = (q && q[1]) || (m && !/^(embed|v1|jobs?)$/.test(m[1]) && m[1]);
        if (token) return { board: 'greenhouse', token, id: jid };
      }
    }
    return null;
  }

  async function text(url, links, fetchImpl) {
    const p = locate(url, links);
    if (!p) return { ok: false, reason: 'not a Greenhouse, Lever or Ashby posting' };
    const get = fetchImpl || ((u) => fetch(u, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined) }));
    try {
      if (p.board === 'greenhouse') {
        const r = await get('https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(p.token) + '/jobs/' + encodeURIComponent(p.id) + '?content=true');
        if (!r.ok) return { ok: false, reason: 'Greenhouse ' + r.status };
        const d = await r.json();
        return { ok: true, board: p.board, text: htmlToText(d.content), title: d.title || '', location: (d.location && d.location.name) || '' };
      }
      if (p.board === 'lever') {
        const r = await get('https://api.' + (p.eu ? 'eu.' : '') + 'lever.co/v0/postings/' + encodeURIComponent(p.token) + '/' + encodeURIComponent(p.id));
        if (!r.ok) return { ok: false, reason: 'Lever ' + r.status };
        const d = await r.json();
        const lists = (d.lists || []).map((x) => (x.text || '') + '\n' + htmlToText(x.content)).join('\n\n');
        return { ok: true, board: p.board, text: [(d.description ? htmlToText(d.description) : '') || d.descriptionPlain, lists, (d.additional ? htmlToText(d.additional) : '') || d.additionalPlain].filter(Boolean).join('\n\n').trim(),
          title: d.text || '', location: (d.categories && d.categories.location) || '' };
      }
      if (p.board === 'ashby') {
        const r = await get('https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(p.token));
        if (!r.ok) return { ok: false, reason: 'Ashby ' + r.status };
        const d = await r.json();
        const id = p.id.toLowerCase();
        const j = ((d && d.jobs) || []).find((x) => String(x.id || '').toLowerCase() === id || String(x.jobUrl || x.applyUrl || '').toLowerCase().includes(id));
        if (!j) return { ok: false, reason: 'Ashby: posting not on the board' };
        return { ok: true, board: p.board, text: (j.descriptionHtml ? htmlToText(j.descriptionHtml) : '') || j.descriptionPlain, title: j.title || '', location: j.location || '' };
      }
    } catch (e) {
      return { ok: false, reason: String((e && e.message) || e) };
    }
    return { ok: false, reason: 'unknown board' };
  }

  /**
   * The employer's official name from the job board, for a page that did
   * not show it. Greenhouse publishes it for every board.
   */
  // theadvocates.wd1.myworkdayjobs.com/en-US/Careers/job/Dublin/Title_R1
  // is served from .../wday/cxs/theadvocates/Careers/job/Dublin/Title_R1.
  function workday(url) {
    try {
      const u = new URL(url);
      if (!/\.myworkdayjobs\.com$/i.test(u.hostname)) return null;
      const tenant = u.hostname.split('.')[0].replace(/-/g, '_');
      const parts = u.pathname.split('/').filter(Boolean);
      if (/^[a-z]{2}(?:-[A-Z]{2})?$/.test(parts[0] || '')) parts.shift();
      const at = parts.indexOf('job');
      if (at < 1) return null;
      return 'https://' + u.hostname + '/wday/cxs/' + encodeURIComponent(tenant) + '/' + parts.slice(0, at).map(encodeURIComponent).join('/')
        + '/job/' + parts.slice(at + 1).map(encodeURIComponent).join('/');
    } catch (e) { return null; }
  }

  async function company(url, links, fetchImpl) {
    const get = fetchImpl || ((u) => fetch(u, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined) }));
    const wd = workday(url);
    if (wd) {
      try {
        const r = await get(wd);
        if (!r.ok) return { name: '' };
        const data = await r.json();
        const ho = (data && data.hiringOrganization) || {};
        const name = decode(String(ho.name || '')).replace(/\s+/g, ' ').trim();
        let website = '';
        try { website = ho.url ? new URL(String(ho.url)).hostname.replace(/^www\./, '').toLowerCase() : ''; } catch (e) {}
        return { name: name.length < 120 ? name : '', website };
      } catch (e) { return { name: '' }; }
    }
    const p = locate(url, links);
    if (!p || p.board !== 'greenhouse') return { name: '' };
    try {
      const r = await get('https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(p.token));
      if (!r.ok) return { name: '' };
      const data = await r.json();
      const name = decode(String((data && data.name) || '')).replace(/\s+/g, ' ').trim();
      return { name: name.length < 120 ? name : '' };
    } catch (e) { return { name: '' }; }
  }

  const api = { parse, check, closedWording, schemaFromGreenhouse, text, locate, htmlToText, company, workday };
  root.PostingCheck = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
