/**
 * Job Genie - Application Follow-up Email
 *
 * After the tailored CV + cover letter are submitted, sends a short,
 * professional note to a hiring contact the employer PUBLISHED in the job
 * posting, so they can locate the application quickly (job title, job ID,
 * date, candidate name).
 *
 * WHY GMAIL API AND NOT SMTP
 *   A Chrome extension has no raw TCP sockets, so SMTP is impossible from
 *   the browser. It also matters that the note arrives FROM the candidate's
 *   own address -- a relay would send from a third-party domain, which
 *   looks like bulk mail and lands in spam. The Gmail API sends from the
 *   user's real mailbox and the message appears in their own Sent folder,
 *   exactly as if they had typed it.
 *
 * SCOPE, DELIBERATELY
 *   Recipients come from the posting itself (or an address the user types
 *   in). This module has no contact-lookup or email-enrichment path: it
 *   will not guess, pattern-build, or fetch an address for someone who
 *   didn't publish one. It also sends ONE message per application and
 *   never runs on a list.
 *
 * window.FollowupEmail
 */
(function (global) {
  'use strict';

  const TAG = '[JG-Followup]';
  const KEY_TEMPLATE = 'followup_template';        // legacy single template (migrated)
  const KEY_TEMPLATES = 'followup_templates';      // template library
  const KEY_ACTIVE = 'followup_active_template';   // selected template id
  const KEY_DEFAULT_SET = 'followup_default_standard_v3';
  const KEY_SMART_SET = 'followup_default_smart_v1';
  const KEY_STANDARD_BACK = 'followup_default_standard_v4';
  const KEY_ENABLED = 'followup_enabled';
  const KEY_SENT_LOG = 'followup_sent_log';
  const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

  // ===================================================================
  // TEMPLATE LIBRARY
  // -------------------------------------------------------------------
  // Three presets, all built on the same principle: a follow-up's job is
  // to make the application EASY TO FIND, not to re-pitch the CV. Short
  // wins -- recruiters skim, and a wall of text reads as a second
  // application rather than a helpful note. Users can edit these, add
  // their own, and switch per application.
  // ===================================================================
  // Resolve the signature from the current candidate's profile.
  // The owner's own sign-off: first name, phone, email, LinkedIn.
  const SIGN_OFF = ['Kind regards,', '', '{{my_first_name}}', '{{my_phone}}', '{{my_email}}', '{{my_linkedin}}'].join('\n');

  const BUILT_IN_TEMPLATES = [
    {
      id: 'standard',
      name: 'Standard follow-up (recommended)',
      builtIn: true,
      subject: 'Application submitted - {{job_title}}{{job_id_suffix}}',
      // The owner's template; their details come from the profile.
      body: [
        'Dear {{greeting_name}},',
        '',
        'I applied for the {{job_title}} role at {{company_name}} today and wanted to flag it in case it helps to have it on your radar.',
        '',
        'Details to locate my application:',
        '{{reference_block}}',
        '',
        'I submitted my application through the careers page with the email address {{my_email}}.',
        '',
        // Prints "I have attached my CV and cover letter for convenience."
        // when both are attached, and nothing when they are not, so the
        // note never claims a file it does not carry.
        '{{attachment_note}}',
        '',
        'I am {{headline}}, and I would be glad to walk through how that maps to what the team needs. Happy to send anything further that would be useful.',
        '',
        // The sign-off comes from the profile, so the note is right for
        // whoever's details are saved and no address is written into code.
        'Kind regards,',
        '',
        '{{my_name}}',
        '{{my_phone}}',
        '{{my_email}}',
        '{{my_linkedin}}',
      ].join('\n'),
    },
    {
      id: 'concise',
      name: 'Concise (3 lines)',
      builtIn: true,
      subject: '{{job_title}}{{job_id_suffix}} - application from {{my_name}}',
      body: [
        'Dear {{greeting_name}},',
        '',
        'I submitted an application for {{job_title}} at {{company_name}} today{{job_id_sentence}} - filed under {{my_name}} ({{my_email}}).',
        '',
        '{{reference_block}}',
        '{{attachment_note}}',
        '',
        'Happy to answer anything or share more detail if useful.',
        '',
        SIGN_OFF,
      ].join('\n'),
    },
    {
      id: 'with-hook',
      name: 'With relevance hook (strong-fit roles)',
      builtIn: true,
      subject: 'Application submitted - {{job_title}}{{job_id_suffix}}',
      body: [
        'Dear {{greeting_name}},',
        '',
        'I applied for the {{job_title}} role at {{company_name}} today{{job_id_sentence}}.',
        '',
        'Details to locate my application:',
        '{{reference_block}}',
        '',
        '{{attachment_note}}',
        '',
        'The most relevant part of my background: {{highlight}}',
        '',
        'If it would help to discuss how that applies to your roadmap, I am glad to make time. Either way, thank you for considering the application.',
        '',
        SIGN_OFF,
      ].join('\n'),
    },
  ];

  // THE NOTE WRITTEN FOR WHO READS IT. A recruiter needs to find the
  // application and clear it through screening; the hiring manager needs
  // one reason to look. So the opening and the ask follow the contact's
  // role, the middle is the one result from this job's tailored CV most
  // worth reading (with its number), and nothing in it is filler.
  // Under 130 words, no "I hope you are well", no attachment beyond what
  // the application already holds.
  BUILT_IN_TEMPLATES.push({
    id: 'smart',
    name: 'Smart (recruiter or hiring manager)',
    builtIn: true,
    subject: 'Application for {{job_title}}{{job_id_suffix}}, {{my_name}}',
    body: [
      'Dear {{greeting_name}},',
      '',
      '{{opening_line}}',
      '',
      '{{reference_section}}',
      '',
      '{{proof_line}} {{fit_line}}',
      '',
      '{{attachment_note}} {{closing_ask}}',
      '',
      'Kind regards,',
      '',
      '{{my_name}}',
      '{{my_phone}}',
      '{{my_email}}',
      '{{my_linkedin}}',
    ].join('\n'),
  });

  // The one result most worth reading, from this job's tailored CV: a
  // bullet with a figure that names the most of the job's keywords; the
  // most recent role wins a tie. Retold as "At Citigroup, I rebuilt...".
  const _escRe = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function bestProof(cvText, keywords) {
    const kws = [...new Set([].concat(keywords || []).map((k) => String(k || '').toLowerCase().trim()).filter((k) => k.length > 1))].slice(0, 80);
    const has = (low, k) => new RegExp('(^|[^a-z0-9+#])' + _escRe(k) + '($|[^a-z0-9+#])').test(low);
    const cands = [];
    let inExp = false, employer = '', idx = 0;
    for (const raw of String(cvText || '').split('\n')) {
      const t = raw.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; continue; }
      if (/^[A-Z][A-Z &/]{3,}$/.test(t)) { inExp = false; continue; }
      if (!inExp || !t) continue;
      const b = /^(?:[•●▪◦‣∙·*]|-)\s+(.+)$/.exec(t);
      if (!b) {
        if (/\b(?:19|20)\d{2}\b/.test(t)) {
          const name = t.split('\t')[0].replace(/\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b.*$/i, '').replace(/\s+(?:19|20)\d{2}.*$/, '').trim();
          if (name && name.split(/\s+/).length <= 5) employer = name;
        }
        continue;
      }
      const text = b[1].trim().replace(/[.\s]+$/, '');
      const low = text.toLowerCase();
      const hits = kws.filter((k) => has(low, k));
      // What the job asks for counts most, then a figure ("47 services",
      // "£2.6bn", "billions of requests").
      const figure = /\d|\b(?:hundreds|thousands|millions|billions|million|billion|thousand)\b/i.test(text);
      cands.push({ text, employer, hits, score: hits.length * 3 + (figure ? 2 : 0) - (idx++) * 0.05 });
    }
    cands.sort((a, b) => b.score - a.score);
    const best = cands[0];
    if (!best || best.score < 3) return { line: '', keywords: [] };
    let s = best.text;
    // Shortened at a clause, never losing its figure.
    if (s.length > 180) {
      const cut = s.slice(0, 180);
      const at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '));
      const short = at > 80 ? cut.slice(0, at) : '';
      const fig = /\d|\b(?:hundreds|thousands|millions|billions|million|billion|thousand)\b/i;
      if (short && (!fig.test(s) || fig.test(short))) s = short;
    }
    const lead = /^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
    // The keywords as the CV writes them ("Python", not "python").
    const shown = best.hits.map((k) => { const m = new RegExp('(?:^|[^A-Za-z0-9+#])(' + _escRe(k) + ')(?![A-Za-z0-9+#])', 'i').exec(best.text); return m ? m[1] : k; });
    return { line: (best.employer ? 'At ' + best.employer + ', I ' : 'I ') + lead + '.', keywords: shown };
  }

  function _cloneBuiltIns() {
    return BUILT_IN_TEMPLATES.map((t) => Object.assign({}, t));
  }

  // Kept for callers that only want the primary template.
  const DEFAULT_TEMPLATE = Object.assign({}, BUILT_IN_TEMPLATES[0]);

  function _newId() {
    return 'tpl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /**
   * All templates plus the active id. Migrates transparently from the
   * earlier single-template storage so nothing the user wrote is lost.
   */
  function listTemplates() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_TEMPLATES, KEY_ACTIVE, KEY_TEMPLATE, KEY_DEFAULT_SET, KEY_SMART_SET, KEY_STANDARD_BACK], (r) => {
          let templates = (r && Array.isArray(r[KEY_TEMPLATES])) ? r[KEY_TEMPLATES] : null;
          // Upgrade the signature in stored PRESETS only. Without this the
          // new literal block would never appear for anyone who already
          // has templates saved -- they would keep seeing {{my_first_name}}
          // in the editor and have to press Reset. Restricted to templates
          // still flagged builtIn, and only where the exact old token block
          // is present, so nothing a user has written is touched.
          if (templates && templates.length) {
            const OLD_LINES = [
              ['It came through your application portal under {{my_name}} ({{my_email}}).',
               'I have submitted my application through the careers page under {{my_name}} ({{my_email}}).'],
            ];
            const OLD_SIGN_OFFS = [
              'Kind regards,\n\n{{my_first_name}}\n{{my_phone}}\n{{my_email}}\n{{my_linkedin}}',
              'Kind regards,\n{{my_first_name}}\n{{my_phone}}\n{{my_email}}\n{{my_linkedin}}',
              'Kind regards,\n{{my_name}}\n{{my_phone}}\n{{my_email}}\n{{my_linkedin}}',
            ];
            templates = templates.map((t) => {
              if (!t || !t.builtIn || typeof t.body !== 'string') return t;
              let body = t.body;
              for (const oldBlock of OLD_SIGN_OFFS) {
                if (body.includes(oldBlock)) { body = body.replace(oldBlock, SIGN_OFF); break; }
              }
              for (const [from, to] of OLD_LINES) {
                if (body.includes(from)) body = body.replace(from, to);
              }
              return body === t.body ? t : Object.assign({}, t, { body });
            });
          }
          // A stored preset still flagged builtIn has never been edited
          // (editing one saves a copy), so it takes the current wording
          // whole. Without this a changed default never reached anyone
          // who already had the presets saved.
          if (templates && templates.length) {
            templates = templates.map((t) => {
              if (!t || !t.builtIn) return t;
              const now = BUILT_IN_TEMPLATES.find((b) => b.id === t.id);
              return now ? Object.assign({}, t, { subject: now.subject, body: now.body, name: now.name }) : t;
            });
          }
          if (!templates || !templates.length) {
            templates = _cloneBuiltIns();
            // Migration: preserve a customised single template as "My template".
            const legacy = r && r[KEY_TEMPLATE];
            if (legacy && legacy.subject && legacy.body) {
              templates.push({ id: _newId(), name: 'My template (imported)', subject: legacy.subject, body: legacy.body });
            }
          }
          // A built-in template shows its current name, not the one saved
          // with it ("Smart: written for recruiter or hiring manager
          // (recommended)" is now "Smart (recruiter or hiring manager)").
          templates = templates.map((t) => {
            const b = t && t.builtIn && BUILT_IN_TEMPLATES.find((x) => x.id === t.id);
            if (!b) return t;
            // The signature as the owner's details really read; nothing
            // else in a saved copy changes.
            const body = String(t.body || '').replace(/^\+353 874 261 508$/m, '+353 87 426 1508').replace(/^Maxokafordev@gmail\.com$/m, 'maxokafordev@gmail.com');
            return Object.assign({}, t, { name: b.name, body });
          });
          // The owner chose Standard as the default. Applied once, so a
          // template picked after this update is not overridden again.
          let activeId = (r && r[KEY_ACTIVE]) || templates[0].id;
          if (!(r && r[KEY_DEFAULT_SET]) && templates.some((t) => t.id === 'standard')) {
            activeId = 'standard';
            try { chrome.storage.local.set({ [KEY_ACTIVE]: 'standard', [KEY_DEFAULT_SET]: true }); } catch (e) {}
          }
          // The owner asked for the better note: Smart becomes the default
          // once, from the untouched Standard. A template picked afterwards,
          // or one the owner wrote, is never overridden.
          if (!(r && r[KEY_SMART_SET])) {
            if (!templates.some((t) => t.id === 'smart')) {
              const smart = BUILT_IN_TEMPLATES.find((b) => b.id === 'smart');
              if (smart) templates = templates.concat([Object.assign({}, smart)]);
            }
            if (activeId === 'standard') activeId = 'smart';
            try { chrome.storage.local.set({ [KEY_SMART_SET]: true, [KEY_ACTIVE]: activeId, [KEY_TEMPLATES]: templates }); } catch (e) {}
          }
          // The owner prefers Standard after all: back to it once, from the
          // Smart default. A template picked afterwards is never overridden.
          if (!(r && r[KEY_STANDARD_BACK])) {
            if (activeId === 'smart' && templates.some((t) => t.id === 'standard')) activeId = 'standard';
            try { chrome.storage.local.set({ [KEY_STANDARD_BACK]: true, [KEY_ACTIVE]: activeId }); } catch (e) {}
          }
          const active = templates.find((t) => t.id === activeId) || templates[0];
          resolve({ templates, activeId: active.id, active });
        });
      } catch (e) {
        const templates = _cloneBuiltIns();
        resolve({ templates, activeId: templates[0].id, active: templates[0] });
      }
    });
  }

  function _persist(templates, activeId) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [KEY_TEMPLATES]: templates, [KEY_ACTIVE]: activeId }, () => resolve(true));
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function setActiveTemplate(id) {
    const { templates } = await listTemplates();
    const found = templates.find((t) => t.id === id);
    await _persist(templates, found ? id : templates[0].id);
    return found || templates[0];
  }

  // The active template, resolved. Used by compose().
  async function loadTemplate() {
    const { active } = await listTemplates();
    return active;
  }

  /**
   * Save edits to the active (or given) template. Editing a built-in
   * preset forks it into a user copy, so the pristine presets stay
   * available to reset back to.
   */
  async function saveTemplate(tpl) {
    const { templates, activeId } = await listTemplates();
    const id = (tpl && tpl.id) || activeId;
    const idx = templates.findIndex((t) => t.id === id);
    const next = {
      id,
      name: (tpl && tpl.name) || (idx >= 0 ? templates[idx].name : 'My template'),
      subject: (tpl && tpl.subject) || '',
      body: (tpl && tpl.body) || '',
    };

    if (idx >= 0 && templates[idx].builtIn) {
      next.id = _newId();
      next.name = (tpl && tpl.name && tpl.name !== templates[idx].name)
        ? tpl.name
        : templates[idx].name.replace(/\s*\(recommended\)$/, '') + ' (edited)';
      templates.push(next);
    } else if (idx >= 0) {
      templates[idx] = next;
    } else {
      templates.push(next);
    }
    await _persist(templates, next.id);
    return next;
  }

  async function createTemplate(name, copyFromId) {
    const { templates, activeId } = await listTemplates();
    const src = templates.find((t) => t.id === (copyFromId || activeId)) || templates[0];
    const next = {
      id: _newId(),
      name: name || 'New template',
      subject: src.subject,
      body: src.body,
    };
    templates.push(next);
    await _persist(templates, next.id);
    return next;
  }

  async function deleteTemplate(id) {
    const { templates } = await listTemplates();
    const idx = templates.findIndex((t) => t.id === id);
    if (idx < 0) return null;
    if (templates[idx].builtIn) throw new Error('Built-in presets cannot be deleted - edit one to make your own copy');
    templates.splice(idx, 1);
    const nextActive = templates[0].id;
    await _persist(templates, nextActive);
    return templates.find((t) => t.id === nextActive);
  }

  // Restore the presets, keeping the user's own templates intact.
  async function resetTemplate() {
    const { templates } = await listTemplates();
    const userOwn = templates.filter((t) => !t.builtIn);
    const next = _cloneBuiltIns().concat(userOwn);
    await _persist(next, next[0].id);
    return next[0];
  }

  // ---- token expansion -------------------------------------------------
  // Normalize a national Irish number. Only converts a leading 0 when we
  // know the country; otherwise the number is left exactly as the user
  // typed it, because guessing a dialling code is worse than plain digits.
  function _prettyPhone(raw, country) {
    let p = String(raw || '').trim();
    if (!p) return '';
    // "+353 087 426 1508" carries the national trunk 0 after the country
    // code, which nobody dials; written the international way it is
    // "+353 87 426 1508". Italy keeps its leading zero, so it is left alone.
    const trunk = /^\+(\d{1,3})[\s-]*\(?0\)?[\s-]*(\d[\d\s-]{6,})$/.exec(p);
    if (trunk && trunk[1] !== '39') {
      p = '+' + trunk[1] + trunk[2].replace(/\D/g, '');
    } else if (/^\+/.test(p) && /\s/.test(p)) {
      // Already written in international form WITH grouping: the user
      // chose that spacing, so respect it rather than imposing ours.
      return p;
    }
    const isIE = !country || /ireland|^ie$/i.test(String(country).trim());
    let digits = p.replace(/[^\d+]/g, '');
    if (!digits.startsWith('+')) {
      if (isIE && /^0\d{8,10}$/.test(digits)) digits = '+353' + digits.slice(1);
      else if (isIE && /^\d{9}$/.test(digits)) digits = '+353' + digits;
      else return p;                       // unknown shape: leave untouched
    }
    const m = /^\+(\d{1,3})(\d+)$/.exec(digits);
    if (!m) return p;
    // Irish numbers the way they are said: mobile 87 426 1508, Dublin
    // 1 234 5678. Elsewhere in threes.
    let body;
    if (m[1] === '353' && /^8\d{8}$/.test(m[2])) body = m[2].replace(/^(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3');
    else if (m[1] === '353' && /^1\d{7}$/.test(m[2])) body = m[2].replace(/^(\d)(\d{3})(\d{4})$/, '$1 $2 $3');
    else body = m[2].replace(/(\d{3})(?=\d)/g, '$1 ').trim();
    return '+' + m[1] + ' ' + body;
  }

  // A profile URL in a signature should be clickable in every mail client,
  // which means it needs the scheme.
  function _prettyLinkedIn(raw) {
    let v = String(raw || '').trim();
    if (!v) return '';
    // Canonical LinkedIn profile URLs carry a trailing slash; keep it, so
    // the signature matches what the user copies from their own profile.
    const slash = (u) => (/\/in\/[^/]+$/i.test(u) ? u + '/' : u);
    if (/^https?:\/\//i.test(v)) return slash(v.replace(/^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com/i, 'https://www.linkedin.com'));
    v = v.replace(/^\/+/, '');
    if (/^www\.linkedin\.com/i.test(v)) return slash('https://' + v);
    if (/^linkedin\.com/i.test(v)) return slash('https://www.' + v);
    if (!/[./]/.test(v)) return 'https://www.linkedin.com/in/' + v + '/';   // bare handle
    return slash('https://' + v);
  }

  // The JD title field carries requisition numbers and posting noise. That
  // was already stripped on the CV path, but the email built its tokens
  // straight from the raw string, so a note went out reading "I applied
  // for the (1526) Microsoft Dynamics 365 Project Manager role". Reuse the
  // audit's normaliser when it is loaded; the fallback covers the common
  // shapes so the email is never worse than the CV.
  function _cleanTitle(raw) {
    const t = String(raw || '').trim();
    if (!t) return '';
    try {
      if (global.RecruiterAudit && typeof global.RecruiterAudit.normaliseJobTitle === 'function') {
        return global.RecruiterAudit.normaliseJobTitle(t);
      }
    } catch (e) {}
    return t
      .replace(/^[\s\-|,]*\(?\s*(?:req(?:uisition)?\.?\s*(?:id|no\.?|#)?\s*)?[#]?\d{3,10}\s*\)?[\s\-|,:]*/i, '')
      .replace(/^[\s\-|,]*\b(?:JR|R|REQ|JOB)[-_]?\d{3,10}\b[\s\-|,:]*/i, '')
      .replace(/[\s\-|,(]*\b(?:req(?:uisition)?\.?\s*(?:id|no\.?|#)?\s*)?[#]?\d{4,10}\)?\s*$/i, '')
      .replace(/[\s\-|,:]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const _foldName = (x) => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const _cap = (x) => { const v = String(x || ''); return v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : v; };
  function _nameOwnsAddress(name, email) {
    const parts = String(name || '').trim().split(/\s+/).map(_foldName).filter((w) => w.length >= 2);
    const local = _foldName(String(email || '').split('@')[0]);
    if (parts.length < 2 || !local) return false;
    const first = parts[0], last = parts[parts.length - 1];
    // Both names, or the first initial with the surname (jdoe, j.doe).
    return (local.indexOf(first) !== -1 && local.indexOf(last) !== -1)
      || local === first[0] + last || local === last + first[0];
  }

  function buildTokens(ctx) {
    const c = ctx || {};
    const jobId = (c.jobId || '').trim();
    const rawFirst = String(c.contactFirstName || c.contactName || '').trim()
      .replace(/^(?:(?:mr|mrs|ms|miss|dr|prof)\.?\s+)+/i, '').split(/\s+/)[0] || '';
    const first = /^[\p{L}][\p{L}\p{M}'’\-]*$/u.test(rawFirst)
      && !/^(unknown|hidden|unavailable|recruiter|hiring|team|talent|contact|n\/a)$/i.test(rawFirst)
      ? (rawFirst === rawFirst.toUpperCase() || rawFirst === rawFirst.toLowerCase() ? _cap(rawFirst) : rawFirst) : '';
    // Name and email from the SAME contact record remain linked, even if
    // the address is opaque (e.g. employee123@company.com). Editing To
    // breaks that association, so another recipient cannot inherit it.
    const linkedContact = c.contactEmail && String(c.contactEmail).trim().toLowerCase() === String(c.email || '').trim().toLowerCase();
    return {
      job_title: _cleanTitle(c.title) || 'the advertised role',
      company: c.company || 'your team',
      job_id: jobId,
      job_id_suffix: jobId ? ' (Job ID ' + jobId + ')' : '',
      job_id_sentence: jobId ? ', reference ' + jobId : '',
      // Defaults to "Hiring Manager": a wrong name is a worse first
      // impression than no name, and a generic greeting is unremarkable in
      // an application. {{recipient_first_name}} stays available for anyone
      // who wants to use a name they trust.
      // Unless the address itself is that person's: "Dear Aoife" to
      // aoife.byrne@ is right, and "Dear Hiring Manager" to her own inbox
      // reads as a mass mailing. A provider contact record can also link
      // the name directly to an opaque address through contactEmail.
      greeting_name: first && (linkedContact || _nameOwnsAddress(c.contactName, c.email)) ? first : 'Hiring Manager',
      // Recipient. recipient_first_name degrades to "Hiring Team" so a
      // greeting never reads "Dear ,".
      recipient_name: (c.contactName || '').trim() || 'Hiring Manager',
      recipient_first_name: first || 'Hiring Manager',
      recipient_email: c.email || '',
      // Friendly aliases -- both {{company}} and {{company_name}} work.
      company_name: c.company || 'your team',
      job_role: _cleanTitle(c.title) || 'the advertised role',
      my_title: c.myTitle || '',
      highlight: c.highlight || (c.headline || 'a background that lines up with the core requirements you listed'),
      job_location: c.location || '',
      job_department: c.department || '',
      job_url: c.url || '',
      // Every locator we found, as ready-to-paste lines. This is what
      // actually lets a recruiter pull up the application in seconds.
      reference_block: (c.referenceBlock || '').trim(),
      // Empty unless files are really attached, so the note never claims
      // an attachment that is not there.
      attachment_note: (c.attachmentNames && c.attachmentNames.length)
        ? 'I have attached my CV' + (c.attachmentNames.length > 1 ? ' and cover letter' : '') + ' for convenience.'
        : '',
      my_name: c.myName || '',
      my_first_name: String(c.myName || '').trim().split(/\s+/)[0] || '',
      my_email: c.myEmail || '',
      // Presented, not raw. A signature is the last thing read, so a
      // bare "2025550100" or a scheme-less profile URL undercuts an
      // otherwise careful note.
      my_phone: _prettyPhone(c.myPhone, c.country),
      my_linkedin: _prettyLinkedIn(c.myLinkedin),
      headline: c.headline || 'a candidate whose background lines up closely with this role',
      // Written for who reads it: the hiring manager is asked for a short
      // call, a recruiter is helped to find and screen the application.
      opening_line: c.contactRole === 'hiring-manager'
        ? 'I applied for the ' + (_cleanTitle(c.title) || 'advertised') + ' role on your team' + (c.company ? ' at ' + c.company : '') + ' today' + (jobId ? ', reference ' + jobId : '') + '.'
        : 'I applied for the ' + (_cleanTitle(c.title) || 'advertised') + ' role' + (c.company ? ' at ' + c.company : '') + ' today, through your careers page under ' + (c.myEmail || 'my email') + '.',
      // What a recruiter types into the ATS to find the application; a
      // hiring manager does not need it.
      reference_section: c.contactRole !== 'hiring-manager' && String(c.referenceBlock || '').trim()
        ? 'Details to locate my application:\n' + String(c.referenceBlock).trim() : '',
      proof_line: c.proofLine || '',
      // A BEST MATCH IS ASKED TO PASS IT ON (Elastic, 14 Dec 2026). Only
      // when the recipient came from a ranking (contactConfirmed false),
      // never for the owner the job names or the posting's own address.
      routing_line: c.contactConfirmed === false && String(c.email || '').trim()
        ? (String(c.contactOwnerName || '').trim()
          ? 'I understand ' + String(c.contactOwnerName).trim() + ' may be looking after this role; if so, I would be grateful if you could pass this on.'
          : c.contactRole === 'hiring-manager'
            ? 'If someone else is hiring for this role, I would be grateful if you could pass this on to them.'
            : 'If another recruiter looks after this role, I would be grateful if you could pass this on to them.')
        : '',
      fit_line: c.proofLine && c.contactRole === 'hiring-manager' && (c.proofKeywords || []).length
        ? 'That is the ' + (c.proofKeywords.length > 1 ? c.proofKeywords[0] + ' and ' + c.proofKeywords[1] : c.proofKeywords[0]) + ' work the role asks for.'
        : '',
      closing_ask: c.contactRole === 'hiring-manager'
        ? 'If it would be useful, I am happy to talk for 15 minutes whenever suits you.'
        : 'If anything would help your screening, I am happy to answer it straight away.',
      today: new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' }),
    };
  }

  // With no job open the title and company fall back to "the advertised
  // role" and "your team", which most templates wrap again ("the {{job_title}}
  // role at {{company}}"): "the the advertised role role at your team".
  function _tidyFallbacks(s) {
    return String(s || '')
      .replace(/\bthe\s+the advertised role(?:\s+role)?\b/gi, 'the advertised role')
      .replace(/\bthe advertised role\s+role\b/gi, 'the advertised role')
      .replace(/\b(a|an)\s+the advertised role\b/gi, 'the advertised role')
      .replace(/\b(?:at|with|for)\s+your team\b/gi, 'on your team')
      .replace(/\bon your team\s+on your team\b/gi, 'on your team');
  }

  function render(str, tokens) {
    return String(str || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
      const v = tokens[k.toLowerCase()];
      return v === undefined || v === null ? '' : String(v);
    });
  }

  // ===================================================================
  // POST-RENDER TIDY
  // -------------------------------------------------------------------
  // A first impression is one shot, so the note must never show the seams
  // of the template. Substituting an empty token leaves debris that a
  // recruiter reads as carelessness:
  //
  //   "Dear ,"                    (no contact name)
  //   "Details to locate ...:"    followed by nothing
  //   a signature with blank lines where the phone and LinkedIn were
  //   "(Job ID )" or a stray ", reference ."
  //
  // Rather than ask the user to hand-maintain conditionals, the renderer
  // removes anything that ended up empty.
  // ===================================================================
  function _lineIsOnlyTokens(rawLine) {
    const stripped = String(rawLine).replace(/\{\{\s*[a-z_]+\s*\}\}/gi, '').trim();
    // Only tokens, or tokens plus trivial punctuation/labels.
    return /\{\{/.test(rawLine) && (stripped === '' || /^[\s,;:.\-|()\[\]]*$/.test(stripped));
  }

  function renderBlock(template, tokens) {
    const rawLines = String(template || '').split('\n');
    const out = [];
    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i];
      const line = render(raw, tokens);

      // A line made only of tokens that rendered to nothing is dropped
      // entirely -- this is what keeps the signature tight when there is
      // no phone or LinkedIn on the profile.
      if (_lineIsOnlyTokens(raw) && !line.trim()) continue;

      // A label line ("Details to locate my application:") whose content
      // is the next line, where that next line is an empty token, would
      // otherwise introduce a heading for nothing.
      if (/:\s*$/.test(line.trim()) && i + 1 < rawLines.length) {
        const nextRaw = rawLines[i + 1];
        if (_lineIsOnlyTokens(nextRaw) && !render(nextRaw, tokens).trim()) {
          i++;                       // skip the empty content line too
          continue;                  // and drop the label
        }
      }

      out.push(line);
    }

    return _tidyFallbacks(out.join('\n'))
      // Empty parenthetical/bracket left by a missing value.
      .replace(/\(\s*\)/g, '')
      .replace(/\[\s*\]/g, '')
      // Dangling separators before punctuation.
      .replace(/[ \t]+([,.;:])/g, '$1')
      .replace(/,\s*([.,])/g, '$1')
      // Repeated punctuation from an absent clause.
      .replace(/([,;:])\1+/g, '$1')
      .replace(/\.\s*\./g, '.')
      // Trailing spaces, then collapse blank runs.
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // Any token left unsubstituted is a bug that must never reach a
  // recipient. Callers use this as a final gate before sending.
  function findUnfilledTokens(text) {
    return [...new Set((String(text || '').match(/\{\{\s*[a-z_]+\s*\}\}/gi) || []))];
  }

  function withRoutingLine(body, line) {
    const lines = String(body || '').split('\n');
    const at = lines.findIndex((l) => /^\s*(?:kind regards|best regards|warm regards|regards|best|many thanks|thanks|thank you|sincerely|cheers)[,!.]?\s*$/i.test(l));
    if (at < 0) return String(body || '').replace(/\s+$/, '') + '\n\n' + line;
    const before = lines.slice(0, at).join('\n').replace(/\s+$/, '');
    return before + '\n\n' + line + '\n\n' + lines.slice(at).join('\n');
  }

  /**
   * The body as it is SENT: the template rendered, then the pass-it-on line
   * above the sign-off. The popup sends renderBlock(template) directly, so
   * without this the line only ever reached compose() (found 14 Dec).
   */
  function renderBody(template, tokens) {
    let body = renderBlock(template, tokens);
    if (tokens && tokens.routing_line && body.indexOf(tokens.routing_line) === -1) body = withRoutingLine(body, tokens.routing_line);
    return body;
  }

  async function compose(ctx) {
    const tpl = await loadTemplate();
    const tokens = buildTokens(ctx);
    let body = _tidyFallbacks(render(tpl.body, tokens));
    // Collapse blank lines left by empty tokens (e.g. no phone on file).
    body = body.replace(/[ \t]+$/gm, '')
      // A heading whose lines all came out empty ("Details to locate my
      // application:" with no job ID) goes with them.
      .replace(/^[^\n]{3,80}:\n(?=\n|$)/gm, '')
      .replace(/\n{3,}/g, '\n\n').trim();
    // Every template, saved ones too: the pass-it-on line goes just above
    // the sign-off unless the template already placed {{routing_line}}.
    if (tokens.routing_line && body.indexOf(tokens.routing_line) === -1) body = withRoutingLine(body, tokens.routing_line);
    return {
      to: (ctx && ctx.email) || '',
      subject: _tidyFallbacks(render(tpl.subject, tokens)).replace(/\s{2,}/g, ' ').trim(),
      body,
    };
  }

  // ===================================================================
  // GMAIL AUTH -- two paths
  // -------------------------------------------------------------------
  // A) Runtime-configured (preferred when the repo is public): the user
  //    pastes a client_id into the extension; nothing is committed. Uses
  //    launchWebAuthFlow with the IMPLICIT flow, so there is no
  //    client_secret anywhere -- an extension cannot keep a secret, so the
  //    right answer is to not have one. Tokens are short-lived (~1h) and
  //    re-issued by re-running the flow.
  // B) Manifest-configured: chrome.identity.getAuthToken, which can only
  //    read client_id from the manifest. Simpler, and Chrome manages the
  //    token cache, but ties auth to the signed-in Chrome profile.
  //
  // Note for the record: an OAuth client_id is NOT a secret. For the
  // Chrome-Extension client type there is no secret at all -- the
  // extension ID is what Google validates. Path A exists to keep a public
  // repo clean and to allow a non-Chrome-profile Google account, not
  // because a leaked client_id is dangerous.
  // ===================================================================
  const KEY_OAUTH = 'followup_oauth';          // { clientId, redirectUri }
  const KEY_TOKEN = 'followup_oauth_token';    // { access_token, expires_at }
  // The LINK, as distinct from the token. An implicit-flow access token
  // lasts about an hour; the authorisation behind it lasts until the user
  // revokes it. Reporting connection status from the token meant a slow
  // network, a throttled silent reissue, or simply an hour passing all read
  // as "not connected", and the setup looked like it had to be redone.
  // This records that the grant happened, and only an explicit Disconnect
  // or a genuine revocation by Google clears it.
  const KEY_LINKED = 'followup_gmail_linked';  // { at, mode }

  function loadOAuthConfig() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_OAUTH], (r) => resolve((r && r[KEY_OAUTH]) || {}));
      } catch (e) {
        resolve({});
      }
    });
  }

  // Merges rather than replaces. A bare {clientId} save used to wipe the
  // cached redirectUri, forcing a full re-probe on the next send.
  async function saveOAuthConfig(cfg) {
    const prev = await loadOAuthConfig();
    const next = Object.assign({}, prev);
    if (cfg && cfg.clientId !== undefined) {
      const id = String(cfg.clientId || '').trim();
      // A changed client ID invalidates the redirect that was verified
      // against the old one.
      if (id !== prev.clientId) next.redirectUri = '';
      next.clientId = id;
    }
    if (cfg && cfg.redirectUri !== undefined) next.redirectUri = String(cfg.redirectUri || '');
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [KEY_OAUTH]: next }, () => resolve(true));
      } catch (e) {
        resolve(false);
      }
    });
  }

  // The redirect the Google client must whitelist. Derived, not typed, so
  // it can't be got wrong.
  function redirectUri() {
    try {
      if (chrome.identity && chrome.identity.getRedirectURL) return chrome.identity.getRedirectURL();
    } catch (e) {}
    return 'https://' + (chrome.runtime && chrome.runtime.id) + '.chromiumapp.org/';
  }

  // Google treats ".../" and "..." as two DIFFERENT redirect URIs and matches
  // them byte-for-byte, but Chrome intercepts the whole chromiumapp.org
  // origin either way. So whichever variant the user actually pasted into
  // the Cloud Console is the one we must send. Rather than making the user
  // guess -- the single most common way this setup fails -- we probe both
  // and use whichever Google accepts.
  function redirectUriVariants() {
    const base = redirectUri().replace(/\/+$/, '');
    return [base + '/', base];
  }

  // `prompt` is passed through only when set. Omitting it entirely is the
  // point: this used to hard-code prompt=consent on every interactive
  // run, which re-shows the full consent screen even when the grant is
  // already on file. In the implicit flow consent buys nothing -- there
  // is no refresh token to force out of Google -- so all it did was make
  // a working connection look like it had dropped.
  //
  // `login_hint` is what actually makes the silent path work. With more
  // than one Google account signed in, prompt=none cannot pick one and
  // Google answers account_selection_required, so the hourly silent
  // reissue failed every time and the user was pushed back to the
  // account chooser. Naming the account resolves it without any UI.
  function buildAuthUrl(clientId, uri, prompt, loginHint) {
    let url = 'https://accounts.google.com/o/oauth2/v2/auth' +
      '?client_id=' + encodeURIComponent(clientId) +
      '&response_type=token' +
      '&redirect_uri=' + encodeURIComponent(uri) +
      '&scope=' + encodeURIComponent(GMAIL_SCOPE);
    if (prompt) url += '&prompt=' + encodeURIComponent(prompt);
    if (loginHint) url += '&login_hint=' + encodeURIComponent(loginHint);
    return url;
  }

  // The Gmail address to reissue against. Set explicitly by the user if
  // they linked a mailbox other than the one on their profile; otherwise
  // the profile address, which is the account they are signing in with
  // in every case we have seen. An empty hint is not fatal -- it just
  // means the silent path may need the chooser once.
  const KEY_ACCOUNT = 'followup_gmail_account';
  function loadAccountHint() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_ACCOUNT, 'ats_profile'], (r) => {
          const explicit = r && r[KEY_ACCOUNT];
          if (explicit) { resolve(String(explicit)); return; }
          const p = (r && r.ats_profile) || {};
          resolve(String(p.email || p.email_address || p.emailAddress || '').trim());
        });
      } catch (e) {
        resolve('');
      }
    });
  }
  function saveAccountHint(email) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [KEY_ACCOUNT]: String(email || '').trim() }, () => resolve(true));
      } catch (e) {
        resolve(false);
      }
    });
  }

  // Google renders every setup failure as an HTML error PAGE inside the auth
  // popup. chrome.identity cannot read that page, so all Chrome ever reports
  // back is "the user closed the window" -- which is why this has been a dead
  // end. We can, however, fetch the same URL ourselves and read the page.
  // Credentials are omitted deliberately: parameter validation happens before
  // sign-in, so an anonymous request still surfaces the real error, and we
  // never touch the user's Google cookies.
  function classifyAuthPage(text, status) {
    const t = String(text || '');
    if (/redirect_uri_mismatch/i.test(t)) return { code: 'redirect_uri_mismatch' };
    if (/deleted_client/i.test(t)) return { code: 'deleted_client' };
    if (/invalid_client|OAuth client was not found/i.test(t)) return { code: 'invalid_client' };
    if (/invalid_scope/i.test(t)) return { code: 'invalid_scope' };
    if (/admin_policy_enforced/i.test(t)) return { code: 'admin_policy_enforced' };
    if (/org_internal/i.test(t)) return { code: 'org_internal' };
    if (/access_denied|has not completed the Google verification/i.test(t)) return { code: 'access_denied' };
    // A 400 we can't name is still a definite failure; anything else means
    // Google was happy enough to move on to sign-in/consent.
    if (status === 400) return { code: 'unknown_400' };
    return { code: 'ok' };
  }

  async function probeRedirect(clientId, uri) {
    try {
      const res = await fetch(buildAuthUrl(clientId, uri), {
        credentials: 'omit',
        redirect: 'follow',
      });
      return classifyAuthPage(await res.text(), res.status);
    } catch (e) {
      // Network/CSP failure tells us nothing about the config -- don't
      // block the real flow on it.
      return { code: 'unprobeable', detail: (e && e.message) || String(e) };
    }
  }

  // Returns the redirect URI Google accepts, or throws naming the exact fix.
  // The verified answer is cached: probing on every send would add a network
  // round-trip to each email and re-ask a question whose answer changes only
  // when the user edits their Cloud Console client.
  async function resolveRedirectUri(clientId) {
    const cfg = await loadOAuthConfig();
    if (cfg.redirectUri && redirectUriVariants().indexOf(cfg.redirectUri) !== -1) {
      return cfg.redirectUri;
    }
    const uri = await _probeForRedirectUri(clientId);
    await saveOAuthConfig({ redirectUri: uri });
    return uri;
  }

  async function _probeForRedirectUri(clientId) {
    const variants = redirectUriVariants();
    const results = [];
    for (const uri of variants) {
      const r = await probeRedirect(clientId, uri);
      results.push({ uri, code: r.code });
      if (r.code === 'ok' || r.code === 'unprobeable') return uri;
      // These are client-level faults; trying the other slash won't help.
      if (r.code === 'invalid_client' || r.code === 'deleted_client') {
        throw new Error(
          'Google rejected the client ID itself (' + r.code + '). The ID saved here does not match a live ' +
          'OAuth client in your project - re-copy it from Google Cloud Console → Credentials.'
        );
      }
    }
    if (results.every((r) => r.code === 'redirect_uri_mismatch')) {
      throw new Error(
        'redirect_uri_mismatch - neither redirect URI is registered on your OAuth client. ' +
        'In Google Cloud Console → Credentials → your Web application client → Authorised redirect URIs ' +
        '(NOT Authorised JavaScript origins), add:\n  ' + variants[0] + '\nthen Save and wait ~60s.'
      );
    }
    const first = results[0] || {};
    throw new Error('Google rejected the authorisation request (' + (first.code || 'unknown') + ').');
  }

  function _cachedToken() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_TOKEN], (r) => {
          const t = r && r[KEY_TOKEN];
          // 60s safety margin so a token can't expire mid-request.
          if (t && t.access_token && t.expires_at && t.expires_at - 60000 > Date.now()) resolve(t.access_token);
          else resolve('');
        });
      } catch (e) {
        resolve('');
      }
    });
  }

  function _storeToken(accessToken, expiresInSec) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({
          [KEY_TOKEN]: {
            access_token: accessToken,
            expires_at: Date.now() + (Number(expiresInSec || 3600) * 1000),
          },
        }, () => resolve(true));
      } catch (e) {
        resolve(true);
      }
    });
  }

  function _clearToken() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.remove([KEY_TOKEN], () => resolve(true));
      } catch (e) {
        resolve(true);
      }
    });
  }

  // Implicit-flow tokens last ~1 hour and there is no refresh token to
  // exchange. But once the user has granted the scope, Google will reissue
  // silently for prompt=none -- no window, no consent screen. Without this
  // the connection "drops" every hour and the user has to click Connect
  // again, which is the difference between a setup that works once and one
  // that keeps working.
  async function _trySilentToken(clientId) {
    let uri = '';
    try {
      uri = await resolveRedirectUri(clientId);
    } catch (e) {
      return '';   // config problem -- let the interactive path report it
    }
    const url = buildAuthUrl(clientId, uri, 'none', await loadAccountHint());
    const responseUrl = await new Promise((resolve) => {
      try {
        chrome.identity.launchWebAuthFlow({ url, interactive: false }, (r) => {
          // lastError must be read to stop Chrome logging it as unchecked.
          const ignored = chrome.runtime.lastError;
          resolve(ignored ? '' : (r || ''));
        });
      } catch (e) {
        resolve('');
      }
    });
    if (!responseUrl) return '';
    const params = new URLSearchParams(String(responseUrl).split('#')[1] || '');
    const token = params.get('access_token');
    if (!token) return '';
    await _storeToken(token, params.get('expires_in'));
    return token;
  }

  async function getTokenViaWebFlow(interactive) {
    const { clientId } = await loadOAuthConfig();
    if (!clientId) throw new Error('No Gmail client ID saved - paste one into the extension and click Save');

    const cached = await _cachedToken();
    if (cached) return cached;

    // Silent reissue first, in BOTH modes: it turns an expired token into a
    // no-op instead of a re-consent, and it makes isConnected() honest.
    const silent = await _trySilentToken(clientId);
    if (silent) return silent;

    if (!interactive) throw new Error('Gmail authorisation expired - click Connect Gmail');

    // Find the variant Google accepts BEFORE opening the window. This throws
    // with the precise, actionable cause instead of letting the user hit an
    // opaque error page.
    const uri = await resolveRedirectUri(clientId);
    // Already linked? Ask for nothing: Google returns the token against
    // the hinted account without a consent screen. Only a first link
    // needs the chooser, and select_account is enough for that -- it
    // never re-asks for a permission the user has already given.
    const hint = await loadAccountHint();
    const linked = await isLinked().catch(() => false);
    const url = buildAuthUrl(clientId, uri, (linked && hint) ? '' : 'select_account', hint);

    const redirect = await new Promise((resolve, reject) => {
      try {
        chrome.identity.launchWebAuthFlow({ url, interactive: true }, (responseUrl) => {
          const err = chrome.runtime.lastError;
          if (err || !responseUrl) {
            // Drop the cached redirect so the next attempt re-probes: if the
            // user edited their Cloud Console client, the cached answer is
            // now stale and would otherwise fail identically forever.
            saveOAuthConfig({ redirectUri: '' });
            // The preflight already cleared the config, so a failure here is
            // almost always consent-side: account not on the test-user list,
            // or the window genuinely dismissed.
            reject(new Error(
              ((err && err.message) || 'Authorisation window closed') +
              ' - the redirect URI checked out, so if Google showed a block screen, add your Google ' +
              'account under OAuth consent screen → Test users and confirm the Gmail API is enabled.'
            ));
            return;
          }
          resolve(responseUrl);
        });
      } catch (e) {
        reject(e);
      }
    });

    // Implicit flow returns the token in the URL fragment.
    const frag = String(redirect).split('#')[1] || '';
    const params = new URLSearchParams(frag);
    const token = params.get('access_token');
    if (!token) {
      const oauthErr = params.get('error') || new URLSearchParams(String(redirect).split('?')[1] || '').get('error');
      throw new Error('Google did not return a token' + (oauthErr ? ' (' + oauthErr + ')' : ''));
    }
    await _storeToken(token, params.get('expires_in'));
    return token;
  }

  // ---- Gmail auth + send ----------------------------------------------
  function getAuthTokenFromManifest(interactive) {
    return new Promise((resolve, reject) => {
      try {
        const clientId = chrome.runtime.getManifest().oauth2?.client_id;
        if (!clientId || /YOUR_|REPLACE|xxxx/i.test(clientId)) {
          reject(new Error('Connect Gmail in preferences with your OAuth client ID, or use Open in Gmail to review and send manually.'));
          return;
        }
        if (!chrome.identity || !chrome.identity.getAuthToken) {
          reject(new Error('chrome.identity unavailable - add the "identity" permission and an oauth2 client_id to manifest.json'));
          return;
        }
        chrome.identity.getAuthToken({ interactive: !!interactive, scopes: [GMAIL_SCOPE] }, (token) => {
          const err = chrome.runtime.lastError;
          if (err || !token) {
            reject(new Error((err && err.message) || 'Gmail authorisation was not granted'));
            return;
          }
          resolve(token);
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  // Prefer the runtime-configured path when the user has saved a client ID
  // (nothing committed, any Google account); fall back to the manifest.
  async function getAuthToken(interactive) {
    const { clientId } = await loadOAuthConfig();
    if (clientId) return getTokenViaWebFlow(interactive);
    return getAuthTokenFromManifest(interactive);
  }

  async function authMode() {
    const { clientId } = await loadOAuthConfig();
    if (clientId) return 'runtime';
    let manifest = {};
    try { manifest = chrome.runtime.getManifest() || {}; } catch (e) {}
    const mid = manifest.oauth2 && manifest.oauth2.client_id;
    if (mid && !/YOUR_|REPLACE|xxxx/i.test(mid)) return 'manifest';
    return 'unconfigured';
  }

  /**
   * Whether Gmail is set up, NOT whether an access token happens to be
   * live this second. Once connected it stays connected until the user
   * disconnects or Google revokes the grant -- which is what
   * `hasLiveToken()` and the send path detect.
   *
   * Pass { verify: true } when the answer must involve an actual token.
   */
  async function isConnected(opts) {
    if (await isLinked()) {
      if (!(opts && opts.verify)) return true;
      return getAuthToken(false).then(() => true).catch(() => false);
    }
    // Never linked through this path, but a token may exist from the
    // manifest client or an earlier version. Treat that as connected and
    // record it, so the link survives from here on.
    return getAuthToken(false)
      .then(async () => { await _setLinked(true, await authMode()); return true; })
      .catch(() => false);
  }

  // A live token right now, without changing the link state.
  function hasLiveToken() {
    return getAuthToken(false).then(() => true).catch(() => false);
  }

  // ---- diagnostics -----------------------------------------------------
  // Gmail OAuth fails for a handful of specific, fixable reasons, and
  // Chrome reports most of them as the same opaque message. This maps the
  // real cause to the exact fix so setup isn't trial and error.
  async function diagnose() {
    const checks = [];
    const add = (ok, name, fix) => checks.push({ ok, name, fix: ok ? '' : fix });

    const mode = await authMode();
    // Runtime path: only the saved client ID and the whitelisted redirect
    // matter. The manifest checks below are irrelevant in that mode, so
    // don't report them as failures.
    if (mode === 'runtime') {
      const cfg = await loadOAuthConfig();
      add(!!cfg.clientId, 'client ID saved on this device', 'Paste your OAuth client ID and click Save client ID.');

      // Ask Google directly which redirect URI it accepts, so this reports
      // the actual cause rather than a list of things it might be.
      const variants = redirectUriVariants();
      if (cfg.clientId) {
        const probes = [];
        for (const uri of variants) probes.push({ uri, code: (await probeRedirect(cfg.clientId, uri)).code });
        const good = probes.find((p) => p.code === 'ok');
        const clientBad = probes.find((p) => p.code === 'invalid_client' || p.code === 'deleted_client');
        const unprobeable = probes.every((p) => p.code === 'unprobeable');

        add(!clientBad, 'client ID recognised by Google',
          'Google says the client does not exist (' + (clientBad && clientBad.code) +
          '). Re-copy the ID from Cloud Console → Credentials.');

        if (unprobeable) {
          add(true, 'redirect URI (could not verify - offline?): ' + variants[0], '');
        } else {
          add(!!good, good ? 'redirect URI registered: ' + good.uri : 'redirect URI registered',
            'NOT registered. In Cloud Console → Credentials → your Web application client → ' +
            'Authorised redirect URIs (not Authorised JavaScript origins), add exactly:  ' + variants[0] +
            ' - then Save and wait ~60s.');
        }
      } else {
        add(true, 'redirect URI: ' + variants[0], '');
      }

      let tokenOk = false; let tokenErr = '';
      try { await getAuthToken(false); tokenOk = true; } catch (e) { tokenErr = (e && e.message) || String(e); }
      add(tokenOk, 'Gmail authorisation present',
        'Click Connect Gmail and complete the Google consent screen. If Google blocks it, add your ' +
        'account under OAuth consent screen → Test users and confirm the Gmail API is ENABLED. (' + tokenErr + ')');
      const failed = checks.filter((c) => !c.ok);
      return {
        ok: failed.length === 0,
        mode,
        extensionId: (chrome.runtime && chrome.runtime.id) || '',
        clientId: cfg.clientId || '',
        checks,
        summary: failed.length === 0
          ? 'Gmail is connected and ready to send (client ID stored on this device).'
          : failed.length + ' issue(s) to fix: ' + failed.map((c) => c.name).join('; '),
      };
    }

    // 1. manifest wiring
    let manifest = {};
    try { manifest = chrome.runtime.getManifest() || {}; } catch (e) {}
    const hasIdentity = Array.isArray(manifest.permissions) && manifest.permissions.indexOf('identity') !== -1;
    add(hasIdentity, 'manifest has "identity" permission',
      'Add "identity" to the permissions array in manifest.json, then reload the extension.');

    const clientId = manifest.oauth2 && manifest.oauth2.client_id;
    const hasClient = !!clientId && !/YOUR_|REPLACE|xxxx/i.test(clientId);
    add(hasClient, 'manifest has a real oauth2 client_id',
      'In Google Cloud Console create an OAuth client of type "Chrome Extension" (NOT "Web application") and paste its ID into manifest.json -> oauth2.client_id.');

    const scopes = (manifest.oauth2 && manifest.oauth2.scopes) || [];
    add(scopes.indexOf(GMAIL_SCOPE) !== -1, 'gmail.send scope declared',
      'Add "' + GMAIL_SCOPE + '" to manifest.json -> oauth2.scopes.');

    // 2. Extension ID stability -- the single most common cause of
    // "bad client id" on an unpacked extension: the ID changes on every
    // load unless a "key" pins it, so it stops matching the OAuth client.
    let extId = '';
    try { extId = chrome.runtime.id || ''; } catch (e) {}
    add(!!manifest.key, 'extension ID is pinned (manifest "key")',
      'Unpacked extensions get a NEW ID unless pinned, which breaks the OAuth client registration. ' +
      'Your current ID is ' + extId + '. Either register THIS id in the Cloud Console client and avoid ' +
      'reloading from a different folder, or add a "key" to manifest.json to pin it permanently.');

    // 3. Live token acquisition -- the real test.
    let tokenOk = false;
    let tokenErr = '';
    try {
      await getAuthToken(false);
      tokenOk = true;
    } catch (e) {
      tokenErr = (e && e.message) || String(e);
    }
    add(tokenOk, 'Gmail authorisation present',
      tokenErr.indexOf('not granted') !== -1 || tokenErr.indexOf('interactive') !== -1
        ? 'Not authorised yet - click Connect Gmail and complete the Google consent screen.'
        : 'Token request failed: ' + tokenErr + '. If it mentions "bad client id", the manifest client_id ' +
          'does not match a Chrome-Extension OAuth client for extension ID ' + extId + '. ' +
          'If it mentions access_denied, add your Google account under OAuth consent screen -> Test users, ' +
          'and make sure the Gmail API is ENABLED for the project.');

    const failed = checks.filter((c) => !c.ok);
    return {
      ok: failed.length === 0,
      extensionId: extId,
      clientId: clientId || '',
      checks,
      summary: failed.length === 0
        ? 'Gmail is connected and ready to send.'
        : failed.length + ' issue(s) to fix: ' + failed.map((c) => c.name).join('; '),
    };
  }

  function _setLinked(on, mode) {
    return new Promise((resolve) => {
      try {
        if (on) chrome.storage.local.set({ [KEY_LINKED]: { at: Date.now(), mode: mode || '' } }, () => resolve(true));
        else chrome.storage.local.remove([KEY_LINKED], () => resolve(true));
      } catch (e) { resolve(true); }
    });
  }

  function isLinked() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_LINKED], (r) => resolve(!!(r && r[KEY_LINKED] && r[KEY_LINKED].at)));
      } catch (e) { resolve(false); }
    });
  }

  async function connect() {
    await getAuthToken(true);
    await _setLinked(true, await authMode());
    return true;
  }

  function disconnect() {
    return _setLinked(false).then(() => _clearToken()).then(() => getAuthTokenFromManifest(false))
      .then((token) => new Promise((resolve) => {
        try {
          chrome.identity.removeCachedAuthToken({ token }, () => resolve(true));
        } catch (e) { resolve(true); }
      }))
      .catch(() => true);
  }

  // RFC 2822 message, base64url encoded as the Gmail API requires. UTF-8
  // safe: btoa() alone corrupts non-ASCII names/accents.
  function _b64url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // Base64 bodies must be wrapped at 76 chars per RFC 2045. Some servers
  // reject or silently corrupt a single unbroken line.
  function _wrap76(b64) {
    return String(b64 || '').replace(/[\r\n]/g, '').replace(/(.{1,76})/g, '$1\r\n').trim();
  }

  function _mimeTypeFor(filename) {
    const ext = String(filename || '').toLowerCase().split('.').pop();
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'doc') return 'application/msword';
    if (ext === 'txt') return 'text/plain';
    return 'application/octet-stream';
  }

  // RFC 2047 encoded-word, so accented names in a filename or subject do
  // not arrive as mojibake.
  function _encodeHeader(v) {
    const s = String(v || '');
    if (/^[\x20-\x7E]*$/.test(s)) return s;
    return '=?UTF-8?B?' + _b64url(s).replace(/-/g, '+').replace(/_/g, '/') + '?=';
  }

  /**
   * attachments: [{ filename, base64, mimeType? }]
   * Produces text/plain when there is nothing to attach, and
   * multipart/mixed when there is.
   */
  // Invisible characters out of the note (zero-width spaces, soft
  // hyphens, direction marks), odd spaces made plain: the same clean-up
  // as the CV and letter files.
  function plainText(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]/g, '')
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
  }

  function buildRaw({ to, subject, body, fromName, attachments }) {
    subject = plainText(subject);
    body = plainText(body);
    const files = (attachments || []).filter((a) => a && a.base64 && a.filename);
    const head = [];
    if (fromName) head.push('From: ' + _encodeHeader(fromName));
    head.push('To: ' + to);
    head.push('Subject: ' + _encodeHeader(subject));
    head.push('MIME-Version: 1.0');

    if (!files.length) {
      head.push('Content-Type: text/plain; charset="UTF-8"');
      head.push('Content-Transfer-Encoding: 8bit');
      return _b64url(head.join('\r\n') + '\r\n\r\n' + body);
    }

    const boundary = 'jg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    head.push('Content-Type: multipart/mixed; boundary="' + boundary + '"');

    const parts = [
      '--' + boundary,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      body,
    ];
    for (const f of files) {
      const name = _encodeHeader(f.filename);
      parts.push(
        '--' + boundary,
        'Content-Type: ' + (f.mimeType || _mimeTypeFor(f.filename)) + '; name="' + name + '"',
        'Content-Transfer-Encoding: base64',
        'Content-Disposition: attachment; filename="' + name + '"',
        '',
        _wrap76(f.base64)
      );
    }
    parts.push('--' + boundary + '--', '');
    return _b64url(head.join('\r\n') + '\r\n\r\n' + parts.join('\r\n'));
  }

  function _validEmail(e) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());
  }

  /**
   * Send one message from the user's own Gmail account.
   * Requires an explicit recipient -- never derives one.
   */
  // ===================================================================
  // NO-SETUP PATH: open the note in Gmail's own compose window
  // -------------------------------------------------------------------
  // The API path needs a Google Cloud project, an OAuth client and a
  // registered redirect URI. That is a lot of console work to send one
  // email, and it is the step that blocks people indefinitely.
  //
  // Gmail's compose URL needs NONE of it. The user is already signed in
  // to Gmail in this browser, so this opens a compose window with the
  // recipient, subject and body already written, and they press Send.
  // Same mailbox, same Sent folder, same deliverability as the API path.
  // The only difference is one click, and no credentials anywhere.
  //
  // THE ACCOUNT YOU APPLIED WITH. Greenhouse, Lever and Ashby file an
  // email on a candidate by the address it came from. With no account
  // named, Gmail opens the first one signed in to Chrome, and a note from
  // another mailbox is never filed on your application. authuser names
  // the account (Gmail asks you to sign in to it if it is not).
  // ===================================================================
  function buildComposeUrl({ to, subject, body, account }) {
    const q = new URLSearchParams({
      view: 'cm',
      fs: '1',
      to: String(to || '').trim(),
      su: plainText(subject),
      body: plainText(body),
    });
    if (_validEmail(account)) q.set('authuser', String(account).trim());
    return 'https://mail.google.com/mail/?' + q.toString();
  }

  // The Gmail account a draft opens in: the address on your application
  // when it is a Gmail address, else the mailbox you linked for sending,
  // else none (Gmail's own choice).
  function senderAccount() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_ACCOUNT, 'ats_profile'], (r) => {
          const p = (r && r.ats_profile) || {};
          const applied = String(p.email || p.email_address || p.emailAddress || '').trim().toLowerCase();
          const linked = String((r && r[KEY_ACCOUNT]) || '').trim().toLowerCase();
          resolve({ applied, account: /@(?:gmail|googlemail)\.com$/.test(applied) ? applied : (_validEmail(linked) ? linked : '') });
        });
      } catch (e) {
        resolve({ applied: '', account: '' });
      }
    });
  }

  // Opens the prefilled compose tab. Resolves once the tab exists; it
  // deliberately does NOT claim the mail was sent, because the user still
  // has to press Send and may edit or abandon it.
  function openCompose({ to, subject, body, account }) {
    if (!_validEmail(to)) throw new Error('A valid recipient address is required');
    const url = buildComposeUrl({ to, subject, body, account });
    return new Promise((resolve) => {
      try {
        chrome.tabs.create({ url }, (tab) => {
          void chrome.runtime.lastError;
          resolve({ ok: true, opened: true, tabId: tab && tab.id });
        });
      } catch (e) {
        try { global.open(url, '_blank'); } catch (e2) {}
        resolve({ ok: true, opened: true });
      }
    });
  }

  async function send({ to, subject, body, fromName, attachments }) {
    if (!_validEmail(to)) throw new Error('A valid recipient address is required');
    if (!String(subject || '').trim()) throw new Error('Subject is required');
    if (!String(body || '').trim()) throw new Error('Body is required');

    const token = await getAuthToken(true);
    const raw = buildRaw({ to: to.trim(), subject, body, fromName, attachments });
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      // A stale cached token is the common failure; clear it so the next
      // attempt re-prompts cleanly instead of failing silently forever.
      if (res.status === 401) {
        // Evict from whichever cache issued it so the next attempt
        // re-prompts instead of failing forever.
        await _clearToken();
        try { chrome.identity.removeCachedAuthToken({ token }, () => {}); } catch (e) {}
        // A 401 is usually just an expired token, which a silent reissue
        // fixes. Only when that ALSO fails has the grant actually gone --
        // revoked in the Google account, or the client deleted. Drop the
        // link then, and only then, so the UI stops claiming a connection
        // that no longer exists without nagging over an hourly expiry.
        const recovered = await getAuthToken(false).then(() => true).catch(() => false);
        if (!recovered) await _setLinked(false);
      }
      throw new Error('Gmail send failed (' + res.status + '): ' + txt.slice(0, 300));
    }
    const json = await res.json().catch(() => ({}));
    console.log(TAG, 'sent', json && json.id);
    // Gmail's own answer: the message id, its thread, and the SENT label,
    // which is what proves it is in your Sent folder.
    return { ok: true, id: json && json.id, threadId: (json && json.threadId) || '', labels: (json && json.labelIds) || [] };
  }

  // Send the rendered template to the user's own address, so they can see
  // exactly what a recruiter receives before any real send.
  async function sendTest(ctx) {
    const own = (ctx && ctx.myEmail) || '';
    if (!_validEmail(own)) throw new Error('No valid address on your profile to send the test to');
    const msg = await compose(Object.assign({}, ctx, { email: own }));
    return send({
      to: own,
      subject: '[TEST] ' + msg.subject,
      body: 'This is a test of your Job Genie follow-up template.\nThe recruiter would receive everything below this line.\n\n' +
        '----------------------------------------\n\n' + msg.body,
      fromName: ctx && ctx.myName,
    });
  }

  // ===================================================================
  // SEND POLICY -- the anti-spam guard
  // -------------------------------------------------------------------
  // Email is permanent in the recipient's mailbox. A recruiter opening a
  // thread sees EVERY note you have ever sent them, so five near-identical
  // "I applied today" messages across five roles at one company reads as a
  // blast and gets the sender flagged -- which poisons every future
  // application to that employer, not just this one.
  //
  // Per-posting dedupe is not enough, because the same careers@ inbox
  // serves every role. These limits are deliberately conservative: the
  // downside of one unsent follow-up is nothing; the downside of being
  // marked a spammer at a company you want to work at is permanent.
  // ===================================================================
  // What actually triggers a spam judgement is DENSITY, not lifetime total:
  // three notes in one week reads badly, three across three months is just
  // a candidate who wants to work there. So the first few notes are free
  // (applying to several roles at once is normal and legitimate), then a
  // short gap applies, and a rolling window caps the overall rate.
  //
  // Over the limit we SKIP rather than nag: no dialog, nothing sent, and
  // the panel says when the company becomes eligible again.
  const SEND_POLICY = {
    perCompanyBurst: 3,             // first 3 notes to a company: no gap required
    perCompanyCooldownDays: 5,      // after that, 5 days between notes
    // Backstop only. It must stay ABOVE what the burst + gap can produce
    // (3 free + one every 5 days), otherwise the window would silently
    // override the gap and impose a month-long wait instead of 5 days.
    perCompanyMaxInWindow: 6,
    perCompanyWindowDays: 30,
    // One note per PERSON per 30 days, whatever the role. Apply to three
    // jobs at one employer and the same recruiter is the best contact for
    // all three: three notes in one inbox read as spam.
    perPersonWindowDays: 30,
  };

  const DAY_MS = 86400000;

  function _normCompany(c) {
    return String(c || '').toLowerCase().replace(/\b(inc|llc|ltd|limited|gmbh|plc|corp|corporation|co|company|group|holdings)\b/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  // The full name and each part of a two-part one ("X - Y", "X | Y",
  // "X (Y)"), normalised the same way.
  function _companyKeys(c) {
    const full = String(c || '');
    const parts = full.split(/\s+[-|\u2013\u2014]\s+|\s*\(|\)/);
    return [...new Set([full].concat(parts).map(_normCompany).filter((k) => k.length >= 3))];
  }
  // An employer's own mail domain; free mailboxes say nothing about who.
  function _workDomain(email) {
    const d = String(email || '').toLowerCase().split('@')[1] || '';
    return /^(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton|protonmail|gmx|mail|yandex)\./.test(d) ? '' : d;
  }

  function _readLog() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_SENT_LOG], (r) => resolve((r && r[KEY_SENT_LOG]) || {}));
      } catch (e) { resolve({}); }
    });
  }

  /**
   * Should we send to this recipient/company right now?
   * @returns {{allowed, blocked, reasons:[], warnings:[], history:[]}}
   */
  function _isHiringInbox(email) {
    const S = global.SharedInboxes;
    if (S && S.isHiring) return S.isHiring(email);
    return /^(?:careers?|jobs?|recruit\w*|talent\w*|hr|people|hiring|apply|applications?)(?:[._-]|@)/i.test(String(email || ''));
  }

  async function checkSendPolicy({ company, email, jobKey } = {}) {
    const log = await _readLog();
    // A note that bounced never arrived: it counts for nothing here (the
    // address itself is on the never-again list).
    // A note opened in Gmail and never sent within two days never reached
    // anyone: it must not block that recruiter for good (16 Dec 2026, the
    // Kainos and Millerknoll drafts were logged as sent the moment they
    // opened).
    const entries = Object.keys(log).map((k) => Object.assign({ key: k }, log[k]))
      .filter((e) => e && e.at && !e.bounced && !isUnsentDraft(e));
    const now = Date.now();
    const addr = String(email || '').toLowerCase();
    const comp = _normCompany(company);

    // Notes opened in Gmail were logged under "email", sent ones under "to".
    const toSameAddress = entries.filter((e) => addr && String(e.to || e.email || '').toLowerCase() === addr);
    // The same employer under another spelling still counts: "Theadvocates",
    // "The Advocates" and "The Advocates - Driggs, Bills & Day" are one firm,
    // and so is anyone else at the same work domain. Their inboxes keep
    // every note, so a second one under a new name reads as spam.
    const keys = _companyKeys(company);
    const dom = _workDomain(addr);
    const toSameCompany = entries.filter((e) => {
      if (comp && _companyKeys(e.company).some((k) => keys.indexOf(k) !== -1)) return true;
      return !!dom && _workDomain(e.to) === dom;
    });

    const reasons = [];
    const warnings = [];
    let nextEligibleAt = 0;

    const history = toSameCompany
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 8)
      .map((e) => ({ at: e.at, to: e.to || e.email, title: e.title || '', jobId: e.jobId || '' }));
    // Everyone there ever written to, so a lookup never picks one again.
    const people = [...new Set(toSameCompany.map((e) => String(e.to || e.email || '').toLowerCase()).filter(Boolean))];

    // 1. Never twice for the same posting -- that is pure duplication.
    if (jobKey && log[jobKey] && !isUnsentDraft(log[jobKey])) {
      return {
        allowed: false, skip: true, sameposting: true,
        reasons: ['Already followed up on this exact posting (' +
          new Date(log[jobKey].at).toLocaleDateString('en-GB') + ') - skipping.'],
        warnings, history, people, nextEligibleAt: 0,
      };
    }

    // 1b. ONE NOTE PER PERSON, EVER. A second note to someone who did not
    // answer the first, for any role, reads as spam and gets an address
    // blocked. Only the employer's own hiring inbox (careers@, jobs@,
    // recruiting@), its official channel for each new role, may hear again,
    // and not within 30 days.
    const hiringInbox = _isHiringInbox(addr);
    const personWindow = SEND_POLICY.perPersonWindowDays * DAY_MS;
    const toPersonBefore = toSameAddress.filter((e) => !hiringInbox || now - new Date(e.at).getTime() < personWindow)
      .sort((a, b) => new Date(b.at) - new Date(a.at));
    if (toPersonBefore.length) {
      const last = toPersonBefore[0];
      return {
        allowed: false, skip: true, samePerson: true,
        reasons: ['Already contacted ' + (last.name || addr) + ' for the ' + (last.title || 'other') + ' role on '
          + new Date(last.at).toLocaleDateString('en-GB') + (hiringInbox ? '. One note to a hiring inbox every ' + SEND_POLICY.perPersonWindowDays + ' days' : '. One note per person, ever')],
        warnings, history, people, nextEligibleAt: hiringInbox ? new Date(last.at).getTime() + personWindow : 0,
      };
    }

    const companyCount = toSameCompany.length;
    const lastToCompany = companyCount
      ? Math.max.apply(null, toSameCompany.map((e) => new Date(e.at).getTime()))
      : 0;
    const inWindow = toSameCompany.filter((e) =>
      now - new Date(e.at).getTime() < SEND_POLICY.perCompanyWindowDays * DAY_MS);

    // 2. Rolling-rate cap always applies -- this is the real spam signal.
    if (inWindow.length >= SEND_POLICY.perCompanyMaxInWindow) {
      const oldestInWindow = Math.min.apply(null, inWindow.map((e) => new Date(e.at).getTime()));
      nextEligibleAt = oldestInWindow + SEND_POLICY.perCompanyWindowDays * DAY_MS;
      reasons.push('Already sent ' + inWindow.length + ' notes to ' + (company || 'this company') +
        ' in the last ' + SEND_POLICY.perCompanyWindowDays + ' days - skipping to stay out of their spam filter.');
    } else if (companyCount >= SEND_POLICY.perCompanyBurst && lastToCompany) {
      // 3. Past the free burst, require a short gap between notes.
      const days = Math.floor((now - lastToCompany) / DAY_MS);
      if (days < SEND_POLICY.perCompanyCooldownDays) {
        nextEligibleAt = lastToCompany + SEND_POLICY.perCompanyCooldownDays * DAY_MS;
        reasons.push('Last note to ' + (company || 'this company') + ' was ' +
          (days === 0 ? 'today' : days + ' day(s) ago') + ' - skipping until the ' +
          SEND_POLICY.perCompanyCooldownDays + '-day gap has passed.');
      }
    }

    // Inside the burst allowance: fine to send, but say so, because writing
    // as a first contact when they already have notes from you reads oddly.
    if (!reasons.length && companyCount > 0) {
      warnings.push('You have emailed ' + (company || 'this company') + ' ' + companyCount +
        ' time(s) before (' + toSameCompany.slice(0, 3).map((e) => e.title || 'a role').join(', ') +
        '). Consider referencing that rather than writing as a first contact.');
    }

    return {
      allowed: reasons.length === 0,
      skip: reasons.length > 0,
      reasons, warnings, history, people, nextEligibleAt,
      sentToCompany: companyCount,
      burstRemaining: Math.max(0, SEND_POLICY.perCompanyBurst - companyCount),
    };
  }

  // Guard against sending twice for the same posting.
  function alreadySent(jobKey) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_SENT_LOG], (r) => {
          const log = (r && r[KEY_SENT_LOG]) || {};
          resolve(!!log[jobKey] && !isUnsentDraft(log[jobKey]));
        });
      } catch (e) { resolve(false); }
    });
  }

  // Opened in Gmail (compose), not yet sent: { pending: true }. Gmail's
  // Send button turns it into a sent note (gmail-compose-attach.js); left
  // unsent for DRAFT_TTL it stops counting anywhere.
  const DRAFT_TTL = 48 * 3600 * 1000;
  function isUnsentDraft(e, now) {
    return !!(e && e.pending === true && (now || Date.now()) - new Date(e.at).getTime() > DRAFT_TTL);
  }
  function isSent(e) { return !!(e && e.pending !== true && !e.bounced); }

  // Two follow-ups logged at the same moment kept only one: looked at again,
  // and written again when it is not there (24 Dec 2026).
  async function markSent(jobKey, meta) {
    let ok = false;
    for (let i = 0; i < 4; i++) {
      ok = await markSentOnce(jobKey, meta);
      if (!ok) return false;
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
      const log = await new Promise((r) => { try { chrome.storage.local.get([KEY_SENT_LOG], (x) => r((x && x[KEY_SENT_LOG]) || {})); } catch (e) { r(null); } });
      if (!log || log[jobKey]) return true;
    }
    return ok;
  }
  function markSentOnce(jobKey, meta) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY_SENT_LOG], (r) => {
          const log = (r && r[KEY_SENT_LOG]) || {};
          log[jobKey] = Object.assign({ at: new Date().toISOString() }, meta || {});
          if (!(meta && meta.pending === true)) delete log[jobKey].pending;
          chrome.storage.local.set({ [KEY_SENT_LOG]: log }, () => resolve(true));
        });
      } catch (e) { resolve(false); }
    });
  }

  global.FollowupEmail = {
    DEFAULT_TEMPLATE,
    KEY_ENABLED,
    loadTemplate, saveTemplate, resetTemplate,
    listTemplates, setActiveTemplate, createTemplate, deleteTemplate,
    BUILT_IN_TEMPLATES,
    buildTokens, render, renderBlock, renderBody, withRoutingLine, findUnfilledTokens, compose, _cleanTitle, bestProof,
    isConnected, isLinked, hasLiveToken, connect, disconnect, diagnose, authMode,
    loadOAuthConfig, saveOAuthConfig, redirectUri, redirectUriVariants, resolveRedirectUri, probeRedirect,
    loadAccountHint, saveAccountHint, buildAuthUrl,
    buildComposeUrl, openCompose, senderAccount,
    send, sendTest, buildRaw, plainText,
    alreadySent, markSent, checkSendPolicy, SEND_POLICY, isUnsentDraft, isSent, DRAFT_TTL,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FollowupEmail;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
