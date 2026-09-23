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
    return null;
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

  async function check(url, fetchImpl) {
    const p = parse(url);
    if (!p) return { live: null };
    const get = fetchImpl || ((u) => fetch(u, { headers: { Accept: 'application/json' }, credentials: 'omit' }));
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

  const api = { parse, check, schemaFromGreenhouse };
  root.PostingCheck = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
