/* profile-cv.js -- THE CV ON YOUR PROFILE, AS IT IS (20 Dec 2026).
 *
 * Max: "easy apply jobs shouldn't be tailored, just attach my current CV
 * on my profile without creating new ones". LinkedIn Easy Apply gets the
 * file uploaded on the Job Genie website (profiles.cv_file_path in the
 * private "cvs" bucket), byte for byte: no tailoring, no new PDF.
 *
 * Loaded by background.js (importScripts). Content scripts ask for it with
 * { action: 'JG_PROFILE_CV' }; a page fetch would be refused by the page's
 * own rules on LinkedIn. The file is kept in storage (jg_profile_cv) under
 * its storage path, so a new upload on the website is picked up and an
 * unchanged one is never downloaded twice.
 */
(function (root) {
  'use strict';
  const SUPABASE_URL = 'https://wntpldomgjutwufphnpg.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndudHBsZG9tZ2p1dHd1ZnBobnBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MDY0NDAsImV4cCI6MjA4MjE4MjQ0MH0.vOXBQIg6jghsAby2MA1GfE-MNTRZ9Ny1W2kfUHGUzNM';

  const get = (keys) => new Promise((r) => chrome.storage.local.get(keys, (x) => r(x || {})));
  const set = (o) => new Promise((r) => chrome.storage.local.set(o, () => r()));

  // "Maxmilliam_Okafor_CV.pdf", "Maxmilliam Okafor CV" and
  // "maxmilliam-okafor-cv.PDF" are the same document on LinkedIn's list.
  function sameName(a, b) {
    const n = (s) => String(s || '').trim().toLowerCase().replace(/\.(pdf|docx?|rtf|txt)$/i, '').replace(/[^a-z0-9]+/g, '');
    return !!n(a) && n(a) === n(b);
  }

  function mimeOf(name, type) {
    if (type && type !== 'application/octet-stream') return type;
    const ext = ((String(name || '').match(/\.([a-z0-9]+)$/i) || [])[1] || 'pdf').toLowerCase();
    return ext === 'pdf' ? 'application/pdf' : ext === 'doc' ? 'application/msword'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }

  async function refreshed(session) {
    try {
      const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!r.ok) return null;
      const d = await r.json();
      const s = Object.assign({}, session, { access_token: d.access_token, refresh_token: d.refresh_token || session.refresh_token, user: d.user || session.user });
      await set({ ats_session: s });
      return s;
    } catch (e) { return null; }
  }

  /**
   * THE PROFILE THE FORMS ARE FILLED FROM IS THE ONE ON YOUR ACCOUNT
   * (27 Dec 2026). Page autofill, the Workday job descriptions and the CV
   * above read the copy in storage (ats_profile), and only opening the popup
   * renewed it: a line corrected on the website (FLUX Kontext at Solim) kept
   * going into forms from the old copy, and the old CV file with it.
   * `renew`: may renew an expired sign-in (it lasts an hour, so it nearly
   * always has expired when the browser starts). A sign-in the popup renewed
   * meanwhile is used instead of renewing it again.
   */
  let busy = null;
  function refreshSavedProfile(o) {
    if (!busy) busy = readProfile(o || {}).catch(() => false).then((r) => { busy = null; return r; });
    return busy;
  }
  async function readProfile({ maxAgeMs = 0, renew = false }) {
    const st = await get(['ats_session', 'ats_profile', 'jg_profile_at']);
    let session = st.ats_session;
    if (!session || !session.access_token || !session.user || !session.user.id) return false;
    const age = Date.now() - (Number(st.jg_profile_at) || 0);
    if (st.ats_profile && age >= 0 && age < maxAgeMs) return false;
    const ask = () => fetch(SUPABASE_URL + '/rest/v1/profiles?user_id=eq.' + encodeURIComponent(session.user.id) + '&select=*',
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token } });
    let r = await ask();
    if (r.status === 401 && renew) {
      const now = async () => { const s = (await get(['ats_session'])).ats_session; return s && s.access_token && s.access_token !== session.access_token ? s : null; };
      const s = (await now()) || (session.refresh_token && (await refreshed(session))) || (await now());
      if (s && s.user && s.user.id) { session = s; r = await ask(); }
    }
    if (!r.ok) return false;                       // the saved copy stays
    const row = ((await r.json()) || [])[0];
    if (!row || !(row.first_name || row.email)) return false;
    // Your AI keys stay on the server's side, as in the popup's copy.
    for (const k of Object.keys(row)) if (/api_?key|secret|token|password/i.test(k)) delete row[k];
    const old = st.ats_profile || {};
    const same = !old.user_id || old.user_id === row.user_id;
    await set({ ats_profile: Object.assign({}, same ? old : {}, row), jg_profile_at: Date.now() });
    return true;
  }

  function toBase64(buf) {
    const bytes = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  /** { ok, name, mime, base64, path, from } or { ok:false, reason }. */
  async function getProfileCv() {
    await refreshSavedProfile({ maxAgeMs: 60000, renew: true });
    const st = await get(['ats_session', 'ats_profile', 'jg_profile_cv']);
    let session = st.ats_session;
    const prof = st.ats_profile || {};
    let path = prof.cv_file_path || '';
    let name = prof.cv_file_name || '';
    const cached = st.jg_profile_cv;
    if (cached && cached.base64 && (!path || cached.path === path)) {
      return { ok: true, name: cached.name, mime: cached.mime, base64: cached.base64, path: cached.path, from: 'cache' };
    }
    if (!session || !session.access_token || !session.user || !session.user.id) return { ok: false, reason: 'signed-out' };

    const call = async (url) => {
      let r = await fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token } });
      if ((r.status === 401 || r.status === 400 || r.status === 403) && session.refresh_token) {
        const s = await refreshed(session);
        if (s) { session = s; r = await fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token } }); }
      }
      return r;
    };
    try {
      if (!path) {
        const r = await call(SUPABASE_URL + '/rest/v1/profiles?user_id=eq.' + encodeURIComponent(session.user.id) + '&select=cv_file_path,cv_file_name');
        const row = r.ok ? (await r.json())[0] : null;
        path = (row && row.cv_file_path) || ''; name = (row && row.cv_file_name) || name;
      }
      if (!path) return { ok: false, reason: 'no-cv-on-profile' };
      const r = await call(SUPABASE_URL + '/storage/v1/object/cvs/' + String(path).split('/').map(encodeURIComponent).join('/'));
      if (!r.ok) return { ok: false, reason: 'download-' + r.status };
      const buf = await r.arrayBuffer();
      if (!buf.byteLength) return { ok: false, reason: 'empty-file' };
      const out = { name: name || ('CV.' + (((String(path).match(/\.([a-z0-9]+)$/i) || [])[1]) || 'pdf')), path };
      out.mime = mimeOf(out.name, r.headers.get('content-type'));
      out.base64 = toBase64(buf);
      await set({ jg_profile_cv: Object.assign({ at: Date.now() }, out) });
      return Object.assign({ ok: true, from: 'profile' }, out);
    } catch (e) {
      return { ok: false, reason: 'error:' + (e && e.message) };
    }
  }

  root.JGProfileCv = { getProfileCv, refreshSavedProfile, sameName };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JGProfileCv;
})(typeof self !== 'undefined' ? self : globalThis);
