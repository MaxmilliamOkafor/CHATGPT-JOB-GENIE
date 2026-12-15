// 14 DEC 2026, second pass on the job-owner lookup.
// 1. LinkedIn's poster block, read from three REAL guest job pages
//    (Scout Global, Randstad Digital, Kintary, fetched 14 Dec): a name
//    with an emoji is still a name; a poster from a staffing agency does
//    not own the employer's job; the profile link stays a valid URL.
// 2. The pass-it-on line was only added by compose(); the popup sends
//    renderBlock(template) directly, so it never reached a real email.
// 3. "I'm not the recruiter for this role" replies, read where the inbox
//    is read, keep a colleague they name as that job's owner.
// 4. Apollo's pick is labelled owner or best match like LeadOcean's.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mem = {};
global.window = global;
const pick = (ks) => (ks == null ? Object.assign({}, mem) : typeof ks === 'object' && !Array.isArray(ks) ? Object.fromEntries(Object.keys(ks).map((k) => [k, k in mem ? mem[k] : ks[k]])) : Object.fromEntries([].concat(ks).map((k) => [k, mem[k]])));
global.chrome = { runtime: {}, storage: { local: {
  get: (ks, cb) => { const r = pick(ks); if (cb) cb(r); return Promise.resolve(r); },
  set: (o, cb) => { Object.assign(mem, o); if (cb) cb(); return Promise.resolve(); },
  remove: (k, cb) => { [].concat(k).forEach((x) => delete mem[x]); if (cb) cb(); return Promise.resolve(); } } } };
require('../recruiter-owner.js');
const O = global.RecruiterOwner;
const I = O._internal;
const FE = require('../followup-email.js');
const LIVE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'linkedin-poster-blocks-14dec.json'), 'utf8'));

test('live LinkedIn poster blocks: names (emoji too), their firm, a valid profile link', () => {
  const scout = I.parsePoster(LIVE.scout);
  assert.equal(scout.name, 'Emily Audsley');
  assert.equal(scout.company, 'Scout Global');
  assert.equal(scout.linkedin_url, 'https://www.linkedin.com/in/emily-audsley-%E2%9C%A8-624054aa');
  assert.equal(I.parsePoster(LIVE.randstad).company, 'Randstad Digital');
  const k = I.parsePoster(LIVE.kintary);
  assert.equal(k.name, 'Esperanza Durán Escalante');
  assert.equal(k.public_identifier, 'esperanza-duran-escalante');
});

const card = (id, title, company) => '<li><div class="base-card" data-entity-urn="urn:li:jobPosting:' + id + '"><h3 class="base-search-card__title">' + title + '</h3><h4 class="base-search-card__subtitle"><a>' + company + '</a></h4></div></li>';
const fakeFetch = (search, posting) => async (url) => ({ ok: true, status: 200, text: async () => (/seeMoreJobPostings/.test(url) ? search : posting) });

test('a poster from an agency is not the employer’s owner; the employer’s own poster is', async () => {
  I.LI.used = 0; I.LI.blocked = false; I.liCache.clear();
  // Kintary's own recruiter posted Kintary's job.
  const own = await O.fromLinkedIn({ title: 'Senior Software Engineer', company: 'Kintary', location: '' },
    fakeFetch(card('4500979264', 'Senior Software Engineer', 'Kintary'), LIVE.kintary));
  assert.equal(own.name, 'Esperanza Durán Escalante');
  assert.equal(own.source, 'linkedin-poster');
  // A card listed under the employer, posted by a Randstad recruiter.
  I.liCache.clear();
  const agency = await O.fromLinkedIn({ title: 'Python Developer', company: 'Acme Bank', location: '' },
    fakeFetch(card('4499985516', 'Python Developer', 'Acme Bank'), LIVE.randstad));
  assert.equal(agency, null);
});

test('the pass-it-on line reaches the body the popup actually sends', () => {
  const tpl = 'Dear {{recipient_name}},\n\nI applied today.\n\nKind regards,\n{{my_name}}';
  const tokens = FE.buildTokens({ contactConfirmed: false, email: 'a@elastic.co', title: 'SWE II', company: 'Elastic', myName: 'Maxmilliam Okafor', contactName: 'Alessandro Steidel' });
  const body = FE.renderBody(tpl, tokens);
  assert.match(body, /If another recruiter looks after this role, I would be grateful if you could pass this on to them\.\n\nKind regards,/);
  const owner = FE.renderBody(tpl, FE.buildTokens({ contactConfirmed: true, email: 'a@elastic.co', title: 'SWE II', company: 'Elastic', myName: 'M' }));
  assert.ok(!/pass this on/.test(owner));
  // Both send paths in the popup use it.
  const popup = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.equal((popup.match(/\(FollowupEmail\.renderBody \|\| FollowupEmail\.renderBlock\)\(document\.getElementById\('followupBody'\)/g) || []).length, 2);
  assert.ok(!/FollowupEmail\.renderBlock\(document\.getElementById\('followupBody'\)/.test(popup));
});

test('a colleague named in a "not the recruiter" reply becomes that job’s owner', async () => {
  const job = { company: 'Elastic', title: 'Software Engineer II - Platform Observability & Analytics' };
  assert.equal(await O.hintFor(job), null);
  const r = O.ownerReply('Hi Max, I am not the recruiter for this role. Please reach out to Sarah Kelly who handles Platform hiring.');
  assert.equal(r.notOwner, true);
  assert.equal(r.redirect, 'Sarah Kelly');
  assert.equal(await O.saveHint(job, r.redirect, 'alessandro@elastic.co'), true);
  const h = await O.hintFor(job);
  assert.equal(h.name, 'Sarah Kelly');
  assert.match(h.why, /alessandro@elastic\.co/);
  assert.equal(await O.hintFor({ company: 'Elastic', title: 'Lead Data Engineer' }), null, 'only for that job');
  // find(): no ATS owner, the hint wins before LinkedIn is asked.
  let asked = 0;
  const f = async (url) => { asked++; return { ok: false, status: 404, text: async () => '' }; };
  const own = await O.find(Object.assign({ url: 'https://example.com/careers/1' }, job), { fetchImpl: f, linkedin: true });
  assert.equal(own.person.name, 'Sarah Kelly');
  assert.equal(own.person.source, 'reply');
  assert.ok(!(await O.saveHint(job, 'not a name 123', 'x')), 'never a sentence');
});

test('WarmContacts.scan never treats a "not the recruiter" reply as a warm contact', async () => {
  global.SharedInboxes = { isShared: () => false, isHiring: () => false };
  // One time for the one email: both searches return it, and a slow
  // machine used to stamp it twice (CI, 15 Dec 2026: 2 !== 1).
  const at = Date.now();
  global.MailboxCodes = { isOn: async () => true, searchMail: async () => ({ ok: true, messages: [
    { from: 'Alessandro Steidel <alessandro.steidel@elastic.co>', at, subject: 'Re: Software Engineer II - Platform Observability & Analytics',
      snippet: "I'm actually not the recruiter assigned to this role, but you should hear back from the hiring team soon. Let's schedule nothing." },
  ] }) };
  const W = require('../warm-contacts.js');
  const out = await W.scan({ domain: 'elastic.co', company: 'Elastic', title: 'Software Engineer II - Platform Observability & Analytics' });
  assert.equal(out.warm, null);
  assert.equal(out.notOwner.length, 1);
  assert.equal(out.notOwner[0].email, 'alessandro.steidel@elastic.co');
});

test('Apollo’s pick: the named owner is confirmed, anyone else is a best match naming the owner', () => {
  assert.deepEqual(O.label('Sarah Kelly', { name: 'Sarah Kelly' }), { confirmed: true, ownerName: '' });
  assert.deepEqual(O.label('sarah  kelly', { name: 'Sarah Anne Kelly' }), { confirmed: true, ownerName: '' });
  assert.deepEqual(O.label('Alessandro Steidel', { name: 'Sarah Kelly' }), { confirmed: false, ownerName: 'Sarah Kelly' });
  assert.deepEqual(O.label('Alessandro Steidel', null), { confirmed: false, ownerName: '' });
  const popup = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const enrich = popup.slice(popup.indexOf('  async followupEnrich() {'), popup.indexOf('  apolloLookupMessage(reason) {'));
  assert.match(enrich, /RecruiterOwner\.find\(/);
  assert.match(enrich, /detected\.contactConfirmed = lab\.confirmed/);
  assert.match(enrich, /ctx\.linkedinProfiles = \[h\]\.concat/);
  // The "already in touch" check reads the reply's words.
  const apollo = popup.slice(popup.indexOf('  async followupApolloNow(ctx, opts) {'), popup.indexOf('  async followupEnrichmentState() {'));
  assert.match(apollo, /RecruiterOwner\.ownerReply\(rep\.text/);
  assert.match(apollo, /RecruiterOwner\.saveHint\(/);
});
