// ONLY WHAT AN ATS SCREENS FOR.
//
// Reported on an MSP project manager posting: "8GB RAM", "HD", "PH",
// "PRE", "Express", "Compensation" and "Languages" were listed as
// keywords. None is a skill. They came from the laptop and webcam the
// posting asks you to own, the "PH time" shift line, "PRE-EMPLOYMENT
// medicals", "Please express your interest", the pay line and the
// "Languages:" heading. Now kit, schedules and pay lines are working
// conditions, half of a hyphenated word is never an acronym, and a word
// that is also a skill counts only when its sentence means the skill.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
const J = require(path.join(DIR, 'jd-requirements.js'));

const JD = `IT Project Manager (MSP)

Responsibilities
- Manage multiple concurrent IT projects (Microsoft 365 migrations, SharePoint Online rollouts, Azure migrations, networking upgrades)
- Run customer onboarding for new SMB clients and keep documentation current in IT Glue
- Track time, budgets and tasks in ConnectWise Manage

Requirements
- Hands-on experience with ConnectWise Manage and IT Glue
- Working knowledge of Windows, macOS, networking and security
- PMP, CAPM, Prince 2 or ITIL certification is a plus

Technical Requirements
- Desktop or laptop with at least 8GB RAM and an Intel Core i5 or better
- HD webcam and noise-cancelling headset
- Stable internet connection of at least 25 Mbps
- Must be willing to work US Eastern hours (night shift PH time)

Languages
- English (fluent)

Compensation
- PHP 80,000 to 100,000 monthly, performance management reviews every 6 months
- PRE-EMPLOYMENT medicals covered
- Please express your interest by sending your CV`;
const junk = ['8GB RAM', 'RAM', 'HD', 'PH', 'PRE', 'Express', 'Compensation', 'Languages', 'Performance Management'];
const real = ['ConnectWise Manage', 'IT Glue', 'Microsoft 365', 'SharePoint Online', 'Azure', 'Windows', 'macOS', 'PMP', 'ITIL', 'English'];
const AI = real.concat(junk);
const flat = JD.split('\n').filter((l) => /^-/.test(l.trim())).map((l) => l.replace(/^-\s*/, '') + '.').join(' ');

for (const [name, text] of [['with headings', JD], ['with its headings lost', flat]]) {
  const kept = J.filterAgainstPosting(AI, text).kept;
  const swept = J.extract(text).requirements.map((r) => r.label);
  const both = kept.concat(swept).map((k) => k.toLowerCase());
  const leaked = junk.filter((k) => both.includes(k.toLowerCase()));
  t(name + ': no kit, shift, pay or heading word is a keyword', !leaked.length, leaked.join(', '));
  const lost = real.filter((k) => !both.includes(k.toLowerCase()));
  t(name + ': every real requirement is kept', !lost.length, lost.join(', '));
}

// ---- the same words, used as skills, still count
const has = (text, term) => J.filterAgainstPosting([term], text).kept.length === 1;
t('Express.js on an engineering posting', has('Requirements\n- Build REST APIs in Node.js and Express', 'Express'), 'dropped');
t('compensation planning on an HR posting', has('Responsibilities\n- Lead compensation planning and benchmarking for 400 staff', 'Compensation'), 'dropped');
t('"bilingual" asks for languages', has('Requirements\n- Bilingual in English and French; additional languages a plus', 'Languages'), 'dropped');
t('an IT duty about other people\'s laptops is still the job', J.extract('Responsibilities\n- Provision laptops and configure devices for new starters using Intune').requirements.some((r) => /intune/i.test(r.label)), 'dropped');

t('"deliver fixes on time" is still a requirement', J.extract('Requirements\n- Incident management; you run blameless postmortems and deliver fixes on time').requirements.some((r) => /incident/i.test(r.label)), 'dropped as a time zone');
t('"10TB of logs a day" is the job, not your laptop', J.extract('Requirements\n- Operate Elasticsearch clusters ingesting 10TB of logs a day').requirements.some((r) => /elasticsearch/i.test(r.label)), 'dropped as equipment');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
