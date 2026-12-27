// Toast and Huawei, 25 Dec 2026, live. The CV was 1,033 words with every
// bullet kept; the letter's opener named Solim Health and then told Meta and
// Accenture, and said "I also" three times; Huawei's title kept "2026 -" and
// "- Permanent". Made-up person.
global.window = global;
const path = require('path'), R = process.env.JG_DIR || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'letter-story.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const P = globalThis.CvPolish;
const words = (t) => t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
const bullets = (t) => t.split('\n').filter((l) => /^- /.test(l));
const AD = 'We need a Software Engineer. You will build backend services on AWS with machine learning and Terraform. '.repeat(6);
const JOBS = ['payroll ledger', 'warehouse stock count', 'supplier invoice matching', 'claims triage', 'route planning', 'loyalty points balance', 'energy meter reading', 'theatre seating chart', 'patient appointment list'];
const DID = ['Rebuilt', 'Automated', 'Redesigned', 'Migrated', 'Documented', 'Simplified', 'Tested', 'Scheduled', 'Replaced'];
const WHO = { Globex: 'northern branches', Umbrella: 'hospital wards', Initech: 'overseas shops' };
const more = (co, n) => Array.from({ length: n }, (x, k) => `- ${DID[k]} the ${JOBS[k]} for the ${WHO[co]}, cutting the wait from ${k + 14} hours to ${k + 2} so that ${['managers', 'drivers', 'nurses', 'buyers', 'clerks', 'planners', 'tellers', 'ushers', 'porters'][k]} had their ${JOBS[k].split(' ').pop()} figures ready each morning before the doors had opened in any of the offices they looked after.`);
const cvOf = (n) => ['Jane Doe', 'Software Engineer', 'London | jane@example.com', '', 'PROFESSIONAL SUMMARY', 'Software Engineer with 7+ years of experience at Globex and Initech, working with AWS.', '',
  'PROFESSIONAL EXPERIENCE',
  'Globex\tLondon', 'Software Engineer', 'January 2023 - Present', '- Build and own Python backend services for the ads platform, serving billions of requests daily.', '- Delivered machine learning ranking improvements in PyTorch that held across a 4-week live test.', ...more('Globex', n), '',
  'Umbrella\tDallas', 'Product Manager', 'August 2022 - December 2022', '- Built the speech analysis service with AWS Transcribe and machine learning for a clinical team of 9.', ...more('Umbrella', n), '',
  'Initech\tLondon', 'Solutions Architect', 'April 2021 - July 2022', '- Moved a retail client to AWS microservices on EKS, delivering 47 services in 11 months.', '- Authored the Terraform modules the client continues to operate, cutting provisioning to a single run.', ...more('Initech', n), '',
  'SKILLS', 'Python, AWS, Terraform, Machine Learning, PyTorch, Fortran, Basket weaving, Origami, Falconry, Juggling, Haskell, Prolog, Erlang, Smalltalk, Pottery, Calligraphy, Beekeeping, Cobol, Pascal, Ada, Lisp, Rexx, Forth, Tcl, Delphi, Simula, Algol, Eiffel, Modula, Oberon'].join('\n');
const LETTER = 'Jane Doe\n\nDear Hooli team,\n\nI am applying for the Software Engineer role at Hooli. It centres on AWS, machine learning and backend services, work I have done at Globex and Umbrella.\n\nIn my current role at Globex, I build and own Python backend services for the ads platform, serving billions of requests daily.\n\nPreviously, at Initech, I authored the Terraform modules the client continues to operate, cutting provisioning to a single run. I also moved a retail client to AWS microservices on EKS, delivering 47 services in 11 months.\n\nAt Globex, I also delivered machine learning ranking improvements in PyTorch that held across a 4-week live test (model monitoring).\n\nI would welcome a conversation about how I can help.\n\nWarm regards,\nJane Doe';
const opts = { posting: AD, company: 'Hooli', maxWords: 1080 };

test('a CV just over the rule comes under 1,000 words with every bullet', () => {
  let n = 1; while (words(cvOf(n)) < 1000) n++;
  let cv = cvOf(n);
  // The checks write a longer summary: a little under the rule here is over it after.
  while (words(cv) > 975) cv = cv.replace(/ before the doors had opened in any of the offices they looked after(?=\.)/, '');
  const r = P.lastChecks(cv, '', opts).cv;
  assert.ok(words(r) <= 999, words(r) + ' words');
  assert.equal(bullets(r).length, bullets(cv).length);
  assert.match(r, /\bTerraform\b/); assert.ok(!/Oberon|Modula/.test(r), r.slice(r.indexOf("SKILLS")));
});
test('a CV far over the rule loses nothing', () => {
  const r = P.lastChecks(cvOf(9), '', opts).cv;
  assert.equal(bullets(r).length, bullets(cvOf(9)).length);
  assert.match(r, /Haskell/);
});
test('the opener names the employers the letter tells about', () => {
  const l = P.lastChecks(cvOf(1), LETTER, opts).letter;
  assert.ok(!/Umbrella/.test(l), l);
  assert.match(l, /centres on AWS, machine learning and backend services, work I have done at Globex and Initech\./);
});
test('"I also" once in the whole letter, however many employers it tells (DOCOsoft, 27 Dec 2026)', () => {
  const l = P.lastChecks(cvOf(1), LETTER, opts).letter;
  assert.ok((l.match(/\bI also\b/g) || []).length <= 1, l);
  assert.ok((l.match(/While there, I/g) || []).length <= 1, l);
  assert.equal(P.lastChecks(cvOf(1), l, opts).letter, l);
});
test('"I also" once per employer, never "also also", and no keyword left in brackets', () => {
  const l = P.lastChecks(cvOf(1), LETTER, opts).letter;
  assert.ok((l.split('\n\n').every((p) => (p.match(/\bI also\b/g) || []).length <= 1)), l);
  assert.ok(!/also also|\(model monitoring\)/.test(l), l);
  assert.match(l, /delivered machine learning ranking improvements/);
});
test('an employer only the opener can prove stays', () => {
  const l = P.lastChecks(cvOf(1), LETTER.replace('AWS, machine learning and backend services', 'Transcribe and AWS'), opts).letter;
  assert.match(l, /Umbrella/);
});
test('the hiring year and the contract type are no part of a title', () => {
  const c = (t) => P.cleanJobTitle(t, '');
  assert.equal(c('2026 - Senior Agentic AI Researcher/Engineer - Permanent'), 'Senior Agentic AI Researcher/Engineer');
  assert.equal(c('2026 Technology Partnership Engineer - Contractor'), 'Technology Partnership Engineer');
  assert.equal(c('Data Engineer (Full-time)'), 'Data Engineer');
  assert.equal(c('Senior Software Engineer – Backend / Fullstack (d/f/m)'), 'Senior Software Engineer – Backend / Fullstack');
  assert.equal(c('Data Engineer (m/w/d)'), 'Data Engineer');
  assert.equal(c('AI Engineer (all genders)'), 'AI Engineer');
  assert.equal(c('Cloud Engineer - f/m/x'), 'Cloud Engineer');
  for (const t of ['Contract Manager', 'Head of Contract', 'Permanent Way Engineer', 'Senior Data Engineer']) assert.equal(c(t), t);
});
