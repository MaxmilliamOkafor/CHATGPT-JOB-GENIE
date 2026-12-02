// THE FILE SENT IS THE FILE PREVIEWED (9 Nov). The last pass runs again on
// every preview and every download, on its own output. Three things changed
// between the first run and the second:
//   - the letter lost "That is why I am applying for the X role."
//   - a bullet that already had the posting's word got a second one
//     ("GitHub Actions (CI/CD) pipelines and Prometheus (observability)")
//   - and, on any run, "Introduced GitHub Actions pipelines" put "GitHub"
//     in Skills instead of "GitHub Actions".
// The whole pipeline, as popup.js runs it, now gives the same text on the
// first, second and third run.
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../keyword-taxonomy.js');
const P = require('../cv-polish.js');

const JD = 'Stripe is hiring a Senior Software Engineer to build payments infrastructure. You will design and operate distributed systems in Java and Python on Kubernetes, own services in production, and work with product teams. Requirements: 5+ years of backend engineering, experience with AWS or GCP, strong SQL, CI/CD, and observability. Nice to have: Kafka, Terraform.';
const ASKED = ['Java', 'Python', 'Kubernetes', 'distributed systems', 'AWS', 'GCP', 'SQL', 'CI/CD', 'observability', 'Kafka', 'Terraform'];
const PROFILE = 'Software Engineer at Meta. Built backend services in Python and C++ for ads delivery. PyTorch ranking models. Solutions Architect at Accenture: AWS microservices on Kubernetes, Terraform, Helm, GitHub Actions, Prometheus and Grafana observability. Analyst at Citi: SQL and Python reporting for risk and finance teams.' + ' '.repeat(220);
const CV = ['Maxmilliam Okafor', 'Senior Software Engineer', 'Dublin, Ireland | +353 87 426 1508 | maxokafordev@gmail.com', '',
  'PROFESSIONAL EXPERIENCE', 'Meta \tJanuary 2023 - Present', 'Software Engineer \tDublin, Ireland',
  '•  Cut p99 latency of the ads delivery service by 38% by running downstream calls in parallel in Python and C++.',
  '•  Rewrote an internal diagnostics tool in React and TypeScript, clearing a queue of 140 support tickets.',
  'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  '•  Moved 40 services to AWS microservices on Kubernetes with Terraform and Helm, taking releases from biweekly to daily.',
  '•  Introduced GitHub Actions pipelines and Prometheus and Grafana dashboards, cutting incident detection time from 30 minutes to 4.',
  'Citi \tJune 2017 - March 2021', 'Analyst \tLondon, United Kingdom',
  '•  Built SQL and Python reporting for risk and finance teams, cutting monthly close reporting from 5 days to 2.', '',
  'SKILLS', 'Programming: Python, C++, SQL, Java, TypeScript', 'Cloud & DevOps: AWS, GCP, Kubernetes, Terraform, Helm, Kafka, CI/CD', 'Languages: English'].join('\n');
const LETTER = ['Dear Hiring Manager,', '',
  'I am writing to apply for the Senior Software Engineer role. I bring 8+ years of experience across software engineering, data, AI, and platform delivery.', '',
  'Stripe builds payments infrastructure that millions of businesses rely on.', '',
  'In my current role at Meta, I build and own backend services in Python and C++ for ads delivery, where I improved performance by running downstream calls in parallel.', '',
  'I would welcome the opportunity to bring this experience to your team. Thank you for your time and consideration.', '',
  'Sincerely,', 'Maxmilliam Okafor'].join('\n');

// As prepareDocumentText does it.
function cvPass(cv) {
  let text = P.polishCv(cv, { keep: ASKED, asked: ASKED, profileText: PROFILE, company: 'Stripe' }).text;
  text = P.keywordsAtWork(text, { must: ASKED.slice(0, 4), asked: ASKED, profileText: PROFILE, jobDescription: JD }).text;
  return text;
}
function letterPass(letter, cv) {
  let l = P.polishLetter(letter, { name: 'Maxmilliam Okafor', location: 'Dublin, Ireland', email: 'maxokafordev@gmail.com', phone: '+353 87 426 1508',
    company: 'Stripe', jobTitle: 'Senior Software Engineer', cvText: cv, jobLocation: 'Dublin, Ireland', jobDescription: JD });
  l = P.letterFloor(l, { cvText: cv, jobTitle: 'Senior Software Engineer', company: 'Stripe', jobDescription: JD });
  l = P.openWithThem(l, { company: 'Stripe' });
  l = P.needThenProof(l, { asked: ASKED });
  l = P.availabilityLine(l, { city: 'Dublin', jobCountry: 'Ireland', notice: '' });
  return P.linksWhenAsked(l, { jobDescription: JD, portfolio: '', github: '' });
}

const cv1 = cvPass(CV), cv2 = cvPass(cv1), cv3 = cvPass(cv2);
const l1 = letterPass(LETTER, cv1), l2 = letterPass(l1, cv1), l3 = letterPass(l2, cv1);

test('the CV is the same on the first, second and third run', () => {
  assert.equal(cv2, cv1);
  assert.equal(cv3, cv1);
});

test('the letter is the same on the first, second and third run', () => {
  assert.equal(l2, l1);
  assert.equal(l3, l1);
});

test('the letter still says what it is applying for', () => {
  assert.match(l1, /Stripe builds payments infrastructure[^\n]*That is why I am applying for the Senior Software Engineer role\./);
  assert.match(l3, /That is why I am applying for the Senior Software Engineer role\./);
});

test("a bullet carries the posting's word once, however many runs", () => {
  const bullet = cv3.split('\n').find((l) => /GitHub Actions/.test(l) && /^\s*•/.test(l));
  assert.match(bullet, /GitHub Actions \(CI\/CD\)/);
  assert.equal((bullet.match(/\((?:CI\/CD|observability)\)/gi) || []).length, 1);
});

test('a tool named after the opening verb is read whole', () => {
  const skills = cv1.slice(cv1.indexOf('SKILLS'));
  assert.match(skills, /GitHub Actions/);
  assert.ok(!/GitHub(?! Actions)/.test(skills));
});

test('a vague reason with no employer paragraph is still cut', () => {
  const r = P.polishLetter(['Dear Hiring Manager,', '',
    'I am applying for the Senior Software Engineer role at Stripe. The role caught my attention.', '',
    'At Meta, I cut p99 latency of the ads delivery service by 38%.', '',
    'Kind regards,', 'Maxmilliam Okafor'].join('\n'), { name: 'Maxmilliam Okafor', company: 'Stripe', jobTitle: 'Senior Software Engineer', cvText: CV, jobDescription: JD });
  assert.ok(!/caught my attention/.test(r));
});
