// WORDS THE EMPLOYER SAYS ABOUT ITSELF ARE NOT SKILLS (22 Dec 2026, 3.13.75).
//
// The Datadog CV's Skills row had words nobody asked for. Measured on 45 of
// Datadog's own ads: "Consistent" on all 45 (the legal line "consistent with
// legal requirements"), "Creativity" on 38 (the office-culture line), and ".NET" on the sales ads
// that say "net-new customers". A real ask for the same word still counts.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const cv = fs.readFileSync(path.join(__dirname, 'fixtures', 'abbyy-live-cv.txt'), 'utf8');
const ROLE = ["What You'll Do:", '- Lead technical evaluations and deliver product demos to customers', '- Work with Account Executives on technical strategy',
  'Who You Are:', '- 5+ years of experience in Sales Engineering', '- Proficient background in public cloud (AWS, Azure, GCP), Kubernetes, observability', '- Strong communication skills'];
const FOOT = ['At Datadog, we place value in our office culture - the relationships and collaboration it builds and the creativity it brings to the table.',
  'About Datadog: ', 'Datadog is the leading observability and security platform for the AI era. It brings data and security into one place, using AI to detect and resolve issues before they impact customers.',
  'Equal Opportunity at Datadog:', 'We also consider qualified applicants regardless of criminal histories, consistent with legal requirements.'];
const skills = (ad, title) => {
  const L = P.jobscanFit(cv, { posting: ad.join('\n'), jobTitle: title, company: 'Datadog', address: 'Dublin' }).text.split('\n');
  const a = L.findIndex((l) => /^(?:TECHNICAL )?SKILLS/i.test(l.trim()));
  return L[a + 1].split(/,\s*/).map((x) => x.trim());
};
test('the legal line and the culture line name no skill', () => {
  const s = skills([...ROLE, ...FOOT], 'Enterprise Sales Engineer');
  for (const w of ['Consistent', 'Creativity']) assert.ok(!s.includes(w), w + ' in: ' + s.join(', '));
  for (const w of ['Observability', 'Sales engineering', 'Technical evaluations']) assert.ok(s.includes(w), 'lost ' + w + ': ' + s.join(', '));
});
test('the same words asked of the candidate still go in', () => {
  const s = skills([...ROLE, '- Creativity and the drive to resolve issues for customers', '- A consistent track record', ...FOOT], 'Enterprise Sales Engineer');
  for (const w of ['Consistent', 'Resolve issues', 'Creativity']) assert.ok(s.includes(w), 'lost ' + w + ': ' + s.join(', '));
});
test('"net-new customers" is not .NET; .NET is', () => {
  const T = global.KeywordTaxonomy;
  const has = (t) => T.sweep('Requirements\n- ' + t, 80).some((h) => h.label === '.NET');
  assert.ok(!has('Engaging and closing net-new customers across small businesses'));
  assert.ok(!has('Grow net revenue and net retention'));
  for (const t of ['Experience with .NET and SQL', 'Experience with C#/.NET services', 'Experience with .NET Core', 'Experience with ASP.NET', 'Experience with dotnet']) assert.ok(has(t), t);
});
test('"GTM segments" is not the product Segment; Segment is', () => {
  assert.ok(!skills([...ROLE, "- Run assessments across some of our largest GTM segments and every segment of the market", ...FOOT], 'Business Value Manager').includes('Segment'));
  assert.ok(skills([...ROLE, '- Experience with analytics tools such as Amplitude, Segment and Mixpanel', ...FOOT], 'Data Analyst').includes('Segment'));
});
test('fraud, export-control and screen-reader notices name no skill', () => {
  const NOTE = ['Stay alert to recruitment fraud.', "Applicants are subject to U.S. export controls and licensing requirements.", 'We ensure all written communication be compatible with screen readers.'];
  const s = skills([...ROLE, ...NOTE], 'Enterprise Sales Engineer');
  for (const w of ['Recruitment', 'Licensing', 'Written communication']) assert.ok(!s.includes(w), w + ' in: ' + s.join(', '));
  const real = skills([...ROLE, '- Own licensing and quoting', '- Written communication', ...NOTE], 'Enterprise Sales Engineer');
  for (const w of ['Licensing', 'Written communication']) assert.ok(real.includes(w), 'lost ' + w + ': ' + real.join(', '));
});
