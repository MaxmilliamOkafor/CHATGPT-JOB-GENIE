// Every role of the base CV survives tailoring with its own title and dates
// (11 Dec 2026): the server's Ketch CV dropped "Junior Analyst · Citi
// 08/2017 – 04/2019" and called the Data Analyst job "(Internship)".
const fs = require('fs'); const path = require('path'); global.window = global;
const A = require('../aiapply-format.js');
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const base = fx('max-base-cv.txt'); const ketch = fx('ketch-cx-cv.txt');
let fail = 0; const t = (n, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + n); if (!ok) fail++; };
const o = A.keepSections(ketch, base);
t('Junior Analyst role restored', /\nJunior Analyst\nAugust 2017 - April 2019\n/.test(o));
t('its 3 bullets restored', (o.match(/40 tab Excel|nine stakeholder groups|Trained 24 analysts/g) || []).length === 3);
t('Data Analyst title not "(Internship)"', /\nData Analyst\nMay 2019 - March 2021/.test(o) && !/Internship/.test(o));
t('Junior Analyst comes after Data Analyst', o.indexOf('Junior Analyst') > o.indexOf('Data Analyst\n'));
t('nothing restored twice', A.keepSections(o, base) === o);
t('base CV left as it is', A.keepSections(base, base).split('Citi').length === base.split('Citi').length);
const out = A.buildCv(A.summary(ketch, { baseCv: base, jobTitle: 'CX Engineer' }).text);
const pdf = typeof out === 'string' ? out : Buffer.from(out).toString('latin1');
t('still 2 pages', (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length === 2);
t('two Citi entries, each with its own title', /Data Analyst \| Citi|Data Analyst\)[^]*Citi/.test(pdf) || (pdf.match(/Citi/g) || []).length >= 2);
if (fail) { console.log(fail + ' failed'); process.exit(1); } console.log('all passed');
