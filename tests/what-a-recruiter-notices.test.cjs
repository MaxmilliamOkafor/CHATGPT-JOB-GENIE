// 4 Dec 2026, Virtu review: a cliché bullet retelling another, Citi bullets
// repeated in an older role, tools on the Professional line, "SIEM (SIEM
// Systems)", and a letter quoting the cliché.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
global.window = global;
require('../keyword-taxonomy.js');
const P = require('../cv-polish.js');
const cv = ['Max', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tDublin', 'Software Engineer', 'January 2023 - Present',
  '- Demonstrated strong understanding of threat management through incident management experience, improving incident response time by authoring incident response documentation and leading reviews of recurring failures.',
  '- Held primary on-call responsibility for two critical services, wrote the incident response documentation the team uses, and led the review that resolved a recurring failure.',
  '', 'Citi\tLondon', 'Data Analyst', 'May 2019 - March 2021',
  '- Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, cutting the month end reporting cycle from nine working days to three.',
  '', 'Citi\tLondon', 'Junior Analyst', 'August 2017 - April 2019',
  '- Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting the month-end reporting cycle from nine working days to three.',
  '', 'TECHNICAL SKILLS', 'Programming: Python', 'Professional: Security Automation, IDS/IPS, SIEM (SIEM Systems), Windows, Communication', '', 'EDUCATION', 'MSc'].join('\n');
const out = P.recruiterFinish(cv);
t('the cliché bullet that retells another goes', !/Demonstrated strong/.test(out) && /Held primary on-call/.test(out), out);
t('a word-for-word copy in an older role goes', (out.match(/40.tab Excel/g) || []).length === 1, out);
t('...and the older role itself stays', /Junior Analyst\nAugust 2017 - April 2019/.test(out), out);
t('tools leave the Professional line', /Professional: Communication/.test(out) && /Security: Security Automation, IDS\/IPS, SIEM/.test(out) && /Operating Systems: Windows/.test(out), out);
t('a bracket that repeats the word goes', !/SIEM \(SIEM/.test(out), out);
t('a cliché bullet with nothing to repeat stays', /Demonstrated strong understanding of Rust/.test(P.recruiterFinish(cv.replace(/- Held primary[^\n]*\n/, '').replace('threat management through incident management experience, improving incident response time by authoring incident response documentation and leading reviews of recurring failures', 'Rust'))), 'dropped');
const letter = 'Dear team,\n\nIn my current role at Meta, I demonstrated strong understanding of threat management through incident management experience, improving incident response time by authoring incident response documentation.\n\nWith hands-on experience in Python, PowerShell and Monitoring, I would bring you someone.\n';
const L = P.letterFinish(letter, out);
t('the letter tells the real bullet instead of the cliché', /I held primary on-call responsibility/.test(L) && !/demonstrated strong/.test(L), L);
t('a practice is not capitalised as a name', /PowerShell and monitoring/.test(L), L);
const pop = require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
t('the popup runs both on every tailoring', /CvPolish\.recruiterFinish\(g\.cv, \{ keep: asked/.test(pop) && /CvPolish\.letterFinish\(g\.coverLetter/.test(pop), 'missing');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
