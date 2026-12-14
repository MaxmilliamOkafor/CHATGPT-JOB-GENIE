/**
 * Job Genie - Who never to write to again, and who already knows you
 *
 * NEVER AGAIN. A person who sent you a rejection, or asked you to stop
 * ("not interested", "please remove me"), is never sent another note,
 * for any job, by any route: the do-not-contact list is kept for good,
 * not for the spam guard's 30 days. Writing again to someone who turned
 * you down is how an address ends up on a blocklist.
 *
 * ALREADY KNOWS YOU. A person at the employer who emailed you about
 * something other than a rejection (an interview, next steps, a call) is
 * a better first contact than a cold Apollo search, and costs no
 * credit. Each one is used ONCE, ever: anyone already written to by Job
 * Genie, for any job, is not a warm contact again.
 *
 * A rejection that names this very job means the application is over,
 * and no note goes at all.
 *
 * Read-only through MailboxCodes (Gmail read access you connected); with
 * it off, nothing here reads anything and only the saved list applies.
 *
 * globalThis.WarmContacts = { scan, blocked, block, list, isRejection, isStop }
 */
(function (root) {
  'use strict';
  const KEY = 'jg_do_not_contact';
  const SENT = 'followup_sent_log';
  const store = () => chrome.storage.local;

  const REJECTION = /\b(?:unfortunately|regret to (?:inform|let you know)|not (?:be )?(?:moving|move|progressing|progress) (?:forward|further|ahead)|decided (?:not to (?:move|proceed|progress)|to (?:move|proceed|go) (?:forward )?with other)|other candidates|(?:not|haven'?t|have not) been (?:selected|successful|shortlisted)|unsuccessful|not (?:selected|shortlisted) (?:for|to)|will not be (?:taking|moving|progressing|proceeding)|no longer (?:being )?considered|decline (?:your|the) application|not the right fit|leider|malheureusement|lamentablemente|purtroppo|helaas)\b/i;
  const STOP = /\b(?:unsubscribe|stop (?:emailing|contacting|messaging|sending)|do not (?:contact|email)|don'?t (?:contact|email)|remove me|take me off|not interested|no longer interested|please don'?t (?:reach out|write))\b/i;
  const WARM = /\b(?:interview|next steps?|chat|call|catch up|speak|talk|meet|schedul|availability|invite|invitation|shortlist|offer|assessment|take-?home|screen(?:ing)?)\b/i;
  const AUTOMATED = /no-?reply|do-?not-?reply|donotreply|notifications?|mailer|bounce|postmaster|automated/i;

  const isRejection = (text) => REJECTION.test(String(text || ''));
  const isStop = (text) => STOP.test(String(text || ''));

  function parseFrom(from) {
    const s = String(from || '');
    const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    const email = String(m ? m[2] : s).trim().toLowerCase();
    const name = m ? m[1].trim() : '';
    return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? { email, name } : null;
  }
  const personal = (email) => {
    const S = root.SharedInboxes;
    if (AUTOMATED.test(email)) return false;
    if (S && (S.isShared(email) || S.isHiring(email))) return false;
    return true;
  };

  async function list() {
    try { return (await store().get(KEY))[KEY] || {}; } catch (e) { return {}; }
  }
  async function block(email, why) {
    const e = String(email || '').toLowerCase().trim();
    if (!e) return;
    const all = await list();
    if (!all[e]) { all[e] = { why: String(why || '').slice(0, 120), at: Date.now() }; await store().set({ [KEY]: all }); }
  }
  /** Why this address is never written to again, or ''. */
  async function blocked(email) {
    const e = String(email || '').toLowerCase().trim();
    const all = await list();
    return all[e] ? all[e].why || 'asked not to be contacted' : '';
  }
  async function everWritten(email) {
    const e = String(email || '').toLowerCase().trim();
    try {
      const log = (await store().get(SENT))[SENT] || {};
      return Object.keys(log).some((k) => k.toLowerCase().endsWith('|' + e) || String((log[k] && (log[k].to || log[k].email)) || '').toLowerCase() === e);
    } catch (e2) { return false; }
  }

  const fold = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  /**
   * { domain, company, title } -> { warm: {email,name,at,subject}|null,
   *   rejectedThisJob, blockedNow: [emails], read }
   * Reads the last year of mail from the employer (by its mail domain,
   * or by its name when the domain is unknown), saves every rejecting or
   * stop-asking person to the list, and returns the most recent person
   * who wrote about something else and has never been written to.
   */
  async function scan({ domain, company, title } = {}) {
    const out = { warm: null, rejectedThisJob: false, blockedNow: [], notOwner: [], read: false };
    const M = root.MailboxCodes;
    if (!M || !M.searchMail || !(await M.isOn().catch(() => false))) return out;
    const dom = String(domain || '').toLowerCase().replace(/^www\./, '').trim();
    const co = String(company || '').replace(/["{}()]/g, ' ').trim();
    const queries = [];
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) queries.push('from:(@' + dom + ') newer_than:365d');
    if (co.length >= 2) queries.push('"' + co + '" newer_than:365d {unfortunately "not moving forward" "other candidates" regret unsuccessful leider malheureusement}');
    if (!queries.length) return out;
    const seen = [];
    for (const q of queries) {
      const r = await M.searchMail(q, 20).catch(() => null);
      if (!r || !r.ok) continue;
      out.read = true;
      seen.push(...r.messages);
    }
    const t = fold(title);
    const candidates = [];
    // Both searches can return the same message: read each once.
    const once = new Set();
    for (const m of seen.sort((a, b) => b.at - a.at)) {
      const mk = m.id || [m.from, m.at, m.subject].join('|');
      if (once.has(mk)) continue;
      once.add(mk);
      const words = m.subject + ' ' + m.snippet;
      const who = parseFrom(m.from);
      if (isRejection(words)) {
        // About this very job: the application is over.
        if (t && t.split(' ').length >= 2 && fold(words).includes(t)) out.rejectedThisJob = true;
        if (who && personal(who.email)) { await block(who.email, 'sent you a rejection on ' + new Date(m.at).toLocaleDateString('en-GB')); out.blockedNow.push(who.email); }
        continue;
      }
      // "I'm not the recruiter for this role": never the warm contact for
      // it; a colleague they name is kept as the job's owner.
      const RO = root.RecruiterOwner;
      const no = RO && RO.ownerReply ? RO.ownerReply(words) : null;
      if (no && no.notOwner) {
        out.notOwner.push({ email: who ? who.email : '', name: who ? who.name : '', redirect: no.redirect || '', at: m.at, subject: m.subject });
        if (no.redirect && t && t.split(' ').length >= 2 && fold(words).includes(t)) { try { await RO.saveHint({ company, title }, no.redirect, who ? who.email : ''); } catch (e) {} }
        continue;
      }
      if (isStop(words)) {
        if (who) { await block(who.email, 'asked not to be contacted'); out.blockedNow.push(who.email); }
        continue;
      }
      if (!who || !personal(who.email) || (dom && !who.email.endsWith('@' + dom))) continue;
      if (WARM.test(words)) candidates.push({ email: who.email, name: who.name, at: m.at, subject: m.subject });
    }
    for (const c of candidates) {
      if (await blocked(c.email)) continue;
      if (await everWritten(c.email)) continue;      // once, ever
      out.warm = c;
      break;
    }
    return out;
  }

  const api = { scan, blocked, block, list, isRejection, isStop, KEY };
  root.WarmContacts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
