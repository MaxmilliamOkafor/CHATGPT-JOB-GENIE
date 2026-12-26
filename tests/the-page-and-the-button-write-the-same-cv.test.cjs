// Huawei, 26 Dec 2026, live. The popup kept all 29 bullets, the page 26 and a
// stock phrase; and the popup's run was refused because one quoted sentence of
// the ad was over the service's 500 characters. Made-up person.
global.window = global;
const fs = require('fs'), path = require('path'), test = require('node:test'), assert = require('node:assert');
const R = process.env.JG_DIR || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const C = fs.readFileSync(path.join(R, 'content.js'), 'utf8'), P = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
const AD = 'You will build backend services in Python on AWS and mentor engineers. Requirements: Python, AWS, testing. '.repeat(6);
const own = ['Built Python services on AWS for 2 million users.', 'Held primary on-call for 2 critical services and led the review that ended a monthly failure.', 'Raised automated test coverage with pytest, ending routine rollbacks.', 'Mentored 2 junior engineers and an intern who converted to a permanent role.'];
const profile = { skills: ['Python', 'AWS'], professional_experience: [{ company: 'Globex', title: 'Software Engineer', bullets: own }] };
const model = ['Jane Doe', 'Software Engineer', '', 'PROFESSIONAL SUMMARY', 'Software Engineer with 5+ years of experience at Globex.', '', 'PROFESSIONAL EXPERIENCE', 'Globex\tLondon', 'Software Engineer', 'January 2020 - Present',
  '- Built Python services on AWS for 2 million users.', '- Mentored junior engineers, fostering a culture of knowledge sharing and technical excellence.', '', 'SKILLS', 'Python, AWS'].join('\n');
test('the page runs the engine that keeps your bullets, before the ad words and the length rule', () => {
  const a = C.indexOf('window.AiApplyEngine.tailor(cvTextOut'), b = C.indexOf('CvPolish.adPhrases(cvTextOut'), c = C.indexOf('CvPolish.jobscanFit(cvTextOut');
  assert.ok(a > 0 && a < b && b < c, [a, b, c].join());
});
test('...and that engine puts every bullet back in your words', () => {
  const t = AiApplyEngine.tailor(model, AD, { title: 'Software Engineer', company: 'Acme', profile }).text;
  assert.equal(t.split('\n').filter((l) => /^- /.test(l)).length, 4);
  assert.ok(!/fostering/.test(t)); assert.match(t, /intern who converted/); assert.match(t, /on-call/);
});
test('a long sentence of the ad is cut before it is sent', () => {
  const i = P.indexOf('          screenerCriteria: (() => {'), j = P.indexOf('          })(),', i);
  const long = 'Python '.repeat(120).trim();
  const fn = new Function('window', 'return ' + P.slice(i, j).replace(/^\s*screenerCriteria: /, '') + '          })()');
  const w = { JobMatch: { mustHaves: () => [{ any: ['Python'], evidence: long }] }, JDRequirements: { extract: () => ({ requirements: [{ status: 'preferred', label: 'AWS', evidence: long }] }) } };
  const out = fn.call({ currentJob: { description: AD } }, w);
  assert.equal(out.length, 2);
  for (const c of out) { assert.ok(c.adSays.length <= 500 && c.adSays.length > 300, String(c.adSays.length)); assert.match(c.adSays, /Python$/); }
});
test('"a large language model (LLM)", never "an Large AI Language Model"', () => {
  const cv = model.replace('SKILLS', 'PROJECTS\nNewsDesk\n- Streams news through an Large AI Language Model that extracts sentiment.\n\nSKILLS');
  assert.match(CvPolish.lastChecks(cv, '', { posting: AD, company: 'Acme', maxWords: 1080 }).cv, /through a large language model \(LLM\) that extracts/);
});
test('over the rule, a long project line loses its tail before the CV goes out too long; job bullets never', () => {
  const w = (t) => t.split(/\s+/).filter((x) => /[A-Za-z0-9]/.test(x)).length;
  const J = ['payroll ledger', 'stock count', 'invoice matching', 'claims triage', 'route planning', 'loyalty balance', 'meter reading', 'seating chart', 'appointment list', 'parcel sorting', 'menu costing', 'fleet booking'];
  const V = ['Rebuilt', 'Automated', 'Redesigned', 'Migrated', 'Documented', 'Simplified', 'Tested', 'Scheduled', 'Replaced', 'Measured', 'Mapped', 'Merged'];
  const jb = (k, co) => `- ${V[k]} the ${J[k]} for the ${co} branches, cutting the wait from ${k + 14} hours to ${k + 2} so that the ${J[k].split(' ')[0]} team had its numbers ready each morning before the doors had opened in any of the offices.`;
  const tail = ', then retrains, validates and deploys the replacement without anyone having to step in, writing a short report on what changed and why it did so for the team that owns it to read later.';
  const mk = (n) => ['Jane Doe', 'Software Engineer', '', 'PROFESSIONAL SUMMARY', 'Software Engineer with 5+ years of experience at Globex.', '', 'PROFESSIONAL EXPERIENCE',
    'Globex\tLondon', 'Software Engineer', 'January 2020 - Present', ...J.slice(0, n).map((x, k) => jb(k, 'northern')), '', 'Initech\tLondon', 'Data Analyst', 'May 2016 - December 2019', ...J.slice(0, 12).map((x, k) => jb(k, 'overseas ' + J[(k + 3) % 12].split(' ')[0])), '',
    'PROJECTS', '', 'DriftWatch', 'Python, Docker', '\u2022 Framework that detects data drift in a deployed machine learning model' + tail, '', 'SKILLS', 'Python, AWS'].join('\n');
  const opts = { posting: AD, company: 'Acme', maxWords: 1080 };
  let n = 12; while (n > 3 && w(mk(n)) > 985) n--;
  let cv = mk(n); const pad = 'Tidied the shared folder of notes used by the team at the northern offices';
  while (w(cv) < 985) cv = cv.replace('January 2020 - Present\n', 'January 2020 - Present\n- ' + pad.split(' ').slice(0, Math.min(14, 986 - w(cv))).join(' ') + ' ' + w(cv) + '.\n');
  cv = cv.replace('Python, AWS', 'Python, AWS, Docker, Testing, Mentoring, Backend, Go, Rust, SQL, React, Kafka, Linux, Redis, Helm, Bash, Git, Jira, Perl, Ruby, Scala');
  const r = CvPolish.lastChecks(cv, '', opts).cv;
  assert.ok(w(cv) > 999 && w(r) <= 999, w(cv) + ' -> ' + w(r));
  assert.match(r, /deployed machine learning model\.\n/); assert.equal((r.match(/before the doors had opened/g) || []).length, (cv.match(/before the doors had opened/g) || []).length);
});

require('node:test').test('the page knows where you may work, as the popup does', () => {
  const s = require('fs').readFileSync(require('path').join(process.env.JG_DIR || require('path').join(__dirname, '..'), 'content.js'), 'utf8');
  const at = s.indexOf("for (const k of ['citizenship'");
  require('node:assert').ok(at > 0 && at < s.indexOf('RecruiterAudit.ensureTruthfulLocation(cvTextOut'), 'citizenship and countries reach the page');
  require('node:assert').match(s.slice(at, at + 400), /work_authorized_countries/);
});
