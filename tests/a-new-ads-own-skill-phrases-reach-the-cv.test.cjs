// A NEW AD'S OWN SKILL PHRASES REACH THE CV (17 Dec 2026, 3.13.40).
//
// Max: "Test on 5 more new ads". With 3.13.39, five ads never seen before
// scored Cloudflare Data Analyst 100, Palantir Forward Deployed AI Engineer
// 90, Notion Solutions Consultant 89, Fidelity Data Engineer (Workday) 88,
// OpenAI Applied AI Architect 87. Every gap was a skill phrase of the ad
// that no fixed list knew: "integration patterns", "performance tuning",
// "production support", "business case", "workflow software", "solutions
// architecture", "account strategy", "procurement", "confidentiality"...
// jobscanFit now reads the ad's own skill-shaped phrases (a domain word
// then a skill noun: "cloud architecture", "data processing") and puts the
// ones the CV lacks on the Methods row, in the ad's words (Max, 17 Dec: the
// ad's hard and soft skills go on Skills, no proof needed), plus one-word
// skills Jobscan lists (procurement, outreach, demonstrations...).
// Never verbs ("provide analytics"), never hiring boilerplate ("candidate
// privacy"), never the employer, never after the Benefits heading, one form
// of a word, acronyms in capitals. Jobscan after: Fidelity 96, Palantir 100,
// Notion 100, OpenAI 100, Cloudflare 100.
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
const has = (s, w) => new RegExp('(?:^|[,:]\\s*)' + w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?=\\s*(?:,|$))', 'm').test(s);

const fi = fit(jd('fidelity-data-engineer'), 'Data Engineer', 'Fidelity Investments');
const fs1 = skills(fi.text);
t('skills block found', fs1.length > 50, fs1.slice(0, 80));
['Integration patterns', 'Performance tuning', 'Production support', 'Streaming technologies', 'Analytics engineering'].forEach((w) =>
  t('Fidelity Data Engineer: Skills name "' + w + '"', has(fs1, w), fs1.replace(/\n/g, ' | ').slice(0, 600)));
t('Fidelity: acronyms stay capitals ("CI/CD pipelines", "SQL development")', /CI\/CD pipelines/.test(fs1) && /SQL development/.test(fs1) && !/\bCi\/cd|\bSql development/.test(fs1), fs1.replace(/\n/g, ' | '));
t('Fidelity: a skill the taxonomy reads in the ad stays (Platform Engineering)', /Platform Engineering/i.test(fs1), fs1.replace(/\n/g, ' | '));
t('Fidelity: under 1,000 words', words(fi.text) < 1000, words(fi.text));

const no = fit(jd('notion-solutions-consultant'), 'Solutions Consultant, Commercial, UKI', 'Notion');
const ns = skills(no.text);
['Business case', 'Procurement', 'Workflow software', 'Software sales', 'Outreach', 'Troubleshoot'].forEach((w) =>
  t('Notion Solutions Consultant: Skills name "' + w + '"', has(ns, w), ns.replace(/\n/g, ' | ').slice(0, 600)));
t('Notion: no hiring boilerplate ("Recruiting privacy")', !/recruiting privacy/i.test(no.text), '');
t('Notion: never the employer as a skill', !/\bNotion\b/.test(ns), ns.replace(/\n/g, ' | '));

const oa = fit(jd('openai-applied-ai-architect'), 'Applied AI Architect, Digital Natives', 'OpenAI');
const os_ = skills(oa.text);
['Solutions architecture', 'Cloud architecture', 'Account strategy', 'Confidentiality', 'Demonstrations'].forEach((w) =>
  t('OpenAI Applied AI Architect: Skills name "' + w + '"', has(os_, w), os_.replace(/\n/g, ' | ').slice(0, 700)));
t('OpenAI: one form of a word (not both "Technical evaluation" and "...evaluations")', !(/Technical evaluation(?!s)/.test(os_) && /Technical evaluations/.test(os_)), os_.replace(/\n/g, ' | '));
t('OpenAI: "AI strategy", never "Ai strategy"', /AI strategy/.test(os_) && !/\bAi strategy/.test(os_), os_.replace(/\n/g, ' | '));
t('OpenAI: nothing from the privacy notice ("Applicant privacy")', !/applicant privacy|posting compliance/i.test(oa.text), '');

const pa = fit(jd('palantir-fde-ai'), 'Forward Deployed AI Engineer', 'Palantir');
const ps = skills(pa.text);
['Data processing', 'Advanced analytics', 'Analytics tools', 'Ability to collaborate', 'Interacting with customers'].forEach((w) =>
  t('Palantir FDE: Skills name "' + w + '"', has(ps, w), ps.replace(/\n/g, ' | ').slice(0, 600)));

const cf = fit(jd('cloudflare-data-analyst'), 'Data Analyst', 'Cloudflare');
const cs = skills(cf.text);
t('Cloudflare: no verbs as skills ("Provide analytics", "Maintain pipelines", "Influence adoption")', !/provide analytics|maintain pipelines|influence adoption|manage analysis/i.test(cs), cs.replace(/\n/g, ' | '));
t('Cloudflare: no vague words ("Latest tools", "Powerful tools")', !/latest tools|powerful tools/i.test(cs), '');

// Benefits and hiring text are not the job.
const ad2 = 'We are hiring a Data Engineer to build data pipelines and own query optimization for our analytics platform. You will work on integration patterns and production support across teams, with strong SQL and Python and a passion for clean data.\n\nBenefits\nWe offer wellness programs, career development, retirement planning and data privacy training for everyone.';
const b = fit(ad2, 'Data Engineer', 'Acme');
t('phrases after the Benefits heading are not skills ("Retirement planning")', !/retirement planning/i.test(b.text), skills(b.text).replace(/\n/g, ' | '));
t('phrases before it are ("Query optimization")', /Query optimization/i.test(skills(b.text)), skills(b.text).replace(/\n/g, ' | '));

// Every role keeps bullets; nothing new in the work history.
const roles = (s) => { const L = s.split('\n'); const out = []; let r = null; for (const l of L) { if (!/^\s*[-•]/.test(l) && /(?:19|20)\d{2}/.test(l) && l.trim().length < 60) { r = { n: 0 }; out.push(r); } else if (r && /^\s*[-•]\s+/.test(l)) r.n++; } return out; };
for (const [n, r] of [['Fidelity', fi], ['Notion', no], ['OpenAI', oa]]) {
  const rr = roles(r.text);
  const work = rr.filter((x) => x.n > 0);
  t(n + ': every role keeps bullets (5 roles, 2+ each)', work.length >= 5 && work.every((x) => x.n >= 2), JSON.stringify(rr));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
