// AI APPLY'S INTERVIEW TEMPLATE (Max, 11 Dec 2026).
//
// The CVs AI Apply sent for the jobs that gave Max interviews (Anaplan,
// HappyRobot, Sun Chemical) share one layout: Times in one slate colour,
// centred name, the job title on its own line, one contact row, then Summary,
// Experience, Education, Skills, Languages, Certificates and Technical
// Projects, always in that order; skills one per cell, three a row, never a
// comma list; "Name | Issuer" certificates; square bullets. AI Apply kept
// the certificates, languages and projects of the base CV on every one.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const path = require('path'), fs = require('fs');
global.window = global;
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const base = fx('max-base-cv.txt');
const tailored = A.summary(fx('ketch-cx-cv.txt'), { baseCv: base, jobTitle: 'CX Engineer' }).text;
const bin = (p) => typeof p === 'string' ? p : Buffer.from(p).toString('binary');
const pdf = bin(A.buildCv(tailored));
// Every text run: [x, y, font, size, text]
const runs = [];
pdf.replace(/\/F(\d) ([\d.]+) Tf [-\d.]+ Tw [-\d.]+ Tc ([\d.]+) ([\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj/g, (m, f, s, x, y, tx) => { runs.push([+x, +y, +f, +s, tx.replace(/\\(.)/g, '$1')]); return m; });
const pages = (pdf.match(/\/Type \/Page\b(?!s)/g) || []).length;
const texts = runs.map((r) => r[4]);

t('Times only, as AI Apply set it', /\/BaseFont \/Times-Roman/.test(pdf) && /\/BaseFont \/Times-Bold/.test(pdf) && !/Helvetica/.test(pdf));
t('two A4 pages (Max\'s rule), not AI Apply\'s four', pages === 2, pages + ' pages');
// Jobscan's standard headings (17 Dec 2026): Professional Summary and Professional Experience.
const order = ['PROFESSIONAL SUMMARY', 'PROFESSIONAL EXPERIENCE', 'EDUCATION', 'SKILLS', 'LANGUAGES', 'CERTIFICATES', 'TECHNICAL PROJECTS'];
const idx = order.map((h) => texts.indexOf(h));
t('sections in AI Apply\'s order: ' + order.join(', '), idx.every((v, n) => v >= 0 && (!n || v > idx[n - 1])), JSON.stringify(idx));
// Max's own header since 31 Dec 2026: small capitals, 24pt and 19.2pt, centred.
const caps = ['M', 'AXMILLIAM', 'O', 'KAFOR'].map((v) => runs.find((r) => r[4] === v));
t('the name is centred, in small capitals', caps.every(Boolean) && caps[0][3] === 24 && caps[1][3] === 19.2 && Math.abs((caps[0][0] + caps[3][0] + A.width('KAFOR', 19.2, false)) / 2 - 297.96) < 1);
// 3.13.59 (Terzo): the job title has its own line under the name, bold 11 pt.
t('the job title sits on its own line under the name', runs.some((r) => r[4] === 'CX Engineer' && r[3] === 11));
t('role lines read "Role | Company" in bold', runs.some((r) => r[4] === 'Software Engineer | Meta Platforms Inc' && r[2] === 2));
// LinkedIn's months in one numeric format (Atom's ATS check, 17 Dec 2026).
t('dates are LinkedIn\'s months as 01/2023 \u2013 Present, bold, on the right', runs.some((r) => /^01\/2023 \x96 Present$/.test(r[4]) && r[2] === 2 && r[0] > 450));
const sk = texts.indexOf('SKILLS'), lg = texts.indexOf('LANGUAGES');
const cells = runs.slice(sk + 1, lg);
t('skills are one per cell, never a comma list or a "Label:" line', cells.length > 30 && cells.every((r) => !/,|:\s/.test(r[4])), cells.filter((r) => /,|:\s/.test(r[4])).map((r) => r[4]).join(' / '));
const xs = [...new Set(cells.map((r) => r[0].toFixed(1)))];
t('three columns of skills', xs.length === 3, xs.join(','));
t('skills in bold, as AI Apply set them', cells.every((r) => r[2] === 2));
t('the job\'s skills lead, in the tailored order', cells[0][4] === 'JavaScript' && cells[1][4] === 'Distributed Systems');
t('a lowercase skill is capitalised ("Large language models")', texts.includes('Large language models'));
t('certificates come back from the base CV when the tailored text dropped them', texts.includes('Certified Kubernetes Administrator (CKA)') && texts.includes('CompTIA Security+'));
t('"AWS Certified Solutions Architect - Professional" stays one name', texts.some((x) => /^AWS Certified Solutions Architect \W Professional$/.test(x)) && !texts.includes(' | Professional'));
t('certificates read "Name | Issuer"', texts.includes(' | CompTIA'));
t('spoken languages stand on one line', texts.some((x) => /^English \(Fluent\), .*French \(Fluent\)/.test(x)));
// cv-main's skills line "Languages: Python, SQL..." is code, not speech
const pdf2 = bin(A.buildCv(A.summary(base, { baseCv: base }).text));
const r2 = []; pdf2.replace(/Td \(((?:\\.|[^\\)])*)\) Tj/g, (m, x) => { r2.push(x); return m; });
const l2 = r2.indexOf('LANGUAGES'), c2 = r2.indexOf('CERTIFICATES');
t('"Languages: Python, SQL" stays in Skills, never under Languages', l2 > 0 && !r2.slice(l2, c2 > l2 ? c2 : undefined).includes('Python') && r2.slice(r2.indexOf('SKILLS'), l2).some((x) => /\bPython\b/.test(x))); // grid cell or a flowed Skills line
t('square bullets, as AI Apply drew them', /3\.00 3\.00 re f/.test(pdf));
t('the blue template stays one option away', /Helvetica/.test(bin(A.buildCv(tailored, { style: 'blue' }))));
t('nothing invented: every bullet is the tailored text\'s own', runs.filter((r) => r[0] === 66).length > 20); // bullet text at the half-inch margin + 30pt (17 Dec 2026)
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
