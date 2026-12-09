/**
 * Job Genie - Notes that bounced
 *
 * A note to an address that does not exist comes back from Gmail's
 * "Mail Delivery Subsystem" ("Delivery Status Notification (Failure)",
 * "Address not found"). Nothing used to notice: the address stayed on
 * file, and every bounce counts against your address with mail filters,
 * including the ones that carry an interview invitation back to you.
 *
 * Each permanent bounce of a note Job Genie sent:
 *   - puts that address on the never-again list, so no route (the
 *     posting, Apollo, a remembered contact) uses it again;
 *   - drops it from the contacts Apollo found and remembered;
 *   - marks the note in the sent log as bounced, so it does not count
 *     towards the employer's limits (it never arrived);
 *   - shows "Bounced: ..." in the follow-up status line.
 *
 * A delay notice ("will retry") is not a bounce. Read-only through
 * MailboxCodes (Gmail read access you connected); with it off, nothing
 * is read. Runs when a note is sent (and a few minutes after), never on
 * a timer of its own.
 *
 * globalThis.Bounces = { check, addressesIn, isPermanent }
 */
(function (root) {
  'use strict';
  const SENT = 'followup_sent_log';
  const APOLLO = 'jg_apollo_company_contacts';
  const QUERY = 'from:(mailer-daemon OR postmaster OR "mail delivery") newer_than:14d';
  const ADDRESS = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const TEMPORARY = /\b(?:delay(?:ed)?|will (?:retry|try again|keep trying)|temporar(?:y|ily)|still trying|not yet been delivered)\b/i;
  const store = () => chrome.storage.local;

  const isPermanent = (subject, snippet) => !TEMPORARY.test(String(subject || '') + ' ' + String(snippet || ''));
  const addressesIn = (text) => [...new Set((String(text || '').match(ADDRESS) || []).map((a) => a.toLowerCase().replace(/\.$/, '')))];
  const sentTo = (e) => String((e && (e.to || e.email)) || '').toLowerCase();

  let running = null;
  /** Finds new bounces of sent notes and acts on them; returns the addresses. */
  function check() {
    if (!running) running = _check().finally(() => { running = null; });
    return running;
  }
  async function _check() {
    const M = root.MailboxCodes;
    if (!M || !M.searchMail || !(await M.isOn().catch(() => false))) return [];
    const got = await store().get([SENT, APOLLO]).catch(() => ({}));
    const log = got[SENT] || {};
    const keys = Object.keys(log).filter((k) => log[k] && !log[k].bounced && sentTo(log[k]));
    if (!keys.length) return [];
    const r = await M.searchMail(QUERY, 15).catch(() => null);
    if (!r || !r.ok) return [];
    const found = [];
    for (const m of r.messages) {
      if (!isPermanent(m.subject, m.snippet)) continue;
      for (const addr of addressesIn(m.subject + ' ' + m.snippet)) {
        // A bounce of THIS note: same address, and it came back after it went.
        const hit = keys.filter((k) => sentTo(log[k]) === addr && !log[k].bounced && m.at >= new Date(log[k].at).getTime() - 60000);
        if (!hit.length) continue;
        for (const k of hit) log[k].bounced = { at: m.at };
        found.push({ email: addr, at: m.at, job: log[hit[0]].title || '', company: log[hit[0]].company || '' });
      }
    }
    if (!found.length) return [];
    const apollo = got[APOLLO] || {};
    for (const co of Object.keys(apollo)) apollo[co] = (apollo[co] || []).filter((p) => !found.some((f) => f.email === String(p.email || '').toLowerCase()));
    const last = found.sort((a, b) => b.at - a.at)[0];
    await store().set({
      [SENT]: log,
      [APOLLO]: apollo,
      followup_last_outcome: { at: Date.now(), state: 'bounced', job: last.job,
        message: 'Bounced: ' + found.map((f) => f.email).join(', ') + (found.length > 1 ? ' do' : ' does') + ' not exist, so ' + (found.length > 1 ? 'they are' : 'it is') + ' never used again.' },
    });
    const W = root.WarmContacts;
    for (const f of found) {
      if (W && W.block) await W.block(f.email, 'bounced on ' + new Date(f.at).toLocaleDateString('en-GB') + ' (the address does not exist)').catch(() => {});
    }
    return found.map((f) => f.email);
  }

  const api = { check, addressesIn, isPermanent };
  root.Bounces = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
