// "DESCRIBE YOUR EXPERIENCE WITH AWS" AND "IF YES, PLEASE PROVIDE DETAILS"
// ON LINKEDIN, ANSWERED FROM YOUR OWN CV BULLETS (3.13.72).
//
// JobAlchemy answers these with an AI call. Job Genie left them blank on
// LinkedIn Easy Apply, where no tailored CV exists. Now each answer is
// made of the profile's own CV bullets, word for word: a skill question
// only from bullets that name the skill, a role question only from a job
// with that title, nothing found -> left empty. Nothing is invented.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP written details: jsdom not installed'); process.exit(0); }
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const MAX = { first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland', city: 'Dublin', authorized_countries: ['IE'],
  visa_required: false, citizenship: 'EU Citizen',
  skills: [{ name: 'AWS' }, { name: 'Kubernetes' }, { name: 'Python' }],
  professional_experience: [
    { company: 'Meta', title: 'Software Engineer', dateRange: 'January 2023 - Present', bullets: [
      'Build and own Python and C++ backend services for Meta\'s ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel (MLOps) (distributed systems at scale, model serving, latency p99, throughput).',
      'Rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL.'] },
    { company: 'Accenture', title: 'Solutions Architect', dateRange: 'April 2021 - July 2022', bullets: [
      'Built a UK retail client\'s move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months and cutting annual infrastructure cost through right sizing and reserved instances (cost optimisation, FinOps, AWS Well-Architected Framework, serverless Lambda).',
      'Authored the Terraform modules and Helm charts the client continues to operate (multi-account/landing zones).'] },
  ] };

const select = (id, q, opts) => `<div class="field"><label for="${id}">${q} *</label><select id="${id}" required><option value="">Select...</option>${opts.map((o) => `<option>${o}</option>`).join('')}</select></div>`;
const box = (id, q, max) => `<div class="field"><label for="${id}">${q} *</label><textarea id="${id}" required${max ? ` maxlength="${max}"` : ''}></textarea></div>`;

async function fill(html, profile, url) {
  const dom = new JSDOM(`<form>${html}</form>`, { runScripts: 'outside-only', url: url || 'https://www.linkedin.com/jobs/view/1/' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.eval(fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(ROOT, 'written-answers.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, profile, {});
  const out = {}; w.document.querySelectorAll('select,textarea').forEach((el) => { out[el.id] = el.tagName === 'SELECT' ? (el.options[el.selectedIndex] || {}).text : el.value; });
  w.close();
  return out;
}

test('"Describe your experience with AWS" gets the AWS bullet, word for word, keyword tags dropped', async () => {
  const got = await fill(box('a', 'Describe your experience with AWS'), MAX);
  assert.equal(got.a, 'At Accenture, I built a UK retail client\'s move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months and cutting annual infrastructure cost through right sizing and reserved instances.');
});

test('"If you answered yes to the above question, please provide details" after a Yes to a skill question', async () => {
  const got = await fill(select('a', 'Do you have experience with Terraform?', ['Yes', 'No']) + box('b', 'If you answered yes to the above question, please provide details.'), MAX);
  assert.equal(got.a, 'Yes');
  assert.match(got.b, /^At Accenture, I authored the Terraform modules and Helm charts the client continues to operate\.$/);
});

test('a role question answered Yes gets the job with that title and its dates', async () => {
  const got = await fill(select('a', 'Do you have experience as a Solutions Architect?', ['Yes', 'No']) + box('b', 'If yes, please provide details'), MAX);
  assert.equal(got.a, 'Yes');
  assert.match(got.b, /^As Solutions Architect at Accenture \(April 2021 - July 2022\), I built a UK retail client's move/);
});

test('a skill no bullet names is left empty, never answered with unrelated bullets', async () => {
  const got = await fill(box('a', 'Describe your experience with Salesforce'), MAX);
  assert.equal(got.a, '');
});

test('the box limit is kept, at a whole bullet', async () => {
  const got = await fill(box('a', 'Describe your experience with Python', 160), MAX);
  assert.ok(got.a.length <= 160, got.a.length);
  assert.equal(got.a, '');   // the only Python bullet is longer than 160: nothing half-written
});

test('"Is there anything else you would like us to know?" stays empty', async () => {
  const got = await fill(box('a', 'Is there anything else you would like us to know?'), MAX);
  assert.equal(got.a, '');
});

test('off LinkedIn the experience box is left to the tailored-CV composer (unchanged)', async () => {
  const got = await fill(box('a', 'Describe your experience with AWS'), MAX, 'https://job-boards.greenhouse.io/acme/jobs/1');
  assert.equal(got.a, '');
});

test('LinkedIn loads written-answers.js with the Easy Apply filler', () => {
  const bg = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
  assert.match(bg, /LINKEDIN_FILES = \[[^\]]*'written-answers\.js'[^\]]*'linkedin-autofill\.js'\]/);
  assert.match(bg, /LINKEDIN_SCRIPT_ID, \['written-answers\.js', 'linkedin-autofill\.js'\]/);
});
