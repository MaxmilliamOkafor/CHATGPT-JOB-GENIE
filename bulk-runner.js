/**
 * Job Genie - Bulk Apply runner
 *
 * Bulk Apply opens the popup in a tab of its own, as
 * popup.html?bulkTab=<job tab>&bulkJob=<job id>, and this file turns that
 * copy of the popup into a runner for one job. The job then goes through
 * exactly the pipeline a job done by hand goes through: keyword
 * extraction, tailoring, the recruiter audit, the DOCX build, attaching,
 * the follow-up email. There is no second, lighter pipeline to drift.
 *
 * Loaded before popup.js, so the popup's "active tab" is the job's tab
 * from its very first call.
 *
 * When the run ends it reports to the background worker and the worker
 * closes this tab.
 */
(function () {
  'use strict';
  let params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  const tabId = Number(params.get('bulkTab'));
  const jobId = params.get('bulkJob') || '';
  if (!tabId || !jobId || typeof chrome === 'undefined' || !chrome.tabs) return;

  window.JG_BULK_RUNNER = { tabId, jobId };
  try { document.title = 'Job Genie: Bulk Apply is working on a job'; } catch (e) {}

  // THE POPUP ASKS FOR "THE ACTIVE TAB" EVERYWHERE, so that is the one
  // question answered differently here: it is the job's tab.
  const origQuery = chrome.tabs.query.bind(chrome.tabs);
  const target = () => chrome.tabs.get(tabId).then((t) => [t]).catch(() => []);
  const wrappedQuery = function (info, cb) {
    if (info && info.active) {
      const p = target();
      if (typeof cb === 'function') { p.then(cb); return undefined; }
      return p;
    }
    return origQuery(info, cb);
  };
  // Anything the run opens (a Gmail draft, a LinkedIn search) opens behind
  // the job, so the job's tab stays the one on screen in its window.
  const origCreate = chrome.tabs.create.bind(chrome.tabs);
  const wrappedCreate = function (props, cb) {
    const p = Object.assign({ active: false }, props || {});
    // This runner now lives in Job Genie's minimised window. Something
    // you have to see (a Gmail draft waiting for Send) belongs beside the
    // job, in the job's window, not hidden in here with it.
    const ready = p.windowId ? Promise.resolve(p)
      : chrome.tabs.get(tabId).then((t) => Object.assign(p, { windowId: t.windowId })).catch(() => p);
    const made = ready.then((pp) => origCreate(pp));
    if (typeof cb === 'function') { made.then(cb, () => cb(undefined)); return undefined; }
    return made;
  };
  let patched = false;
  try {
    chrome.tabs.query = wrappedQuery;
    chrome.tabs.create = wrappedCreate;
    patched = chrome.tabs.query === wrappedQuery;
  } catch (e) { patched = false; }
  if (!patched) {
    try {
      Object.defineProperty(chrome.tabs, 'query', { value: wrappedQuery, configurable: true, writable: true });
      Object.defineProperty(chrome.tabs, 'create', { value: wrappedCreate, configurable: true, writable: true });
      patched = chrome.tabs.query === wrappedQuery;
    } catch (e) { patched = false; }
  }

  // The popup closes itself after some actions. This tab is closed by the
  // worker when the job is recorded, never halfway through.
  try { window.close = function () {}; } catch (e) {}

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const withTimeout = (p, ms, fallback) => Promise.race([p, sleep(ms).then(() => fallback)]);

  // What the runner is doing right now, shown under the job on Bulk Apply.
  function step(text) {
    try { chrome.storage.local.set({ jg_bulk_step: { jobId, text, at: Date.now() } }); } catch (e) {}
  }

  function report(result) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ action: 'JG_BULK_RESULT', jobId, result }, () => { void chrome.runtime.lastError; resolve(); });
      } catch (e) { resolve(); }
    });
  }

  function ask(frameId, message, ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ms || 10000);
      try {
        const opts = frameId === undefined ? undefined : { frameId };
        chrome.tabs.sendMessage(tabId, message, opts, (r) => {
          void chrome.runtime.lastError;
          clearTimeout(timer);
          resolve(r || null);
        });
      } catch (e) { clearTimeout(timer); resolve(null); }
    });
  }

  async function frames() {
    try {
      const res = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => 1 });
      const ids = (res || []).map((f) => f.frameId).filter((id) => id !== undefined);
      return ids.length ? ids : [undefined];
    } catch (e) { return [undefined]; }
  }

  /** The required-field check, from whichever frame holds the form. */
  async function formReport() {
    let best = null;
    for (const f of await frames()) {
      const r = await ask(f, { action: 'CHECK_APPLICATION_COMPLETENESS' }, 8000);
      const rep = r && r.report;
      if (!rep || !rep.hasForm) continue;
      if (!best || (rep.total || 0) > (best.total || 0)) best = rep;
    }
    if (!best) return { hasForm: false };
    return {
      hasForm: true,
      complete: !!best.complete,
      missing: (best.missing || []).map((m) => String((m && m.label) || m || '').trim()).filter(Boolean),
    };
  }

  async function autofill() {
    let on = false;
    try { on = (await chrome.storage.local.get(['autofill_enabled'])).autofill_enabled === true; } catch (e) {}
    if (!on) return;
    for (const f of await frames()) {
      const r = await ask(f, { action: 'RUN_MANUAL_AUTOFILL' }, 60000);
      if (r && r.success && r.filledCount) break;
    }
  }

  function keywordsOf(list) {
    return (Array.isArray(list) ? list : [])
      .map((k) => (k && typeof k === 'object') ? (k.keyword || k.term || k.text || '') : k)
      .map((k) => String(k || '').trim()).filter(Boolean);
  }

  async function run() {
    if (!patched) {
      await report({ ok: false, error: 'This browser would not let Job Genie point the runner at the job tab.' });
      return;
    }
    const started = Date.now();
    // popup.js creates the instance at DOMContentLoaded.
    for (let i = 0; i < 100 && !window.atsTailor; i++) await sleep(100);
    const app = window.atsTailor;
    if (!app) { await report({ ok: false, error: 'The Job Genie popup did not load.' }); return; }
    try { await withTimeout(app.ready || Promise.resolve(), 60000); } catch (e) {}

    if (!app.session || !app.session.access_token) {
      await report({ ok: false, error: 'Not logged in. Open the Job Genie popup and log in, then press Retry.' });
      return;
    }

    step('Reading the job description...');
    // A page that builds itself after "load" has no job on it yet. Look
    // again a few times before calling it a page without a job.
    for (let i = 0; i < 4 && !app.currentJob; i++) {
      await sleep(2500);
      try { await app.detectCurrentJob(); } catch (e) {}
    }
    if (!app.currentJob) {
      await report({ ok: false, error: 'No job description found on this page. It may need a login, or the posting has closed.' });
      return;
    }

    // The queue knows the employer and title the CSV or the search gave.
    // Used where the page did not say, so the contact lookup has a company
    // and the follow-up names it ("at Delta Fin", not "at your team").
    try {
      const q = (await chrome.storage.local.get(['jg_bulk_v2'])).jg_bulk_v2;
      const qj = q && Array.isArray(q.jobs) ? q.jobs.find((j) => j.id === jobId) : null;
      if (qj) {
        if (!app.currentJob.company && qj.company) app.currentJob.company = qj.company;
        if (!app.currentJob.title && qj.title) app.currentJob.title = qj.title;
      }
    } catch (e) {}

    // A posting Job Genie already submitted is not tailored (or paid for)
    // again, let alone sent again.
    try {
      const key = window.BulkQueue ? window.BulkQueue.canonical(app.currentJob.url || '') : '';
      const sent = key && ((await chrome.storage.local.get(['jg_submitted'])).jg_submitted || {})[key];
      if (sent) {
        await report({ ok: true, apply: { state: 'already', reason: 'Already submitted by Job Genie on ' + new Date(sent).toLocaleDateString('en-GB') + ', so it was not sent again.' },
          title: app.currentJob.title, company: app.currentJob.company });
        return;
      }
    } catch (e) {}

    // NOT TOO MANY AT ONE EMPLOYER, NOT ALL OVER THE PLACE (bulk-queue.js
    // holdFor). Checked before any tailoring, so a held job costs nothing.
    try {
      const store = await chrome.storage.local.get(['jg_bulk_v2', 'ats_profile', 'jg_submitted']);
      const q = store.jg_bulk_v2;
      const jobs = q && Array.isArray(q.jobs) ? q.jobs : [];
      const qj = jobs.find((j) => j.id === jobId);
      if (window.BulkQueue && window.BulkQueue.holdFor && !(qj && qj.override)) {
        const prof = app._cachedProfile || store.ats_profile || {};
        const exp = prof.professional_experience || prof.professionalExperience || [];
        const starts = (Array.isArray(exp) ? exp : []).map((e) => String((e && (e.start_date || e.startDate || e.dates || e.start)) || '').match(/(19|20)\d\d/)).filter(Boolean).map((m) => Number(m[0]));
        const years = starts.length ? new Date().getFullYear() - Math.min.apply(null, starts) : 0;
        const fieldOf = (window.ContactEnrichment && window.ContactEnrichment.disciplineOf) || null;
        const why = window.BulkQueue.holdFor({ title: app.currentJob.title || (qj && qj.title) || '', company: app.currentJob.company || (qj && qj.company) || '', url: (qj && qj.url) || app.currentJob.url },
          jobs, { years, fieldOf, submitted: store.jg_submitted || {} });
        if (why) {
          await report({ ok: true, apply: { state: 'held', reason: why }, title: app.currentJob.title, company: app.currentJob.company });
          return;
        }
      }
    } catch (e) {}

    // A posting the board no longer lists is closed: skipped before any
    // tailoring, so it costs nothing.
    if (window.ApplyDriver) {
      const live = await withTimeout(window.ApplyDriver.postingCheck(app.currentJob.url || '', app.currentJob.description || ''), 15000, {});
      if (live && live.live === false) {
        await report({ ok: true, apply: { state: 'closed', reason: 'This posting is closed on ' + (live.board || 'the job board') + (live.said ? ' ("' + String(live.said).slice(0, 80) + '")' : '') + '. Nothing was tailored.' },
          title: app.currentJob.title, company: app.currentJob.company });
        return;
      }
    }

    // A job you cannot apply for (citizens only, a clearance, no
    // sponsorship where you have no right to work, a language you do not
    // list, a closing date that has passed) is held before any tailoring,
    // with the posting's words. Run anyway goes ahead.
    try {
      const PG = window.PostingGates;
      const q = (await chrome.storage.local.get(['jg_bulk_v2'])).jg_bulk_v2;
      const qj = q && Array.isArray(q.jobs) ? q.jobs.find((j) => j.id === jobId) : null;
      if (PG && !(qj && qj.override)) {
        const prof = app._cachedProfile || (await chrome.storage.local.get(['ats_profile'])).ats_profile || {};
        const g = PG.check({ text: app.currentJob.description || app.currentJob.jdText || '', location: app.currentJob.location || '' }, prof, Date.now());
        if (g.skip) {
          await report({ ok: true, apply: { state: 'held', reason: 'Held: this job ' + g.why + (g.said ? '. The posting says "' + g.said + '"' : '') + '. Nothing was tailored. Press Run anyway to apply.' },
            title: app.currentJob.title, company: app.currentJob.company });
          return;
        }
      }
    } catch (e) {}

    // What the attach step did, which tailorDocuments does not return.
    let attach = null;
    const origAttach = app.attachBothDocuments.bind(app);
    app.attachBothDocuments = async function () {
      const r = await origAttach();
      attach = r;
      return r;
    };

    // Apply for me on a job you already tailored: the same documents are
    // used again rather than tailored (and paid for) twice.
    const same = (a, b) => {
      if (window.BulkQueue && window.BulkQueue.samePosting) return window.BulkQueue.samePosting(a, b);
      const k = (u) => String(u || '').split('#')[0];
      return !!a && !!b && k(a) === k(b);
    };
    // WORKDAY IS AUTOFILL ONLY (16 Nov): never tailored, never given
    // tailored files. The form is filled and the CV you uploaded on the
    // website is attached as it is; with none uploaded, the form is still
    // filled and the run says a CV is needed.
    const onWorkday = !!(window.JobKey && window.JobKey.isWorkday && window.JobKey.isWorkday(app.currentJob.url || ''));
    let reused = false;
    if (params.get('reuse') === '1' && !onWorkday) {
      try {
        const last = (await chrome.storage.local.get(['jg_last_tailored_for'])).jg_last_tailored_for;
        const g0 = app.generatedDocuments || {};
        const qv = (await chrome.storage.local.get(['jg_bulk_v2'])).jg_bulk_v2;
        const queued = qv && Array.isArray(qv.jobs) ? qv.jobs.find((j) => j.id === jobId) : null;
        if (last && (same(last.url, app.currentJob.url) || same(last.url, queued && queued.url)) && Date.now() - (last.at || 0) < 12 * 3600 * 1000 && g0.cv) reused = true;
      } catch (e) {}
    }

    // GREENHOUSE IS TAILORED; EVERY OTHER JOB SITE GETS THE CV YOU UPLOADED
    // ON THE WEBSITE, as it is, with no tailoring and no AI cost. With no
    // CV uploaded, the job is tailored as before so nothing stops.
    const onGreenhouse = (() => {
      try { const u = new URL(app.currentJob.url || ''); return /(^|\.)greenhouse\.io$/i.test(u.hostname) || u.searchParams.has('gh_jid'); }
      catch (e) { return false; }
    })();
    let uploaded = null;
    if (!onGreenhouse && !reused && typeof app.loadUploadedCv === 'function') {
      step('Getting the CV you uploaded on your website...');
      uploaded = await withTimeout(app.loadUploadedCv(), 30000, null);
    }
    if (uploaded || onWorkday) {
      const profile = app._cachedProfile || (await chrome.storage.local.get(['ats_profile'])).ats_profile || {};
      const attachUploaded = async () => {
        if (!uploaded) {
          attach = { success: false, cv: { success: false, message: 'No CV uploaded on your website: Workday is autofill only, so nothing is tailored. Upload your CV on the website, then run it again.' }, cover: { success: false, message: '' } };
          return attach;
        }
        const cv = await app.attachUploadedCv(tabId, uploaded);
        attach = { success: !!(cv && cv.success), cv, cover: { success: false, message: 'No upload field needed: your uploaded CV is used as it is.' } };
        return attach;
      };
      step('Opening the application...');
      const applied = window.ApplyDriver ? await withTimeout(window.ApplyDriver.run(tabId, {
        attach: attachUploaded,
        company: app.currentJob.company || '',
        jobUrl: app.currentJob.url || '',
        // Written questions answered from your profile and cover letter.
        docs: {
          cv: profileCvText(profile), cover: profile.cover_letter || '',
          title: app.currentJob.title || '', company: app.currentJob.company || '', description: app.currentJob.description || '',
          location: app.currentJob.location || '',
          // The file itself, for sites whose engine uploads it (Workday).
          files: uploaded && uploaded.base64 ? [{ kind: 'cv', name: uploaded.name || 'CV.pdf', base64: uploaded.base64, mime: uploaded.mime || '' }] : [],
        },
        checkPosting: false,
        onStatus: step,
      }), 4 * 60 * 1000, { state: 'needs-you', reason: 'Filling the form took longer than 4 minutes. What was done is on the tab.' }) : null;
      // The follow-up, once the site has confirmed the application: a note
      // saying "I applied" is only sent for an application that went in.
      let followup = null;
      if (!uploaded) {
        // No file to send with a follow-up.
      } else if (applied && applied.state === 'submitted' && typeof app.followupWithUploadedCv === 'function') {
        step('Sending your follow-up email...');
        try {
          // Long enough for an Apollo contact lookup (up to 110s) to finish.
          await withTimeout(app.followupWithUploadedCv(uploaded), 300000, null);
          const o = (await chrome.storage.local.get(['followup_last_outcome'])).followup_last_outcome;
          if (o && o.at >= started) followup = { state: o.state, message: o.message };
        } catch (e) {}
      } else if (applied && /^(needs-you|ready)$/.test(applied.state) && typeof app.handOffFollowup === 'function') {
        // Not submitted here: if it is submitted later, the note still goes.
        try {
          app._followupFiles = [{ filename: uploaded.name, base64: uploaded.base64, mimeType: uploaded.mime }];
          if (await app.handOffFollowup({ fromRunner: true, waitForSubmit: true })) {
            followup = { state: 'waiting', message: 'Sent once the site confirms your application (the tab stays open).' };
          }
        } catch (e) {} finally { app._followupFiles = null; }
      }
      await report({
        ok: true,
        title: app.currentJob.title || '',
        company: app.currentJob.company || '',
        matchScore: null,
        missing: [],
        attached: { cv: !!(attach && attach.cv && attach.cv.success), cvMessage: (attach && attach.cv && attach.cv.message) || '', cover: false, coverMessage: '', coverRequired: false },
        form: { hasForm: false },
        followup,
        usedUploadedCv: uploaded ? uploaded.name : '',
        autofillOnly: onWorkday,
        apply: applied ? { state: applied.state, reason: applied.reason } : null,
      });
      return;
    }

    const before = app.generatedDocuments && app.generatedDocuments.cvDocx;
    // THE FOLLOW-UP WAITS FOR THE SUBMISSION.
    //
    // It used to go out as the last step of tailoring, before the form was
    // even opened, so "I submitted my application" reached recruiters for
    // applications the site then refused. Tailoring still finds the
    // contact; the note is sent below, only once the site confirms.
    window.JG_HOLD_FOLLOWUP = true;
    if (!reused) {
      try {
        step('Tailoring your CV and cover letter to this job...');
        await app.tailorDocuments({ force: true });
      } catch (e) {
        await report({ ok: false, error: 'Tailoring failed: ' + (e && e.message || e), title: app.currentJob.title, company: app.currentJob.company });
        return;
      }
    }
    const g = app.generatedDocuments || {};
    if (!reused && (!g.cvDocx || g.cvDocx === before && !attach)) {
      await report({ ok: false, error: 'No tailored CV was produced for this job.', title: app.currentJob.title, company: app.currentJob.company });
      return;
    }

    // Apply for me: open the form, get past a job-site login, attach,
    // fill every page and stop on the final one. Never Submit.
    let apply = null;
    step('Opening the application...');
    if (window.ApplyDriver) {
      apply = await withTimeout(window.ApplyDriver.run(tabId, {
        attach: () => app.attachBothDocuments(),
        company: app.currentJob.company || '',
        jobUrl: app.currentJob.url || '',
        // The written questions are answered from this job's own documents.
        docs: {
          cv: g.cv || g.cvText || '', cover: g.coverLetter || g.coverLetterText || '',
          title: app.currentJob.title || '', company: app.currentJob.company || '', description: app.currentJob.description || '',
          location: app.currentJob.location || '',
          // The tailored files themselves, for sites whose engine uploads
          // them (Workday): the same DOCX files the attach step uses.
          // Reused: the very files you reviewed, as they were stored.
          files: await (async () => {
            // As PDFs (3 Dec, Max), built from the final text; Word only
            // when no PDF exists.
            const kept = reused ? await chrome.storage.local.get(['cvPDF', 'cvFileName', 'coverPDF', 'coverFileName', 'cvDocx', 'cvDocxFileName', 'coverDocx', 'coverDocxFileName']).catch(() => ({})) : {};
            if (!kept.cvPDF && !kept.cvDocx) { try { app.buildDocxArtifact && app.buildDocxArtifact(); } catch (e) {} }
            const live = app.generatedDocuments || g;
            const d = (kept.cvPDF || kept.cvDocx) ? kept : { cvPDF: live.cvPdf, cvFileName: live.cvFileName, coverPDF: live.coverPdf, coverFileName: live.coverFileName,
              cvDocx: live.cvDocx, cvDocxFileName: live.cvDocxFileName, coverDocx: live.coverDocx, coverDocxFileName: live.coverDocxFileName };
            const pdfName = (n, f) => String(n || f).replace(/\.(pdf|docx|txt)$/i, '') + '.pdf';
            return [
              d.cvPDF ? { kind: 'cv', name: pdfName(d.cvFileName, 'CV'), base64: d.cvPDF } : d.cvDocx ? { kind: 'cv', name: d.cvDocxFileName || 'CV.docx', base64: d.cvDocx } : null,
              d.coverPDF ? { kind: 'cover', name: pdfName(d.coverFileName, 'Cover_Letter'), base64: d.coverPDF } : d.coverDocx ? { kind: 'cover', name: d.coverDocxFileName || 'Cover_Letter.docx', base64: d.coverDocx } : null,
            ].filter(Boolean);
          })(),
        },
        checkPosting: false,
        onStatus: step,
      }), 4 * 60 * 1000, { state: 'needs-you', reason: 'Filling the form took longer than 4 minutes. What was done is on the tab.' });
    } else {
      await autofill();
    }
    const form = apply ? { hasForm: false } : await formReport();

    if (apply && apply.state === 'submitted') {
      step('Sending your follow-up email...');
      try { await withTimeout(app.autoSendFollowup(), 300000, null); } catch (e) {}
    }

    let followup = null;
    try {
      const o = (await chrome.storage.local.get(['followup_last_outcome'])).followup_last_outcome;
      if (o && o.at >= started) followup = { state: o.state, message: o.message };
    } catch (e) {}
    // Not submitted here: the tab stays open for you. If it is submitted
    // later, by you or another tool, the follow-up still goes then.
    if (apply && /^(needs-you|ready)$/.test(apply.state) && typeof app.handOffFollowup === 'function') {
      try {
        if (await app.handOffFollowup({ fromRunner: true, waitForSubmit: true })) {
          followup = { state: 'waiting', message: 'Sent once the site confirms your application (the tab stays open).' };
        }
      } catch (e) {}
    }

    // The cover letter only counts as missing where the page had
    // somewhere to put it.
    const coverMsg = attach && attach.cover && attach.cover.message || '';
    await report({
      ok: true,
      title: app.currentJob.title || '',
      company: app.currentJob.company || '',
      matchScore: typeof g.matchScore === 'number' ? g.matchScore : null,
      missing: keywordsOf(g.missingKeywords),
      attached: {
        cv: !!(attach && attach.cv && attach.cv.success),
        cvMessage: attach && attach.cv && attach.cv.message || (attach ? '' : 'The attach step did not run.'),
        cover: !!(attach && attach.cover && attach.cover.success),
        coverMessage: coverMsg,
        coverRequired: !!(attach && attach.cover && !attach.cover.success && !/no upload field/i.test(coverMsg)),
      },
      form,
      followup,
      apply: apply ? { state: apply.state, reason: apply.reason } : null,
    });
  }

  /** Your profile as CV-shaped text, for written questions when no CV is tailored. */
  function profileCvText(p) {
    const lines = [];
    const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
    if (name) lines.push(name.toUpperCase(), '');
    if (p.summary) lines.push('PROFESSIONAL SUMMARY', String(p.summary), '');
    const exp = Array.isArray(p.professional_experience) ? p.professional_experience : [];
    if (exp.length) {
      lines.push('EXPERIENCE');
      for (const e of exp) {
        if (!e) continue;
        const dates = e.dates || [e.start_date || e.startDate, e.end_date || e.endDate].filter(Boolean).join(' - ');
        lines.push([e.company || e.employer, e.title || e.role, dates].filter(Boolean).join(' | '));
        const bullets = Array.isArray(e.bullets) ? e.bullets : Array.isArray(e.achievements) ? e.achievements
          : String(e.description || '').split(/\n+/);
        for (const b of bullets) if (String(b || '').trim()) lines.push('- ' + String(b).replace(/^[-•*]\s*/, '').trim());
      }
      lines.push('');
    }
    const skills = Array.isArray(p.skills) ? p.skills : [];
    if (skills.length) lines.push('TECHNICAL SKILLS', skills.join(', '));
    return lines.join('\n');
  }

  function begin() {
    // A small banner, so a person who finds this tab knows what it is.
    try {
      const b = document.createElement('div');
      b.textContent = 'Bulk Apply is using this tab for one job. It closes by itself when the job is done.';
      b.style.cssText = 'position:sticky;top:0;z-index:99999;background:#4f46e5;color:#fff;font:600 12px/1.4 system-ui,sans-serif;padding:8px 12px;text-align:center';
      document.body.prepend(b);
    } catch (e) {}
    run().catch((e) => report({ ok: false, error: 'The runner stopped: ' + (e && e.message || e) }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(begin, 0));
  else setTimeout(begin, 0);
})();
