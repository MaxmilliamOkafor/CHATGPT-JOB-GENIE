// A CUSTOMER-FACING AD GETS ITS OWN SKILL WORDS TOO (17 Dec 2026).
//
// Intercom Customer Success Manager on Jobscan: 53% on 3.13.37 (hard and
// soft skill gaps: Product adoption, Operational excellence, Playbooks,
// Digital engagement, Digital content, Data-driven, SaaS, Entrepreneurial,
// Consistent, Confident), 74% here with hard and soft skills all matched.
//  - customer and go-to-market skill words an ad names go on Skills
//    (Max's Jobscan exception: Skills section only, no proof needed);
//  - adjectives Jobscan counts as soft skills are written so they read as
//    skills: "Consistent delivery", "Confident communicator";
//  - "consistent with" (legal wording) is not a skill.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const F = require(path.join(R, 'aiapply-format.js'));

const roles = [];
for (let i = 0; i < 3; i++) roles.push('Company ' + i + '\tDublin, Ireland', 'Analyst', 'Jan 201' + i + ' - Dec 201' + i,
  '- Built Python and SQL reporting for the risk and finance teams, used daily by forty analysts across three regions.',
  '- Ran onboarding sessions for new enterprise customers and wrote the support guides they used.', '');
const cv = ['Max Okafor', 'Customer Success Manager', 'Dublin, Ireland  |  +353 87 000 0000  |  max@example.com', '',
  'PROFESSIONAL SUMMARY', 'Analyst with 9+ years of experience working with customers, Python and SQL.', '',
  'PROFESSIONAL EXPERIENCE', ...roles,
  'SKILLS', 'Tools & technologies: Python, SQL, Tableau',
  'Methods & professional skills: Communication, Leadership'].join('\n');
const ad = ['Customer Success Manager, Scale',
  "You're excited by working at the intersection of AI, product adoption, and operational excellence.",
  'Build engagement strategies and playbooks, leveraging automation, digital content and smart touchpoints.',
  'Scaling onboarding and digital engagement programs. Data-driven mindset. Self-starter, entrepreneurial.',
  '4+ years in a customer-facing role in SaaS. Provide consistent high-impact outcomes.',
  'Not an expert, but confident engaging with customers on technical questions.'].join('\n');

const r = P.adPhrases(cv, { posting: ad, company: 'Intercom' });
const added = (r.added || []).map((x) => x.toLowerCase());
for (const w of ['product adoption', 'operational excellence', 'playbooks', 'digital engagement', 'digital content', 'data-driven', 'saas', 'entrepreneurial', 'consistent delivery', 'confident communicator'])
  t('the ad\'s skill goes in: ' + w, added.includes(w), (r.added || []).join(' | '));
t('they land on the Skills section, not in the bullets', /Methods & professional skills:.*Product adoption/.test(r.text) && !/- .*Product adoption/.test(r.text), r.text.split('\n').slice(-3).join(' / '));
t('nothing is added twice', added.length === new Set(added).size, (r.added || []).join(' | '));

const legal = P.adPhrases(cv, { posting: 'Customer Success Manager\nWe process data consistent with applicable law.\nYou will run onboarding.', company: 'Intercom' });
t('"consistent with" (legal wording) is not a skill', !(legal.added || []).some((x) => /consistent/i.test(x)), (legal.added || []).join(' | '));

// Intercom Principal Product Manager: 52% on 3.13.37, 86% here.
const pmAd = ['Principal Product Manager', 'From SaaS infrastructure to low-code tooling and system architecture.',
  'Technical fluency: comfortable engaging with engineers. Assess feasibility and trade-offs.',
  'Understand customer problems using data analysis and qualitative inputs, through research and direct customer input.',
  'Sharp customer focus: balancing customer needs and business impact; articulate complex customer problems.',
  'Lead a world-class team of engineers, designers, and researchers.'].join('\n');
const pm = P.adPhrases(cv, { posting: pmAd, company: 'Intercom' });
const pmAdded = (pm.added || []).map((x) => x.toLowerCase());
for (const w of ['system architecture', 'technical fluency', 'data analysis', 'feasibility assessment', 'research', 'customer needs', 'customer focus', 'articulate communicator'])
  t('the product ad\'s skill goes in: ' + w, pmAdded.includes(w), (pm.added || []).join(' | '));
const onlyResearchers = P.adPhrases(cv, { posting: 'Product Manager\nWork with engineers, designers and researchers.', company: 'Intercom' });
t('"researchers" (people on the team) is not the skill Research', !(onlyResearchers.added || []).some((x) => /^research$/i.test(x)), (onlyResearchers.added || []).join(' | '));

// Stripe Backend Engineer: 65% on 3.13.37, 95% here.
const beAd = ['Backend Engineer, Core Technology', 'Experience with commonly used data structures and algorithms.',
  'Hands-on experience building large-scale distributed systems and data infrastructure.',
  'Proficiency in one or more programming languages and modern software development practices.',
  'Strong collaboration skills. Technologies like Trino/Presto, Apache Pinot, Hive Metastore, ElasticSearch etc.'].join('\n');
const be = P.adPhrases(cv, { posting: beAd, company: 'Stripe' });
const beAdded = (be.added || []).map((x) => x.toLowerCase());
for (const w of ['distributed systems', 'data structures', 'algorithms', 'software development', 'data infrastructure', 'programming languages', 'collaboration skills'])
  t('the engineering ad\'s skill goes in: ' + w, beAdded.includes(w), (be.added || []).join(' | '));
t('a tool in the ad\'s own casing goes in ("ElasticSearch")', (be.added || []).includes('ElasticSearch'), (be.added || []).join(' | '));

// Intercom Director, Solutions Engineering: 65% on 3.13.37, 79% here.
const saAd = ['Director, Solutions Engineering', '5+ years of pre-sales experience as a Sales Engineer.',
  'Delivering revenue numbers, producing accurate forecasts.', 'Delivery of tailored technical solutions, including PoCs.',
  'Evolve the go-to-market (GTM) approach.', 'A passion to help others, with a willingness to learn whatever it takes.'].join('\n');
const sa = P.adPhrases(cv, { posting: saAd, company: 'Intercom' });
for (const w of ['Pre-sales experience', 'Accurate forecasts', 'Proofs of concept (PoCs)', 'GTM', 'Willingness to learn'])
  t('the solutions ad\'s skill goes in: ' + w, (sa.added || []).includes(w), (sa.added || []).join(' | '));

// THE LETTER: a CSM job opens with the client work, and the job held today
// is still named when a past role leads.
const lcv = ['Max Okafor', 'Customer Success Manager', 'Dublin, Ireland  |  max@example.com', '',
  'PROFESSIONAL EXPERIENCE',
  'Meta\tLondon, UK', 'Software Engineer', 'Jan 2023 - Present',
  '- Delivered ranking model enhancements in Python and PyTorch, achieving a revenue increase during live testing.',
  '- Rebuilt the PySpark pipeline behind impression reporting, cutting the overnight run from six hours to two.', '',
  'Solim Health\tLondon, UK', 'AI Product Manager', 'Aug 2022 - Dec 2022',
  '- Owned the product roadmap and wrote requirements and acceptance criteria for every release.',
  '- Ran weekly reviews with the clinical team and shipped every release on the committed date.', '',
  'Accenture\tLondon, UK', 'Solutions Architect', 'Apr 2021 - Jul 2022',
  '- Acted as technical lead on five pre-sales bids, presenting proposed solutions to client CTOs.',
  '- Ran onboarding workshops for a retail client and their stakeholders, taking adoption from two teams to eleven.', '',
  'EDUCATION', 'Imperial College London', '', 'SKILLS', 'Tools: Python, SQL'].join('\n');
const cl = F.letter('', { cv: lcv, jobTitle: 'Customer Success Manager, Scale', company: 'Intercom', jobDescription: ad });
const paras = String(cl.text || '').split(/\n\s*\n/);
t('the CSM letter opens with the client work (Accenture)', /^As an? Solutions Architect at Accenture/.test(paras[2] || ''), paras[2]);
t('the CSM letter still names the current role', /In my current role at Meta/.test(cl.text || ''), cl.text);
const pl = F.letter('', { cv: lcv, jobTitle: 'Principal Product Manager', company: 'Intercom', jobDescription: pmAd });
const pparas = String(pl.text || '').split(/\n\s*\n/);
t('the PM letter opens with the product role', /^As an AI Product Manager at Solim Health/.test(pparas[2] || ''), pparas[2]);
t('the PM letter still names the current role', /In my current role at Meta/.test(pl.text || ''), pl.text);
const ml = F.letter('', { cv: lcv, jobTitle: 'Machine Learning Engineer', company: 'Intercom', jobDescription: 'Machine Learning Engineer\nPyTorch ranking models.' });
t('an ML letter still opens with the current role', /^In my current role at Meta/.test(String(ml.text || '').split(/\n\s*\n/)[2] || ''), ml.text);

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
