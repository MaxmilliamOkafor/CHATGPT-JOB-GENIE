// YOUR LEADOCEAN AND FLOW KEYS FOLLOW YOUR ACCOUNT.
//
// The keys were saved on one device only, so a reinstall, a second
// computer or a cleared browser meant finding and pasting them again.
// Now a key saved while you are signed in is also kept against your Job
// Genie account, and any install you sign in to picks it up by itself.
//
// Kept in the user_integration_keys table, signed in as you, under
// row-level security: a row can be read or written only by the account it
// belongs to. The key travels over HTTPS straight from this extension to
// that table. It is never put in a URL, a log, the trace or the profile
// row the rest of the app reads.
//
// Until the website has that table, everything here does nothing and the
// key stays on this device as before. Nothing in an application waits on
// this file, and a failure here never stops one.
//
// globalThis.KeySync = { pull, push, remove, state, PROVIDERS }
(function (root) {
  'use strict';

  const SUPABASE_URL = 'https://wntpldomgjutwufphnpg.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndudHBsZG9tZ2p1dHd1ZnBobnBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MDY0NDAsImV4cCI6MjA4MjE4MjQ0MH0.vOXBQIg6jghsAby2MA1GfE-MNTRZ9Ny1W2kfUHGUzNM';
  const TABLE = 'user_integration_keys';
  const STATE = 'key_sync_state'; // { [provider]: 'account' | 'device' | 'signed-out' }

  // Each service: where its key lives on this device, and what one looks like.
  const PROVIDERS = {
    leadocean: { store: 'leadocean', api: () => root.LeadOcean, name: 'LeadOcean' },
    flow: { store: 'flow_linkedin', api: () => root.FlowLinkedIn, name: 'Flow' },
  };

  const local = () => (root.chrome && root.chrome.storage && root.chrome.storage.local) || null;
  async function get(k) { const s = local(); if (!s) return undefined; try { return (await s.get([k]))[k]; } catch (e) { return undefined; } }
  async function set(k, v) { const s = local(); if (!s) return; try { await s.set({ [k]: v }); } catch (e) {} }

  async function session() {
    const s = await get('ats_session');
    return s && s.access_token && s.user && s.user.id ? s : null;
  }
  const isKey = (provider, key) => {
    const a = PROVIDERS[provider] && PROVIDERS[provider].api();
    return !!(a && typeof a.isKey === 'function' && a.isKey(key));
  };
  async function localKey(provider) {
    const c = (await get(PROVIDERS[provider].store)) || {};
    return isKey(provider, c.apiKey) ? String(c.apiKey).trim() : '';
  }

  let fetchImpl = null;
  async function rest(s, method, path, body, prefer) {
    const f = fetchImpl || root.fetch;
    const res = await f(SUPABASE_URL + '/rest/v1/' + path, {
      method,
      headers: Object.assign({ apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        prefer ? { Prefer: prefer } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      // The website has no such table yet: not an error, just not synced.
      const err = new Error('key sync ' + method + ' ' + res.status);
      err.missing = res.status === 404 || res.status === 406;
      throw err;
    }
    if (res.status === 204) return null;
    try { return await res.json(); } catch (e) { return null; }
  }

  async function mark(provider, where) {
    const st = Object.assign({}, (await get(STATE)) || {});
    if (st[provider] === where) return;
    st[provider] = where;
    await set(STATE, st);
  }
  async function state() { return (await get(STATE)) || {}; }

  /** Keep this device's key for a service against the account. */
  async function push(provider) {
    if (!PROVIDERS[provider]) return false;
    const key = await localKey(provider);
    if (!key) return false;
    const s = await session();
    if (!s) { await mark(provider, 'signed-out'); return false; }
    try {
      await rest(s, 'POST', TABLE + '?on_conflict=user_id,provider',
        { user_id: s.user.id, provider, api_key: key, updated_at: new Date().toISOString() },
        'resolution=merge-duplicates,return=minimal');
      await mark(provider, 'account');
      return true;
    } catch (e) {
      await mark(provider, 'device');
      return false;
    }
  }

  /** You pressed Clear: the account's copy goes too. */
  async function remove(provider) {
    if (!PROVIDERS[provider]) return false;
    const s = await session();
    if (!s) return false;
    try {
      await rest(s, 'DELETE', TABLE + '?user_id=eq.' + encodeURIComponent(s.user.id) + '&provider=eq.' + encodeURIComponent(provider), null, 'return=minimal');
      await mark(provider, 'device');
      return true;
    } catch (e) { return false; }
  }

  /**
   * On opening, signed in: a service with no key on this device takes the
   * account's; one with a key the account lacks is saved to it. A key on
   * this device is never replaced by the account's: the one you typed
   * here last is the one you meant.
   */
  let pulling = null;
  function pull() {
    if (pulling) return pulling;
    pulling = (async () => {
      const s = await session();
      if (!s) { for (const p of Object.keys(PROVIDERS)) if (await localKey(p)) await mark(p, 'signed-out'); return { ok: false, reason: 'signed-out' }; }
      let rows;
      try {
        rows = await rest(s, 'GET', TABLE + '?select=provider,api_key&user_id=eq.' + encodeURIComponent(s.user.id));
      } catch (e) {
        for (const p of Object.keys(PROVIDERS)) if (await localKey(p)) await mark(p, 'device');
        return { ok: false, reason: e && e.missing ? 'no-table' : 'failed' };
      }
      const remote = {};
      for (const r of Array.isArray(rows) ? rows : []) if (r && PROVIDERS[r.provider]) remote[r.provider] = String(r.api_key || '').trim();
      const restored = [];
      for (const p of Object.keys(PROVIDERS)) {
        const here = await localKey(p);
        if (here) {
          if (remote[p] === here) await mark(p, 'account'); else await push(p);
        } else if (isKey(p, remote[p])) {
          const cur = (await get(PROVIDERS[p].store)) || {};
          await set(PROVIDERS[p].store, Object.assign({ enabled: true }, cur, { apiKey: remote[p] }));
          await mark(p, 'account');
          restored.push(p);
        }
      }
      return { ok: true, restored };
    })().finally(() => { pulling = null; });
    return pulling;
  }

  // ---- in the popup ---------------------------------------------------------

  const WORDS = {
    account: 'Saved to your Job Genie account: any install you sign in to has it.',
    device: 'Saved on this device only. Account saving starts once the website is updated.',
    'signed-out': 'Saved on this device only. Sign in to keep it with your account.',
  };
  function bind(doc) {
    const cards = { leadocean: ['leadOceanStatus', 'leadOceanClearBtn'], flow: ['flowStatus', 'flowClearBtn'] };
    const lines = {};
    for (const [p, [statusId, clearId]] of Object.entries(cards)) {
      const status = doc.getElementById(statusId);
      if (!status) continue;
      const line = doc.createElement('div');
      line.className = 'fu-note jg-key-sync';
      line.id = 'jgKeySync-' + p;
      status.parentNode.insertBefore(line, status.nextSibling);
      lines[p] = line;
      const clear = doc.getElementById(clearId);
      if (clear) clear.addEventListener('click', () => { remove(p).catch(() => {}); });
    }
    const draw = async () => {
      const st = await state();
      for (const [p, line] of Object.entries(lines)) {
        const has = await localKey(p);
        line.textContent = has ? (WORDS[st[p]] || '') : '';
        line.dataset.where = has ? (st[p] || '') : '';
      }
    };
    try {
      root.chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        // A key typed and saved here goes to the account. Clearing is
        // handled by the Clear button alone, so signing out or wiping
        // this device never deletes the account's copy.
        for (const [p, def] of Object.entries(PROVIDERS)) {
          const ch = changes[def.store];
          if (!ch) continue;
          const now = ch.newValue && isKey(p, ch.newValue.apiKey) ? String(ch.newValue.apiKey).trim() : '';
          const was = ch.oldValue && ch.oldValue.apiKey ? String(ch.oldValue.apiKey).trim() : '';
          if (now && now !== was) push(p).then(draw).catch(() => {});
        }
        if (changes.ats_session && changes.ats_session.newValue) pull().then(draw).catch(() => {});
        if (changes[STATE] || changes.leadocean || changes.flow_linkedin) draw().catch(() => {});
      });
    } catch (e) { /* not an extension page */ }
    pull().then(draw).catch(() => draw());
  }
  if (root.document && root.document.addEventListener) {
    const go = () => { try { bind(root.document); } catch (e) {} };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', go); else go();
  }

  const api = { pull, push, remove, state, PROVIDERS, TABLE, STATE, _setFetch: (f) => { fetchImpl = f; } };
  root.KeySync = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
