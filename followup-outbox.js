/**
 * FOLLOW-UPS THAT CANNOT GO YET WAIT HERE, NOT IN YOUR TABS (30 Dec 2026).
 *
 * An unattended follow-up that could not be sent in the background (Gmail
 * signed out, or an address nobody confirmed) used to open a Gmail tab, one
 * per application: seven tabs after a morning of applying. Nothing opens by
 * itself now. The note waits in this list with its documents:
 *
 *   gmail    only the Gmail connection was missing: it goes out by itself, in
 *            the background, as soon as Gmail is connected.
 *   check    the address is not confirmed: it waits for your Send, unless you
 *            switched on "Also send to unconfirmed addresses".
 *
 * Never twice: a note is marked before Gmail is asked, and one whose answer
 * never came back is not sent again by itself.
 */
(function (root) {
  'use strict';
  const KEY = 'followup_outbox';
  const UNCONFIRMED = 'followup_send_unconfirmed';
  const DAY = 24 * 3600 * 1000;
  const AUTO_DAYS = 7;    // older than this it waits for your Send
  const MAX = 60;
  const get = (k) => new Promise((r) => { try { chrome.storage.local.get([k], (x) => r((x || {})[k])); } catch (e) { r(undefined); } });
  const set = (o) => new Promise((r, no) => { try { chrome.storage.local.set(o, () => { const e = chrome.runtime && chrome.runtime.lastError; if (e) no(new Error(e.message)); else r(); }); } catch (e) { no(e); } });
  const F = () => root.FollowupEmail;

  // The popup and a follow-up runner can be open together: one at a time.
  let chain = Promise.resolve();
  function locked(name, fn) {
    const L = root.navigator && root.navigator.locks;
    if (L && L.request) return L.request('jg-outbox-' + name, fn);
    const p = chain.then(fn, fn); chain = p.catch(() => {}); return p;
  }
  async function list() { const l = await get(KEY); return Array.isArray(l) ? l : []; }
  function change(fn) {
    return locked('store', async () => { const l = await list(); const out = fn(l); await set({ [KEY]: out.list }); return out.value; });
  }

  /** Kept once per job and address. Returns the note, or null when it was already waiting. */
  function add(note) {
    return change((l) => {
      if (l.some((n) => n.jobKey === note.jobKey)) return { list: l, value: null };
      const n = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now() }, note);
      return { list: l.concat(n).slice(-MAX), value: n };
    });
  }
  const remove = (id) => change((l) => ({ list: l.filter((n) => n.id !== id), value: true }));
  const patch = (id, o) => change((l) => ({ list: l.map((n) => (n.id === id ? Object.assign({}, n, o) : n)), value: true }));

  // "I applied for the ... role today", sent on a later day, names the day.
  function dated(text, at, now) {
    const a = new Date(at), b = new Date(now);
    if (a.toDateString() === b.toDateString()) return text;
    return String(text).replace(/(\bI applied\b[^\n]*?) today\b/, '$1 on ' + a.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }));
  }

  async function sendNote(id, opts) {
    const o = opts || {};
    const n = (await list()).find((x) => x.id === id);
    if (!n) return { state: 'gone', message: 'That note is no longer waiting.' };
    if (n.sending && !o.byHand) return { state: 'unknown', message: 'It may already have gone.' };
    const never = root.WarmContacts && root.WarmContacts.blocked ? await root.WarmContacts.blocked(n.to).catch(() => '') : '';
    if (never) { await remove(id); return { state: 'skipped', message: 'Not sent: ' + n.to + ' ' + never + '.' }; }
    // The spam guard is asked again: other notes may have gone meanwhile.
    const policy = await F().checkSendPolicy({ company: n.company, email: n.to, jobKey: n.jobKey });
    if (policy.skip) {
      if (policy.sameposting || policy.samePerson) await remove(id);
      return { state: 'skipped', message: 'Not sent: ' + String(policy.reasons[0]).replace(/\.$/, '') + '.' };
    }
    await patch(id, { sending: Date.now() });
    let gmail;
    try {
      gmail = await F().send({ to: n.to, subject: n.subject, body: dated(n.body, n.at, Date.now()), fromName: n.fromName, attachments: n.files || [] });
    } catch (e) {
      const m = String((e && e.message) || e);
      // Gmail said no: not sent, it may try again. No answer at all: unknown.
      const refused = /Gmail send failed \(\d+\)|required|not connected|not configured|token|auth|sign|consent|cancel/i.test(m);
      // A note Gmail finds fault with waits for you, so it never holds up the others.
      const faulty = /Gmail send failed \(4(?!01|03|29)\d\d\)|is required/i.test(m);
      await patch(id, refused ? Object.assign({ sending: 0, error: m.slice(0, 160) }, faulty ? { reason: 'check' } : {}) : { reason: 'check', error: 'No answer from Gmail. Look in your Sent folder before sending it again.' });
      return { state: 'failed', message: m };
    }
    await F().markSent(n.jobKey, { to: n.to, name: n.name || '', title: n.title || '', jobId: n.jobId || '', company: n.company || '' });
    await remove(id);
    try { chrome.alarms.create('jg_bounce_check', { delayInMinutes: 6 }); } catch (e) {}
    return { state: 'sent', message: 'Sent to ' + n.to + '.', gmail, note: n };
  }
  const send = (id) => locked('send', () => sendNote(id, { byHand: true }));

  const mayGo = (n, unconfirmed, now) => !n.sending && now - n.at < AUTO_DAYS * DAY
    && (n.reason === 'gmail' || (n.reason === 'check' && unconfirmed && !n.personal));

  /** Sends everything that may go without you. Never opens a window. */
  function flush() {
    return locked('send', async () => {
      const sent = [];
      if (!F() || await get('followup_enabled') === false) return sent;
      const unconfirmed = (await get(UNCONFIRMED)) === true;
      const due = (await list()).filter((n) => mayGo(n, unconfirmed, Date.now()));
      if (!due.length) return sent;
      if (!(await F().isConnected({ verify: true }).catch(() => false))) return sent;
      for (const n of due) {
        const r = await sendNote(n.id).catch((e) => ({ state: 'failed', message: String(e && e.message) }));
        if (r.state === 'sent') sent.push(n);
        if (r.state === 'failed') break;
      }
      return sent;
    });
  }

  root.FollowupOutbox = { KEY, UNCONFIRMED, add, list, remove, send, flush, dated, mayGo, unconfirmedOn: async () => (await get(UNCONFIRMED)) === true };

  // ---- the list in the popup ------------------------------------------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  let said = '', saidAt = 0;
  async function paint(text) {
    if (text) { said = text; saidAt = Date.now(); }
    const msg = text || (Date.now() - saidAt < 8000 ? said : '');
    const box = document.getElementById('followupOutbox');
    if (!box) return;
    const l = await list();
    const connected = l.length ? await F().isConnected({ verify: true }).catch(() => false) : true;
    box.style.display = l.length || msg ? '' : 'none';
    // Built apart and put in at once: two repaints together never double it.
    const card = document.createDocumentFragment();
    if (!l.length && !msg) { box.replaceChildren(); return; }
    card.appendChild(el('div', 'fu-card-title', 'Waiting to send (' + l.length + ')'));
    const forGmail = l.filter((n) => n.reason === 'gmail').length;
    if (!connected && l.length) {
      card.appendChild(el('p', 'fu-note', 'Gmail is not connected.' + (forGmail ? ' Connect it once and ' + (forGmail === 1 ? 'one note goes' : forGmail + ' notes go') + ' out in the background.' : '')));
      const b = el('button', 'fu-btn fu-btn-primary fu-btn-wide', 'Connect Gmail');
      b.addEventListener('click', () => { const c = document.getElementById('followupConnectBtn'); if (c) c.click(); });
      card.appendChild(b);
    }
    for (const n of l) {
      const row = el('div', 'fu-outbox-row');
      row.appendChild(el('strong', '', (n.title || 'Follow-up') + (n.company ? ', ' + n.company : '')));
      row.appendChild(el('div', 'fu-note', 'To ' + (n.name ? n.name + ' (' + n.to + ')' : n.to) + '. ' + (n.error || (n.reason === 'gmail' ? 'Goes out by itself once Gmail is connected.' : 'This address is not confirmed.'))));
      const acts = el('div', 'fu-actions');
      const act = (label, cls, fn) => { const b = el('button', 'fu-btn ' + (cls || ''), label); b.addEventListener('click', async () => { b.disabled = true; let m = ''; try { m = await fn(); } catch (e) { m = String((e && e.message) || e); } paint(m || ''); }); acts.appendChild(b); };
      act('Send', 'fu-btn-primary', async () => (await send(n.id)).message);
      act('Open in Gmail', '', async () => {
        if ((n.files || []).length) await set({ followup_pending_attachments: { at: Date.now(), subject: n.subject, files: n.files } });
        const from = await F().senderAccount();
        await F().openCompose({ to: n.to, subject: n.subject, body: dated(n.body, n.at, Date.now()), account: from.account });
        await F().markSent(n.jobKey, { company: n.company, to: n.to, email: n.to, name: n.name || '', title: n.title || '', via: 'compose', pending: true, subject: n.subject });
        await remove(n.id);
      });
      act('Remove', '', () => remove(n.id).then(() => ''));
      row.appendChild(acts); card.appendChild(row);
    }
    if (msg) card.appendChild(el('p', 'fu-note', msg));
    box.replaceChildren(card);
  }
  root.FollowupOutbox.paint = paint;

  if (typeof document !== 'undefined' && document.addEventListener) {
    const start = async () => {
      if (!document.getElementById('followupOutbox') || root.JG_BULK_RUNNER || root.JG_FOLLOWUP_RUNNER || root.JG_TAILOR_RUNNER) return;
      const sw = document.getElementById('followupUnconfirmedToggle');
      if (sw) {
        sw.checked = (await get(UNCONFIRMED)) === true;
        sw.addEventListener('change', async () => { await set({ [UNCONFIRMED]: sw.checked }); if (sw.checked) await flush(); paint(); });
      }
      await paint();
      const sent = await flush().catch(() => []);
      if (sent.length) paint('Sent in the background: ' + sent.map((n) => n.to).join(', ') + '.');
      try { chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[KEY]) paint(); }); } catch (e) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FollowupOutbox;
})(typeof globalThis !== 'undefined' ? globalThis : this);
