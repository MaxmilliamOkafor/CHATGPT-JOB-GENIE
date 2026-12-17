// FIVE NEW ADS: LEAD-IN SKILLS AND JOBSCAN'S OWN NAMES (17 Dec 2026, 3.13.42).
//
// Max: "it meant to be on first scan - test 5 new job and make it perfect".
// Five ads never seen before, one Jobscan scan each with 3.13.41: Coinbase
// Data Analytics Engineer 100, Figma Software Engineer AI Product 91,
// Squarespace Senior SWE Business Systems 86, Airtable Senior Solutions
// Consultant 78, MongoDB Associate Solutions Architect 68. The gaps were
// skill phrases whose noun no list knew ("Demand generation", "Sales
// techniques", "Design patterns", "Database programming", "Account-based
// marketing", "Relational database", "Risk assessment", "Effective
// communication", "Business leadership", "Client interaction"), often the
// ad's bold lead-ins; words Jobscan lists (MCP, customer-centric,
// storyteller, brainstorming, supportive, ability to lead, personal
// connections, shipping); and "Azure", which Jobscan only counts as
// "Microsoft Azure". Never from benefits (Mindfulness), never "Marketing"
// from a single passing mention.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const fs = require('fs');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const FX = path.join(__dirname, 'fixtures');
const cv = fs.readFileSync(path.join(FX, 'abbyy-live-cv.txt'), 'utf8');
const jd = (n) => fs.readFileSync(path.join(FX, 'jds', n + '.txt'), 'utf8');
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const skills = (s) => { const L = s.split('\n'); const a = L.findIndex((l) => /^(?:SKILLS|TECHNICAL SKILLS|CORE SKILLS|KEY SKILLS|SKILLS & TOOLS)/i.test(l.trim())); if (a < 0) return ''; let b = a + 1; while (b < L.length && !/^[A-Z][A-Z &/]{3,}$/.test(L[b].trim())) b++; return L.slice(a, b).join('\n'); };
const fit = (ad, title, company) => (typeof P.jobscanFit === 'function' ? P.jobscanFit(cv, { posting: ad, jobTitle: title, company, address: '21 Mount Andrew Crescent, Lucan' }) : { text: cv, changes: [] });
const inCv = (s, w) => new RegExp('(?:^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?![A-Za-z0-9])', 'i').test(s);

const ads = [
  ['mongodb-associate-solutions-architect', 'Associate Solutions Architect', 'MongoDB', ['Demand generation', 'Sales techniques', 'Design patterns', 'Database programming', 'Account-based marketing', 'Effective communication', 'Business leadership', 'Client interaction', 'Supportive']],
  ['figma-swe-ai-product', 'Software Engineer - AI Product', 'Figma', ['MCP', 'Brainstorming', 'Shipping features']],
  ['squarespace-senior-swe-business-systems', 'Senior Software Engineer, Business Systems', 'Squarespace', ['Risk assessment', 'Ability to lead']],
  ['airtable-senior-solutions-consultant', 'Senior Solutions Consultant', 'Airtable', ['Relational database', 'Marketing', 'Customer-centric', 'Storyteller', 'Effective communication']],
  // Second round, five more ads never seen (3.13.42 first scans: Okta 65, Databricks 77, Robinhood 73, Reddit 86, Affirm 80).
  ['okta-senior-solutions-engineer', 'Senior Solutions Engineer, UK&I', 'Okta', ['Product demonstrations', 'Sales presentations', 'LDAP', 'SSL', 'Educate customers', 'Best practice']],
  ['databricks-delivery-solutions-architect', 'Delivery Solutions Architect', 'Databricks', ['Professional services', 'Leadership skills']],
  ['robinhood-swe-trust-safety', 'Software Engineer, Trust & Safety', 'Robinhood', ['Production environment', 'Technical specs', 'Audit trails', 'Dependable']],
  ['reddit-full-stack-swe-signals', 'Full-Stack Software Engineer, Signals', 'Reddit', ['Troubleshoot issues', 'Web applications', 'Instrumentation', 'UI', 'Mentorship']],
  ['affirm-ml-engineer-ii', 'Machine Learning Engineer II (ROA + LTV ML)', 'Affirm', ['Large scale distributed systems', 'Data manipulation', 'Domain knowledge', 'Written and oral communication skills', 'Decision making', 'Persistence', 'Patience']],
  // Third round, five more ads never seen (3.13.42 first scans: Datadog Enterprise CSM 89, GitLab Backend 97, Stripe CSM 85, Samsara AI Engineer 86, Intercom Director of ML Science 100).
  ['datadog-enterprise-csm', 'Enterprise Customer Success Manager - Dublin', 'Datadog', ['Build relationships', 'Advocacy']],
  ['stripe-csm-french', 'Customer Success Manager (French-speaking)', 'Stripe', ['Business reviews', 'Relationship management', 'Bilingual', 'Meticulous', 'Provide guidance']],
  ['samsara-ai-engineer-cs', 'AI Engineer, Customer Success', 'Samsara', ['Technical experience', 'Failure modes', 'Solving problems']],
  ['intercom-director-ml-science', 'Director of ML Science', 'Intercom', ['Manage a team', 'Recruitment']],
  ['gitlab-backend-engineer-python-ai', 'Backend Engineer (Python),AI Engineering: Agent Foundations', 'GitLab', ['Competitive landscape', 'Operational support', 'Ruby on Rails', 'Cross-functional team']],
];
for (const [f, title, co, want] of ads) {
  const r = fit(jd(f), title, co);
  const sk = skills(r.text);
  want.forEach((w) => t(co + ': Skills name "' + w + '"', inCv(sk, w), sk.replace(/\n/g, ' | ').slice(-700)));
  t(co + ': Skills say "Microsoft Azure", not a bare "Azure"', /\bMicrosoft Azure\b/.test(sk) && !/(?:^|[,:]\s*)Azure\s*(?:,|$)/m.test(sk), sk.split('\n')[1]);
  t(co + ': under 1,000 words', words(r.text) < 1000, words(r.text));
  t(co + ': never a benefit as a skill (Mindfulness)', !/\bmindfulness\b/i.test(sk), sk.slice(-200));
  if (!/^(?:Databricks|Okta|GitLab)$/.test(co)) t(co + ': never the employer as a skill', !new RegExp('(?:^|[,:]\\s*)' + co + '(?=\\s*(?:,|$))', 'im').test(sk), co);
  t(co + ': no comma list read as one "... skills" item', !/(?:^|[,:]\s*)[^,:\n]*,\s*and [^,\n]*skills(?=\s*(?:,|$))/m.test(sk), sk.slice(-300));
}
{
  const r = fit(jd('squarespace-senior-swe-business-systems'), 'Senior Software Engineer, Business Systems', 'Squarespace');
  t('Squarespace: one passing "marketing" does not put Marketing on Skills', !/(?:^|[,:]\s*)Marketing(?=\s*(?:,|$))/m.test(skills(r.text)), skills(r.text).slice(-300));
}
{
  // The employer's product the ad is built on (Databricks 12 times) is a skill Jobscan lists.
  const r = fit(jd('databricks-delivery-solutions-architect'), 'Delivery Solutions Architect', 'Databricks');
  t('Databricks ad: Skills name Databricks', /(?:^|[,:]\s*)Databricks(?=\s*(?:,|$))/m.test(skills(r.text)), skills(r.text).slice(0, 300));
  // A second title in the ad's body ("As a Backend Engineer on the team") joins the summary opener.
  const h = fit(jd('robinhood-swe-trust-safety'), 'Software Engineer, Trust & Safety', 'Robinhood');
  t('Robinhood: summary names "Backend Engineer" (Jobscan reads it as the title)', /Backend Engineer with \d/.test(h.text), (h.text.split('\n').find((l) => / with \d+\+? years/.test(l)) || '').slice(0, 120));
  // Never a title he never held: "As a Nurse Manager" stays out.
  const n = fit(jd('reddit-full-stack-swe-signals').replace('Full-Stack Software Engineer', 'Full-Stack Software Engineer\nAs a Nurse Practitioner Manager on the team you will help.'), 'Full-Stack Software Engineer, Signals', 'Reddit');
  t('a title no held role backs stays out of the summary', !/Nurse/.test(n.text), 'Nurse found');
}
{
  // Generic: an ad's bold lead-in label is read as a skill phrase.
  const ad = 'Account Executive\nWe are hiring an Account Executive to grow our customer base across the region and work with product and engineering teams on every deal.\nWhat you will do:\nLead Generation: run outreach to new accounts and partners.\nRisk Assessment: review deals with finance and legal.\nThought Leadership: speak at events and write for our blog.\nBenefits\nMindfulness app subscription';
  const r = fit(ad, 'Account Executive', 'Acme');
  const sk = skills(r.text);
  ['Lead generation', 'Risk assessment', 'Thought leadership'].forEach((w) => t('lead-in "' + w + '" reaches Skills', inCv(sk, w), sk.slice(-400)));
  t('benefit after the Benefits heading stays off', !/mindfulness/i.test(sk), sk.slice(-200));
}
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
