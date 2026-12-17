// WHAT JOBALCHEMY, HIRESUME AND JOBSCAN DO BETTER, ON ANY AD (17 Dec 2026).
//
// Max: "My improve needs to work for different JD's". Tested on fresh ads
// (Samsara Senior Data Engineer: Jobscan 68% before, 79% after):
//  - Jobscan's standard headings, "Professional Summary" and "Professional
//    Experience" (JobAlchemy writes them too);
//  - the headline names the job and the ad's top tools the CV's work shows
//    ("Sr. Data Analyst – Python & Tableau", as Hiresume does);
//  - the ad's own soft skills stay in the PDF (the layout used to drop
//    Creativity, Collaboration, Attention to detail as filler);
//  - the ad's wording for a skill: "version control systems", "public
//    cloud", "growth mindset", never words from legal or benefits lines;
//  - a skill the ad writes one way and the CV the other gets both forms,
//    "Amazon Web Services (AWS)";
//  - the letter opens with the role closest to the job (Citi's data analyst
//    work for a data analyst job, as Hiresume's letter did).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const F = require(path.join(R, 'aiapply-format.js'));
if (typeof P.headlineTools !== 'function') { t('headlineTools exists', false, 'cv-polish.js has no headlineTools'); P.headlineTools = (x) => ({ text: x, tools: [] }); }

const cv = [
  'Maxmilliam Okafor', 'Sr. Data Analyst',
  'Dublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com',
  '', 'PROFESSIONAL SUMMARY',
  'Analyst with 9+ years of experience working with Python, SQL and Tableau across finance and technology.',
  '', 'PROFESSIONAL EXPERIENCE',
  'Meta\tDublin, Ireland', 'Software Engineer', 'Jan 2023 - Present',
  '- Build and own Python and C++ backend services for the ads delivery platform, serving billions of requests daily.',
  '- Delivered ranking model improvements in Python and PyTorch, holding a revenue increase across a four week live test.',
  '',
  'Citi\tDublin, Ireland', 'Data Analyst', 'May 2019 - Mar 2021',
  '- Rebuilt credit risk reporting in SQL and Python, consolidating data sources for daily use by risk and finance teams.',
  '- Built Tableau dashboards for the risk committee, replacing a weekly spreadsheet pack with a daily view.',
  '- Ran the data analysis behind the IFRS 9 staging criteria review across four years of loan performance data.',
  '', 'TECHNICAL SKILLS',
  'Tools & technologies: Python, SQL, Tableau, AWS, PyTorch',
  'Methods & professional skills: Version control (Git), Dashboards',
  '', 'EDUCATION', 'BSc Computer Science, University of Derby',
].join('\n');
const ad = [
  'Sr. Data Analyst',
  'You will build Tableau dashboards and analyse data in Python and Tableau, with SQL and Python every day.',
  'We value creativity, collaboration and attention to detail, and every one of us has a growth mindset.',
  'Experience with version control systems such as Git, and a public cloud such as Amazon Web Services.',
  'We offer flexibility to work from home. Pursuant to the Fair Chance Initiative for Hiring, we consider all applicants.',
].join('\n');

// The headline.
const h = P.headlineTools(cv, { posting: ad, company: 'Acme' });
t('the headline names the job and its top tools', /^Sr\. Data Analyst – (?:Python|Tableau|SQL)(?:, \w+)? & \w+$/m.test(h.text.split('\n')[1]), h.text.split('\n')[1]);
t('headline tools are ones the CV\'s work shows', h.tools.every((x) => /Python|Tableau|SQL/.test(x)), h.tools.join(', '));
t('a headline with "|" or a long one is left alone', P.headlineTools(cv.replace('Sr. Data Analyst', 'Sr. Data Analyst | Dublin'), { posting: ad }).tools.length === 0, '');
t('run twice: the headline is not extended again', P.headlineTools(h.text, { posting: ad }).text === h.text, P.headlineTools(h.text, { posting: ad }).text.split('\n')[1]);

// The ad's wording.
const a = P.adPhrases(cv, { posting: ad, company: 'Acme' });
for (const w of ['Creativity', 'Collaboration', 'Attention to detail', 'Growth mindset', 'Public cloud'])
  t('the ad\'s own words go in: ' + w, a.added.includes(w), a.added.join(' | '));
t('"Version control (Git)" takes the ad\'s "version control systems"', /Version control systems \(Git\)/.test(a.text), a.text);
t('nothing from benefits or legal lines (Flexibility, Initiative)', !a.added.includes('Flexibility') && !a.added.includes('Initiative'), a.added.join(' | '));

// The PDF keeps them, under Jobscan's headings.
const pdf = F.buildCv(a.text);
const plain = pdf.replace(/\\\(/g, '(').replace(/\\\)/g, ')');
t('the PDF keeps the ad\'s soft skills (Creativity, Collaboration)', /\(Creativity\)/.test(plain) && /\(Collaboration\)/.test(plain) && /\(Attention to detail\)/.test(plain), '');
t('the PDF headings are PROFESSIONAL SUMMARY and PROFESSIONAL EXPERIENCE', /\(PROFESSIONAL SUMMARY\)/.test(plain) && /\(PROFESSIONAL EXPERIENCE\)/.test(plain), '');

// Both forms where the ad writes the other one.
const k = P.keywordsAtWork(cv, { asked: ['Amazon Web Services'], jobDescription: ad });
t('"AWS" on the CV, "Amazon Web Services" in the ad: both forms', /Amazon Web Services \(AWS\)|AWS \(Amazon Web Services\)/.test(k.text), k.text);

// The letter leads with the role closest to the job.
const L = F.letter('', { cv, jobTitle: 'Sr. Data Analyst', company: 'Acme', jobDescription: ad }).text;
const first = L.split('\n\n').find((p) => /^(?:In my current role|As an? |At )/.test(p)) || '';
t('a data analyst letter opens with the Citi data analyst work', /^As a Data Analyst at Citi, I /.test(first), L);
t('Meta still follows, as the current role', /In my current role at Meta|Meta/.test(L), L);
const L2 = F.letter('', { cv, jobTitle: 'Backend Engineer', company: 'Acme', jobDescription: 'Build backend services in Python and C++ for billions of requests.' }).text;
t('a backend letter still opens with the current role', /In my current role at Meta/.test(L2.split('\n\n').find((p) => /^(?:In my current role|As an? |At )/.test(p)) || ''), L2);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
