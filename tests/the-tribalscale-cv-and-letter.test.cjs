// THE FORWARD DEPLOYED FULL STACK CV AND LETTER (TribalScale, 4 Nov).
// Every error found in them, as a rule that holds for any posting:
//   CV:     posting tools written into your bullets (iOS on a back-end
//           bullet, React Native on a web tool); "Front End" listed as a
//           framework; "...dashboards and ending the manual rebuild";
//           "Integrated AI tools by building..."; a reword of your bullet
//           that broke its grammar and added nothing; "+353 087";
//           FLUX Kontext on a role that ended in 2022.
//   Letter: the employer's tagline with a stock line after it; "Mentored
//           two junior engineers..." with no "I"; the job title three
//           times; CV bullets added to a letter that already told your work.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
console.log = quiet;
const RA = global.RecruiterAudit;

console.log('A TOOL IN YOUR BULLET IS ONE YOUR PROFILE NAMES');
{
  const prof = 'Meta back end services for ads delivery in Python, Node.js and C++. Diagnostics tool in React, TypeScript and GraphQL. '.repeat(3);
  t('"iOS" from the posting comes off a back-end bullet',
    P.dropUnnamedTools('Cut response times by running calls in parallel (Python, Node.js, iOS and C++).', prof, ['iOS']) === 'Cut response times by running calls in parallel (Python, Node.js and C++).');
  t('"React Native" comes off a web tool',
    P.dropUnnamedTools('Rebuilt the internal campaign diagnostics tool in React, TypeScript, React Native and GraphQL.', prof, ['React Native']) === 'Rebuilt the internal campaign diagnostics tool in React, TypeScript and GraphQL.');
  const cv = ['PROFESSIONAL EXPERIENCE', 'Meta', '•  Rebuilt the diagnostics tool in React, TypeScript and GraphQL.'].join('\n');
  const w = RA.weaveToolsIntoBullets(cv, ['React Native'], 'Build in React, React Native and GraphQL.', { evidence: prof });
  t('...and the weave never writes one in', w.woven.length === 0 && w.text === cv, JSON.stringify(w.woven));
}

console.log('\nA LINE OF TOOLS HOLDS TOOLS');
{
  const cv = ['Max Okafor', 'Full Stack Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin',
    '•  Rebuilt the diagnostics tool in React and GraphQL.', '', 'TECHNICAL SKILLS', 'Programming: Python, TypeScript',
    'Frameworks: React, GraphQL, Node.js, Front End', 'Domain: Agile, Security', '', 'EDUCATION', 'BSc'].join('\n');
  const out = P.polishCv(cv, {}).text;
  t('"Front End" leaves Frameworks', /^Frameworks: React, GraphQL, Node\.js$/m.test(out), out);
  t('...and keeps its place on the Domain line', /^Domain: Agile, Security, Front End$/m.test(out), out);
}

console.log('\nTHE SENTENCE READS');
{
  t('"...dashboards and ending the manual rebuild" reads "and ended"',
    P.claimPadding('Replaced a 40-tab Excel pack with Power BI and Tableau dashboards and ending the manual rebuild.') === 'Replaced a 40-tab Excel pack with Power BI and Tableau dashboards and ended the manual rebuild.');
  t('...also when the posting duty in front is taken off',
    P.claimPadding('Built and optimized data workflows, ensuring efficient processing by replacing a 40-tab Excel pack with dashboards and ending the manual rebuild.') === 'Replaced a 40-tab Excel pack with dashboards and ended the manual rebuild.');
  t('"Integrated AI tools by building a pipeline" is "Built a pipeline"',
    P.claimPadding('Integrated AI tools by building a speech analysis pipeline that converts patient conversations.') === 'Built a speech analysis pipeline that converts patient conversations.');
  t('"Implemented caching by moving reads to Redis" says what was done and stays',
    P.claimPadding('Implemented caching by moving reads to Redis.') === 'Implemented caching by moving reads to Redis.');
  t('"Led a team building the platform and running its on-call" stays',
    P.claimPadding('Led a team building the platform and running its on-call.') === 'Led a team building the platform and running its on-call.');
}

console.log('\nYOUR WORDING, WHEN THE REWORD ADDED NOTHING');
{
  const mine = ['Architected a UK retailer\'s migration from a legacy application to AWS microservices on EKS, delivering all 47 services in 11 months and cutting annual infrastructure cost through right-sizing and reserved instances.'];
  const cv = ['PROFESSIONAL EXPERIENCE', 'Accenture\tApril 2021 - July 2022',
    '•  Architected a UK retailer\'s migration from a legacy application to 47 AWS microservices on EKS, all delivered within 11 months and cut annual infrastructure cost through right-sizing and reserved instances.', '', 'EDUCATION'].join('\n');
  const r = RA.restoreYourWording(cv, mine, ['AWS', 'Kubernetes']);
  t('the broken reword goes back to your bullet', r.restored.length === 1 && r.text.indexOf(mine[0]) !== -1, r.text);
  const added = cv.replace('reserved instances.', 'reserved instances on Kubernetes.');
  t('a reword that brought a posting keyword in stays', RA.restoreYourWording(added, mine, ['Kubernetes']).restored.length === 0);
  const fig = cv.replace('all delivered within 11 months', 'all delivered within 9 months');
  t('a reword with a different figure is never swapped for yours', RA.restoreYourWording(fig, mine, []).restored.length === 0);
  const src = fs.readFileSync(path.join(DIR, 'recruiter-audit.js'), 'utf8');
  t('the audit runs it on your profile bullets', /const r = restoreYourWording\(outCV, mine, jobKeywords\);/.test(src));
}

console.log('\nTHE PHONE NUMBER (A HELPER; THE DOCUMENTS KEEP THE PARSER FORM)');
{
  t('"+353 087 426 1508" is "+353 87 426 1508"', P.fixPhones('+353 087 426 1508') === '+353 87 426 1508');
  t('"+44 (0)20 7946 0958" is "+44 20 7946 0958"', P.fixPhones('+44 (0)20 7946 0958') === '+44 20 7946 0958');
  t('Italy keeps its 0', P.fixPhones('+39 06 1234 5678') === '+39 06 1234 5678');
  t('Greece "+30 210" is left alone', P.fixPhones('+30 210 1234567') === '+30 210 1234567');
  // The CV and letter keep the trunk zero the DOCX writes on purpose, for
  // the ATS parsers (docx-generator.js normalizePhoneToken).
  const cv = P.polishCv(['Max Okafor', 'Engineer', 'Dublin | +353 087 426 1508 | max@example.com', '', 'EDUCATION', 'BSc'].join('\n'), {}).text;
  t('...but the CV keeps the form the DOCX writes for parsers', /\+353 087 426 1508/.test(cv), cv);
}

console.log('\nA TOOL THAT DID NOT EXIST YET');
{
  const cv = ['PROFESSIONAL EXPERIENCE', 'SolimHealth \tAugust 2022 - December 2022', 'AI Product Manager \tDallas',
    '•  Personalised each screening session by integrating FLUX Kontext with MongoDB.', 'Meta \tJanuary 2023 - Present', '•  Built tools on Claude.',
    'Citigroup \tAugust 2017 - March 2021', '•  Moved the cursor-based pagination to Postgres.', '', 'EDUCATION'].join('\n');
  const f = RA.toolsBeforeTheyExisted(cv);
  t('FLUX Kontext on a role that ended in 2022 is flagged', f.length === 1 && f[0].tool === 'FLUX Kontext' && f[0].year === 2025 && f[0].endYear === 2022 && f[0].role === 'SolimHealth', JSON.stringify(f));
  t('...a current role is never flagged, and an ordinary word ("cursor") is not a tool', !f.some((x) => /Claude|Cursor/i.test(x.tool)));
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('the quality panel says what to correct', /'tool-before-it-existed': \(w\) =>/.test(pop) && /Correct it in your profile/.test(pop));
}

console.log('\nTHE LETTER IN YOUR VOICE');
{
  const L = ['Max Okafor', '', 'Dear Hiring Team,', '',
    'I am applying for the Forward Deployed Full Stack Engineer role at TribalScale. At Meta, I rebuilt the internal campaign diagnostics tool.', '',
    'At SolimHealth, I developed the clinician dashboard. Mentored two junior engineers and an intern who converted to a permanent role.', '',
    'TribalScale is a digital innovation firm that helps organizations adapt and thrive in a rapidly changing world. That is the work I want to be part of as your Forward Deployed Full Stack Engineer.', '',
    'I am authorised to work in the US. I am available for a call about the Forward Deployed Full Stack Engineer role whenever suits you.', '', 'Sincerely,', 'Max Okafor'].join('\n');
  const out = P.polishLetter(L, { name: 'Max Okafor', company: 'TribalScale', jobTitle: 'Forward Deployed Full Stack Engineer' });
  t('the tagline paragraph and its stock line go', !/helps organizations adapt and thrive/.test(out) && !/That is the work I want to be part of/.test(out), out);
  t('"Mentored two junior engineers" reads "I mentored..."', /I mentored two junior engineers/.test(out), out);
  t('the closing line does not name the job a third time', /I am available for a call whenever suits you\./.test(out), out);
  t('a paragraph with your own reason in it stays',
    /Acme sells payroll software\. I spent four years/.test(P.polishLetter(L.replace(/TribalScale is a digital[^\n]+/, 'Acme sells payroll software. I spent four years fixing payroll runs.'), { name: 'Max Okafor', company: 'Acme', jobTitle: 'Payroll Analyst' })));
  t('"Founded in 2010, Acme..." is not given an "I"', !/I founded/.test(P.letterVoice('Dear Team,\n\nFounded in 2010, Acme builds tools.\n\nKind regards,\nMax', {})));
  const cvText = ['PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', '•  Rebuilt the internal campaign diagnostics tool in React.', '•  Cut response times on back end services by running calls in parallel.'].join('\n');
  const thin = ['Dear Hiring Team,', '', 'At Meta, I rebuilt the internal campaign diagnostics tool.', '', 'Kind regards,', 'Max'].join('\n');
  t('a letter that already tells your work is not padded with more CV bullets',
    P.letterFloor(thin, { cvText, jobTitle: 'Engineer', jobDescription: 'back end services response times' }) === thin);
}

console.log('\nTHE SENIOR SOLUTIONS CONSULTANT CV (5 NOV): YOUR BULLETS BACK');
{
  const mine = ['Brought the overnight impression reporting run down from six hours to under one by rebuilding the PySpark and Presto pipeline, so the data now arrives before the reporting team\'s deadline.',
    'Gave risk and finance a single agreed set of daily exposure figures by rebuilding the credit risk reporting suite in SQL and Python, replacing four conflicting sources.',
    'Developed the clinician dashboard in React and TypeScript, including a TensorFlow.js avatar that runs cognitive screenings in the browser.',
    'Met every regulatory deadline after three late submissions in a single year by automating the daily regulatory data feed (Airflow, SQL Server).',
    'Cut response times on backend services by running downstream calls in parallel rather than in sequence (Python, C++).'];
  const cv = ['PROFESSIONAL EXPERIENCE', 'Meta', '•  Reported team\'s deadline.', '•  Replaced four conflicting sources.',
    '•  Included a TensorFlow.js avatar that runs cognitive screenings in the browser.',
    '•  Showed outstanding organizational and time management skills by meeting every regulatory deadline after three late submissions in a single year by automating the daily regulatory data feed (Airflow, SQL Server).',
    '•  Cut response times on backend services by running downstream calls in parallel (Python, C++).', '', 'EDUCATION'].join('\n');
  const r = RA.repairCutAndStitchedBullets(cv, mine, 'Outstanding organizational and time management skills.');
  t('"Reported team\'s deadline." is your bullet again', r.text.indexOf(mine[0]) !== -1, r.text);
  t('"Replaced four conflicting sources." too', r.text.indexOf(mine[1]) !== -1, r.text);
  t('"Included a TensorFlow.js avatar..." too', r.text.indexOf(mine[2]) !== -1, r.text);
  t('the posting\'s "Showed outstanding organizational..." in front of your work comes off', r.text.indexOf(mine[3]) !== -1 && !/Showed outstanding/.test(r.text), r.text);
  t('a fair shortening of your bullet is left alone', /Cut response times on backend services by running downstream calls in parallel \(Python, C\+\+\)\./.test(r.text), r.text);
  t('"Showed ... by meeting every deadline" reads "Met every deadline" in the polish too',
    /^Met every regulatory deadline/.test(P.claimPadding('Showed outstanding organizational skills by meeting every regulatory deadline after three late submissions.')));
  t('the audit runs it on your profile bullets', /repairCutAndStitchedBullets\(outCV, mine, jdText\)/.test(fs.readFileSync(path.join(DIR, 'recruiter-audit.js'), 'utf8')));
}

console.log('\nTHE LETTER NAMES THE EMPLOYER, NOT YOUR JOB TITLE');
{
  const cv = ['PROFESSIONAL EXPERIENCE', 'Accenture', 'Solutions Architect\tApril 2021 - July 2022', '•  Architected the migration.', 'Citigroup', 'Data Analyst\tAugust 2017 - March 2021', '•  Automated the feed.', '', 'EDUCATION'].join('\n');
  t('"At Solutions Architect, I..." is "At Accenture, I..."', JSON.stringify(P.cvBullets(cv).map((b) => b.at)) === '["Accenture","Citigroup"]', JSON.stringify(P.cvBullets(cv)));
  const cv2 = ['PROFESSIONAL EXPERIENCE', 'Solutions Architect\tApril 2021 - July 2022', 'Accenture\tLondon', '•  Architected the migration.', '', 'EDUCATION'].join('\n');
  t('...and with the employer on the line after the title', JSON.stringify(P.cvBullets(cv2).map((b) => b.at)) === '["Accenture"]', JSON.stringify(P.cvBullets(cv2)));
}

console.log('\nKEYWORDS THAT ARE KEYWORDS');
{
  const T = global.KeywordTaxonomy;
  t('"Go-Live support" is not the Go language', !T.appearsIn('classroom training, and Go-Live support', 'Go'));
  t('..."Go-based deployment tooling" is', T.appearsIn('introducing Go-based deployment tooling', 'Go'));
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('"Ontario Provinces" and "Technical Consultants" are not requirements', /provinces\?\|states\|regions\?/.test(pop) && /\(\?:consultants\|managers\|engineers/.test(pop));
  t('"Data Analyst" evidences "Data Analysis"', /'ysts', 'ysis', 'yst', 'ants', 'ant'/.test(pop));
}

console.log('\nTHE PANEL');
{
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('the follow-up line shows only this job\'s follow-up', /if \(here && o\.job && norm\(o\.job\) !== here\) \{ line\.classList\.add\('hidden'\); return; \}/.test(pop));
  t('...and follows the job on screen', /updateJobDisplay\(\) \{\s*\/\/ The follow-up line follows the job on screen\.\s*try \{ if \(this\._renderFollowupStatus\)/.test(pop));
  // 13 Dec (Fin): the follow-up is handed over before the form is filled
  // and sent, so a submit that never returns cannot lose it.
  t('after the files are attached, the follow-up is handed over, then the form is filled', /await this\.attachBothDocuments\(\);[\s\S]{0,700}?await this\.tellLazyApplyDone\(\);[\s\S]{0,4000}?else await this\.handOffFollowup\(\);[\s\S]{0,900}?await this\.fillFormAfterTailor\(\{ afterTailor: true \}\)/.test(pop));
  t('...by the Apply for me engine, submitting only as the Submit for me switch says (on unless off, 6 Dec 2026), whatever the page-load switch says', /ApplyDriver\.run\(tab\.id, \{\s*submit: autoSubmit,/.test(pop) && /jg_auto_submit !== false/.test(pop) && !/fillFormAfterTailor[\s\S]{0,1500}autofill_enabled/.test(pop));
  t('the version running is shown under the name', /el\.textContent = \(base \? base \+ ' · ' : ''\) \+ 'v' \+ v/.test(pop));
  const run = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
  t('while it waits, the follow-up says who it goes to', /' It goes to ' \+ found/.test(run) && /Apollo finds the hiring contact when it sends/.test(run) && /contact lookup is off/.test(run));
}

console.log('\nBYBIT, 5 NOV: SOFT SKILLS AND SKILLS YOUR WORK SHOWS STAY; PLACES ARE NOT KEYWORDS');
{
  const profile = ['PROFESSIONAL EXPERIENCE', 'Meta', '•  Led the incident review and authored the incident response documentation.',
    '•  Defined the HIPAA and patient data requirements; closed the ISO 27001 pre-audit gaps.', '•  Mentored two junior engineers.'].join('\n').repeat(3);
  const cv = ['Max Okafor', 'Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin',
    '•  Led the incident review.', '', 'TECHNICAL SKILLS', 'Programming: Python, SQL',
    'Domain: Agile, Compliance, Performance Management, Intune, Device Management, Equipment Lifecycle',
    'Professional: Communication, Leadership, Collaboration, Decision Making, Innovation', '', 'EDUCATION', 'BSc'].join('\n');
  const out = P.polishCv(cv, { profileText: profile }).text;
  t('the soft skills line stays whole', /^Professional: Communication, Leadership, Collaboration, Decision Making, Innovation$/m.test(out), out);
  t('Compliance (HIPAA, ISO 27001 in the work) stays', /^Domain: [^\n]*Compliance/m.test(out), out);
  t('...a tool the profile never names still goes (Intune)', !/Intune/.test(out), out);
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const i = pop.indexOf('  static isPlaceOnly(k) {'), j = pop.indexOf('  static requirementsOnly(list) {');
  const A = {}; eval('A.isPlaceOnly=function' + pop.slice(i + '  static isPlaceOnly'.length, j).replace(/\}\s*$/, '}').replace(/ATSTailor\./g, 'A.'));
  t('"Dubai UAE", "Hong Kong SAR", "Kuala Lumpur, Malaysia" are places, not keywords', A.isPlaceOnly('Dubai UAE') && A.isPlaceOnly('Hong Kong SAR') && A.isPlaceOnly('Kuala Lumpur, Malaysia'));
  t('..."Employee Engagement", "Multi-country", "Workday" and "Java" are not', !A.isPlaceOnly('Employee Engagement') && !A.isPlaceOnly('Multi-country') && !A.isPlaceOnly('Workday') && !A.isPlaceOnly('Java'));
  t('the requirements filter uses it', /if \(ATSTailor\.isPlaceOnly\(k\)\) return false;/.test(pop));
}

console.log('\nBYBIT LETTER, 5 NOV: THE EMPLOYER, WHOLE ACHIEVEMENTS, TWO CV LINES AT MOST');
{
  const cv = ['Maxmilliam Okafor', 'Employee Experience Director', '', 'PROFESSIONAL EXPERIENCE',
    'Software Engineer\tJanuary 2023 - Present', 'Meta\tDublin, Ireland',
    '•  Cut response times on backend services for the ads delivery platform by running downstream calls in parallel rather than in sequence.',
    '•  Increased ad revenue with ranking model features derived from advertiser bid history across a four-week live test.',
    'Solutions Architect\tApril 2021 - July 2022', 'Accenture\tLondon, United Kingdom',
    '•  Closed all but three gaps found in a regulated client ISO 27001 pre-audit as security architecture lead,',
    '•  across access control, credential rotation, network segmentation and encryption for every service.',
    '•  Served as technical lead on five pre-sales bids, authoring the architecture sections and presenting solutions to client CTOs.',
    '', 'EDUCATION', 'BSc'].join('\n');
  const letter = ['Dear Hiring Team,', '', 'I am applying for the Employee Experience Director role at Bybit.', '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
  const r = RA.repairCoverLetter(cv, letter, { jdTitle: 'Employee Experience Director', jobKeywords: ['pre-sales', 'ISO 27001'] });
  t('the employer is named, never the job title', !/At (?:Software Engineer|Solutions Architect)\b/.test(r.text) && /At (?:Meta|Accenture), I/.test(r.text), r.text);
  t('half a bullet is never pasted in as an achievement', !/across access control/.test(r.text), r.text);
  t('two CV lines at most', (r.text.match(/^(?:At [A-Z][\w ]+, I |I also |Alongside that, I |Separately, I |In the same period, I )/gm) || []).length + (r.text.match(/\. (?:At [A-Z][\w ]+, I |I also )/g) || []).length <= 2, r.text);
  const cvText = ['PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', '•  Led AI and NLP development for a dementia detection product used by clinicians.', '', 'TECHNICAL SKILLS', 'Data & ML: AI, NLP'].join('\n');
  const thin = ['Dear Hiring Team,', '', 'I am applying.', '', 'Kind regards,', 'Max'].join('\n');
  const f = P.letterFloor(thin, { cvText, jobTitle: 'Employee Experience Director', company: 'Bybit', jobDescription: 'AI and automation' });
  t('"I would bring hands-on AI" is not written: one vague word', !/would bring hands-on AI from/.test(f), f);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
