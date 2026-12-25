/**
 * Job Genie - The job-site password, kept sealed
 *
 * The password Apply for me uses on job-site sign-in pages is stored
 * encrypted (AES-GCM, 256-bit). The key is made by the browser inside this
 * extension, kept in its IndexedDB, and marked non-extractable: it can
 * decrypt, but it can never be read out, exported or synced. So the
 * password is not in any storage dump, debug panel or copy of the
 * extension's settings, and it is decrypted only at the moment a sign-in
 * page needs it.
 *
 * A password saved before this (in plain text) is sealed the first time it
 * is read, and the plain copy is removed.
 *
 * globalThis.JGVault = { seal, open, isSealed, saveAccount, loadAccount }
 */
(function (root) {
  'use strict';
  const DB = 'jg_vault', STORE = 'keys', KEY_ID = 'account-v1';
  const K_ACCOUNT = 'jg_ats_account';
  const subtle = () => (root.crypto && root.crypto.subtle) || null;

  const b64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(String(s || '')), (c) => c.charCodeAt(0));

  // Where the key lives. IndexedDB in the extension; swappable in tests.
  let keyStore = {
    get: (id) => new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction(STORE, 'readonly');
        const g = tx.objectStore(STORE).get(id);
        g.onsuccess = () => resolve(g.result || null);
        g.onerror = () => reject(g.error);
      };
    }),
    put: (id, key) => new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction(STORE, 'readwrite');
        // Never over a key another page has just stored: what it sealed with
        // that key could not be read again (25 Dec 2026).
        const st = tx.objectStore(STORE), had = st.get(id);
        had.onsuccess = () => { if (!had.result) st.put(key, id); };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    }),
  };

  let keyP = null;
  function key() {
    if (!keyP) {
      keyP = (async () => {
        const have = await keyStore.get(KEY_ID);
        if (have) return have;
        const k = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await keyStore.put(KEY_ID, k);
        // Two pages making a key at once: the one stored wins.
        return (await keyStore.get(KEY_ID)) || k;
      })();
      keyP.catch(() => { keyP = null; });
    }
    return keyP;
  }

  const isSealed = (v) => !!(v && typeof v === 'object' && v.v === 1 && v.iv && v.ct);

  async function seal(text) {
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(String(text || '')));
    return { v: 1, iv: b64(iv), ct: b64(ct) };
  }

  /** The text, or null when it cannot be decrypted (the key was lost). */
  async function open(sealed) {
    if (!isSealed(sealed)) return null;
    try {
      const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, await key(), unb64(sealed.ct));
      return new TextDecoder().decode(pt);
    } catch (e) { return null; }
  }

  /** Save the job-site login: the email as it is, the password sealed. */
  async function saveAccount(email, password) {
    await chrome.storage.local.set({ [K_ACCOUNT]: { email: String(email || '').trim(), sealed: await seal(password) } });
  }

  /**
   * The job-site login: { email, password, unreadable }. unreadable is
   * true when a sealed password exists but cannot be decrypted.
   */
  async function loadAccount() {
    const r = await chrome.storage.local.get([K_ACCOUNT, 'workday_email', 'workday_password']);
    const a = r[K_ACCOUNT] || {};
    let email = String(a.email || '').trim();
    let password = '';
    let unreadable = false;
    if (isSealed(a.sealed)) {
      const p = await open(a.sealed);
      if (p == null) unreadable = true; else password = p;
    } else if (a.password) {
      // Saved in plain text by an earlier version: sealed now.
      password = String(a.password);
      try { await saveAccount(email, password); } catch (e) {}
    } else if (r.workday_password) {
      // The old Workday login box: one login for every job site now.
      email = email || String(r.workday_email || '').trim();
      password = String(r.workday_password);
      try { await saveAccount(email, password); } catch (e) {}
    }
    if (r.workday_password) { try { await chrome.storage.local.remove(['workday_password', 'workday_verify_password']); } catch (e) {} }
    return { email, password, unreadable };
  }

  const api = { seal, open, isSealed, saveAccount, loadAccount, K_ACCOUNT, _setKeyStore: (s) => { keyStore = s; keyP = null; } };
  root.JGVault = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
