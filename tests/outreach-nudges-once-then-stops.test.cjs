// Outreach: after the first note, one nudge in the same thread after 7
// working days, then one note to a second person after 7 more, then
// closed. Any reply stops it, a bounce moves on, an out-of-office waits,
// and nothing more is sent while replies cannot be read.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const path = require('path');
const fs = require('fs');
const DIR = path.join(__dirname, '..');

const mem = {};
const pick = (keys) => {
  const out = {};
  for (const k of (Array.isArray(keys) ? keys : [keys])) if (k in mem) out[k] = JSON.parse(JSON.stringify(mem[k]));
  return out;
};
globalThis.chrome = { storage: { local: {
  get: async (k) => pick(k),
  set: async (o) => { for (const [k, v] of Object.entries(o)) mem[k] = JSON.parse(JSON.stringify(v)); },
  remove: async (k) => { for (const x of (Array.isArray(k) ? k : [k])) delete mem[x]; },
} }, runtime: { getManifest: () => ({}) } };

const log = console.log; console.log = () => {};
const F = require(path.join(DIR, 'followup-email.js'));
const O = require(path.join(DIR, 'outreach.js'));
console.log = log;

const realNow = Date.now;
let NOW = Date.parse('2026-10-12T09:00:00Z');   // a Monday
Date.now = () => NOW;
const DAY = 86400000;

// Working days
t('Friday + 1 working day is Monday', new Date(O.addWorkingDays(Date.parse('2026-10-16T09:00:00Z'), 1)).getUTCDay() === 1);
t('Monday + 7 working days is the Wednesday after next', O.addWorkingDays(NOW, 7) === NOW + 9 * DAY);

const job = { url: 'https://boards.greenhouse.io/acme/jobs/1', title: 'Risk Analyst', company: 'Acme', location: 'Dublin, Ireland', domain: 'acme.com' };
const ctx = { title: 'Risk Analyst', company: 'Acme', myName: 'Maxmilliam Okafor', myEmail: 'maxokafordev@gmail.com', jobId: 'R-1' };
const template = { subject: 'Application for {{job_title}}', body: 'Dear {{greeting_name}},\n\nI applied for the {{job_title}} role at {{company_name}}.\n\nKind regards,\nMaxmilliam' };
const files = [{ filename: 'CV.docx', base64: 'UEsDBA==' }];

function deps(over) {
  const calls = { send: [], lookup: [], policy: [], marked: [] };
  const d = Object.assign({
    now: () => NOW,
    repliedSince: async () => ({ ok: true, replied: false }),
    bouncedSince: async () => ({ ok: true, bounced: false }),
    messageIdOf: async () => '<first@mail.gmail.com>',
    send: async (o) => { calls.send.push(o); return { ok: true, id: 'g' + calls.send.length, threadId: 'th' + calls.send.length }; },
    checkSendPolicy: async (o) => { calls.policy.push(o); return { skip: false }; },
    markSent: async (k, m) => { calls.marked.push([k, m]); },
    lookup: async (c) => { calls.lookup.push(c); return { ok: true, results: [
      { email: 'hm@acme.com', name: 'Hana Manager', title: 'Head of Risk' },
      { email: 'rita@acme.com', name: 'Rita Recruiter', firstName: 'Rita', title: 'Talent Acquisition Partner' },
    ] }; },
    relevance: () => ({ role: 'recruiter' }),
    fits: () => true,
  }, over || {});
  return { d, calls };
}
const first = (key) => mem[O.KEY][key];

(async () => {
  // ---- the full path: nudge, second contact, closed --------------------
  const rec = await O.record({ job, ctx, template, files, subject: 'Application for Risk Analyst',
    contact: { email: 'HM@acme.com', name: 'Hana Manager', role: 'hiring-manager', title: 'Head of Risk' },
    sent: { id: 'g0', threadId: 'th0' } });
  const key = O.keyOf(job);
  t('recorded, the address lowercased', rec && rec.contacts[0].email === 'hm@acme.com' && rec.contacts[0].threadId === 'th0');
  t('the nudge is set for 7 working days on', rec.next.action === 'nudge' && rec.next.at === O.addWorkingDays(NOW, 7));
  t('the documents are kept for the second contact', mem[O.FILES + key] && mem[O.FILES + key].length === 1);
  const again = await O.record({ job, ctx, contact: { email: 'hm@acme.com' }, sent: {} });
  t('the same person twice is one entry', again.contacts.length === 1);

  let { d, calls } = deps();
  NOW += 3 * DAY;
  await O.tick(d);
  t('nothing sent before the nudge is due', calls.send.length === 0);

  NOW = first(key).next.at + 60000;
  ({ d, calls } = deps());
  await O.tick(d);
  const n = calls.send[0] || {};
  t('one nudge sent', calls.send.length === 1, calls.send.length);
  t('the nudge goes to the first person', n.to === 'hm@acme.com');
  t('in the same thread', n.threadId === 'th0' && n.inReplyTo === '<first@mail.gmail.com>', n);
  t('subject starts "Re: "', n.subject === 'Re: Application for Risk Analyst', n.subject);
  t('nothing attached to the nudge', !n.attachments || !n.attachments.length);
  t('the nudge names the role and the person', /Dear Hana,/.test(n.body) && /Risk Analyst role/.test(n.body), n.body);
  t('the nudge has no unfilled variable', !/\{\{/.test(n.body));
  t('then the second contact in 7 working days', first(key).next.action === 'second');

  NOW = first(key).next.at + 60000;
  ({ d, calls } = deps());
  await O.tick(d);
  const s = calls.send[0] || {};
  t('the lookup avoids the first person and asks for a recruiter', calls.lookup[0] && calls.lookup[0].avoid.includes('hm@acme.com') && calls.lookup[0].prefer === 'recruiter', calls.lookup[0]);
  t('the second note goes to someone new', s.to === 'rita@acme.com', s.to);
  t('the spam guard was asked first', calls.policy.length === 1 && calls.policy[0].email === 'rita@acme.com');
  t('the second note carries the documents', s.attachments && s.attachments.length === 1);
  t('the second note uses the same wording, for the new reader', /Dear Rita,/.test(s.body) && /Risk Analyst role at Acme/.test(s.body) && s.subject === 'Application for Risk Analyst', s);
  t('a fresh thread for a new person', !s.threadId);
  t('two people written to, then closes', first(key).contacts.length === 2 && first(key).next.action === 'close');

  NOW = first(key).next.at + 60000;
  ({ d, calls } = deps());
  await O.tick(d);
  t('closed as no reply, nothing sent', first(key).status === 'no-reply' && calls.send.length === 0);
  t('the kept documents are removed', !mem[O.FILES + key]);
  NOW += 30 * DAY;
  ({ d, calls } = deps());
  await O.tick(d);
  t('at most 3 emails: nothing after closing', calls.send.length === 0);

  // ---- Chrome closed for weeks: one step on return, not a burst -------
  {
    const j = Object.assign({}, job, { url: 'https://acme.com/jobs/away' });
    await O.record({ job: j, ctx, template, contact: { email: 'w@acme.com' }, sent: { id: 'w', threadId: 'tw' }, subject: 'S' });
    NOW += 40 * DAY;
    ({ d, calls } = deps());
    await O.tick(d);
    const r = first(O.keyOf(j));
    t('back after weeks away: only the nudge goes', calls.send.filter((x) => /^w@/.test(x.to) || x.threadId === 'tw').length === 1 && r.contacts.length === 1);
    t('and the second contact is counted from that day', r.next.action === 'second' && r.next.at === O.addWorkingDays(NOW, 7));
    await O.cancel(O.keyOf(j));
  }

  // ---- a reply stops everything ----------------------------------------
  const job2 = Object.assign({}, job, { url: 'https://acme.com/jobs/2' });
  await O.record({ job: job2, ctx, template, contact: { email: 'a@acme.com' }, sent: { id: 'x', threadId: 'tx' }, subject: 'S' });
  NOW = O.addWorkingDays(NOW, 8);
  ({ d, calls } = deps({ repliedSince: async () => ({ ok: true, replied: true, at: NOW - DAY }) }));
  await O.tick(d);
  t('a reply stops it: no nudge', calls.send.length === 0 && first(O.keyOf(job2)).status === 'replied');

  // ---- replies unreadable: nothing sent blind ---------------------------
  const job3 = Object.assign({}, job, { url: 'https://acme.com/jobs/3' });
  await O.record({ job: job3, ctx, template, contact: { email: 'b@acme.com' }, sent: {}, subject: 'S' });
  NOW = O.addWorkingDays(NOW, 8);
  ({ d, calls } = deps({ repliedSince: async () => ({ ok: false, reason: 'not-connected' }) }));
  await O.tick(d);
  const r3 = first(O.keyOf(job3));
  t('without read access the nudge waits', calls.send.length === 0 && r3.waitingForMail === true && r3.status === 'active');
  t('and the log says why', r3.log.some((l) => /Gmail read access/.test(l.what)));
  ({ d, calls } = deps());
  await O.tick(d);
  t('once readable, the waiting nudge goes', calls.send.length === 1 && calls.send[0].to === 'b@acme.com' && !first(O.keyOf(job3)).waitingForMail);

  // ---- an out-of-office moves the date ---------------------------------
  const job4 = Object.assign({}, job, { url: 'https://acme.com/jobs/4' });
  await O.record({ job: job4, ctx, template, contact: { email: 'c@acme.com' }, sent: {}, subject: 'S' });
  const due4 = first(O.keyOf(job4)).next.at;
  NOW = due4 + 60000;
  ({ d, calls } = deps({ repliedSince: async () => ({ ok: true, replied: false, away: true }) }));
  await O.tick(d);
  t('out of office: nothing sent, the date moves back', calls.send.length === 0 && first(O.keyOf(job4)).next.at === O.addWorkingDays(NOW, 5));

  // ---- a bounce goes straight to the second contact --------------------
  const job5 = Object.assign({}, job, { url: 'https://acme.com/jobs/5' });
  await O.record({ job: job5, ctx, template, contact: { email: 'gone@acme.com' }, sent: {}, subject: 'S' });
  NOW += 2 * DAY;
  ({ d, calls } = deps({ bouncedSince: async (o) => ({ ok: true, bounced: o.email === 'gone@acme.com' }) }));
  await O.tick(d);
  const r5 = first(O.keyOf(job5));
  t('a bounce: no nudge to a dead address', !calls.send.some((x) => x.to === 'gone@acme.com'));
  t('a bounce: the second contact is written to at once', r5.contacts.length === 2 && r5.contacts[1].email === 'hm@acme.com' && r5.contacts[0].bounced === true, r5.contacts);

  // ---- the spam guard and a bad template stop the second note ----------
  for (const [name, over, want] of [
    ['the spam guard says no', { checkSendPolicy: async () => ({ skip: true, reasons: ['3 emails to Acme this week'] }) }, /spam|3 emails/],
    ['nobody new who fits', { fits: () => false }, /No second contact/],
  ]) {
    const j = Object.assign({}, job, { url: 'https://acme.com/jobs/' + name });
    await O.record({ job: j, ctx, template, contact: { email: 'z@acme.com' }, sent: {}, subject: 'S' });
    const rr = first(O.keyOf(j)); rr.next = { action: 'second', at: NOW - 1 }; await chrome.storage.local.set({ [O.KEY]: mem[O.KEY] });
    ({ d, calls } = deps(over));
    await O.tick(d);
    t(name + ': nothing sent, it closes later', calls.send.length === 0 && first(O.keyOf(j)).next.action === 'close' && first(O.keyOf(j)).log.some((l) => want.test(l.what)));
  }
  {
    const j = Object.assign({}, job, { url: 'https://acme.com/jobs/badtpl' });
    await O.record({ job: j, ctx, template: { subject: 'Hi', body: '{{made_up_token}}' }, contact: { email: 'y@acme.com' }, sent: {}, subject: 'S' });
    const all = mem[O.KEY]; all[O.keyOf(j)].next = { action: 'second', at: NOW - 1 }; await chrome.storage.local.set({ [O.KEY]: all });
    ({ d, calls } = deps());
    await O.tick(d);
    t('an empty or broken template never reaches the second person', !calls.send.some((x) => /\{\{|made_up/.test(x.body)) && first(O.keyOf(j)).contacts.length === 1 && first(O.keyOf(j)).log.some((l) => /unknown variable|template is empty/.test(l.what)));
  }

  // ---- pause, cancel, list --------------------------------------------
  const job6 = Object.assign({}, job, { url: 'https://acme.com/jobs/6' });
  await O.record({ job: job6, ctx, template, contact: { email: 'p@acme.com' }, sent: {}, subject: 'S' });
  await O.setPaused(true);
  NOW = O.addWorkingDays(NOW, 9);
  ({ d, calls } = deps());
  const pr = await O.tick(d);
  t('paused: nothing runs', pr.paused === true && calls.send.length === 0);
  await O.setPaused(false);
  t('cancel stops a job', (await O.cancel(O.keyOf(job6))) === true && first(O.keyOf(job6)).status === 'cancelled');
  ({ d, calls } = deps());
  await O.tick(d);
  t('a cancelled job sends nothing', !calls.send.some((x) => x.to === 'p@acme.com'));
  const l = await O.list();
  t('the panel counts replies and bounces', l.replied >= 1 && l.bounced >= 1 && Array.isArray(l.records));

  // ---- threading headers ----------------------------------------------
  const dec = (raw) => Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  const raw = dec(F.buildRaw({ to: 'a@b.com', subject: 'Re: x', body: 'hi', inReplyTo: '<abc@mail.gmail.com>' }));
  t('a nudge carries In-Reply-To and References', /\r\nIn-Reply-To: <abc@mail\.gmail\.com>\r\n/.test(raw) && /\r\nReferences: <abc@mail\.gmail\.com>\r\n/.test(raw));
  const bad = dec(F.buildRaw({ to: 'a@b.com', subject: 'x', body: 'hi', inReplyTo: '<a>\r\nBcc: evil@x.com' }));
  t('a bad reference adds no header', !/In-Reply-To|Bcc/.test(bad));

  // ---- no em dashes; the worker only listens to the popup -------------
  t('no em dashes in the nudge or the module', !/\u2014/.test(O.NUDGE) && !/\u2014/.test(fs.readFileSync(path.join(DIR, 'outreach.js'), 'utf8')));
  const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
  const h = bg.slice(bg.indexOf("startsWith('JG_OUTREACH_')"), bg.indexOf("startsWith('JG_OUTREACH_')") + 600);
  t('the worker takes outreach messages from the popup only', /sender\.id !== chrome\.runtime\.id/.test(h) && /getURL\('popup\.html'\)/.test(h));
  const pj = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('the worker loads outreach', /importScripts\([^)]*'outreach\.js'/.test(bg));
  t('no timer and no start-up send: only while applying', !/alarms\.create\('jg_outreach'/.test(bg) && !/onStartup\.addListener\(outreachCatchUp\)/.test(bg)
    && !/sender\.id === chrome\.runtime\.id\) outreachCatchUp/.test(bg) && !/JG_OUTREACH_CHECK|JG_OUTREACH_WAKE/.test(bg + pj));
  const tailor = pj.slice(pj.indexOf('  async tailorDocuments('), pj.indexOf("this.outreachMessage('JG_OUTREACH_APPLYING')", pj.indexOf('  async tailorDocuments(')) + 60);
  t('a tailoring run is what sends what is due', /JG_OUTREACH_APPLYING'\) \{ outreachCatchUp\(\)/.test(bg) && /JG_OUTREACH_APPLYING'\);\s*this\._tailoringInProgress = true;/.test(pj) && tailor.length > 100);

  // ---- the panel in the popup -----------------------------------------
  let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) {}
  if (JSDOM) {
    const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
    const start = html.indexOf('<details id="outreachPanel"');
    const dom = new JSDOM('<body>' + html.slice(start, html.indexOf('</details>', html.indexOf('id="outreachList"')) + 10) + '</body>');
    const doc = dom.window.document;
    const pj = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
    const src = pj.slice(pj.indexOf('  // ---- Outreach: what happens after each note'), pj.indexOf('  followupAttachments() {'));
    const sent = [];
    const listing = await O.list();
    const Cls = new Function('document', 'chrome', 'MailboxCodes', 'return class {\n' + src + '\n}')(doc, {
      runtime: { lastError: null, sendMessage: (m, cb) => { sent.push(m); cb(m.action === 'JG_OUTREACH_LIST' ? { ok: true, result: listing } : { ok: true, result: true }); } },
    }, { isOn: async () => false, connect: async () => true });
    const ui = new Cls();
    ui.outreachBind();
    await ui.outreachRender();
    t('the panel shows the counts', doc.getElementById('outreachReplied').textContent === String(listing.replied));
    t('one row per job', doc.querySelectorAll('#outreachList .outreach-row').length === listing.records.length);
    t('a replied job says so', [...doc.querySelectorAll('.outreach-status')].some((e) => e.textContent === 'Replied'));
    t('without read access the connect button shows and says why', !doc.getElementById('outreachMailBtn').classList.contains('hidden') && /read access is not connected/.test(doc.getElementById('outreachNote').textContent));
    const cancelBtn = doc.querySelector('#outreachList button[data-act="cancel"]');
    t('an active job can be cancelled', !!cancelBtn);
    if (cancelBtn) {
      cancelBtn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
      t('cancel goes to the worker with the job', sent.some((m) => m.action === 'JG_OUTREACH_CANCEL' && m.key === cancelBtn.dataset.key));
    }
  } else console.log('SKIP panel checks: jsdom not installed');

  Date.now = realNow;
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
