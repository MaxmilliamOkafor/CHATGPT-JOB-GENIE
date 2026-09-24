// LEADROCKS CHECKS EACH FOLLOW-UP ADDRESS BEFORE IT IS SENT.
//
// Asked for: add the LeadRocks Realtime API, with the owner's own token.
// That API checks addresses (getcredits, verify-instant); it does not find
// them. So an address that does not exist is never emailed, who reviews
// what is unchanged, and a failed check never stops a note.
// Run against mocked LeadRocks responses shaped like the published docs.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const mem = {};
globalThis.chrome = { storage: { local: {
  get: (keys, cb) => { const o = {}; [].concat(keys).forEach((k) => { if (k in mem) o[k] = mem[k]; }); cb(o); },
  set: (obj, cb) => { Object.assign(mem, obj); cb && cb(); },
  remove: (keys, cb) => { [].concat(keys).forEach((k) => delete mem[k]); cb && cb(); },
} } };
const L = require('../leadrocks-verify.js');

const calls = [];
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const fakeFetch = (answers) => async (url, init) => {
  calls.push({ url, init });
  const email = init.body ? JSON.parse(init.body).email : '';
  if (/getcredits$/.test(url)) return reply(200, { status: 'success', data: { credits: 9876 } });
  const a = answers[email];
  if (!a) return reply(200, { status: 'failed', error: { code: 103, message: 'You have exhausted your credits' } });
  return reply(200, { status: 'success', data: Object.assign({ email_address: email, safe_to_send: 'yes', disposable: 'no', free_account: 'no', role_account: 'no' }, a) });
};

(async () => {
  const f = fakeFetch({
    'jane.doe@acme.com': { status: 'valid' },
    'gone@acme.com': { status: 'Not valid' },
    'careers@acme.com': { status: 'valid', safe_to_send: 'no', role_account: 'yes' },
    'x@catchall.io': { status: 'Catch-All' },
    'someone@gmail.com': { status: 'valid', free_account: 'yes' },
    'tmp@mailinator.com': { status: 'valid', disposable: 'yes' },
  });

  t('no token: nothing is called and nothing is blocked', (await L.verify('jane.doe@acme.com', { fetchImpl: f })).code === 'no-token'
    && calls.length === 0 && L.decide('a@b.co', { ok: false, code: 'no-token' }).block === false, 'called without a token');

  await L.saveToken('tok-123');
  const cr = await L.credits({ fetchImpl: f });
  t('the token check reads your credits', cr.ok && cr.credits === 9876, JSON.stringify(cr));
  t('...sending the token as the docs show', calls[0].url === 'https://api.leadrocks.io/v1/getcredits' && calls[0].init.headers.Authorization === 'tok-123', JSON.stringify(calls[0]));

  const v = await L.verify('Jane.Doe@acme.com', { fetchImpl: f });
  const last = calls[calls.length - 1];
  t('an address is checked with verify-instant', last.url === 'https://api.leadrocks.io/v1/verify-instant' && last.init.method === 'POST'
    && JSON.parse(last.init.body).email === 'jane.doe@acme.com', JSON.stringify(last));
  t('a confirmed address is not blocked', v.state === 'valid' && L.decide('jane.doe@acme.com', v).block === false && /confirmed/.test(L.decide('jane.doe@acme.com', v).note), JSON.stringify(v));

  const n = calls.length;
  const again = await L.verify('jane.doe@acme.com', { fetchImpl: f });
  t('the same address is not paid for twice', calls.length === n && again.cached === true && again.state === 'valid', 'called again');

  const gone = await L.verify('gone@acme.com', { fetchImpl: f });
  t('"Not valid" is never emailed, even if published', gone.state === 'invalid' && L.decide('gone@acme.com', gone, { published: true }).block === true, JSON.stringify(gone));

  const role = await L.verify('careers@acme.com', { fetchImpl: f });
  t('a real careers inbox is fine, whatever "safe_to_send" says', L.decide('careers@acme.com', role).block === false, JSON.stringify(role));

  const ca = await L.verify('x@catchall.io', { fetchImpl: f });
  const dca = L.decide('x@catchall.io', ca);
  t('catch-all is not blocked', ca.state === 'catch_all' && !dca.block, JSON.stringify(dca));

  const gm = await L.verify('someone@gmail.com', { fetchImpl: f });
  t('a looked-up personal mailbox is never emailed', L.decide('someone@gmail.com', gm).block === true, 'sent to gmail');
  t('...but one the employer published for hiring is theirs to choose', L.decide('someone@gmail.com', gm, { published: true }).block === false, 'blocked a published inbox');

  const tmp = await L.verify('tmp@mailinator.com', { fetchImpl: f });
  t('a throwaway address is never emailed', L.decide('tmp@mailinator.com', tmp, { published: true }).block === true, 'sent');

  const out = await L.verify('new@acme.com', { fetchImpl: f });
  const dout = L.decide('new@acme.com', out);
  t('no credits left: the note is not stopped, and you are told why', !out.ok && out.code === 103 && !dout.block && /credits are used up/.test(dout.note), JSON.stringify(dout));

  // Refused bare token: the Bearer form is tried once and remembered.
  delete mem.leadrocks_auth_style;
  const seen = [];
  const bearerOnly = async (url, init) => { seen.push(init.headers.Authorization);
    return /^Bearer /.test(init.headers.Authorization) ? reply(200, { status: 'success', data: { credits: 5 } }) : reply(401, { status: 'failed', error: { code: 100, message: 'Invalid API Token' } }); };
  const b = await L.credits({ fetchImpl: bearerOnly });
  t('a token LeadRocks wants as "Bearer" still works', b.ok && seen.join('|') === 'tok-123|Bearer tok-123' && mem.leadrocks_auth_style === 'bearer', seen.join('|'));

  const down = await L.verify('down@acme.com', { fetchImpl: async () => { throw new Error('net'); } });
  t('LeadRocks unreachable: never throws, never blocks', !down.ok && L.decide('down@acme.com', down).block === false, JSON.stringify(down));

  await L.clearToken();
  t('clearing removes the token', !(await L.getToken()), 'still saved');

  const pop = read('popup.js');
  const flow = pop.slice(pop.indexOf('async autoSendFollowup()'), pop.indexOf('async followupEnrichmentState()'));
  t('the follow-up checks the address before sending or opening Gmail', flow.indexOf('LeadRocksVerify.verify(ctx.email)') > 0
    && flow.indexOf('LeadRocksVerify.verify(ctx.email)') < flow.indexOf('if (needsReview || !gmailReady)'), 'checked too late');
  t('...a blocked address ends the run with the reason shown', /if \(d\.block\) \{\s*await outcome\('undeliverable', d\.note, 'warning'\);\s*return;/.test(flow), 'sent anyway');
  t('...and a looked-up address still opens in Gmail for you to check', !/needsReview = false/.test(flow) && /const needsReview = !typedByYou && !publishedForHiring;/.test(flow), 'sent unattended');
  t('...an address you typed yourself is not checked', /if \(!typedByYou && typeof LeadRocksVerify !== 'undefined'\)/.test(flow), 'overrides you');
  t('the popup loads the module and has the settings card', /<script src="leadrocks-verify\.js"><\/script>/.test(read('popup.html')) && /id="leadrocksToken"/.test(read('popup.html')), 'missing');
  t('no em dashes in anything it shows you', !/—/.test(read('leadrocks-verify.js')) && !/—/.test(read('popup.html').slice(read('popup.html').indexOf('2c. Email check'), read('popup.html').indexOf('3. Message'))), 'em dash');

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
