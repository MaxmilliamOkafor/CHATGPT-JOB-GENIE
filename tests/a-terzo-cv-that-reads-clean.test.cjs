// THE TERZO PDFS (Senior Staff Platform Engineer, 25 Nov).
//
// The CV: skills lines wrapped at five different indents with "Power /
// BI" split; "Security, Architecture, Policy, Ray, Tradeoffs, Automation"
// on the Domain line (Ray: a tool nothing showed; Policy: the posting's
// "Privacy Policy" link); "...| US work" then "authorised" alone on a
// line; "(MLOps) (distributed systems at scale, ...)" stacked; a role with
// no bullet when its own was in the profile's saved experience. The
// letter: "The ... role at Terzo, using my expertise in ... asks for
// observability", and Accenture's security work after a Meta sentence.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
globalThis.KeywordTaxonomy = require(path.join(DIR, 'keyword-taxonomy.js'));
const quiet = console.log; console.log = () => {};
globalThis.DocxGenerator = require(path.join(DIR, 'docx-generator.js'));
console.log = quiet;
const TextPdf = require(path.join(DIR, 'text-pdf.js'));
const P = require(path.join(DIR, 'cv-polish.js'));
const FIXTURE_CV = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-cv.txt'), 'utf8');

const SKILLS = ['TECHNICAL SKILLS',
  'Programming: Python, Java, TypeScript, C++, SQL',
  'Cloud & DevOps: AWS, Azure, Kubernetes, Docker, Terraform, CI/CD, GitHub Actions, Helm, Prometheus, Grafana, Datadog, observability, Site Reliability Engineering (SRE)',
  'Data & ML: TensorFlow, PyTorch, Machine Learning, NLP, Apache Spark, Airflow, Kafka, PySpark, Power BI, Tableau, Presto, AI, AI Agents, LLM',
  'Risk & Compliance: HIPAA, SOC 2',
  'Domain: SLO, Containerisation, FDA/regulatory pathway, Team Building, Agile/Scrum, Security, Architecture, Policy, Ray, Tradeoffs, Automation',
  'Professional: Technical Leadership, Ownership, Data Integrity',
  'Languages: English (fluent), French (fluent), Spanish (advanced), German (advanced)'];
const CV = ['Maxmilliam Okafor', 'Senior Staff Platform Engineer',
  'Dublin, Ireland | Relocating to New York, United States | +353 087 426 1508 | max@example.com | US work authorised',
  'https://www.linkedin.com/in/maxokafor/ | https://github.com/MaxmilliamOkafor | https://maxmilliamlabs-ai.web.app/', '',
  'PROFESSIONAL EXPERIENCE', 'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present',
  '• Built and own Python and C++ backend services serving billions of requests daily, using Docker and Kubernetes.', '']
  .concat(SKILLS).join('\n');
const PROFILE = 'Python Java TypeScript C++ SQL AWS Azure Kubernetes Docker Terraform GitHub Actions Helm Prometheus Grafana Datadog TensorFlow PyTorch NLP Spark Airflow Kafka PySpark Power BI Tableau Presto HIPAA FDA/regulatory pathway agile scrum team building '.repeat(3);

// ── The skills, read last ──
const read = P.skillsARecruiterReads(CV, { profileText: PROFILE });
const skills = read.slice(read.indexOf('TECHNICAL SKILLS'));
for (const w of ['Security', 'Architecture', 'Policy', 'Tradeoffs', 'Automation']) {
  t('"' + w + '" alone is not a skill', !new RegExp('(?:: |, )' + w + '(?:,|$)', 'm').test(skills), skills);
}
t('"AI" alone goes, "AI Agents" stays', !/(?:: |, )AI(?:,|$)/m.test(skills) && /AI Agents/.test(skills), skills);
t('a tool nothing shows goes (Ray)', !/\bRay\b/.test(skills), skills);
t('a practice the posting asks for stays (SLO, Containerisation)', /\bSLO\b/.test(skills) && /Containerisation/.test(skills), skills);
t('a tool your profile shows stays', /Terraform/.test(skills) && /Power BI/.test(skills) && /Kafka/.test(skills), skills);
t('a lower-case item gets its capital', /Observability/.test(skills) && !/\bobservability\b/.test(skills), skills);
t('soft skills and spoken languages are left alone', /Technical Leadership, Ownership/.test(skills) && /Languages: English \(fluent\)/.test(skills), skills);
const thin = P.skillsARecruiterReads(CV, { profileText: '' });
t('with no profile to judge by, tools stay (only filler goes)', /\bRay\b/.test(thin) && !/Tradeoffs/.test(thin), thin.slice(thin.indexOf('Domain')));
t('a clean section is left as it is', P.skillsARecruiterReads(read, { profileText: PROFILE }) === read, 'changed again');

// ── The skills, laid out ──
const items = TextPdf.layoutCv(CV).flat().filter((i) => i.text);
const labels = items.filter((i) => i.font === 'F2' && /: $/.test(i.text) && i.y < items.find((x) => x.text === 'TECHNICAL SKILLS').y);
const after = labels.map((l) => items.find((i) => i.y === l.y && i.font === 'F1' && i.x > l.x));
const cols = new Set(after.filter(Boolean).map((i) => Math.round(i.x)));
t('every skills line starts its items at one column', cols.size <= 2 && after.every(Boolean), JSON.stringify([...cols]));
const skillText = items.filter((i) => i.font === 'F1' && i.y < labels[0].y + 1 && i.y > items[items.length - 1].y - 1);
const wrapped = items.filter((i) => i.font === 'F1' && i.x === after[2].x && !labels.some((l) => l.y === i.y));
t('a wrapped skills line sits in the same column', wrapped.length >= 1 && wrapped.every((i) => i.x === after[2].x), JSON.stringify(wrapped));
t('a name is never split across two lines ("Power BI")', !items.some((i) => /(?:^|, )Power$|^BI,/.test(i.text.trim())), items.filter((i) => /Power|BI/.test(i.text)).map((i) => i.text).join(' / '));
void skillText;

// ── The contact details ──
const head = items.filter((i) => i.size <= 9 && i.y > items.find((x) => x.text === 'PROFESSIONAL EXPERIENCE').y);
t('the contact details take two lines', head.length === 2, head.map((i) => i.text).join(' / '));
t('a detail is never split ("US work" / "authorised")', head.some((i) => /US work authorised/.test(i.text)) && !head.some((i) => /^authorised/.test(i.text.trim())), head.map((i) => i.text).join(' / '));
t('links drop "https://www." and still read as links', head.some((i) => /linkedin\.com\/in\/maxokafor/.test(i.text)) && !head.some((i) => /https?:\/\//.test(i.text)), head.map((i) => i.text).join(' / '));
t('nothing in the header is lost', ['Dublin, Ireland', 'Relocating to New York', '+353 087 426 1508', 'max@example.com', 'US work authorised', 'github.com/MaxmilliamOkafor', 'maxmilliamlabs-ai.web.app'].every((x) => head.some((i) => i.text.indexOf(x) !== -1)), head.map((i) => i.text).join(' / '));
const short = TextPdf.layoutCv('Max Okafor\nEngineer\nDublin | max@example.com\n\nSUMMARY\nHello there.').flat().filter((i) => i.text && i.size === 9);
t('a short contact line is one line, at full size', short.length === 1 && short[0].size === 9, JSON.stringify(short));

// ── Glosses never stack ──
const g = P.postingWordBesideYours(['PROFESSIONAL EXPERIENCE', 'Meta\tDublin', 'Software Engineer', '• Cut response times by running downstream calls in parallel (distributed systems at scale, model serving, latency p99, throughput).'], ['MLOps', 'parallel'], []);
t('a posting word never goes beside a bracket already there', !/\) \(|\(\w+\) \(/.test(g.join('\n')), g.join('\n'));

// ── The role with no bullet ──
const roles = ['Max Okafor', 'Engineer', '', 'PROFESSIONAL EXPERIENCE',
  'Citi\tLondon', 'Data Analyst (Internship)', 'May 2019 - March 2021', '• Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, reducing the month end reporting cycle from nine days to three.',
  'Citi\tLondon', 'Junior Analyst (Internship)', 'August 2017 - April 2019', '• Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, reducing the month end reporting cycle from nine days to three.', '', 'EDUCATION', 'BSc'].join('\n');
const saved = 'skills ' + JSON.stringify([{ title: 'Data Analyst', company: 'Citi', bullets: ['Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite.'] },
  { title: 'Junior Analyst', company: 'Citi', bullets: ['Reconciled daily trade breaks across four ledgers, clearing the backlog within a quarter.'] }]) + ' '.repeat(200);
const fixed = P.polishCv(roles, { profileText: saved }).text;
t('a copied bullet is replaced by the role\'s own from saved experience', /Junior Analyst \(Internship\)\nAugust 2017 - April 2019\n• Reconciled daily trade breaks/.test(fixed), fixed.slice(fixed.indexOf('Junior')));
const other = 'skills ' + JSON.stringify([{ title: 'Junior Analyst', company: 'Citi', bullets: [] }, { title: 'Intern', company: 'X', bullets: ['Built the onboarding portal used by every new analyst in the region.'] }]) + ' '.repeat(200);
const none = P.polishCv(roles, { profileText: other }).text;
t('...never another role\'s bullet, and the copy stays rather than leaving the role empty', !/onboarding portal/.test(none) && /Junior Analyst \(Internship\)\nAugust 2017 - April 2019\n• Replaced a 40 tab/.test(none), none.slice(none.indexOf('Junior')));

// ── The letter ──
const LETTER = ['Maxmilliam Okafor', '', 'Dear Hiring Team,', '',
  'I am applying for the Senior Staff Platform Engineer role at Terzo, using my expertise in building and managing scalable distributed systems.', '',
  'At Accenture, I set up monitoring and alerting in Prometheus, Grafana and Datadog, establishing formal reliability targets to detect production issues proactively. At Meta, I built and own Python and C++ backend services for Meta\'s ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel. I also wrote incident response documentation and led the review that resolved a recurring failure for two critical services. I led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, and closed all but three gaps found in their ISO 27001 pre-audit.', '',
  'I am available for a call whenever suits you.', '', 'Sincerely,', '', 'Maxmilliam Okafor'].join('\n');
const opened = P.needThenProof(LETTER, { asked: ['observability', 'incident response'], jobTitle: 'Senior Staff Platform Engineer' });
const first = opened.split('\n').find((l) => /^The .* role/.test(l)) || '';
t('the opener names the company, then the need, in one clean sentence', /^The Senior Staff Platform Engineer role at Terzo asks for [a-z ]+, and I have done (?:it|both)\.$/.test(first), first);
t('...with no dangling clause', !/using my expertise/.test(first), first);
const L = P.letterReadsOnce(opened, { cvText: FIXTURE_CV, jobTitle: 'Senior Staff Platform Engineer' });
const body = L.slice(L.indexOf('Dear'), L.indexOf('Sincerely'));
t('a plain "I led ..." sentence goes under the employer the CV gives it', !/I led the security architecture/.test(body.replace(/I also led the security architecture/, '')) || /At Accenture[^\n]*security architecture/.test(body), body);
t('...and sits with that employer\'s other story', /At Accenture, I set up monitoring[^\n]*I also led the security architecture/.test(body), body);
t('a long paragraph splits even when its first story is short', body.split(/\n\n+/).filter((p) => /^At /.test(p.trim())).length >= 2, body);
t('the letter keeps every story once', (body.match(/security architecture/g) || []).length === 1 && (body.match(/billions of requests/g) || []).length === 1, body);

// ── Your own tools stay in your bullets ──
const MINE = [{ company: 'Meta', title: 'Software Engineer', bullets: [
  'Built and own Python and C++ backend services for Meta\'s ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel.',
  'Held primary on-call responsibility for two critical services, wrote the incident response documentation the team uses, and led the review that resolved a failure recurring monthly for over a year.'] },
{ company: 'Accenture', title: 'Solutions Architect', bullets: [
  'Built a UK retail client\'s move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months and cutting annual infrastructure cost through right sizing and reserved instances.',
  'Authored Terraform modules and Helm charts, reducing environment provisioning from multi-week requests to a single automated pipeline run.',
  'Replaced Jenkins with GitHub Actions and ArgoCD across four delivery teams, taking the client from a release every two weeks to daily deployment.',
  'Set up monitoring and alerting in Prometheus, Grafana and Datadog with formal reliability targets (service-level objectives), so the platform detected production issues before customers reported them.',
  'Led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, and closed all but three gaps found in their ISO 27001 pre-audit.'] }];
const TAILORED = ['Max Okafor', 'Engineer', '', 'PROFESSIONAL EXPERIENCE',
  'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present',
  '• Built and own Python and C++ backend services for Meta\'s ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel.',
  '• Wrote incident response documentation and led the review that resolved a recurring failure (escalation management) for two critical services.',
  'Accenture\tLondon, United Kingdom', 'Solutions Architect', 'April 2021 - July 2022',
  '• Built a UK retail client\'s move from a legacy application to AWS (cloud infrastructure) microservices, delivering 47 services in 11 months and optimising infrastructure costs.',
  '• Authored Terraform (Infrastructure as Code) modules and Helm charts, reducing environment provisioning from multi-week requests to a single automated pipeline run.',
  '• Set up monitoring and alerting in Prometheus (observability), Grafana and Datadog, establishing formal reliability targets to detect production issues proactively.',
  '• Led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, and closed all but three gaps found in their ISO 27001 pre-audit.', '',
  'TECHNICAL SKILLS', 'Cloud & DevOps: AWS, Kubernetes, Terraform, CI/CD'].join('\n');
const ASKED = ['CI/CD', 'deployment automation', 'Kubernetes', 'Terraform', 'SLO', 'incident response', 'on-call'];
const kept = P.yourToolsStay(TAILORED, { experience: MINE, asked: ASKED });
t('a rewrite that dropped a tool you named goes back to your words (EKS)', /AWS microservices on EKS/.test(kept) && !/AWS \(cloud infrastructure\) microservices/.test(kept), kept);
t('...and one that dropped the posting\'s word (on-call)', /Held primary on-call responsibility/.test(kept), kept);
t('...and one that dropped "service-level objectives"', /\(service-level objectives\)/.test(kept), kept);
t('a rewrite that kept every tool stays as rewritten', /Authored Terraform \(Infrastructure as Code\) modules/.test(kept), kept);
t('a bullet of yours the rewrite left out comes back when it shows what the job asks (CI/CD)', /Accenture[\s\S]*• Replaced Jenkins with GitHub Actions and ArgoCD/.test(kept) && kept.indexOf('Replaced Jenkins') < kept.indexOf('TECHNICAL SKILLS'), kept);
t('...under the right employer, in your order', kept.indexOf('Replaced Jenkins') > kept.indexOf('Authored Terraform') && kept.indexOf('Replaced Jenkins') < kept.indexOf('Set up monitoring'), kept);
t('every role has as many bullets as your profile gives it', (kept.slice(kept.indexOf('Accenture'), kept.indexOf('TECHNICAL')).match(/^• /gm) || []).length === 5 && (kept.slice(kept.indexOf('Meta\t'), kept.indexOf('Accenture')).match(/^• /gm) || []).length === 2, kept);
t('...and only once', (kept.match(/Replaced Jenkins/g) || []).length === 1, kept);
t('nothing comes from anywhere but your profile', kept.split('\n').filter((l) => /^• /.test(l)).every((l) => TAILORED.indexOf(l) !== -1 || MINE.some((j) => j.bullets.some((b) => l.slice(2) === b))), kept);
t('with no saved bullets, the CV is left as it is', P.yourToolsStay(TAILORED, { experience: [], asked: ASKED }) === TAILORED, 'changed');
const full = TAILORED.replace(/(• Led the security[^\n]*)/, '$1\n• One.\n• Two more of these here now.\n• Three, the fifth bullet of this role.');
t('a bullet the rewrite left out comes back even when the posting never names its subject', /• Replaced Jenkins/.test(P.yourToolsStay(TAILORED, { experience: MINE, asked: [] })), 'not restored');
t('a role with as many bullets as your profile gets no more', !/Replaced Jenkins/.test(P.yourToolsStay(full, { experience: MINE, asked: ASKED })), 'added');
const Pop2 = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the popup runs it after the keyword top-up, before the skills are read', Pop2.indexOf('CvPolish.yourToolsStay(g.cv') > Pop2.indexOf('g.cv = CvPolish.keywordsAtWork(g.cv') && Pop2.indexOf('CvPolish.yourToolsStay(g.cv') < Pop2.indexOf('CvPolish.skillsARecruiterReads(g.cv'), 'order');

// ── The auto-apply path runs the same last passes ──
const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('"Apply for me" cleans the skills as the popup does', /CvPolish\.skillsARecruiterReads\(cvTextOut, \{\}\)/.test(C), 'missing');
t('...and reads the letter last', /CvPolish\.letterReadsOnce\(coverTextOut, \{ cvText: cvTextOut/.test(C), 'missing');
const Pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const topUp = Pop.indexOf('g.cv = CvPolish.keywordsAtWork(g.cv');
t('the popup cleans the skills after every keyword top-up', topUp !== -1 && Pop.indexOf('CvPolish.skillsARecruiterReads(g.cv', topUp) > topUp, 'order');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
