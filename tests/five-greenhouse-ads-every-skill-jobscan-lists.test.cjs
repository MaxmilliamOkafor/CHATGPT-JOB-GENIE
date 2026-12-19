// FIVE GREENHOUSE ADS: EVERY SKILL JOBSCAN LISTS (19 Dec 2026, 3.13.56).
//
// First Jobscan scans of the 5-job live test: Scale AI 81, Rubrik 76,
// Tripadvisor 100, Carta 82, Zscaler 90. The gaps: skill names Job Genie did
// not know (Production systems, Data protection, CloudFormation, Postgres,
// Django, KYC, User stories...), "Root cause analysis" where the ad writes
// "root-cause analysis" (Jobscan read 0 of 2), the Rubrik headline cut to
// "Global Solutions Architect" because a misread location held "cloud", and
// "RIGHTS" from the legal footer read as an acronym.
global.window = global; global.self = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); try { require(R + '/aiapply-engine.js'); } catch (e) {}
require(R + '/cv-polish.js');
try { require(R + '/universal-jd-parser.js'); } catch (e) {}
require(R + '/jd-skill-extractor.js');
const fs = require('fs'); const path = require('path');
const P = global.CvPolish; const X = Object.values(global).find((v) => v && v.extractHardSkills);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const F = path.join(__dirname, 'fixtures');
const base = fs.readFileSync(path.join(F, 'max-tailor-base-cv.txt'), 'utf8');
function tailor(jdFile, title, co) {
  const jd = fs.readFileSync(path.join(F, 'jds', jdFile + '.txt'), 'utf8');
  let cv = base.split('\n'); cv[1] = title; cv = cv.join('\n').replace('Dublin, Ireland', 'Lucan, Co. Dublin, Ireland');
  const o = { posting: jd, jobDescription: jd, jobTitle: title, company: co, excluded: [{ term: 'Hiring', covers: ['Recruiting', 'Recruitment', 'Talent Acquisition'] }] };
  cv = P.adPhrases(cv, o).text; cv = P.jobscanFit(cv, o).text;
  return P.lastWordFacts(cv, '', { posting: jd }).cv;
}
const has = (cv, t) => new RegExp('(?:^|[^A-Za-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'i').test(cv);
const words = (cv) => cv.split(/\s+/).filter(Boolean).length;

const sa = tailor('scaleai-senior-applied-ai-engineer', 'Senior Applied AI Engineer', 'Scale AI');
ok(/Root-cause analysis/.test(sa), 'Scale AI: written "Root-cause analysis" as the ad does');
ok(!/root cause analysis/i.test(sa), 'Scale AI: no "root cause analysis" left beside it');
ok(has(sa, 'Production systems'), 'Scale AI: Production systems');

const rb = tailor('rubrik-global-solutions-architect-cloud', 'Global Solutions Architect - Cloud', 'Rubrik');
['Intellectual property', 'Design templates', 'Data protection', 'CloudFormation', 'Honest'].forEach((t) => ok(has(rb, t), 'Rubrik: ' + t));

const ca = tailor('carta-senior-software-engineer-ii', 'Senior Software Engineer II', 'Carta');
['User stories', 'Postgres', 'Django', 'KYC', 'Localization', 'Coach'].forEach((t) => ok(has(ca, t), 'Carta: ' + t));

const zs = tailor('zscaler-sales-engineer-uk', 'Sales Engineer', 'Zscaler');
ok(has(zs, 'Cloud security'), 'Zscaler: Cloud security kept');

[sa, rb, ca, zs].forEach((cv, k) => ok(words(cv) < 1000, 'under 1,000 words (' + k + '): ' + words(cv)));

// The title keeps "- Cloud" whatever the location reads.
ok(P.cleanJobTitle('Global Solutions Architect - Cloud', 'London; Global Solutions Architect - Cloud') === 'Global Solutions Architect - Cloud', 'title kept when the location text holds the title');
ok(P.cleanJobTitle('Global Solutions Architect - Cloud', 'Remote; cloud-first team, London') === 'Global Solutions Architect - Cloud', 'title kept when "cloud" is only a word in the location');
ok(P.cleanJobTitle('Data Analyst - London', 'London, UK') === 'Data Analyst', 'a place still leaves the title');
ok(P.cleanJobTitle('Sales Engineer - UK', 'Remote - UK') === 'Sales Engineer', 'a country still leaves the title');

// "RIGHTS" from a shouted legal line is not a skill.
const rjd = fs.readFileSync(path.join(F, 'jds', 'rubrik-global-solutions-architect-cloud.txt'), 'utf8')
  .replace(/specialized equipment\.\s*\n\s*EEO IS THE LAW\s*\n\s*NOTIFICATION/, 'specialized equipment. EEO IS THE LAW NOTIFICATION');
const hs = JSON.stringify(X.extractHardSkills(rjd, {}));
['RIGHTS', 'LABOR', 'FEDERAL', 'UNDER'].forEach((w) => ok(!hs.includes('"' + w), 'not a skill: ' + w));
['AWS', 'GCP'].forEach((w) => ok(hs.includes('"' + w), 'still a skill: ' + w));

console.log(pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
