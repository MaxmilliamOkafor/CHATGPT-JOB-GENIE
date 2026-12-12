// UK English and the 11 Dec 2026 review fixes: spelling, one tense per
// bullet, years at employers (not "9+ years in Kubernetes"), no soft words
// in Skills.
const fs = require('fs'); const path = require('path'); global.window = global;
const A = require('../aiapply-format.js');
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const base = fx('max-base-cv.txt'); const ketch = fx('ketch-cx-cv.txt');
let fail = 0; const t = (n, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + n); if (!ok) fail++; };
const u = A.ukSpell('Prioritizing optimize organization analyzed modeling center Optimizely sizing prize https://a.com/optimize me@x.com');
t('US -> UK spelling', /^Prioritising optimise organisation analysed modelling centre /.test(u));
t('product names, size words, URLs and emails untouched', /Optimizely sizing prize https:\/\/a\.com\/optimize me@x\.com$/.test(u));
const s = A.summary(ketch, { baseCv: base, jobTitle: 'CX Engineer' }).text;
t('years at employers, tools after', /9\+ years of experience at Meta, Solim Health, Accenture and Citi, working with Kubernetes and APIs\./.test(s));
t('one tense in the Meta mentoring bullet', /Mentored two junior engineers[^\n]*and authored the design documents/.test(s));
const pdf = Buffer.from(A.buildCv(s)).toString('latin1');
const izes = (pdf.replace(/siz(?:e|ing)/gi, "").match(/\b\w+iz(?:e|ed|ing|ation)\b/g) || []); if (izes.length) console.log(izes);
t("no -ize spelling in the PDF", !izes.length);
t('soft words out of Skills', !/\((?:Prioriti[sz]ing|Communication|Operational Efficiency|Frontend|Team Building|API)\)/.test(pdf));
t('real tools kept', /\(Kubernetes\)/.test(pdf) && /\(TypeScript\)/.test(pdf));
const L = Buffer.from(A.buildLetter('Dear team,\n\nI optimized the organization of our modeling work.\n\nSincerely,\nMax', { name: 'Max' })).toString('latin1');
t('letter in UK English', /optimised the organisation of our modelling/.test(L));
console.log(fail ? fail + ' failed' : 'all passed'); process.exit(fail ? 1 : 0);
