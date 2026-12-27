// Max, 17 Dec 2026 ("what you recommend" on full employer names): Atom's ATS
// check "Employers are identifiable" failed a bare "Meta", "Accenture" and
// "Citi" (92) and passed the full names (94). Since 27 Dec 2026 they
// carry no comma, full stop or bracket, which a careers site misread. The role lines of every CV style print the full
// name; the summary, bullets and letter keep the short name a person uses,
// and the dates, page count and other employers are unchanged.
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
global.AiApplyFormat = A; try { require(path.join(__dirname, '..', 'aiapply-engine.js')); } catch (e) {}
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) { PASS++; console.log('  ok    ' + name); } else { FAIL++; console.log('  FAIL  ' + name + (info !== undefined ? '\n           >> ' + info : '')); } };
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const JD = rd('fixtures-appian-asc-jd.txt'), CV = rd('fixtures-appian-tailored-cv.txt'), BASE = rd('fixtures-appian-base-cv-excerpt.txt');
const S = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8), baseCv: BASE }).text;
const bin = (x) => typeof x === 'string' ? x : Buffer.from(x).toString('binary');
const tj = (pdf) => (pdf.match(/\((?:\\.|[^\\)])*\) Tj/g) || []).map((m) => m.slice(1, -4)).join('\n');
const pages = (pdf) => (pdf.match(/\/Type\s*\/Page\b/g) || []).length;
for (const style of [undefined, 'blue', 'classic']) {
  const pdf = bin(style ? A.buildCv(S, { style }) : A.buildCv(S));
  const tx = tj(pdf), nm = style || 'default (AI Apply)';
  t(nm + ': Meta role line reads "Meta Platforms Inc"', /Meta Platforms Inc(?![.,])/.test(tx), tx.slice(0, 400));
  t(nm + ': Accenture role line reads "Accenture plc"', /Accenture plc/.test(tx));
  t(nm + ': both Citi roles read "Citigroup Inc"', (tx.match(/Citigroup Inc(?![.,])/g) || []).length === 2, (tx.match(/Citi[^\n]{0,30}/g) || []).join(' | '));
  t(nm + ': Solim Health is left as written', /Solim Health/.test(tx) && !/Solim Health (?:Inc|plc|Ltd)/.test(tx));
  t(nm + ': the full name is never doubled', !/Inc Platforms|Inc,? Inc|Accenture plc plc|\(Citi/.test(tx));
}
const pdf = bin(A.buildCv(S)), tx = tj(pdf);
t('default style stays at 2 pages', pages(pdf) === 2, pages(pdf));
t('the summary keeps the short names', /Meta, Solim Health, Accenture and Citi|at Meta/.test(S) && !/Meta Platforms/.test(S));
t('the role dates are unchanged (01/2023 - Present first)', tx.indexOf('01/2023 \x96 Present') > -1);
t('the CV text handed to the letter keeps "Citi", not "Citigroup"', !/Citigroup/.test(S));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
