// THE WEBSITE SHOWS THE FILES THAT WERE SENT.
//
// The website's Documents and Applications pages read the applications
// table, and only the website's own Apply flow ever wrote to it. So a CV
// and letter the extension tailored, polished and attached never appeared
// there, and what the website did show was the server's first draft, not
// the text that went to the employer. Now every time the extension builds
// the files it attaches, it saves that same text against the job (one job
// row per posting, one application row per job), and a confirmed
// submission marks the application as applied.
//
// Signed in as you, through the same row-level security the website uses:
// it can only ever write your own rows. Any failure is logged and the run
// carries on; saving a copy never stops an application.
(function (root) {
  'use strict';

  const SUPABASE_URL = 'https://wntpldomgjutwufphnpg.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndudHBsZG9tZ2p1dHd1ZnBobnBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MDY0NDAsImV4cCI6MjA4MjE4MjQ0MH0.vOXBQIg6jghsAby2MA1GfE-MNTRZ9Ny1W2kfUHGUzNM';
  const TAG = '[JG-DocSync]';

  // The posting without its tracking: the same job from two links is one row.
  function postingUrl(url) {
    try {
      const u = new URL(String(url || ''));
      u.hash = '';
      for (const k of [...u.searchParams.keys()]) if (/^(?:utm_|gh_src|source|ref|lever-source|trk)/i.test(k)) u.searchParams.delete(k);
      return u.toString();
    } catch (e) { return ''; }
  }

  async function session() {
    try {
      const r = await chrome.storage.local.get(['ats_session']);
      const s = r && r.ats_session;
      return s && s.access_token && s.user && s.user.id ? s : null;
    } catch (e) { return null; }
  }

  async function rest(s, method, path, body, prefer) {
    const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
      method,
      headers: Object.assign({ apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        prefer ? { Prefer: prefer } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(method + ' ' + path.split('?')[0] + ' ' + res.status + ' ' + (await res.text()).slice(0, 160));
    // Saving with "return=minimal" answers 201 with nothing in it: read as a
    // failure, a saved application was reported as not saved (26 Dec 2026).
    const text = res.status === 204 ? '' : await res.text();
    return text ? JSON.parse(text) : null;
  }
  const q = encodeURIComponent;

  async function findJob(s, job) {
    const uid = s.user.id;
    if (job.url) {
      const byUrl = await rest(s, 'GET', 'jobs?select=id&user_id=eq.' + q(uid) + '&url=eq.' + q(job.url) + '&limit=1');
      if (byUrl && byUrl[0]) return byUrl[0].id;
    }
    if (job.title && job.company) {
      const byName = await rest(s, 'GET', 'jobs?select=id&user_id=eq.' + q(uid) + '&title=eq.' + q(job.title) + '&company=eq.' + q(job.company) + '&limit=1');
      if (byName && byName[0]) return byName[0].id;
    }
    return null;
  }

  /**
   * Saves the CV and cover letter text exactly as attached.
   * job: { title, company, url, location, description, platform }
   */
  async function save(job, docs) {
    const s = await session();
    const cv = String((docs && docs.cv) || '').trim();
    const letter = String((docs && docs.coverLetter) || '').trim();
    if (!s || !job || (!cv && !letter)) return { saved: false, reason: s ? 'nothing to save' : 'not signed in' };
    const j = {
      title: String(job.title || '').trim().slice(0, 300) || 'Untitled role',
      company: String(job.company || '').trim().slice(0, 200) || 'Unknown company',
      url: postingUrl(job.url),
      location: String(job.location || '').trim().slice(0, 200),
    };
    try {
      let jobId = await findJob(s, j);
      if (!jobId) {
        try {
          const made = await rest(s, 'POST', 'jobs?select=id', Object.assign({ user_id: s.user.id, status: 'pending', source_name: 'Job Genie extension',
            platform: String(job.platform || '').slice(0, 60) || null, description: String(job.description || '').slice(0, 20000) || null }, j), 'return=representation');
          jobId = made && made[0] && made[0].id;
        } catch (e) {
          // Made a moment ago by the website or another tab.
          jobId = await findJob(s, j);
          if (!jobId) throw e;
        }
      }
      const fields = Object.assign({}, cv ? { tailored_resume: cv } : {}, letter ? { tailored_cover_letter: letter } : {}, { updated_at: new Date().toISOString() });
      const have = await rest(s, 'GET', 'applications?select=id&user_id=eq.' + q(s.user.id) + '&job_id=eq.' + q(jobId) + '&limit=1');
      if (have && have[0]) await rest(s, 'PATCH', 'applications?id=eq.' + q(have[0].id), fields, 'return=minimal');
      else await rest(s, 'POST', 'applications', Object.assign({ user_id: s.user.id, job_id: jobId, status: 'pending' }, fields), 'return=minimal');
      return { saved: true, jobId };
    } catch (e) {
      console.warn(TAG, 'documents not saved to the website:', e && e.message);
      return { saved: false, reason: e && e.message };
    }
  }

  /** The site confirmed the submission: the application is applied. */
  async function markApplied(url) {
    const s = await session();
    const u = postingUrl(url);
    if (!s || !u) return { saved: false };
    try {
      const jobId = await findJob(s, { url: u });
      if (!jobId) return { saved: false, reason: 'no saved documents for this posting' };
      const now = new Date().toISOString();
      await rest(s, 'PATCH', 'applications?user_id=eq.' + q(s.user.id) + '&job_id=eq.' + q(jobId), { status: 'applied', applied_at: now, updated_at: now }, 'return=minimal');
      await rest(s, 'PATCH', 'jobs?id=eq.' + q(jobId), { status: 'applied', applied_at: now }, 'return=minimal');
      return { saved: true };
    } catch (e) {
      console.warn(TAG, 'applied status not saved:', e && e.message);
      return { saved: false, reason: e && e.message };
    }
  }

  /** Your letter template and signature, so the website's export looks the same. */
  async function saveLetterStyle(style) {
    const s = await session();
    if (!s || !style) return { saved: false };
    try {
      await rest(s, 'PATCH', 'profiles?user_id=eq.' + q(s.user.id), { cover_letter_style: style }, 'return=minimal');
      return { saved: true };
    } catch (e) {
      // The website has not added the column yet: the extension still signs every letter.
      return { saved: false, reason: e && e.message };
    }
  }

  const api = { save, markApplied, saveLetterStyle, postingUrl };
  root.DocumentSync = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
