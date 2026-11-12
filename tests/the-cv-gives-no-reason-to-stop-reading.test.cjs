// The last pass for the reader: bullets end on a full line, skills in
// labelled lines with every word kept, tool names right, the letter dated
// the way the employer's country writes it.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const P = require(path.join(DIR, 'cv-polish.js'));

// Bullets
const tail = 'Built the reporting pipeline in order to give the finance team the month end figures on a daily basis without the manual rebuild.';
const L0 = P.layout(tail);
const tight = P.tightenBullet(tail, []);
const L1 = P.layout(tight);
t('a bullet ending in a few words is measured as a short tail', L0.lines === 2 && L0.tail < 0.4, JSON.stringify(L0));
t('and tightened to one line by cutting words that say nothing', L1.lines === 1 && /\bto give\b/.test(tight) && /\bdaily\b/.test(tight) && !/in order to|on a daily basis/.test(tight), tight);
const keep = 'Successfully migrated the payments platform to Kubernetes and Terraform across four teams, cutting release time from two weeks to a day.';
t('a job keyword is never cut', P.tightenBullet(keep, ['successfully']).indexOf('Successfully') === 0);
const facts = 'Cut response times for Meta\'s ads delivery platform by running downstream calls in parallel, serving billions of requests daily.';
t('a bullet no cut can fix keeps every fact', P.tightenBullet(facts, []) === facts);
const full = 'Rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn consumer lending portfolio, replacing four sources with a single agreed set of exposure figures and a sign-off the risk committee now uses each month.';
t('a bullet that fills its lines is left alone', P.tightenBullet(full, []) === full);
t('numbers are never changed', /£2\.6bn/.test(P.tightenBullet(full, [])));

// Skills
const cv = ['Max', 'TECHNICAL SKILLS', 'English (fluent), French (fluent), Spanish (advanced), German (advanced) - EU Citizen, Python, Java, TypeScript, C++, SQL, Front End, AWS, Azure, Google Cloud Platform, Kubernetes, Docker, Terraform, Apache Spark, Airflow, Kafka, ETL, Data Pipelines, PyTorch, TensorFlow, Design Leadership, Roadmap, Cross Functional, Leadership', 'PROJECTS', 'DriftGuard Python, Docker, GitHub Action'].join('\n');
const r = P.polishCv(cv, {});
const lines = r.text.split('\n');
const s = lines.slice(lines.indexOf('TECHNICAL SKILLS') + 1, lines.indexOf('PROJECTS'));
t('one long list becomes labelled lines', s.length >= 4 && s.every((l) => /^[A-Z][\w &]+: /.test(l)), JSON.stringify(s));
t('programming first', /^Programming: Python, Java, TypeScript, C\+\+, SQL, Front End$/.test(s[0]), s[0]);
t('spoken languages on their own line', s.some((l) => l === 'Languages: English (fluent), French (fluent), Spanish (advanced), German (advanced)'));
t('the right to work leaves the skills (it is in the header)', !/citizen/i.test(s.join(' ')));
const words = ['Python', 'Java', 'TypeScript', 'C++', 'SQL', 'Front End', 'AWS', 'Azure', 'Google Cloud Platform', 'Kubernetes', 'Docker', 'Terraform', 'Apache Spark', 'Airflow', 'Kafka', 'ETL', 'Data Pipelines', 'PyTorch', 'TensorFlow', 'Design Leadership', 'Roadmap', 'Cross-functional Collaboration', 'Leadership'];
// "Cross Functional", half a phrase from an ad, is written the way a
// person lists the skill (12 Nov).
// "Leadership" beside "Design Leadership" says it twice; the word is
// still on the line for the ATS to find.
t('every skill word is kept for the ATS', words.every((w) => new RegExp('(?:^|[\\s,:])' + w.replace(/[+]/g, '\\+') + '(?=$|[\\s,])').test(s.join(', '))), s.join(' / '));
t('...and none twice', !s.join(', ').split(', ').map((x) => x.replace(/^[^:]+: /, '')).includes('Leadership'));
t('no label over a single item', !s.some((l) => /^[^:]+: [^,]+$/.test(l) && !/^Languages/.test(l)));
t('a tool name is spelt as its makers write it', /GitHub Actions$/.test(r.text));
const already = 'Max\nTECHNICAL SKILLS\nProgramming: Python, SQL\nCloud: AWS\nPROJECTS';
t('skills already in labelled lines are left as they are', P.polishCv(already, {}).text === already);

// The letter
const letter = ['Maxmilliam Okafor', 'Dublin, Ireland  |  maxokafordev@gmail.com  |  +353 087 426 1508', 'https://maxmilliamlabs-ai.web.app', 'Date: October 5, 2026', '', 'Re: Application for Risk Analyst', '', 'Dear Hiring Team,'].join('\n');
const l1 = P.polishLetter(letter, { linkedin: 'https://linkedin.com/in/maxokafor' });
t('the date is written the Irish and British way, with no label', /\n5 October 2026\n/.test(l1), l1);
t('a US employer gets the US way', /\nOctober 5, 2026\n/.test(P.polishLetter(letter, { usStyle: true })));
t('LinkedIn joins the letter\'s header when it was left out', /\nhttps:\/\/linkedin\.com\/in\/maxokafor  \|  https:\/\/maxmilliamlabs-ai\.web\.app\n/.test(l1), l1);
t('and is not added twice', P.polishLetter(l1, { linkedin: 'https://linkedin.com/in/maxokafor' }).split('linkedin.com').length === 2);

// Wired in
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the CV goes through it, with the job\'s keywords kept', /CvPolish\.polishCv\(text, \{ keep: keepWords \}\)/.test(pop) && /const sanitisedCv = polishCv\(/.test(pop));
t('the letter goes through it', /const sanitisedCover = polishLetter\(/.test(pop));
t('it loads in the popup', /<script src="cv-polish\.js"><\/script>/.test(fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8')));
const dg = fs.readFileSync(path.join(DIR, 'docx-generator.js'), 'utf8');
t('the DOCX reads "5 October 2026" as the letter\'s date', /const LETTER_DATE = .*\\d\{1,2\}\\s\+\[A-Za-z\]\+\\s\+\\d\{4\}/.test(dg));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
