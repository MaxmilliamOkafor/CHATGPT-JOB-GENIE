// WHAT ONLY A REAL RUN SHOWS, KEPT WHERE YOU CAN SEE IT.
//
//  1. Gmail: every send (the test to you, and the real one) records Gmail's
//     own answer in the Audit log: the message id, its thread, the SENT
//     label and the files that went. A refusal is recorded with Gmail's
//     error.
//  2. Apollo: a lookup that finds nothing says why in the Audit log, in
//     plain words, and which service found the address when another did.
//  3. Apollo matched the right person but showed no email: their name and
//     the employer's own email format still give an address, for review.
//  4. A site that confirms in its own words: the application form held
//     your file, and after Submit every field is gone on the same site.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const popup = read('popup.js'), fe = read('followup-email.js'), ab = read('apollo-browser.js'), ce = read('contact-enrichment.js'), run = read('followup-runner.js');

console.log('\n  1. GMAIL');
t('the send returns Gmail\'s message id, thread and labels', /return \{ ok: true, id: json && json\.id, threadId: [^}]+labels: \(json && json\.labelIds\) \|\| \[\] \};/.test(fe));
t('the test send records it', /const gmail = await FollowupEmail\.send\(\{\s*to: ctx\.myEmail[\s\S]{0,200}\}\);\s*this\.auditSend\('Test follow-up sent through Gmail'/.test(popup));
t('the real send records it', /const gmail = await FollowupEmail\.send\(\{ to: ctx\.email[^\n]+\n\s*this\.auditSend\('Follow-up sent through Gmail'/.test(popup));
t('the record says whether it is in your Sent folder, with the files', /inSentFolder: labels\.indexOf\('SENT'\) !== -1/.test(popup) && /attachments: \(files \|\| \[\]\)\.map/.test(popup));
t('a failed send is recorded as an error with the reason', /this\.audit\('email', \(test \? 'Test follow-up' : 'Follow-up'\) \+ ' not sent', \{ error:/.test(popup));
// auditSend run for real.
{
  const at = popup.indexOf('  auditSend(');
  const src = popup.slice(at, popup.indexOf('\n  }\n', at) + 4);
  const calls = [];
  const obj = { audit: (...a) => calls.push(a) };
  new Function('obj', 'obj.auditSend = function ' + src.trim().replace(/^auditSend/, '') + ';')(obj);
  obj.auditSend('Follow-up sent through Gmail', 'jane@acme.com', 'Re: Analyst', [{ filename: 'Max_Okafor_CV.docx', base64: 'A'.repeat(4096) }], { id: 'm1', threadId: 't1', labels: ['SENT'] });
  const [area, what, d, level] = calls[0] || [];
  t('...it keeps the id, thread, SENT and the file with its size', area === 'email' && d.gmailMessageId === 'm1' && d.gmailThreadId === 't1' && d.inSentFolder === true && /Max_Okafor_CV\.docx \(3 KB\)/.test(d.attachments[0]) && level === 'success', JSON.stringify(calls[0]));
  obj.auditSend('Follow-up sent through Gmail', 'jane@acme.com', 'Re', [], { id: 'm2', labels: [] });
  t('...and flags a send Gmail did not label SENT', calls[1][3] === 'warning' && calls[1][2].inSentFolder === false);
  t('...never the file contents', !/AAAA/.test(JSON.stringify(calls)));
}

console.log('\n  2. APOLLO, WHEN IT FINDS NOTHING');
t('the lookup records why, in plain words', /JGAudit\.event\('contact', 'Contact lookup found no address', \{ provider: cfg\.provider, reason:[^}]*explained: cfg\.provider === 'apollo-browser' \? this\.apolloLookupMessage\(this\._apolloReason\)/.test(popup));
t('and which service found it when another did', /JGAudit\.event\('contact', 'Contact found by lookup', \{ provider: hit\.provider \|\| cfg\.provider, afterApollo: hit\.afterApollo/.test(popup) && /afterApollo: r\.afterApollo \|\| '',/.test(ce));
t('a changed Apollo layout has its own message', /'apollo-ui-changed': 'Apollo/.test(popup));

console.log('\n  3. THE PERSON FOUND, NO EMAIL SHOWN');
t('Apollo returns the people it matched (name and title only)', /people: results\.length \|\| ctx\._otherFirm \? \[\] : ranked\.slice\(0, 3\)\.map\(p => \(\{ name: p\.name, title: p\.title \|\| '' \}\)\)/.test(ab));
t('never when the people belong to another firm', /ctx\._otherFirm \? \[\]/.test(ab));
t('the lookup passes them on', /people: Array\.isArray\(r\.people\) \? r\.people : \[\]/.test(ce));
t('the popup keeps them, for this job only', /async followupEnrich\(\) \{\s*const info = [^\n]+\n\s*\/\/ Never another job's people\.\n\s*this\._apolloPeople = \[\];/.test(popup));
t('the employer\'s email format is tried with them', /provider === 'apollo-browser'\s*&& !\(this\._apolloPeople \|\| \[\]\)\.length\) return '';\s*return this\.followupFormatEmail\(\);/.test(popup)
  && /for \(const p of \(this\._apolloPeople \|\| \[\]\)\) people\.push\(\{ name: p\.name, title: p\.title \|\| '', source: 'apollo' \}\);/.test(popup));
t('the address built is marked for review, never sent unchecked', /emailSource: 'company-email-format', requiresReview: true/.test(popup));
t('when no format is found, Apollo\'s reason is still shown', /info\.textContent = \(this\._apolloReason \? this\.apolloLookupMessage\(this\._apolloReason\) \+ ' ' : ''\)/.test(popup));
// bestEmail passes Apollo's people through, for real.
{
  global.chrome = { storage: { local: { get: (k, cb) => { const r = {}; if (cb) cb(r); return Promise.resolve(r); }, set: (o, cb) => { if (cb) cb(); return Promise.resolve(); } }, sync: { get: (k, cb) => { if (cb) cb({}); return Promise.resolve({}); } } },
    runtime: { lastError: null, sendMessage: (m, cb) => cb({ ok: true, results: [], source: 'apollo-browser', reason: 'apollo-email-unavailable', people: [{ name: 'Jane Smith', title: 'Talent Acquisition Partner' }] }) } };
  delete require.cache[path.join(DIR, 'contact-enrichment.js')];
  const CE = require(path.join(DIR, 'contact-enrichment.js'));
  const done = CE.bestEmail({ company: 'Acme', title: 'Data Analyst' }, undefined).catch((e) => ({ error: e.message }));
  module.exports = done.then((hit) => {
    t('...bestEmail hands back Jane Smith with the reason', hit && hit.reason === 'apollo-email-unavailable' && hit.people && hit.people[0] && hit.people[0].name === 'Jane Smith', JSON.stringify(hit).slice(0, 300));
  });
}

console.log('\n  4. A SITE THAT CONFIRMS IN ITS OWN WAY');
t('the page reader counts the fields, a held file and errors', /const fields = inputs\.filter/.test(run) && /const fileHeld = inputs\.some/.test(run) && /fields, fileHeld, errors, words:/.test(run));
t('the form must have held your file and had fields first', /if \(frames\.some\(\(f\) => f\.fileHeld\) && fields >= 3\) formSeen = true;/.test(run));
t('then, on the same site: no field, no error, no Apply button, text to read', /formSeen && sameSite && frames\.length && fields === 0 && !advert && !frames\.some\(\(f\) => f\.goesOn\) && !frames\.some\(\(f\) => f\.errors\)/.test(run));
t('seen twice in a row, so a redraw between steps never counts', /if \(\+\+emptied >= 2\) \{/.test(run) && /\} else emptied = 0;/.test(run));
t('it is recorded in the Audit log', /'Application taken as submitted: the form emptied after Submit, on the same site'/.test(run));

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
const tail = () => Promise.resolve(module.exports).then(() => {
  if (JSDOM) {
    const C = require(path.join(DIR, 'application-confirmed.js'));
    const at = run.indexOf('func: (source, strongSource) => {');
    const fnSrc = run.slice(at + 'func: '.length, run.indexOf('    }).then((res)', at));
    const page = (html, file) => {
      const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { runScripts: 'outside-only' });
      // jsdom has no layout: what is not hidden counts as on screen.
      dom.window.Element.prototype.getClientRects = function () { return this.closest('[hidden],[style*="display:none"],[style*="display: none"]') ? [] : [{}]; };
      if (file) {
        const inp = dom.window.document.querySelector('input[type=file]');
        Object.defineProperty(inp, 'files', { value: [new dom.window.File(['x'], 'Max_Okafor_CV.docx')] });
      }
      dom.window.__src = C.SOURCE; dom.window.__strong = C.STRONG_SOURCE;
      return dom.window.eval('(' + fnSrc.replace(/,\s*$/, '') + ')(window.__src, window.__strong)');
    };
    const form = page('<form><label>Name<input></label><label>Email<input type="email"></label><label>Phone<input type="tel"></label><label>CV<input type="file"></label><button type="submit">Submit application</button></form>', true);
    t('the form: 3 fields and your CV held', form.fields === 3 && form.fileHeld === true && form.errors === false, JSON.stringify(form));
    const odd = page('<div class="done"><svg></svg><p>All set, Max. Reference JG-48213. We will be in touch soon.</p></div>');
    t('"All set ... Reference" page: no field, no error, no Apply, text to read', odd.fields === 0 && odd.errors === false && odd.advert === false && odd.words >= 5, JSON.stringify(odd));
    const next = page('<h2>My Experience</h2><label>Job title<input></label><label>Company<input></label><button>Next</button>');
    t('the next step of a form still has fields, so it is not taken as done', next.fields === 2, JSON.stringify(next));
    const bad = page('<form><label>Email<input type="email" aria-invalid="true"></label><div role="alert">This field is required</div></form>');
    t('a form showing an error is not taken as done', bad.errors === true, JSON.stringify(bad));
    const hiddenOnly = page('<form style="display:none"><input><input><input></form><p>Thanks, we have everything we need from you.</p>');
    t('fields that are hidden do not count as a form', hiddenOnly.fields === 0, JSON.stringify(hiddenOnly));
  } else console.log('  SKIP in-page checks: jsdom not installed');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  if (FAIL) process.exitCode = 1;
});
tail();
