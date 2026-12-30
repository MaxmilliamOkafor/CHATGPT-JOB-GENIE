/**
 * Job Genie - JD Contact & Reference Extractor
 *
 * Pulls the details a follow-up email needs out of the job posting itself:
 *   * a contact email the employer PUBLISHED in the posting
 *   * the job/requisition ID (from the text or the ATS URL)
 *   * job title, company, location, and a named contact if given
 *
 * SCOPE, DELIBERATELY: this reads only what the employer chose to publish
 * on the page the user is already viewing. It does not look up, infer, or
 * enrich anybody's private contact details -- if the posting has no email,
 * it says so and the caller falls back to a channel the recipient has
 * opted into.
 *
 * Pure text/DOM parsing, no network.  window.JDContactExtractor
 */
(function (global) {
  'use strict';

  // The ending stops at a change of case: a page whose list items run
  // together gives "careers@remote.comStrong written...", and the address
  // is careers@remote.com, not a .comstrong domain.
  const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(?:[a-z]{2,24}|[A-Z]{2,24}|[A-Z][a-z]{1,23})(?![a-z])/g;

  // Mailboxes that are never a hiring contact. Writing to these annoys
  // people and can get the sender's domain blocked.
  const BLOCKED_LOCAL = /^(noreply|no-reply|donotreply|do-not-reply|postmaster|abuse|privacy|legal|compliance|dpo|gdpr|security|support|help|billing|sales|marketing|press|media|info|webmaster|admin|unsubscribe|bounce|mailer-daemon)$/i;
  const BLOCKED_DOMAIN = /(sentry|datadog|example|test|localhost|resend\.dev|schema\.org|w3\.org|googleapis|gstatic|cloudfront|linkedin\.com|indeed\.com|greenhouse\.io|lever\.co|workday|myworkdayjobs|ashbyhq|smartrecruiters)/i;

  // Local parts that are explicitly recruiting mailboxes -> best target.
  const RECRUITING_LOCAL = /^(careers?|jobs?|recruit(ing|ment)?|talent|talentacquisition|ta|hiring|hr|people|apply|applications?|resumes?|cv)$/i;

  // Mailboxes published for a specific non-hiring purpose. An
  // accommodation or accessibility inbox exists so a candidate can request
  // a disability adjustment; a job follow-up sent there misuses it and
  // lands badly with whoever reads it. Still a published contact, so not
  // rejected outright -- just never preferred over a hiring inbox.
  const PURPOSE_LOCAL = /(accommodat|accessib|\bada\b|disabilit|eeo|affirmative|reasonable[-_.]?adjust)/;

  // Words that make a dotted local part a ROLE, not a person. Without this
  // "accommodations.apply@" matched the firstname.lastname heuristic and
  // scored above a real careers@ inbox.
  const ROLE_WORDS = /(accommodat|accessib|disabilit|apply|application|support|help|admin|info|contact|enquir|inquir|general|no[-_.]?reply|do[-_.]?not)/;

  // AN INBOX FOR REPORTING SCAMS IS NOT A RECRUITER (Jump Trading, 20 Dec
  // 2026): the page's "Beware of scams" box published
  // recruitingsecurity@jumptrading.com so a candidate can check that a
  // message is genuine. "recruit" in it scored it as a recruiting inbox and
  // the follow-up went there. Security, fraud and scam inboxes are never
  // a recipient, whatever else the address says.
  const SCAM_LOCAL = /security|fraud|scam|phish|abuse|impersonat|verif/i;
  const SCAM_TEXT = /\bscams?\b|fraud|phishing|impersonat|beware|suspicious|(?:genuine|legitimate|authentic)(?:ity)?\b|verify (?:that|whether|if|the)|report (?:it|this|any)/i;

  function _scoreEmail(email) {
    const [local, domain] = email.toLowerCase().split('@');
    if (!local || !domain) return -1;
    if (BLOCKED_LOCAL.test(local)) return -1;
    if (SCAM_LOCAL.test(local)) return -1;
    if (BLOCKED_DOMAIN.test(domain)) return -1;
    // Checked before the human-name heuristic below, which it would
    // otherwise satisfy.
    if (PURPOSE_LOCAL.test(local)) return -1;
    // A named human on the hiring side gets read; a shared inbox gets
    // triaged. Both are legitimate published targets, so prefer the person.
    if (/(recruit|talent|hiring)/.test(local) && /[._]/.test(local)) return 100;
    if (/^[a-z]+\.[a-z]+$/.test(local) && !ROLE_WORDS.test(local)) return 95;
    if (/(recruit|talent|hiring|hr|people)/.test(local)) return 90;
    // A dedicated recruiting mailbox is published precisely for applicants.
    if (RECRUITING_LOCAL.test(local)) return 88;
    if (/^[a-z]{3,20}$/.test(local)) return 50;
    return 30;
  }

  // WHY AN ADDRESS WAS TURNED DOWN IS NOT THE SAME AS FINDING NONE.
  //
  // A posting saying "please email us directly at Privacy@Redwood.com"
  // HAS published an address. Declining it is right -- that is the GDPR
  // data-removal inbox, and an application sent there lands in front of
  // the one team certain to remember it, which is exactly the history a
  // later application to the same employer gets read against. But the
  // panel then said "No recipient. Add an address the employer
  // published", which is false, and sent the reader back to the posting
  // to look for an address they were already looking at.
  // AND A WRONG INBOX BEATS NO INBOX.
  //
  // Not preferred, and never over a real recruiting address -- but when
  // the employer published nothing else, a human who can forward the mail
  // is worth more than a skipped application, which is a guaranteed zero.
  // So each of these carries a rank, best fallback first, and the panel
  // offers the best one with its name on it.
  //
  // UNATTENDED IS THE EXCEPTION, and not on judgement. noreply@,
  // postmaster@ and mailer-daemon@ are configured not to deliver to a
  // person at all, so mail to them is not a worse choice, it is no
  // choice: it bounces or is discarded, and the application is skipped
  // anyway with the sender believing it was sent.
  const UNATTENDED = /noreply|no-reply|donotreply|do-not-reply|unsubscribe|bounce|mailer-daemon|postmaster/i;
  // Which of these may stand in when no recruiting address is published:
  // a general enquiries inbox only. A privacy, legal, security, support,
  // sales, press or accessibility inbox is read by someone whose job is
  // not hiring, and an application sent there reads as spam (it put
  // dpo@remote.com, a data protection officer, on a follow-up).
  const DECLINE_REASON = [
    [UNATTENDED, 'an unattended mailbox', 0, false],
    [/fraud|scam|phish|impersonat|recruit\w*security|security\w*recruit/i, 'the inbox for reporting recruitment scams', 0, false],
    [/privacy|dpo|gdpr|data[-_.]?protection/i, 'the privacy and data-protection inbox', 2, false],
    [/legal|compliance|ethics|whistle/i, 'the legal and compliance inbox', 2, false],
    [/security|abuse/i, 'the security inbox', 1, false],
    [/accommodat|accessib|disabilit/i, 'the adjustments and accessibility inbox', 1, false],
    [/support|help/i, 'the customer support inbox', 5, false],
    [/sales|marketing|billing|invoice|accounts/i, 'a sales or billing inbox', 4, false],
    [/press|media/i, 'the press inbox', 3, false],
    [/info|admin|webmaster|contact|enquir|inquir|general|hello/i, 'a general enquiries inbox', 6, true],
  ];
  function declineReason(email, evidence) {
    const local = String(email).split('@')[0];
    for (const [re, why, rank, usable] of DECLINE_REASON) {
      if (re.test(local)) return { reason: why, rank, usable };
    }
    if (SCAM_TEXT.test(evidence || '')) {
      return { reason: 'published to report recruitment scams, not for applications', rank: 0, usable: false };
    }
    if (/accommodat|accessibility|privacy|data protection|gdpr|legal notice/i.test(evidence || '')) {
      return { reason: 'published for accessibility or privacy requests, not for applications',
        rank: 1, usable: false };
    }
    return { reason: 'not an address published for applications', rank: 3, usable: true };
  }

  /**
   * The part of the surrounding text that belongs to THIS address.
   *
   * The context window is a whole line, and a line often carries two
   * addresses: "Email careers@acme.com to apply. Also privacy@acme.com
   * for data removal." The word "privacy" then vetoed careers@ -- a real
   * recruiting inbox thrown away because of prose about a different
   * mailbox on the same line, which is the shape of every page footer.
   * Cutting at the nearest other address keeps each one's evidence to
   * itself.
   */
  function ownClause(context, email) {
    const text = String(context || '');
    const at = text.toLowerCase().indexOf(String(email).toLowerCase());
    if (at < 0) return text.trim();
    const end = at + email.length;
    let from = 0, to = text.length;
    for (const m of text.matchAll(new RegExp(EMAIL_RE.source, 'gi'))) {
      if (m.index + m[0].length <= at) from = Math.max(from, m.index + m[0].length);
      else if (m.index >= end) { to = Math.min(to, m.index); }
    }
    // The next address usually carries a LABEL in front of it -- "Apply:
    // careers@acme.com | Privacy: privacy@acme.com" -- and that label sits
    // inside this address's slice, so cutting at the address alone still
    // let "Privacy" veto careers@. Drop back to the separator.
    const tail = text.slice(end, to);
    const cut = Math.max(tail.lastIndexOf('|'), tail.lastIndexOf(';'),
      tail.lastIndexOf('·'), tail.lastIndexOf('•'));
    if (cut >= 0 && to < text.length) to = end + cut;
    const head = text.slice(from, at);
    const opens = Math.max(head.indexOf('|'), head.indexOf(';'),
      head.indexOf('·'), head.indexOf('•'));
    if (opens >= 0 && from > 0) from += opens + 1;
    return text.slice(from, to).trim();
  }

  function contextualCandidate(email, context, source, declined) {
    const evidence = ownClause(context, email);
    const note = () => {
      const key = String(email).toLowerCase();
      if (declined && !declined.has(key)) {
        declined.set(key, Object.assign({ email, source }, declineReason(email, evidence)));
      }
      return null;
    };
    const score = _scoreEmail(email);
    if (score <= 0) return note();
    const local = email.split('@')[0];
    if (/accommodat|accessibility|technical (?:issue|support)|privacy|data protection|unsubscribe/i.test(evidence)) return note();
    if (SCAM_TEXT.test(evidence)) return note();
    const hiring = /recruit|hiring|talent acquisition|applicationContact|contact.{0,45}(?:role|position|job)|(?:role|position|job).{0,45}contact|send.{0,30}(?:cv|resume|application)/i.test(evidence);
    const mailbox = RECRUITING_LOCAL.test(local) || /recruit|talent|hiring/i.test(local);
    // Not a rejection: an ordinary company address with nothing around it
    // to say it is for applicants. Nothing useful to report about it.
    if (!hiring && !mailbox) return null;
    return {email, score: score + (hiring ? 15 : 0), source,
      context: evidence.slice(0, 240), contactName: hiring ? extractContactName(evidence) : '',
      relevance: hiring ? 'job-context' : 'recruiting-mailbox'};
  }

  /**
   * Job / requisition ID. Checked in order of reliability: explicit
   * labelled IDs in the text, then the ATS URL (Greenhouse, Lever,
   * Workday, Ashby all encode it), then a bare "#12345".
   */
  function extractJobId(text, url) {
    const t = String(text || '');
    const labelled = [
      /\b(?:job|requisition|req|posting|vacancy|reference|ref)\s*(?:id|number|no\.?|#)?\s*[:#]\s*([A-Za-z0-9][A-Za-z0-9_\-]{2,24})\b/i,
      /\b(?:job|req)\s*(?:id|code)\s*([A-Za-z0-9][A-Za-z0-9_\-]{2,24})\b/i,
      /\bR-?\d{4,10}\b/,
      /\bJR-?\d{4,10}\b/,
    ];
    for (const re of labelled) {
      const m = t.match(re);
      if (m) return (m[1] || m[0]).trim();
    }
    const u = String(url || '');
    // Requisition-ID shapes come from ats-platforms.js, which knows all of
    // them; this file used to know four. A missing Job ID is a follow-up
    // the recruiter cannot tie to an application.
    try {
      const AP = (typeof ATSPlatforms !== 'undefined') ? ATSPlatforms
        : (typeof global !== 'undefined' ? global.ATSPlatforms : null);
      if (AP && typeof AP.jobIdFromUrl === 'function') {
        const viaPlatform = AP.jobIdFromUrl(u);
        if (viaPlatform) return viaPlatform;
      }
    } catch (e) {}

    const urlPatterns = [
      /greenhouse\.io\/[^/]+\/jobs\/(\d{5,})/i,
      /lever\.co\/[^/]+\/([0-9a-f-]{8,})/i,
      /ashbyhq\.com\/[^/]+\/([0-9a-f-]{8,})/i,
      /myworkdayjobs?\.com\/.*?[_-](R-?\d{4,})/i,
      /\/jobs?\/(\d{5,})/i,
      /[?&](?:jobId|job_id|requisitionId|gh_jid)=([A-Za-z0-9_-]{3,})/i,
      // Greenhouse's embedded form names the job as ?token=.
      /greenhouse\.io\/embed\/job_app\?(?:[^#]*&)?token=(\d{4,})/i,
    ];
    for (const re of urlPatterns) {
      const m = u.match(re);
      if (m) return m[1];
    }
    return '';
  }

  // Role LOCATION. Matters because the same title is often open in several
  // offices -- "Client Value Partner" alone is ambiguous at a global
  // company, "Client Value Partner, Stockholm" is not.
  // The place, not the sentence after it: "Geneva, Switzerland. Our Work
  // Experience is the c" (Barclays, 30 Dec 2026). "St. Gallen" stays whole.
  function placeOnly(s) {
    return String(s).replace(/\s+/g, ' ').trim().replace(/(\b[A-Za-z][A-Za-z'\-]{2,})\.(?:\s.*)?$/, '$1').trim();
  }
  function extractLocation(text) {
    const t = String(text || '');
    const labelled = [
      /\b(?:location|office|work location|based in|city)\s*[:\-]\s*([A-Z][A-Za-z .'\-]{2,40}(?:,\s*[A-Z][A-Za-z .'\-]{2,40}){0,2})/,
      /\b(?:based in|located in|role is based in)\s+([A-Z][A-Za-z .'\-]{2,40}(?:,\s*[A-Z][A-Za-z .'\-]{2,40}){0,1})/,
    ];
    for (const re of labelled) {
      const m = t.match(re);
      if (m && m[1]) return placeOnly(m[1]);
    }
    // Postings usually print "City, Country" in the header block.
    const head = t.slice(0, 600);
    const m2 = head.match(/^\s*([A-Z][A-Za-z .'\-]{2,30},\s*[A-Z][A-Za-z .'\-]{2,30})\s*$/m);
    if (m2 && m2[1] && !/^(the|we|our|about|apply|job|role)\b/i.test(m2[1])) {
      return m2[1].replace(/\s+/g, ' ').trim();
    }
    return '';
  }

  // Department / team, when the posting names one.
  //
  // A NAME, NOT A SENTENCE (Jump Trading, 20 Dec 2026): "...point of
  // contact for the team: Understand the business needs" and a duty run
  // into a "team -" gave "Team: Serve as the primary point of contact
  // for" in the follow-up. A team's name is a few capitalised words
  // ("Research and Development", "Data Platform"); anything else is
  // left out, and the line with it.
  const DEPT_JOIN = /^(?:and|of|&|\/|for|the)$/i;
  function looksLikeTeamName(v) {
    const words = String(v || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!words.length || words.length > 5) return false;
    if (DEPT_JOIN.test(words[0]) || DEPT_JOIN.test(words[words.length - 1])) return false;
    return words.every((w, i) => /^[A-Z0-9&]/.test(w) || (i > 0 && /^(?:and|of|&|\/)$/.test(w)));
  }
  function extractDepartment(text) {
    const t = String(text || '');
    const patterns = [
      /(?:^|\n|\|)\s*(?:Department|Team|Function|Business [Uu]nit)\s*:\s*([A-Z][A-Za-z &/'\-]{1,40}?)\s*(?=\n|\||$)/,
      /\bpart of (?:the|our)\s+([A-Z][A-Za-z &/'\-]{2,40})\s+(?:team|department|organisation|organization)/,
      /\bjoin (?:the|our)\s+([A-Z][A-Za-z &/'\-]{2,40})\s+team\b/,
    ];
    for (const re of patterns) {
      const m = t.match(re);
      const v = m && m[1] ? m[1].replace(/\s+/g, ' ').trim() : '';
      if (v && looksLikeTeamName(v)) return v;
    }
    return '';
  }

  // THE PUBLIC POSTING, NOT THE FORM (Jump Trading, 20 Dec 2026): the
  // form a careers site embeds lives at
  // job-boards.greenhouse.io/embed/job_app?for=jumptrading&validityToken=...&token=8236517,
  // a one-time address the follow-up put under "Posting". The job's own
  // page is job-boards.greenhouse.io/jumptrading/jobs/8236517. Session
  // tokens are dropped from any other address.
  function postingLink(url) {
    const raw = String(url || '').split('#')[0].trim();
    if (!raw) return '';
    let u;
    try { u = new URL(raw); } catch (e) { return raw; }
    if (/(^|\.)greenhouse\.io$/i.test(u.hostname) && /^\/embed\/job_app\/?$/i.test(u.pathname)) {
      const board = u.searchParams.get('for') || '';
      const id = u.searchParams.get('token') || u.searchParams.get('gh_jid') || '';
      if (/^[A-Za-z0-9_-]+$/.test(board) && /^\d{4,}$/.test(id)) {
        return 'https://job-boards.' + (/\.eu\.greenhouse/i.test(u.hostname) ? 'eu.' : '') + 'greenhouse.io/' + board + '/jobs/' + id;
      }
    }
    for (const k of ['validityToken', 'validity_token', 'security_code', 'session', 'sessionId', 'auth', 'access_token']) u.searchParams.delete(k);
    return u.toString();
  }

  /**
   * Everything that helps a recruiter find THIS application, as ordered
   * "Label: value" lines. Only includes what was actually found, so the
   * email never carries an empty field.
   */
  function buildReferenceLines(d) {
    const lines = [];
    if (d.title) lines.push('Role: ' + d.title);
    if (d.jobId) lines.push('Job ID: ' + d.jobId);
    if (d.reference && String(d.reference).toLowerCase() !== String(d.jobId || '').toLowerCase()) lines.push('Reference: ' + d.reference);
    if (d.location) lines.push('Location: ' + d.location);
    if (d.department) lines.push('Team: ' + d.department);
    // The posting, not the form you applied through: Workday's
    // ".../Senior-Data-Platform-Engineer_JR0156682/apply/applyManually"
    // opens a sign-in for the recruiter (McKesson, 13 Dec 2026).
    // The ad the feed names, not SmartRecruiters' one-click form.
    if (d.postingUrl) lines.push('Posting: ' + postingLink(d.postingUrl));
    else if (d.url) lines.push('Posting: ' + postingLink(d.url).replace(/(myworkday(?:jobs|site)?(?:-impl)?\.com\/.*?\/job\/[^?#]*?)\/apply(?:\/[^?#]*)?(?=[?#]|$)/i, '$1'));
    return lines;
  }

  // A named hiring contact, only when the posting states one.
  function extractContactName(text) {
    const t = String(text || '');
    const patterns = [
      /\b(?:contact|reach out to|email|send (?:your )?(?:cv|resume|application) to|questions to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/,
      /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}),?\s+(?:Talent Acquisition|Technical Recruiter|Recruiter|Hiring Manager|People Partner)\b/,
      /\b(?:Recruiter|Hiring Manager|Talent Acquisition(?: Partner| Specialist)?)\s*[:\-]\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/,
    ];
    const LEAD_VERB = /^(contact|email|reach|reach out to|send|questions?|apply|attention|attn)\s+/i;
    for (const re of patterns) {
      const m = t.match(re);
      if (m && m[1]) {
        // A capture can swallow the instruction verb ("Contact Jane Okafor").
        let name = m[1].trim().replace(LEAD_VERB, '').trim();
        // Keep it to a plausible personal name, not a sentence fragment.
        if (name && name.split(/\s+/).length <= 3) return name;
      }
    }
    return '';
  }

  /**
   * @param {object} o
   * @param {string} o.jdText   job description text
   * @param {string} o.url      posting URL
   * @param {string} o.title    job title (if already known)
   * @param {string} o.company  company (if already known)
   * @param {string} o.ownEmail the user's own address, always excluded
   * @returns {{email,emailSource,allEmails,jobId,contactName,title,company,hasPublishedEmail}}
   */
  function extract(o) {
    const opts = o || {};
    // Disguised addresses ("jobs [at] acme [dot] com", "&#64;") written
    // out first, so the scan below sees what a person reading it sees.
    const _reveal = (typeof EmailReveal !== 'undefined' ? EmailReveal : (typeof global !== 'undefined' && global.EmailReveal) || null);
    const jdText = _reveal ? _reveal.revealText(String(opts.jdText || '')) : String(opts.jdText || '');
    const url = String(opts.url || '');
    const own = String(opts.ownEmail || '').toLowerCase();

    const found = [];
    const seen = new Set();
    // Addresses the posting published that are not for applications.
    const declined = new Map();
    let m;
    const re = new RegExp(EMAIL_RE.source, 'g');
    while ((m = re.exec(jdText)) !== null) {
      const e = m[0];
      const key = e.toLowerCase();
      if (seen.has(key) || key === own) continue;
      seen.add(key);
      const start = Math.max(jdText.lastIndexOf('\n', m.index), jdText.lastIndexOf(';', m.index));
      const end = jdText.indexOf('\n', m.index);
      const context = jdText.slice(Math.max(start + 1, m.index - 160), end < 0 ? m.index + e.length + 100 : Math.min(end, m.index + e.length + 100));
      const candidate = contextualCandidate(e, context, 'job-description', declined);
      if (candidate) found.push(candidate);
    }
    // PAGE-PUBLISHED SOURCES.
    // The text scan only sees visible prose. An employer who puts their
    // address behind a mailto: link, or declares it in schema.org
    // JobPosting data for Google Jobs, has published it MORE deliberately
    // than one who mentions it mid-paragraph -- so those outrank a prose
    // match of equal quality. Still only addresses the page itself
    // contains: nothing is guessed, constructed, or looked up.
    // Deliberately SMALL. The base score already encodes the thing that
    // matters most -- a named human (95) outranks a shared recruiting
    // inbox (90) -- and a source bonus big enough to overturn that would
    // send the note to careers@ instead of the recruiter. So the bonus
    // only separates equals: a mailto talent@ beats a prose talent@, but
    // never beats aoife.byrne@.
    const SOURCE_BONUS = { mailto: 3, 'json-ld': 2, meta: 1 };
    let harvested = opts.pageSources || null;
    if (!harvested && typeof global !== 'undefined' && global.JDContactSources) {
      try { harvested = global.JDContactSources.harvest(); } catch (e) {}
    }
    if (harvested && Array.isArray(harvested.emails)) {
      for (const h of harvested.emails) {
        const key = String(h.email || '').toLowerCase();
        if (!key || key === own) continue;
        const candidate = contextualCandidate(h.email, h.context, h.source, declined);
        if (!candidate) continue;
        const score = candidate.score + (SOURCE_BONUS[h.source] || 0);
        const existing = found.find((f) => f.email.toLowerCase() === key);
        if (existing) { existing.score = Math.max(existing.score, score); existing.source = h.source; }
        else { seen.add(key); found.push({...candidate, score}); }
      }
    }

    found.sort((a, b) => b.score - a.score);

    const best = found.length ? found[0] : null;
    // A name from the LinkedIn hiring-team card or JSON-LD, when the prose
    // did not name anyone. Name only -- no address is derived from it.
    // The one whose name the chosen address is spelled from comes first:
    // aoife.byrne@ goes with Aoife Byrne, not with the LinkedIn poster.
    const names = (harvested && Array.isArray(harvested.names)) ? harvested.names.filter((n) => n && n.name) : [];
    const local = best ? best.email.split('@')[0].toLowerCase().replace(/[^a-z]/g, '') : '';
    const owns = (n) => {
      const parts = String(n.name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).map((w) => w.replace(/[^a-z]/g, '')).filter((w) => w.length > 1);
      return !!local && parts.length > 0 && parts.every((w) => local.indexOf(w) !== -1);
    };
    const harvestedName = ((names.find(owns) || names[0]) || {}).name || '';

    const result = {
      email: best ? best.email : '',
      emailSource: best ? (best.source || 'job-description') : '',
      allEmails: found.map((f) => f.email).slice(0, 5),
      // The job site's own posting ID outranks a number read off the page.
      jobId: String(opts.jobId || '').trim() || extractJobId(jdText, url) || (harvested && harvested.jobId) || '',
      reference: String(opts.reference || '').trim(),
      postingUrl: /^https:\/\//i.test(String(opts.postingUrl || '')) ? String(opts.postingUrl) : '',
      contactName: best?.contactName || harvestedName,
      contactEvidence: best?.context || '',
      contactRelevance: best?.relevance || '',
      requiresReview: true,
      // Every name the page published, with the LinkedIn profile handle
      // when the hiring-team card carried one. Carried through so an
      // opt-in lookup can resolve THAT person rather than guessing at the
      // company. Still name-only: no address is derived from it here.
      sourceNames: (harvested && harvested.names) ? harvested.names.slice(0, 5) : [],
      location: opts.location || extractLocation(jdText),
      department: extractDepartment(jdText),
      title: opts.title || '',
      company: opts.company || (harvested && harvested.org) || '',
      // The employer's own website, when the posting's structured data
      // names it. On an ATS host this is the only reliable way to know
      // whose mail domain belongs to this application.
      orgUrl: (harvested && harvested.orgUrl) || '',
      url,
      hasPublishedEmail: !!best,
      // Addresses the posting DID publish that are not for applications,
      // so the panel can say what it found instead of claiming nothing was.
      declined: [...declined.values()].sort((a, b) => b.rank - a.rank),
      // The best of them that a person actually reads, offered only when
      // nothing better was published. Never overrides a real recruiting
      // address: `best` is checked first everywhere this is used.
      fallback: best ? null : ([...declined.values()]
        .filter((d) => d.usable).sort((a, b) => b.rank - a.rank)[0] || null),
    };
    // Whatever we found that helps them locate the application.
    result.referenceLines = buildReferenceLines(result);
    result.referenceBlock = result.referenceLines.join('\n');
    return result;
  }

  const JDContactExtractor = {
    extract, extractJobId, extractContactName,
    extractLocation, extractDepartment, buildReferenceLines, postingLink, looksLikeTeamName,
  };
  global.JDContactExtractor = JDContactExtractor;
  if (typeof module !== 'undefined' && module.exports) module.exports = JDContactExtractor;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
