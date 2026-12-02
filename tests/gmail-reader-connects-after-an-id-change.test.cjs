// THE GMAIL READER CONNECTS AFTER AN EXTENSION ID CHANGE (23 Nov).
//
// "Verification codes from Gmail" -> Connect did nothing. It sent the
// redirect address saved under an earlier extension ID, which Google
// refuses, threw Google's reason away, and ran in the popup, which closes
// when Google's window opens. Now: the address is this extension's own,
// the reason is said, and the sign-in runs in the background.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');

(async () => {
  const ID = 'dadahlhennmkflfekdlbmnomnkphkmhg';
  const mem = {};
  const area = { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in mem) o[x] = mem[x]; return o; }, set: async (v) => { Object.assign(mem, v); }, remove: async (k) => { for (const x of [].concat(k)) delete mem[x]; } };
  let sentUrl = '', flowErr = null, flowResult = '';
  global.self = global;
  global.chrome = {
    runtime: { id: ID, lastError: null },
    storage: { local: area, session: area },
    identity: {
      getRedirectURL: () => 'https://' + ID + '.chromiumapp.org/',
      launchWebAuthFlow: (o, cb) => { sentUrl = o.url; chrome.runtime.lastError = flowErr; cb(flowResult); chrome.runtime.lastError = null; },
    },
  };
  let resolved = 0;
  global.FollowupEmail = {
    loadOAuthConfig: async () => ({ clientId: 'abc.apps.googleusercontent.com', redirectUri: 'https://kipdajdimopkddghdeiandhonmmnaikp.chromiumapp.org/' }),
    redirectUri: () => 'https://' + ID + '.chromiumapp.org/',
    redirectUriVariants: () => ['https://' + ID + '.chromiumapp.org/', 'https://' + ID + '.chromiumapp.org'],
    resolveRedirectUri: async () => { resolved++; return 'https://' + ID + '.chromiumapp.org/'; },
    loadAccountHint: async () => '',
  };
  require(path.join(DIR, 'mailbox-codes.js'));
  const M = global.MailboxCodes;

  flowErr = { message: 'Authorization page could not be loaded.' };
  let err = '';
  try { await M.connect(); } catch (e) { err = e.message; }
  const redirect = decodeURIComponent((sentUrl.match(/redirect_uri=([^&]+)/) || [])[1] || '');
  t('the old ID\'s saved address is not sent', !/kipdaj/.test(redirect), redirect);
  t('...this extension\'s own address is', redirect === 'https://' + ID + '.chromiumapp.org/', redirect);
  t('...found the way the Follow-up connection finds it', resolved === 1, resolved);
  t('Google\'s reason is said', /Authorization page could not be loaded/.test(err), err);
  t('...with the address to put in Google Cloud', err.indexOf('https://' + ID + '.chromiumapp.org/') !== -1, err);
  t('a failed Connect leaves it off', (await M.isOn()) === false, 'on');

  flowErr = null; flowResult = 'https://' + ID + '.chromiumapp.org/#access_token=tok123&expires_in=3600';
  await M.connect();
  t('a granted sign-in turns it on', (await M.isOn()) === true, 'off');

  const UI = fs.readFileSync(path.join(DIR, 'apply-for-me-ui.js'), 'utf8');
  t('the popup asks the background to connect', /action: 'JG_MAILBOX_CONNECT'/.test(UI), 'missing');
  const B = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
  t('the background runs it', /message\.action !== 'JG_MAILBOX_CONNECT'[\s\S]{0,400}MailboxCodes\.connect\(\)/.test(B), 'missing');
  t('...for the extension\'s own pages only', /JG_MAILBOX_CONNECT'\) return;\s*\n\s*if \(sender\.id !== chrome\.runtime\.id \|\| sender\.tab\) return;/.test(B), 'missing');
  t('...and it loads the reader', /importScripts\([^)]*'mailbox-codes\.js'/.test(B), 'missing');

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
