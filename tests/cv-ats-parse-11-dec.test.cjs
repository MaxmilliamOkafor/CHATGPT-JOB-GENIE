// ATS parse check (11 Dec 2026): the default AI Apply layout never repeats a
// role as "Role | Company (continued)" on the next page (a parser reads it as
// a second job with no dates), and the PDF carries a document title.
const fs = require('fs'); const path = require('path'); global.window = global;
const A = require('../aiapply-format.js');
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const base = fx('max-base-cv.txt');
const t0 = A.summary(fx('ketch-cx-cv.txt'), { baseCv: base, jobTitle: 'CX Engineer' }).text;
const out = A.buildCv(t0); const pdf = typeof out === 'string' ? out : Buffer.from(out).toString('latin1');
let fail = 0; const t = (n, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + n); if (!ok) fail++; };
t('no "(continued)" role line', !/continued/i.test(pdf));
t('document title is the name + CV', /\/Title \(Maxmilliam Okafor CV\)/.test(pdf));
t('Info dict linked from trailer', /trailer\s*<<[^>]*\/Info \d+ 0 R/.test(pdf));
t('still 2 pages', (pdf.match(/\/Type \/Page\b/g) || []).length === 2);
if (fail) process.exit(1);
