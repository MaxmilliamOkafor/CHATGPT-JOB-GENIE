// "Supported", "Assisted", "Helped", "Responsible for", "Participated in":
// a recruiter discounts a bullet that opens with one. When the tailoring
// weakens a bullet you wrote strongly, your verb comes back (only where the
// sentence still reads); otherwise it is flagged, and weak verbs from your
// own CV are told apart from ones the tailoring added. Never made stronger.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs');
const path = require('path');
const log = console.log; console.log = () => {};
const R = require(path.join(__dirname, '..', 'recruiter-audit.js'));
console.log = log;

const original = ['PROFESSIONAL EXPERIENCE', 'Accenture\tApril 2021 - July 2022', 'Solutions Architect\tLondon, United Kingdom',
  '•  Led the migration from a legacy application to AWS microservices, delivering all 47 services in 11 months.',
  '•  Helped onboard new joiners to the platform team.'].join('\n');
const experience = [{ company: 'Meta', bullets: ['Rewrote the internal campaign diagnostics tool in React and TypeScript, which cleared most of the ticket queue.'] }];
const originals = R._originalBullets(original, experience);
t('your bullets are read from the CV and the profile', originals.length === 3, JSON.stringify(originals));

const cv = ['PROFESSIONAL EXPERIENCE',
  '•  Supported the migration from a legacy application to AWS microservices, delivering all 47 services in 11 months.',
  '•  Helped reduce the ticket queue by rewriting the internal campaign diagnostics tool in React and TypeScript.',
  '•  Helped onboard new joiners to the platform team.',
  '•  Assisted with stakeholder workshops across EMEA.'].join('\n');
const r = R.restoreStrongOpeners(cv, originals);
t('"Supported the migration" gets your "Led" back', /•  Led the migration from a legacy application/.test(r.text) && r.restored.length === 1, r.text);
t('"Helped reduce..." is not rewritten: the sentence would break', /•  Helped reduce the ticket queue/.test(r.text));
t('your own weak bullet is left as you wrote it', /•  Helped onboard new joiners/.test(r.text));
const w = R.weakVerbAudit(r.text, originals).weak;
t('the tailoring\'s weak verbs are flagged as added', w.filter((x) => x.added).map((x) => x.opener).join(',') === 'helped,assisted with', JSON.stringify(w));
t('...and yours as yours', w.filter((x) => !x.added).map((x) => x.opener).join(',') === 'helped');
t('the flag says what your CV said', /^Rewrote the internal campaign diagnostics tool/.test(w.find((x) => x.added).original));
t('"Supported" counts as weak now', R.weakVerbAudit('•  Supported the release team.', []).weak.length === 1);
t('a verb is never made stronger than yours', R.restoreStrongOpeners('•  Supported the onboarding of new joiners to the platform team.', ['Helped onboard new joiners to the platform team.']).restored.length === 0);
t('without your CV nothing is rewritten', R.restoreStrongOpeners(cv, []).text === cv);

// Through the whole audit.
const full = ['Max Okafor', 'Solutions Architect', 'Dublin | max@example.com', '', 'PROFESSIONAL SUMMARY', 'Background in software engineering. Delivered 47 services in 11 months.', '',
  cv, '', 'EDUCATION', 'MSc'].join('\n');
const a = R.runRecruiterAudit({ cvText: full, jdTitle: 'Solutions Architect', jdCompany: 'Acme', originalCV: original, experience, jdText: 'AWS migration.' });
t('the audit gives your verb back', /Led the migration from a legacy application/.test(a.cvText), a.cvText);
t('...says so', a.report.fixes.some((f) => /weak verbs: 1 bullet\(s\) given back your own verb \("Led"\)/.test(f)), JSON.stringify(a.report.fixes));
t('...and flags the ones the tailoring added', a.report.warnings.some((x) => x.kind === 'weak-verbs-added' && x.count === 2), JSON.stringify(a.report.warnings.map((x) => x.kind)));

const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
t('the quality panel names it', /'weak-verbs-added': \(w\) =>/.test(pop) && /Your CV says:/.test(pop));
t('...and escapes your CV text', /renderAuditWarnings\(report\) \{\s*try \{\s*\/\/ CV text is shown below, so it is escaped\.\s*const esc =/.test(pop));

console.log(`weak-verbs-the-tailoring-added: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
