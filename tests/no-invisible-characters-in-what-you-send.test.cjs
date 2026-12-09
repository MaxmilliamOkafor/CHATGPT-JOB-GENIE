// Zero-width spaces, soft hyphens and direction marks from AI output or
// pasted text never reach the CV, the letter or the email: a reader
// cannot see them, but a recruiter's keyword search can ("Py​thon"
// is not "Python"). The Word files carry no hidden metadata at all.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
global.window = global;
const origLog = console.log; console.log = () => {};
require('../docx-generator.js');
console.log = origLog;
globalThis.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } } };
const F = require('../followup-email.js');
const G = global.DocxGenerator;
const HIDDEN = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­   ]/;
const cv = 'Maxmilliam Okafor\nData Engineer\nDublin, Ireland | +353 87 426 1508 | max@x.com\n\nPROFESSIONAL EXPERIENCE\nData Engineer | Acme | Jan 2022 - Present\n- Built Py​thon pipelines on A­WS with Spark⁠ and Kafka streams‎.\n\nSKILLS\nProgramming: Python, SQL﻿';
const r = G.fromCvText(cv, {});
t('the CV is written', r.success);
t('no invisible character reaches the CV', !HIDDEN.test(r.text), r.text);
t('...and the words read whole', /Built Python pipelines on AWS with Spark and Kafka streams\./.test(r.text));
const xml = Buffer.from(r.base64, 'base64').toString('latin1');
t('the Word file has no metadata part (author, app, dates)', !/docProps\//.test(xml));
const L = G.fromCoverLetterText('Dear Jane,\n\nI applied for the Data​ Engineer role at Acme⁠.\n\nKind regards,\nMax', {});
t('no invisible character reaches the letter', L.success && !HIDDEN.test(L.text) && /Data Engineer role at Acme\./.test(L.text), L.text);
const raw = F.buildRaw({ to: 'jane@acme.com', subject: 'Data​ Engineer', body: 'I applied for the Data­ Engineer role.', fromName: 'Max' });
const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
t('no invisible character reaches the email sent from the extension', !HIDDEN.test(decoded) && /I applied for the Data Engineer role\./.test(decoded), decoded.slice(-80));
const url = F.buildComposeUrl({ to: 'jane@acme.com', subject: 'Data​ Engineer', body: 'Spark⁠ role', account: '' });
t('...or the Gmail draft', !HIDDEN.test(decodeURIComponent(url.replace(/\+/g, ' '))));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
