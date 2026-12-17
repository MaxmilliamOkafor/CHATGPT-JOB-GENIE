// ATOM'S ATS CHECK AND FIVE MORE NEW ADS (17 Dec 2026, 3.13.40).
//
// Max ran a tailored CV through Atom's ATS check (atom.jobalchemy.ai) and got
// 87: margins 0.21in, two date formats ("May 2019" reads as a full month name
// beside "Jan 2023"), 25% of bullets with a figure, and a summary ending
// "Brings collaboration, analytics, dagster, growth mindset...". Then 5 more
// ads never seen before, scanned once on Jobscan: OpenAI AI Support Engineer
// 86, Ramp Solutions Lead 92, Datadog Deal Desk Analyst 60, Cloudflare Data
// Scientist 95, Bosch Senior Data Analyst 83; then Notion Security Assurance
// 72, Palantir Backend 89, Cloudflare GTM Data 83 - every gap a literal phrase of
// the ad ("revenue recognition principles", "quoting", "business
// requirements", "critical thinking skills", "troubleshooting").
// Now: half-inch margins, LinkedIn's months as 01/2023, number words as
// numerals in bullets (same facts), no tool or trait in the summary's last
// sentence, and the ad's finance/analyst/science phrases, one-word skills
// and soft-skill phrases on Skills (Max, 17 Dec: no proof needed there).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + String(x).slice(0, 300))); };
const path = require('path');
const fs = require('fs');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const A = require(path.join(R, 'aiapply-format.js'));
const FX = path.join(__dirname, 'fixtures');
const cv = fs.readFileSync(path.join(FX, 'abbyy-live-cv.txt'), 'utf8');
const jd = (f) => fs.readFileSync(path.join(FX, 'jds', f + '.txt'), 'utf8');
const fit = (ad, title, co) => P.jobscanFit(cv, { posting: ad, jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan' });
const skills = (s) => { const i = s.search(/\n(?:TECHNICAL SKILLS|SKILLS)\n/); return i < 0 ? '' : s.slice(i).split(/\n(?:CERTIFICATIONS|PROJECTS|EDUCATION|LANGUAGES)\n/)[0]; };
const has = (s, w) => new RegExp('(?:^|[^A-Za-z])' + w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?![A-Za-z])', 'i').test(s);

// The PDF: half-inch margins on every side, one date format.
const bin = (p) => (typeof p === 'string' ? p : Buffer.from(p).toString('binary'));
const dd = fit(jd('datadog-deal-desk-analyst'), 'Senior Deal Desk Analyst - Dublin', 'Datadog');
const pdf = bin(A.buildCv(dd.text));
const xs = []; const ys = []; let right = 0;
pdf.replace(/([\d.]+) ([\d.]+) Td/g, (m, x, y) => { xs.push(+x); ys.push(+y); return m; });
pdf.replace(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re/g, (m, x, y, w) => { xs.push(+x); right = Math.max(right, +x + +w); return m; });
t('nothing sits closer than 0.5in to the left edge', Math.min(...xs) >= 35.5, Math.min(...xs));
t('nothing runs closer than 0.5in to the right edge', right <= 595.92 - 35.5, right);
t('the top line sits at least 0.5in down', 841.92 - Math.max(...ys) >= 36, 841.92 - Math.max(...ys));
t('the last line sits at least 0.5in up', Math.min(...ys) >= 36, Math.min(...ys));
const pages = (pdf.match(/\/Type \/Page\b/g) || []).length;
t('still 2 pages', pages === 2, pages);
const dates = pdf.match(/\((\d\d\/20\d\d|[A-Z][a-z]{2} 20\d\d) \x96 [^)]*\) Tj/g) || [];
t('role dates read 01/2023 - Present, never "Jan 2023"', dates.length >= 4 && dates.every((d) => /^\(\d\d\//.test(d)), dates.join(' '));
t('"May 2019" is 05/2019', /\(05\/2019 \x96 /.test(pdf), dates.join(' '));

// Figures as numerals, the same facts.
const b = dd.text.split('\n').filter((l) => /^\s*[-•]\s+/.test(l));
const withFig = b.filter((l) => /\d/.test(l)).length;
t('40%+ of bullets carry a figure', withFig / b.length >= 0.4, withFig + '/' + b.length);
t('"two junior engineers" reads "2 junior engineers"', !/\btwo junior\b/i.test(dd.text) && (/\b2 junior\b/.test(dd.text) || !/junior engineers/.test(cv)), b.find((l) => /junior/.test(l)));
t('"one" is never turned into 1', !/\bunder 1\b|\b1 interface\b/.test(dd.text), b.find((l) => /\b1\b/.test(l)));
t('a figure written out stays a figure ("a 2-year backlog")', P.jobscanFit ? /2-year backlog/.test(P.jobscanFit(cv.replace('- ', '- Cleared a two year backlog and '), { posting: jd('datadog-deal-desk-analyst'), jobTitle: 'Analyst', company: 'Datadog' }).text) : false, '');

// The summary's last sentence: no tool, no trait.
const ad2 = 'We build data platforms with Dagster and dbt. You bring a growth mindset, collaboration and analytics. '.repeat(3) + jd('fidelity-data-engineer');
const s2 = fit(ad2, 'Senior Data Engineer', 'Acme').text.split('\n').find((l) => /years of experience/.test(l)) || '';
t('no tool in the "Brings ..." sentence (Dagster stays on Skills)', !/Brings[^.]*\bdagster\b/i.test(s2), s2.slice(-200));
t('no trait in it ("growth mindset")', !/Brings[^.]*mindset/i.test(s2), s2.slice(-200));

// The ad's own phrases, five ads never seen before.
const want = {
  'datadog-deal-desk-analyst': ['Senior Deal Desk Analyst - Dublin', 'Datadog', ['Revenue recognition principles', 'Internal controls', 'Deal pricing', 'Quoting', 'Licensing', 'MS Excel', 'Work cross-functionally', 'Creative problem solver', 'Resolve issues']],
  'bosch-senior-data-analyst': ['Senior Data Analyst / Business Analyst', 'Bosch', ['Business requirements', 'Project methodology', 'Critical thinking skills', 'Ability to work independently', 'Manage multiple projects', 'Positive attitude']],
  'openai-ai-support-engineer': ['AI Support Engineer - Dublin', 'OpenAI', ['Troubleshooting', 'Scripting', 'Emerging technologies', 'Computer engineering', 'Critical thinker', 'Problem solver', 'Identifying opportunities']],
  'ramp-solutions-lead': ['Solutions Lead', 'Ramp', ['Accounting practices', 'Accounting systems', 'Solution design', 'Procurement']],
  'cloudflare-data-scientist': ['Data Scientist', 'Cloudflare', ['Semi-structured data', 'Predictive models', 'Google analytics']],
  // Three more, first scans 72 / 89 / 83 before this pass.
  'notion-security-assurance-analyst': ['Customer Security Assurance Analyst', 'Notion', ['SOC', 'GRC', 'Listening', 'Coachable']],
  'palantir-backend-infrastructure': ['Backend Software Engineer - Infrastructure', 'Palantir', ['Work autonomously', 'Scheduling']],
  'cloudflare-gtm-data-specialist': ['GTM Data Specialist, Consumption & Revenue Operations', 'Cloudflare', ['Territory planning', 'Data integrity', 'Salesforce', 'Billing']],
};
for (const [f, [title, co, words]] of Object.entries(want)) {
  const r = fit(jd(f), title, co);
  const sk = skills(r.text);
  words.forEach((w) => t(co + ': Skills name "' + w + '"', has(sk, w), sk.slice(0, 400)));
  const words2 = r.text.split(/\s+/).filter(Boolean).length;
  t(co + ': under 1,000 words', words2 < 1000, words2);
  t(co + ': never the employer as a skill', !has(sk.replace(/Google Cloud Platform|Google analytics|OpenAI API/gi, ''), co), co);
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
