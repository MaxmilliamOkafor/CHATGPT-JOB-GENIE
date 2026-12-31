// ATS READ-BACK, 15 DEC 2026 (from ResumeLens). Before a tailored PDF is
// uploaded or emailed, its text layer is read back the way an ATS reads it:
// two pages at most, nothing off the page, name, email, phone (no "+353 087")
// and every role's dates come out, and the sentences come out whole.
const path = require('path'), fs = require('fs');
const R = require(path.join(__dirname, '..', 'pdf-readback.js'));
const F = require(path.join(__dirname, '..', 'aiapply-format.js'));
const T = require(path.join(__dirname, '..', 'text-pdf.js'));
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const who = { name: 'Maxmilliam Okafor', email: 'maxokafordev@gmail.com', phone: '+353 87 426 1508' };

for (const f of ['ketch-cx-cv.txt', 'abbyy-live-cv.txt', 'workday-cv.txt', 'ptc-cv.txt', 'mckesson-cv.txt', 'dell-live-cv.txt']) {
  const r = R.check(F.buildCv(fx(f)), Object.assign({ kind: 'cv', source: fx(f) }, who));
  t('a real tailored CV reads clean: ' + f, r.ok, JSON.stringify(r.problems));
}
const ptc = fx('ptc-cv.txt');
const rb = R.read(F.buildCv(ptc));
t('the name is the first line read', /^MAXMILLIAM\s+OKAFOR$/.test(rb.pages[0].lines[0]), rb.pages[0].lines[0]);
t('a role and its dates read on one line', rb.text.split('\n').some((l) => /Meta/.test(l) && /2023/.test(l) && /Present/.test(l)), '');

t('three pages are caught', R.check(T.buildCv(ptc), Object.assign({ kind: 'cv', source: ptc }, who)).problems.some((p) => p.code === 'pages'), '');
const noContact = fx('lumos-it-security-cv.txt');
const nc = R.check(F.buildCv(noContact), Object.assign({ kind: 'cv', source: noContact }, who)).problems.map((p) => p.code);
t('a CV with no email or phone is caught', nc.includes('email') && nc.includes('phone'), nc.join(','));

const trunk = ptc.replace('+353 87 426 1508', '+353 087 426 1508');
// AI Apply's layout drops the trunk 0 itself; the plain layout keeps what it is given.
t('"+353 087" is caught', R.check(T.buildCv(trunk), Object.assign({ kind: 'cv', source: trunk }, who)).problems.some((p) => p.code === 'phone-trunk'), '');
t('the trunk 0 is taken out', R.fixPhoneTrunk('+353 087 426 1508 | +44 (0)20 7946 0000') === '+353 87 426 1508 | +44 20 7946 0000', R.fixPhoneTrunk('+353 087 426 1508 | +44 (0)20 7946 0000'));
t('a number without a trunk 0 is left alone', R.fixPhoneTrunk('+353 87 426 1508') === '+353 87 426 1508', '');

const lost = ptc.replace(/January 2023 - Present/, 'January 2023 - Present');
const dropDates = R.check(F.buildCv(ptc.replace(/\nJanuary 2023 - Present\n/, '\n')), Object.assign({ kind: 'cv', source: lost }, who));
t('a role whose dates do not come out is caught', dropDates.problems.some((p) => p.code === 'dates'), JSON.stringify(dropDates.problems));

const offPage = '%PDF-1.4\n1 0 obj << /Type /Pages /Kids [2 0 R] /Count 1 >> endobj\n2 0 obj << /Type /Page /MediaBox [0 0 595 842] /Contents 3 0 R >> endobj\n3 0 obj << /Length 9 >>\nstream\nBT /F1 10 Tf 40 800 Td (Maxmilliam Okafor) Tj ET\nBT /F1 10 Tf 683 780 Td (+353 87 426 1508) Tj ET\nendstream\nendobj\n';
t('text placed off the page is caught', R.check(offPage, { kind: 'cv' }).problems.some((p) => p.code === 'off-page'), '');

// best(): AI Apply's layout when clean, the other when it reads better.
const good = R.best(trunk, 'cv', who, [(x) => F.buildCv(x), (x) => T.buildCv(x)]);
t('best() takes AI Apply\'s layout and fixes the phone', good.layout === 0 && good.problems.length === 0, JSON.stringify(good));
const broken = R.best(ptc, 'cv', who, [() => offPage, (x) => F.buildCv(x)]);
t('best() falls back when the first layout reads badly', broken.layout === 1 && broken.problems.length === 0, JSON.stringify(broken.problems));
const letter = 'Dear Hiring Manager,\n\nI am applying for the Senior Software Engineer role at PTC, where my work on Terraform modules and Helm charts would carry straight over to your platform team.\n\nKind regards,\nMaxmilliam Okafor';
const L = R.best(letter, 'cover', who, [(x) => F.buildLetter(x, who), (x) => T.build(x)]);
t('a cover letter reads clean on one page', L.problems.length === 0, JSON.stringify(L.problems));

// Wired in everywhere a PDF is built.
const root = path.join(__dirname, '..');
const popup = fs.readFileSync(path.join(root, 'popup.js'), 'utf8'), content = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
t('the popup reads back before upload and email', /PdfReadback\.best\(sourceText/.test(popup), '');
t('the page reads back its fallback PDFs and the Workday files', (content.match(/PdfReadback\.best\(/g) || []).length === 2, '');
t('loaded in the popup and on job pages', /pdf-readback\.js/.test(fs.readFileSync(path.join(root, 'popup.html'), 'utf8')) && /pdf-readback\.js/.test(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')), '');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
