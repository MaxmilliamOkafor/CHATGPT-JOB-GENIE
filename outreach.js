/**
 * Job Genie - Outreach: who to write to, and what happens next
 *
 * The follow-up email goes to the hiring manager first (the owner's
 * choice). After that, for each job, at most two more emails, and only
 * while nobody has answered:
 *
 *   day 0                 the note to the first contact (sent at once)
 *   +7 working days       one nudge, in the same thread, if no reply
 *   +7 working days more  the note to a second contact (the recruiter),
 *                         if still no reply
 *   +7 working days more  closed as "no reply"
 *
 * Everything stops at the first reply from anyone written to (you are in
 * touch: the rest is yours to do). A bounce marks that address bad and
 * moves straight to the second contact. An out-of-office pushes the next
 * step back until they are likely to be in.
 *
 * Nudges and second contacts are sent only when replies can be seen
 * (Gmail read access connected): a nudge to someone who already answered
 * is worse than none. Without it they wait, and the panel says why.
 *
 * Runs in the background worker whenever Job Genie is in use: Chrome
 * starting, the popup opening, a job page being applied to, and hourly
 * while Chrome is open. A step that fell due while Chrome was closed goes
 * at the next of these, and the step after it is counted from then.
 * Every change to the store goes through one queue, so a new note and a
 * scheduled step never overwrite each other.
 *
 * globalThis.Outreach
 */
(function (root) {
  'use strict';
  const KEY = 'jg_outreach';
  const FILES = 'jg_outreach_files_';
  const PAUSED = 'jg_outreach_paused';
  const DAY = 86400000;
  const WAIT = 7;            // working days between steps
  const AWAY = 5;            // working days added for an out-of-office

  function addWorkingDays(from, n) {
    let t = Number(from) || Date.now();
    let left = n;
    while (left > 0) {
      t += DAY;
      const w = new Date(t).getDay();
      if (w !== 0 && w !== 6) left--;
    }
    return t;
  }

  const store = () => chrome.storage.local;
  async function load() { return (await store().get(KEY))[KEY] || {}; }
  async function save(all) { await store().set({ [KEY]: all }); }
  async function paused() { return (await store().get(PAUSED))[PAUSED] === true; }

  let queue = Promise.resolve();
  function serial(fn) {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  }

  const keyOf = (job) => String((job && (job.url || ((job.title || '') + '|' + (job.company || '')))) || '').toLowerCase().trim();
  const who = (c) => (c.name ? c.name + ' (' + c.email + ')' : c.email) + (c.role === 'hiring-manager' ? ', hiring manager' : c.role === 'recruiter' ? ', recruiter' : '');
  const say = (rec, what, at) => { rec.log = (rec.log || []).concat([{ at: at || Date.now(), what }]).slice(-20); };
  const day = (t) => new Date(t).toLocaleDateString('en-GB');

  // ---- the services it uses, swappable in tests -----------------------
  function services() {
    const F = root.FollowupEmail, M = root.MailboxCodes, A = root.ApolloBrowser, E = root.ContactEnrichment;
    return {
      now: () => Date.now(),
      repliedSince: (o) => (M && M.repliedSince ? M.repliedSince(o) : Promise.resolve({ ok: false, reason: 'not-connected' })),
      bouncedSince: (o) => (M && M.bouncedSince ? M.bouncedSince(o) : Promise.resolve({ ok: false })),
      messageIdOf: (id) => (M && M.messageIdOf ? M.messageIdOf(id) : Promise.resolve('')),
      send: (o) => F.send(Object.assign({ interactive: false }, o)),
      checkSendPolicy: (o) => (F && F.checkSendPolicy ? F.checkSendPolicy(o) : Promise.resolve({ skip: false })),
      markSent: (k, meta) => (F && F.markSent ? F.markSent(k, meta) : Promise.resolve()),
      // The contact finder you chose: Apollo in a background tab, or your
      // API provider. Switched off means no second contact.
      lookup: async (ctx) => {
        const cfg = E && E.loadConfig ? await E.loadConfig() : { enabled: false };
        if (cfg.enabled !== true) return { ok: false, results: [], reason: 'contact lookup is off' };
        if (cfg.provider === 'apollo-browser') return A && A.lookup ? A.lookup(ctx) : { ok: false, results: [], reason: 'Apollo unavailable' };
        return E.findContacts(ctx);
      },
      fits: (p, job) => (E && E.fitsJob ? E.fitsJob(p, job) : !!(p && p.email)),
      relevance: (p, ctx) => (E && E.relevance ? E.relevance(p, ctx) : { role: 'other' }),
      template: async () => {
        const all = F && F.listTemplates ? await F.listTemplates() : null;
        return (all && all.active) || (F && F.BUILT_IN_TEMPLATES && F.BUILT_IN_TEMPLATES[0]);
      },
      render: (tpl, ctx) => F.renderBlock(tpl, F.buildTokens(ctx)),
      clean: (t) => (root.PlainWording && root.PlainWording.clean ? root.PlainWording.clean(t, 'email') : t),
      unfilled: (t) => (F && F.findUnfilledTokens ? F.findUnfilledTokens(t) : []),
    };
  }

  // ---- after the first note is sent (from the popup) -----------------
  /**
   * { job: {url,title,company,location,domain,jobId}, ctx: tokens context,
   *   contact: {email,name,role,title}, sent: {id,threadId}, subject, files,
   *   template: {subject, body} the wording used, kept for the second contact }
   */
  function record(input) {
    return serial(async () => {
      const i = input || {};
      const email = String(i.contact && i.contact.email || '').toLowerCase().trim();
      if (!email || !i.job) return null;
      const all = await load();
      const key = keyOf(i.job);
      const now = Date.now();
      const prev = all[key];
      if (prev && prev.status === 'active' && prev.contacts.some((c) => c.email === email)) return prev;
      const rec = prev && prev.status === 'active' ? prev : { key, job: i.job, ctx: i.ctx || {}, contacts: [], createdAt: now, status: 'active', log: [] };
      if (i.template && typeof i.template.body === 'string' && i.template.body.trim()) {
        rec.template = { subject: String(i.template.subject || '').slice(0, 500), body: i.template.body.slice(0, 8000) };
      }
      rec.contacts.push({ email, name: i.contact.name || '', role: i.contact.role || '', title: i.contact.title || '',
        sentAt: now, gmailId: (i.sent && i.sent.id) || '', threadId: (i.sent && i.sent.threadId) || '', subject: i.subject || '', nudgedAt: 0 });
      rec.next = rec.contacts.length === 1 ? { action: 'nudge', at: addWorkingDays(now, WAIT) } : { action: 'close', at: addWorkingDays(now, WAIT) };
      say(rec, 'Emailed ' + who(rec.contacts[rec.contacts.length - 1]), now);
      all[key] = rec;
      await save(all);
      if (Array.isArray(i.files) && i.files.length) await store().set({ [FILES + key]: i.files.slice(0, 3) });
      return rec;
    });
  }

  // ---- the hourly step -------------------------------------------------
  function tick(deps) {
    return serial(async () => {
      const d = Object.assign(services(), deps || {});
      if (await paused()) return { paused: true };
      const all = await load();
      const now = d.now();
      const did = [];
      for (const rec of Object.values(all)) {
        if (rec.status !== 'active' || !rec.next) continue;
        const due = rec.next.at <= now;
        // Replies are looked for once a day, and whenever a step is due.
        if (!due && now - (rec.checkedAt || 0) < DAY) continue;
        rec.checkedAt = now;
        let readable = true;
        for (const c of rec.contacts) {
          if (c.bounced) continue;
          const rep = await d.repliedSince({ email: c.email, since: c.sentAt }).catch(() => null);
          if (!rep || !rep.ok) { readable = false; continue; }
          if (rep.replied) {
            rec.status = 'replied'; rec.next = null; rec.repliedBy = c.email; rec.repliedAt = rep.at || now;
            say(rec, c.email + ' replied on ' + day(rep.at || now) + '. You are in touch; nothing more is sent for this job.', now);
            did.push({ key: rec.key, what: 'replied' });
            break;
          }
          if (rep.away && !c.awayNoted) {
            c.awayNoted = true;
            rec.next.at = Math.max(rec.next.at, addWorkingDays(now, AWAY));
            say(rec, c.email + ' is out of office: the next step moves to ' + day(rec.next.at) + '.', now);
          }
          const b = await d.bouncedSince({ email: c.email, since: c.sentAt }).catch(() => null);
          if (b && b.ok && b.bounced) {
            c.bounced = true;
            say(rec, c.email + ' bounced: the address does not work.', now);
            // The nudge would bounce too: the second contact, at once.
            if (rec.next.action === 'nudge' && rec.contacts.every((x) => x.bounced)) rec.next = { action: 'second', at: now };
          }
        }
        if (rec.status !== 'active' || !rec.next || rec.next.at > now) continue;
        // Replies could not be seen: nothing more is sent blind.
        if (!readable && rec.next.action !== 'close') {
          if (!rec.waitingForMail) say(rec, 'Waiting: connect Gmail read access so replies can be checked before the next email.', now);
          rec.waitingForMail = true;
          continue;
        }
        rec.waitingForMail = false;
        try {
          if (rec.next.action === 'nudge') did.push(await nudge(rec, d, now));
          else if (rec.next.action === 'second') did.push(await second(rec, d, now));
          else if (rec.next.action === 'close') { rec.status = 'no-reply'; rec.next = null; say(rec, 'No reply. Closed.', now); did.push({ key: rec.key, what: 'closed' }); }
        } catch (e) {
          say(rec, 'Could not send the next email: ' + ((e && e.message) || e) + '. Trying again in an hour.', now);
          rec.next.at = now + 3600000;
        }
        if (rec.status !== 'active') await store().remove(FILES + rec.key).catch(() => {});
      }
      await save(all);
      return { did };
    });
  }

  async function nudge(rec, d, now) {
    const c = rec.contacts.find((x) => !x.bounced);
    if (!c) { rec.next = { action: 'second', at: now }; return { key: rec.key, what: 'no-live-address' }; }
    const inReplyTo = await d.messageIdOf(c.gmailId).catch(() => '');
    const body = d.render(NUDGE, Object.assign({}, rec.ctx, { email: c.email, contactEmail: c.email, contactName: c.name, contactRole: c.role }));
    const subject = /^re:/i.test(c.subject) ? c.subject : 'Re: ' + (c.subject || 'Application for ' + (rec.job.title || 'the role'));
    await d.send({ to: c.email, subject, body, fromName: rec.ctx.myName || '', threadId: c.threadId || undefined, inReplyTo: inReplyTo || undefined });
    await d.markSent(rec.key + '|' + c.email + '|nudge', { to: c.email, name: c.name, title: rec.job.title, company: rec.job.company, via: 'nudge' });
    c.nudgedAt = now;
    rec.next = { action: 'second', at: addWorkingDays(now, WAIT) };
    say(rec, 'Nudged ' + who(c) + ' in the same thread.', now);
    return { key: rec.key, what: 'nudged', to: c.email };
  }

  async function second(rec, d, now) {
    const avoid = rec.contacts.map((c) => c.email);
    const found = await d.lookup(Object.assign({}, rec.job, { avoid, prefer: rec.contacts[0] && rec.contacts[0].role === 'recruiter' ? 'hiring-manager' : 'recruiter' })).catch(() => null);
    const p = ((found && found.results) || []).find((x) => x && x.email && avoid.indexOf(String(x.email).toLowerCase()) === -1 && d.fits(x, rec.job));
    if (!p) {
      rec.next = { action: 'close', at: addWorkingDays(now, WAIT) };
      say(rec, 'No second contact found' + (found && found.reason ? ' (' + found.reason + ')' : '') + '.', now);
      return { key: rec.key, what: 'no-second-contact' };
    }
    const email = String(p.email).toLowerCase();
    const policy = await d.checkSendPolicy({ company: rec.job.company, email, jobKey: rec.key + '|' + email }).catch(() => ({ skip: false }));
    if (policy && policy.skip) {
      rec.next = { action: 'close', at: addWorkingDays(now, WAIT) };
      say(rec, 'Second contact skipped: ' + ((policy.reasons && policy.reasons[0]) || 'the spam guard') + '.', now);
      return { key: rec.key, what: 'second-skipped' };
    }
    const role = (d.relevance(p, rec.job) || {}).role || '';
    const ctx = Object.assign({}, rec.ctx, { email, contactEmail: email, contactName: p.name || '', contactFirstName: p.firstName || '', contactRole: role, contactTitle: p.title || '' });
    // The same wording as the first note, written for this reader.
    const tpl = rec.template || await d.template();
    const subject = d.render(tpl.subject || '', ctx).replace(/\s{2,}/g, ' ').trim();
    const body = d.clean(d.render(tpl.body || '', ctx));
    const left = d.unfilled(subject + '\n' + body);
    if (!subject || !body.trim() || left.length) {
      rec.next = { action: 'close', at: addWorkingDays(now, WAIT) };
      say(rec, 'Second contact not emailed: ' + (left.length ? 'unknown variable(s) ' + left.join(' ') : 'the template is empty') + '.', now);
      return { key: rec.key, what: 'second-bad-template' };
    }
    const files = (await store().get(FILES + rec.key))[FILES + rec.key] || [];
    const sent = await d.send({ to: email, subject, body, fromName: rec.ctx.myName || '', attachments: files });
    await d.markSent(rec.key + '|' + email, { to: email, name: p.name || '', title: rec.job.title, company: rec.job.company, via: 'second-contact' });
    rec.contacts.push({ email, name: p.name || '', role, title: p.title || '', sentAt: now, gmailId: (sent && sent.id) || '', threadId: (sent && sent.threadId) || '', subject, nudgedAt: 0 });
    rec.next = { action: 'close', at: addWorkingDays(now, WAIT) };
    say(rec, 'Emailed the second contact, ' + who(rec.contacts[rec.contacts.length - 1]) + '.', now);
    return { key: rec.key, what: 'second-sent', to: email };
  }

  // The nudge: two sentences, in the same thread, nothing attached.
  const NUDGE = [
    'Dear {{greeting_name}},',
    '',
    'I am bringing my application for the {{job_title}} role back to the top of your inbox. If it would help, I am happy to send anything further or to talk whenever suits you.',
    '',
    'Kind regards,',
    '',
    'Maxmilliam',
    '+353 874 261 508',
    'Maxokafordev@gmail.com',
    'https://www.linkedin.com/in/maxokafor/',
  ].join('\n');

  // ---- for the panel ---------------------------------------------------
  async function list() {
    const all = await load();
    const now = Date.now();
    const recs = Object.values(all).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const today = new Date(now).toDateString();
    let sentToday = 0;
    for (const r of recs) for (const c of r.contacts || []) {
      if (new Date(c.sentAt).toDateString() === today) sentToday++;
      if (c.nudgedAt && new Date(c.nudgedAt).toDateString() === today) sentToday++;
    }
    return {
      paused: await paused(),
      sentToday,
      scheduled: recs.filter((r) => r.status === 'active' && r.next && r.next.action !== 'close').length,
      replied: recs.filter((r) => r.status === 'replied').length,
      bounced: recs.reduce((n, r) => n + (r.contacts || []).filter((c) => c.bounced).length, 0),
      waiting: recs.filter((r) => r.waitingForMail).length,
      records: recs.slice(0, 60),
    };
  }
  function cancel(key) {
    return serial(async () => {
      const all = await load();
      if (!all[key]) return false;
      all[key].status = 'cancelled'; all[key].next = null;
      say(all[key], 'Cancelled by you.');
      await save(all);
      await store().remove(FILES + key).catch(() => {});
      return true;
    });
  }
  async function sendNow(key, deps) {
    await serial(async () => {
      const all = await load();
      if (all[key] && all[key].status === 'active' && all[key].next) { all[key].next.at = Date.now(); all[key].checkedAt = 0; await save(all); }
    });
    return tick(deps);
  }
  async function setPaused(on) { await store().set({ [PAUSED]: !!on }); return !!on; }

  const api = { record, tick, list, cancel, sendNow, setPaused, addWorkingDays, keyOf, NUDGE, KEY, FILES, PAUSED };
  root.Outreach = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
