/**
 * Job Genie - Verification codes from your Gmail, read-only
 *
 * Some job sites stop after you create an account and email a code or a
 * link. When you connect this, Apply for me reads that one email and
 * carries on. Off until you connect it.
 *
 * The limits are what make it safe to leave running:
 *   - READ ONLY. The gmail.readonly permission cannot send, delete or
 *     change anything. It is a separate permission from the follow-up
 *     email's send permission, and connected separately.
 *   - RECENT AND RELEVANT ONLY. Every search is limited to the last 15
 *     minutes and to the employer or job site being applied to. Nothing
 *     here lists your mailbox.
 *   - A LINK MUST LEAD BACK TO THE SAME SITE. A verification link is only
 *     used when it points at the job site or employer being applied to.
 *   - NOTHING KEPT. The access token lives in session storage and ends
 *     with the browser. Email bodies are read for the code and dropped.
 *
 * Uses the Google client ID you already saved for the follow-up email.
 *
 * Also the backup for the follow-up: when a site's "Thank you for
 * applying" was not seen on the page (a tool closed the tab or moved on
 * at once), the confirmation email the employer sends ("Application
 * received - Risk Analyst") is looked for. Same limits: read-only, only
 * mail from after you started that application, only mail naming that
 * employer, never your own sent mail.
 *
 * And for the follow-up: did someone you wrote to reply? One address, mail
 * FROM that address only, since the day you wrote to them, never your own
 * sent mail. An out-of-office or bounce is not a reply.
 *
 * window.MailboxCodes
 */
(function (global) {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
  const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const K_TOKEN = 'jg_mail_ro_token';       // chrome.storage.session
  const K_ON = 'jg_mail_ro_enabled';        // chrome.storage.local
  const MAX_AGE_MIN = 15;

  const F = () => global.FollowupEmail;
  const store = () => (typeof chrome !== 'undefined' && chrome.storage) ? (chrome.storage.session || chrome.storage.local) : null;
  const sess = {
    get: (k) => store().get(k),
    set: (v) => store().set(v),
    remove: (k) => store().remove(k),
  };

  async function _config() {
    const f = F();
    if (!f) throw new Error('The Gmail settings did not load.');
    const cfg = await f.loadOAuthConfig();
    if (!cfg || !cfg.clientId) throw new Error('Save your Google client ID under Follow-up first. The same one is used here.');
    // THE ADDRESS IS THIS EXTENSION'S OWN (23 Nov). A redirect address
    // saved under an earlier extension ID was sent as it was, Google
    // refused it and Connect failed with nothing said. The saved one is
    // used only while it belongs to this ID; otherwise the one Google
    // accepts is found again, as the Follow-up connection does.
    const mine = f.redirectUriVariants ? f.redirectUriVariants() : [f.redirectUri()];
    let uri = cfg.redirectUri && mine.indexOf(cfg.redirectUri) !== -1 ? cfg.redirectUri : '';
    if (!uri && f.resolveRedirectUri) uri = await f.resolveRedirectUri(cfg.clientId);
    if (!uri) uri = mine[0];
    const hint = await f.loadAccountHint();
    return { clientId: cfg.clientId, uri, hint };
  }

  function _authUrl(c, prompt) {
    let url = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(c.clientId)
      + '&response_type=token&redirect_uri=' + encodeURIComponent(c.uri) + '&scope=' + encodeURIComponent(SCOPE)
      + '&include_granted_scopes=false';
    if (prompt) url += '&prompt=' + prompt;
    if (c.hint) url += '&login_hint=' + encodeURIComponent(c.hint);
    return url;
  }

  // Resolves to the address Google returned, or '' with the reason kept,
  // so a failed Connect says why instead of nothing.
  let _lastFlowError = '';
  function _flow(url, interactive) {
    return new Promise((resolve) => {
      try {
        chrome.identity.launchWebAuthFlow({ url, interactive }, (r) => {
          const err = chrome.runtime.lastError;
          _lastFlowError = err ? String(err.message || err) : '';
          resolve(r || '');
        });
      } catch (e) { _lastFlowError = String(e && e.message || e); resolve(''); }
    });
  }

  async function _store(redirect) {
    const p = new URLSearchParams(String(redirect).split('#')[1] || '');
    const token = p.get('access_token');
    if (!token) return '';
    await sess.set({ [K_TOKEN]: { token, exp: Date.now() + (Number(p.get('expires_in') || 3600) * 1000) } });
    return token;
  }

  async function token(interactive) {
    const t = (await sess.get([K_TOKEN]))[K_TOKEN];
    if (t && t.token && t.exp - 60000 > Date.now()) return t.token;
    const c = await _config();
    const silent = await _flow(_authUrl(c, 'none'), false);
    if (silent) { const s = await _store(silent); if (s) return s; }
    if (!interactive) return '';
    const r = await _flow(_authUrl(c, c.hint ? '' : 'select_account'), true);
    if (!r) {
      const why = _lastFlowError && !/closed|cancel/i.test(_lastFlowError) ? ' (' + _lastFlowError + ')' : '';
      throw new Error('Google did not finish the sign-in' + why + '. Check that Google Cloud has this redirect address: ' + c.uri
        + ' and that your account is a test user with the Gmail API enabled.');
    }
    return _store(r);
  }

  async function connect() {
    const t = await token(true);
    if (!t) throw new Error('No access was granted.');
    await chrome.storage.local.set({ [K_ON]: true });
    return true;
  }

  async function disconnect() {
    const t = (await sess.get([K_TOKEN]))[K_TOKEN];
    await sess.remove([K_TOKEN]);
    await chrome.storage.local.set({ [K_ON]: false });
    if (t && t.token) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t.token), { method: 'POST' }); } catch (e) {} }
  }

  async function isOn() { return (await chrome.storage.local.get([K_ON]))[K_ON] === true; }

  function _decode(b64) {
    try {
      const s = atob(String(b64 || '').replace(/-/g, '+').replace(/_/g, '/'));
      return decodeURIComponent(Array.prototype.map.call(s, (ch) => '%' + ('00' + ch.charCodeAt(0).toString(16)).slice(-2)).join(''));
    } catch (e) { return ''; }
  }
  function _body(payload) {
    const out = [];
    const walk = (p) => {
      if (!p) return;
      if (p.body && p.body.data && /text\/(plain|html)/.test(p.mimeType || '')) out.push(_decode(p.body.data));
      for (const c of p.parts || []) walk(c);
    };
    walk(payload);
    return out.join('\n');
  }

  const _root = (host) => String(host || '').toLowerCase().replace(/^www\./, '').split('.').slice(-2).join('.');

  // A code of the length the page asked for ("the 8-character code"), any
  // case: Greenhouse sends mixed-case letters and digits. Taken from the
  // words after "code", and only a token that cannot be an ordinary word
  // (it has a digit, a capital after the first letter, or is all capitals).
  function codeOfLength(plain, n) {
    if (!n || n < 4 || n > 12) return '';
    // "Your security code is: abcdefgh" — written as the code, any case.
    const said = new RegExp('\\b(?:code|passcode|pin)\\b(?:\\s+is)?\\s*[:\\-]\\s*([A-Za-z0-9]{' + n + '})\\b', 'i').exec(plain);
    if (said) return said[1];
    const re = /\b(?:security|verification|confirmation|one[- ]time|access)?\s*(?:code|passcode|pin)\b/gi;
    let m;
    while ((m = re.exec(plain))) {
      const after = plain.slice(m.index, m.index + 300);
      const toks = after.match(new RegExp('\\b[A-Za-z0-9]{' + n + '}\\b', 'g')) || [];
      const tok = toks.find((x) => /\d/.test(x) || /^.+[A-Z]/.test(x) || /^[A-Z0-9]+$/.test(x));
      if (tok) return tok;
    }
    return '';
  }

  // EVERY WORKDAY EMPLOYER SHARES ONE ADDRESS ENDING (25 Dec 2026): a reset
  // link from acme.wd3.myworkdayjobs.com passed while signing in to
  // globex.wd5.myworkdayjobs.com. On Workday the employer must be the same.
  const _tenant = (host) => { const m = /^([a-z0-9_-]+)(?:\.wd\d+)?\.myworkday(?:jobs|site)\.com$/i.exec(String(host || '')); return m && !/^(?:wd\d+|www)$/i.test(m[1]) ? m[1].toLowerCase() : ''; };
  function _sameSite(host, hosts) {
    const h = String(host || '').toLowerCase();
    const roots = (hosts || []).map(_root).filter(Boolean);
    if (!roots.some((r) => h === r || h.endsWith('.' + r))) return false;
    const t = _tenant(h), want = (hosts || []).map(_tenant).filter(Boolean);
    return !t || !want.length || want.indexOf(t) !== -1;
  }
  const RESET_PATH = /reset|password|passwd|recover|forgot/i;

  /** The code or link in one email, if it belongs to one of the hosts. */
  function extract(text, hosts, length, purpose, preferLink) {
    const t = String(text || '');
    const urls = (t.match(/https?:\/\/[^\s"'<>)\]]+/g) || []).map((l) => { try { return new URL(l.replace(/&amp;/g, '&').replace(/[.,;:!]+$/, '')); } catch (e) { return null; } })
      .filter((u) => u && _sameSite(u.hostname, hosts));
    const verifyLink = () => { const u = urls.find((x) => /verif|confirm|activat|token|validate/i.test(x.pathname + x.search) && !RESET_PATH.test(x.pathname + x.search)); return u ? { link: u.toString() } : null; };
    if (purpose === 'reset') {
      const u = urls.find((x) => RESET_PATH.test(x.pathname + x.search))
        || (/reset|password|passwor[dt]|mot de passe|contrase|senha/i.test(t) ? urls.find((x) => /token/i.test(x.pathname + x.search) && !/verif|confirm|activat/i.test(x.pathname + x.search)) : null);
      return u ? { link: u.toString() } : null;         // never a code from some other email
    }
    // The page has no code box: the link is what it is waiting for.
    if (preferLink) { const v = verifyLink(); if (v) return v; }
    const plain = t.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
    const sized = codeOfLength(plain, Number(length) || 0);
    if (sized) return { code: sized };
    // Digits after the word "code", or an upper-case code with a digit in
    // it. Case matters for the second: "expires" is not a code.
    const m = plain.match(/(?:code|passcode|pin|verification|one[- ]time)[^0-9A-Za-z]{0,40}([0-9]{4,8})\b/i)
      || plain.match(/(?:[Cc]ode|[Pp]asscode)[^0-9A-Za-z]{0,40}\b((?=[A-Z0-9]*[0-9])[A-Z0-9]{6,8})\b/)
      || plain.match(/\b([0-9]{6})\b(?=[^0-9]{0,60}(?:code|expire|verif))/i);
    if (m) return { code: m[1] };
    return verifyLink();
  }

  /** Look for the verification email that just arrived. */
  async function find({ hosts, company, since, length, purpose, preferLink }) {
    if (!(await isOn())) return { ok: false, reason: 'not-connected' };
    const t = await token(false).catch(() => '');
    if (!t) return { ok: false, reason: 'not-connected' };
    // The site's name alone too: Greenhouse mails from greenhouse-mail.io,
    // which "greenhouse.io" does not match.
    const names = (hosts || []).map(_root).filter(Boolean).map((r) => r.split('.')[0]).filter((x) => x && x.length > 3);
    // Workday mails from <tenant>@otp.workday.com or @myworkday.com, never
    // from the careers site's own address (McKesson, 6 Dec 2026).
    const wd = (hosts || []).some((x) => /myworkday(?:jobs|site)\.com$|(^|\.)workday\.com$/i.test(String(x || ''))) ? ['workday.com', 'myworkday.com'] : [];
    const terms = [...new Set((hosts || []).map(_root).filter(Boolean).concat(names, wd, company ? ['"' + String(company).replace(/"/g, '') + '"'] : []))];
    if (!terms.length) return { ok: false, reason: 'nothing-to-search' };
    const q = 'newer_than:1h -in:sent in:anywhere {' + terms.join(' ') + '} ' + (purpose === 'reset'
      ? '{reset password forgot recover passwort kennwort zurücksetzen "mot de passe" contraseña senha wachtwoord hasło}'
      : '{verify verification code confirm activate passcode security bestätigen aktivieren vérifier confirmer activer verificar confirmar activar verifica bevestigen}');
    const h = { Authorization: 'Bearer ' + t };
    const list = await fetch(API + '/messages?maxResults=8&q=' + encodeURIComponent(q), { headers: h }).then((r) => r.json()).catch(() => ({}));
    const cutoff = Math.max(Number(since) || 0, Date.now() - MAX_AGE_MIN * 60000) - 60000;
    for (const m of (list.messages || [])) {
      const msg = await fetch(API + '/messages/' + m.id + '?format=full', { headers: h }).then((r) => r.json()).catch(() => null);
      if (!msg || Number(msg.internalDate) < cutoff) continue;
      const found = extract(_body(msg.payload) + '\n' + (msg.snippet || ''), hosts, length, purpose, preferLink);
      if (found) return Object.assign({ ok: true }, found);
    }
    return { ok: false, reason: 'not-yet' };
  }

  // ---- the confirmation email, for the follow-up -------------------------
  const _norm = (v) => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const _companyWords = (c) => _norm(c).replace(/\b(?:inc|ltd|limited|llc|plc|gmbh|corp|corporation|group|holdings|the|ag|sa|bv|co)\b/g, ' ').replace(/\s+/g, ' ').trim();
  function _header(msg, name) {
    const h = ((msg && msg.payload && msg.payload.headers) || []).find((x) => String(x.name).toLowerCase() === name);
    return h ? String(h.value || '') : '';
  }

  /**
   * Is this email the employer confirming THIS application? It must say an
   * application went in (application-confirmed.js), name the employer, and
   * arrive after you started. mentionsTitle says whether it names the job,
   * which decides it when more than one job at the employer is waiting.
   */
  function confirmationIn(mail, job) {
    const AC = global.ApplicationConfirmed;
    if (!AC) return null;
    const text = [mail.subject, mail.snippet, mail.body].join('\n');
    if (!AC.test(text)) return null;
    // "Thank you for your interest in Acme" alone is also how a newsletter
    // starts: with only that, the email must be about an application.
    if (!AC.testStrong(text) && !/\b(?:appl(?:y|ied|ying|ication)|candida|position|role|vacanc|bewerb|sollicit|solicitud)/i.test(text)) return null;
    const co = _companyWords(job && job.company);
    const all = _norm([mail.from, mail.subject, mail.snippet, mail.body].join(' '));
    if (!co || co.length < 2 || (' ' + all + ' ').indexOf(' ' + co + ' ') === -1) return null;
    // The title as an email would write it: "Risk Analyst", not "Risk
    // Analyst (Remote) - Dublin".
    const title = _norm(String((job && job.title) || '').split(/\s+[-|\u2013\u2014]\s+|\s*[(,]/)[0]).replace(/\b(?:senior|junior|lead|principal|staff|sr|jr|ii|iii|i)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return { ok: true, mentionsTitle: !!(title && all.indexOf(title) !== -1), subject: mail.subject || '' };
  }

  async function findConfirmation({ job, since }) {
    if (!(await isOn())) return { ok: false, reason: 'not-connected' };
    const t = await token(false).catch(() => '');
    if (!t) return { ok: false, reason: 'not-connected' };
    const co = String((job && job.company) || '').replace(/["{}()]/g, ' ').trim();
    if (!co) return { ok: false, reason: 'nothing-to-search' };
    const q = 'newer_than:2d -in:sent -from:me "' + co + '" {application applying applied applications candidature candidatura bewerbung sollicitatie solicitud}';
    const h = { Authorization: 'Bearer ' + t };
    const list = await fetch(API + '/messages?maxResults=10&q=' + encodeURIComponent(q), { headers: h }).then((r) => r.json()).catch(() => ({}));
    const cutoff = (Number(since) || Date.now()) - 2 * 60000;
    for (const m of (list.messages || [])) {
      const msg = await fetch(API + '/messages/' + m.id + '?format=full', { headers: h }).then((r) => r.json()).catch(() => null);
      if (!msg || Number(msg.internalDate) < cutoff) continue;
      const hit = confirmationIn({ from: _header(msg, 'from'), subject: _header(msg, 'subject'), snippet: msg.snippet || '',
        body: _body(msg.payload).replace(/<[^>]+>/g, ' ').slice(0, 20000) }, job);
      if (hit) return Object.assign({ at: Number(msg.internalDate) }, hit);
    }
    return { ok: false, reason: 'not-yet' };
  }

  // ---- did they reply? (for the follow-up) ------------------------------
  // The ATS's own "thanks for applying" comes from the same talent@ inbox
  // you wrote to (Tide, 2 Nov): it is the site, not a person writing back,
  // and it blocked every later note to that employer as "already in touch".
  // A rejection is still kept from: WarmContacts lists who turned you down.
  const NOT_A_REPLY = /automatic reply|auto-?reply|out of (?:the )?office|away from (?:the )?office|on leave|undeliverable|delivery (?:status|failure|has failed)|mail delivery|returned mail|no longer (?:with|at)|thanks? (?:you )?for (?:your )?(?:applying|application|applying to|submitting)|(?:we(?:'ve| have)|has been|was) (?:successfully )?received|application (?:received|confirmation|submitted|acknowledg)|do not reply|no-?reply/i;
  async function repliedSince({ email, since } = {}) {
    if (!(await isOn())) return { ok: false, reason: 'not-connected' };
    const t = await token(false).catch(() => '');
    if (!t) return { ok: false, reason: 'not-connected' };
    const addr = String(email || '').trim().toLowerCase();
    if (!/^[^\s@"(){}]+@[^\s@"(){}]+\.[a-z]{2,}$/i.test(addr)) return { ok: false, reason: 'no-address' };
    const after = Math.floor((new Date(since).getTime() || 0) / 1000);
    const q = 'from:' + addr + ' -in:sent' + (after > 0 ? ' after:' + after : '');
    const h = { Authorization: 'Bearer ' + t };
    const list = await fetch(API + '/messages?maxResults=3&q=' + encodeURIComponent(q), { headers: h }).then((r) => r.json()).catch(() => null);
    if (!list || list.error) return { ok: false, reason: 'unreadable' };
    for (const m of (list.messages || [])) {
      const msg = await fetch(API + '/messages/' + m.id + '?format=metadata&metadataHeaders=Subject&metadataHeaders=From', { headers: h }).then((r) => r.json()).catch(() => null);
      if (!msg) continue;
      if (NOT_A_REPLY.test(_header(msg, 'subject') + ' ' + (msg.snippet || ''))) continue;
      // The words too, so a "not the recruiter for this role" reply is told apart.
      return { ok: true, replied: true, at: Number(msg.internalDate) || 0, text: _header(msg, 'subject') + ' ' + (msg.snippet || '') };
    }
    return { ok: true, replied: false };
  }

  // ---- mail about your applications, for who to write to ---------------
  // Read-only, never your own sent mail: sender, subject and the preview
  // line of up to 25 messages matching one search, so a rejection or an
  // interview invitation can be told apart. Nothing is kept but what the
  // caller keeps.
  async function searchMail(query, max) {
    if (!(await isOn())) return { ok: false, reason: 'not-connected', messages: [] };
    const t = await token(false).catch(() => '');
    if (!t) return { ok: false, reason: 'not-connected', messages: [] };
    const h = { Authorization: 'Bearer ' + t };
    const q = String(query || '') + ' -in:sent -from:me';
    const list = await fetch(API + '/messages?maxResults=' + Math.min(25, Number(max) || 10) + '&q=' + encodeURIComponent(q), { headers: h }).then((r) => r.json()).catch(() => null);
    if (!list || list.error) return { ok: false, reason: 'unreadable', messages: [] };
    const messages = [];
    for (const m of (list.messages || [])) {
      const msg = await fetch(API + '/messages/' + m.id + '?format=metadata&metadataHeaders=Subject&metadataHeaders=From', { headers: h }).then((r) => r.json()).catch(() => null);
      if (!msg) continue;
      messages.push({ from: _header(msg, 'from'), subject: _header(msg, 'subject'), snippet: msg.snippet || '', at: Number(msg.internalDate) || 0 });
    }
    return { ok: true, messages };
  }

  const api = { connect, disconnect, isOn, find, extract, findConfirmation, confirmationIn, repliedSince, searchMail, SCOPE };
  global.MailboxCodes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
