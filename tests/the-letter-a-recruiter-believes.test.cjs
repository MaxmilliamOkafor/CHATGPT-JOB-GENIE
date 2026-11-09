// THE LETTER A RECRUITER BELIEVES (9 Nov). A letter from a typical AI
// template never named the employer, opened on a seven-item tool list,
// said "improved performance" and "a revenue lift" where the CV had 38%
// and 2.1%, and ended paragraphs on claims any candidate could make.
// Each is now fixed from the CV and the posting alone.
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../keyword-taxonomy.js');
const P = require('../cv-polish.js');

const CV = ['Maxmilliam Okafor', 'Senior Software Engineer', 'Dublin, Ireland | maxokafordev@gmail.com',
  'PROFESSIONAL EXPERIENCE', 'Meta \tJanuary 2023 - Present', 'Software Engineer \tDublin, Ireland',
  '•  Cut p99 latency of the ads delivery service by 38% by running downstream calls in parallel in Python and C++.',
  '•  Lifted ads revenue 2.1% in a four-week live test with ranking model features built in PyTorch from advertiser bid history.',
  'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  '•  Moved 40 services to AWS microservices on Kubernetes with Terraform and Helm, taking releases from biweekly to daily.',
  'SKILLS', 'Programming: Python, C++, SQL', 'Cloud & DevOps: AWS, Kubernetes, Terraform, Helm'].join('\n');

const LETTER = ['Dear Hiring Manager,', '',
  'I am writing to apply for the Senior Software Engineer role. I bring 8+ years of experience across software engineering, data, AI, and platform delivery, with deep hands-on expertise in Python, PyTorch, TensorFlow, MLOps, AWS, Kubernetes, and scalable system design.', '',
  'In my current role at Meta, I build and own backend services in Python and C++ for ads delivery at billion-request scale, where I improved performance by running downstream calls in parallel. I also delivered ranking model enhancements in Python and PyTorch using advertiser bid history features, contributing to a revenue lift that held across a four-week live test. Alongside that work, I have strengthened testing, incident response, and production reliability for critical services.', '',
  'Across these roles, I have repeatedly bridged technical and business stakeholders, translated requirements into reliable delivery, and shipped systems that improved speed, quality, and operational outcomes.', '',
  'I would welcome the opportunity to bring this experience to your team.', '',
  'Sincerely,', 'Maxmilliam Okafor'].join('\n');

const OPTS = { name: 'Maxmilliam Okafor', location: 'Dublin, Ireland', email: 'maxokafordev@gmail.com', company: 'Stripe',
  jobTitle: 'Senior Software Engineer', cvText: CV, jobLocation: 'Dublin, Ireland',
  jobDescription: 'Stripe is hiring a Senior Software Engineer to build payments infrastructure in Java and Python with Kubernetes.' };
const out = P.polishLetter(LETTER, OPTS);

test('the opening names the employer, and drops "writing to"', () => {
  assert.match(out, /I am applying for the Senior Software Engineer role at Stripe\./);
  assert.ok(!/writing to apply/.test(out));
});

test("a wall of tools becomes the posting's, topped up only from the CV", () => {
  assert.match(out, /with hands-on expertise in Python, Kubernetes and PyTorch\./);
  assert.ok(!/TensorFlow|MLOps|scalable system design/.test(out));
});

test("a result told without its number takes the CV bullet's own words", () => {
  assert.match(out, /At Meta, I cut p99 latency of the ads delivery service by 38% by running downstream calls in parallel/);
  assert.match(out, /I also lifted ads revenue 2\.1% in a four-week live test/);
  assert.ok(!/improved performance|a revenue lift/.test(out));
});

test('a claim anyone could make goes, if its paragraph keeps a sentence', () => {
  assert.ok(!/strengthened testing, incident response/.test(out));
  // Alone in its paragraph, it stays: a letter never loses a paragraph here.
  assert.match(out, /bridged technical and business stakeholders/);
});

test('"to your team" names the team', () => {
  assert.match(out, /bring this experience to Stripe\./);
});

test('a short list, a named employer and an unmatched result are left alone', () => {
  const plain = ['Dear Hiring Manager,', '',
    'I am applying for the Data Engineer role at Stripe, with experience in Python, SQL and Airflow.', '',
    'At Meta, I rebuilt the overnight reporting run so analysts had numbers by nine.', '',
    'Kind regards,', 'Maxmilliam Okafor'].join('\n');
  const r = P.polishLetter(plain, Object.assign({}, OPTS, { jobTitle: 'Data Engineer' }));
  assert.match(r, /with experience in Python, SQL and Airflow\./);
  assert.match(r, /role at Stripe, with/);
  assert.ok(!/role at Stripe at Stripe/.test(r));
  assert.match(r, /I rebuilt the overnight reporting run so analysts had numbers by nine\./);
});

test('no company known: nothing is invented', () => {
  const r = P.polishLetter(LETTER, Object.assign({}, OPTS, { company: '' }));
  assert.match(r, /the Senior Software Engineer role\./);
  assert.match(r, /to your team\./);
});
