/**
 * Job Genie - LeadRocks email check before a follow-up is sent
 *
 * LeadRocks' Realtime API checks whether an address exists. It does not
 * find new ones, so it sits in front of the follow-up: every address the
 * note is about to go to is checked first, with your own token.
 *
 *   - NOT VALID, DISPOSABLE, or A PERSONAL MAILBOX the employer did not
 *     publish: never emailed. A
 *     bounce is what gets a sender flagged, and a recruiter's inbox keeps
 *     every note you ever sent them.
 *   - VALID, CATCH-ALL or UNKNOWN: nothing changes; the usual rules
 *     decide. A mailbox that exists is not proof it is the right person,
 *     so a looked-up address still opens in Gmail for you to check.
 *   - The check failing (no credits, bad token, timeout) never stops a
 *     note. It is reported and the usual rules decide.
 *
 * Each address is checked once and remembered for 30 days, so repeat
 * applications to one employer do not spend credits again.
 *
 * API (https://help.leadrocks.io/en/articles/8336859-email-verifier-realtime-api):
 *   GET  https://api.leadrocks.io/v1/getcredits
 *   POST https://api.leadrocks.io/v1/verify-instant  { "email": "..." }
 *   Header: Authorization: <token>
 *
 * window.LeadRocksVerify
 */
(function (global) {
  'use strict';
  const BASE = 'https://api.leadrocks.io/v1';
  const K_TOKEN = 'leadrocks_token';
  const K_AUTH = 'leadrocks_auth_style';
  const K_CACHE = 'leadrocks_checked';
  const CACHE_DAYS = 30;
  const CACHE_MAX = 500;
  const TIMEOUT_MS = 20000;

  const ERRORS = {
    100: 'The LeadRocks token is not valid. Generate a new one under Realtime API.',
    101: 'LeadRocks could not read the request.',
    102: 'LeadRocks had a server error. Try again later.',
    103: 'Your LeadRocks credits are used up.',
    110: 'LeadRocks instant-check limit reached.',
    111: 'LeadRocks request limit reached. Try again later.',
  };

  const store = () => (global.chrome && chrome.storage && chrome.storage.local) || null;
  const get = (keys) => new Promise((r) => { const s = store(); if (!s) return r({}); s.get(keys, (x) => r(x || {})); });
  const set = (obj) => new Promise((r) => { const s = store(); if (!s) return r(); s.set(obj, () => r()); });
  const remove = (keys) => new Promise((r) => { const s = store(); if (!s) return r(); s.remove(keys, () => r()); });

  async function getToken() { return String((await get([K_TOKEN]))[K_TOKEN] || '').trim(); }
  async function saveToken(t) { await set({ [K_TOKEN]: String(t || '').trim() }); await remove([K_AUTH]); }
  async function clearToken() { await remove([K_TOKEN, K_AUTH]); }

  const yes = (v) => v === true || /^(yes|true|1)$/i.test(String(v == null ? '' : v).trim());

  // "Valid", "Not valid", "Catch-All", "Unknown", in any case or spacing.
  function normalizeState(s) {
    const t = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!t) return 'unknown';
    if (/^(notvalid|invalid|bad|undeliverable)$/.test(t)) return 'invalid';
    if (t === 'valid' || t === 'deliverable') return 'valid';
    if (/^catch/.test(t) || t === 'acceptall') return 'catch_all';
    return 'unknown';
  }

  function errorOf(status, body) {
    const e = body && body.error;
    const code = e && Number(e.code);
    if (code && ERRORS[code]) return { code, message: ERRORS[code] };
    if (e && e.message) return { code: code || status, message: 'LeadRocks: ' + String(e.message).slice(0, 160) };
    if (status === 401 || status === 403) return { code: 100, message: ERRORS[100] };
    if (status === 524 || status === 0) return { code: status, message: 'LeadRocks did not answer in time.' };
    return { code: status, message: 'LeadRocks returned HTTP ' + status + '.' };
  }

  // The docs show the bare token in the header and also call it a bearer
  // value. The bare form is tried first; if LeadRocks refuses it, the
  // Bearer form is tried once and whichever works is remembered.
  async function call(path, init, token, fetchImpl) {
    const f = fetchImpl || global.fetch;
    const remembered = (await get([K_AUTH]))[K_AUTH];
    const styles = remembered === 'bearer' ? ['bearer'] : remembered === 'bare' ? ['bare'] : ['bare', 'bearer'];
    let last = null;
    for (const style of styles) {
      const headers = Object.assign({}, (init && init.headers) || {}, {
        Authorization: style === 'bearer' ? 'Bearer ' + token : token,
      });
      let res, body = null;
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
      try {
        res = await f(BASE + path, Object.assign({}, init, { headers, signal: ctl ? ctl.signal : undefined }));
        try { body = await res.json(); } catch (e) { body = null; }
      } catch (e) {
        return { ok: false, code: 0, message: 'LeadRocks could not be reached.' };
      } finally { if (timer) clearTimeout(timer); }
      const refused = res.status === 401 || res.status === 403 || (body && body.error && Number(body.error.code) === 100);
      if (res.ok && body && body.status === 'success') {
        if (remembered !== style) await set({ [K_AUTH]: style });
        return { ok: true, data: body.data || {} };
      }
      last = Object.assign({ ok: false }, errorOf(res.status, body));
      if (!refused) break;
    }
    return last;
  }

  async function credits(opts) {
    const o = opts || {};
    const token = o.token || await getToken();
    if (!token) return { ok: false, code: 'no-token', message: 'No LeadRocks token saved.' };
    const r = await call('/getcredits', { method: 'GET' }, token, o.fetchImpl);
    if (!r.ok) return r;
    const n = Number(r.data.credits);
    return { ok: true, credits: Number.isFinite(n) ? n : null };
  }

  async function readCache() {
    const c = (await get([K_CACHE]))[K_CACHE];
    return c && typeof c === 'object' ? c : {};
  }
  async function writeCache(email, entry) {
    const c = await readCache();
    const cutoff = Date.now() - CACHE_DAYS * 864e5;
    for (const k of Object.keys(c)) if (!c[k] || !(c[k].at > cutoff)) delete c[k];
    c[email] = entry;
    const keys = Object.keys(c);
    if (keys.length > CACHE_MAX) {
      keys.sort((a, b) => c[a].at - c[b].at).slice(0, keys.length - CACHE_MAX).forEach((k) => delete c[k]);
    }
    await set({ [K_CACHE]: c });
  }

  /**
   * Check one address. Never throws.
   * -> { ok, state: valid|invalid|catch_all|unknown, safeToSend, disposable,
   *      freeAccount, roleAccount, cached, code, message }
   */
  async function verify(email, opts) {
    const o = opts || {};
    const addr = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(addr)) return { ok: false, code: 'bad-address', message: 'Not an email address.' };
    const token = o.token || await getToken();
    if (!token) return { ok: false, code: 'no-token', message: 'No LeadRocks token saved.' };
    if (o.useCache !== false) {
      const hit = (await readCache())[addr];
      if (hit && hit.at > Date.now() - CACHE_DAYS * 864e5) return Object.assign({ ok: true, cached: true }, hit.result);
    }
    const r = await call('/verify-instant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: addr }),
    }, token, o.fetchImpl);
    if (!r.ok) return r;
    const d = r.data || {};
    const result = {
      state: normalizeState(d.status),
      safeToSend: d.safe_to_send == null ? null : yes(d.safe_to_send),
      disposable: yes(d.disposable),
      freeAccount: yes(d.free_account),
      roleAccount: yes(d.role_account),
    };
    try { await writeCache(addr, { at: Date.now(), result }); } catch (e) {}
    return Object.assign({ ok: true, cached: false }, result);
  }

  /**
   * What the check means for the note about to go to `email`.
   * `published`: the employer published this address for hiring, so a
   * personal mailbox is theirs to choose (a small firm's gmail inbox).
   * -> { block, note }
   */
  function decide(email, r, opts) {
    const published = !!(opts && opts.published);
    const who = String(email || '');
    if (!r || !r.ok) {
      return { block: false, note: r && r.code === 'no-token' ? '' : 'Email check skipped: ' + ((r && r.message) || 'no answer') + '.' };
    }
    if (r.state === 'invalid') return { block: true, note: 'LeadRocks says ' + who + ' does not exist, so no note was sent.' };
    if (r.disposable) return { block: true, note: who + ' is a throwaway address, so no note was sent.' };
    if (r.freeAccount && !published) return { block: true, note: who + ' is a personal mailbox, not a work one, so no note was sent.' };
    if (r.state === 'valid') return { block: false, note: 'LeadRocks confirmed ' + who + ' exists.' };
    if (r.state === 'catch_all') return { block: false, note: 'LeadRocks: ' + who + ' is on a catch-all domain, so it could not be confirmed.' };
    return { block: false, note: 'LeadRocks could not confirm ' + who + '.' };
  }

  const api = { getToken, saveToken, clearToken, credits, verify, decide, normalizeState, BASE };
  global.LeadRocksVerify = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
