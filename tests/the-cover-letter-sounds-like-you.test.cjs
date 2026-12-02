// A recruiter bins a letter that reads as ChatGPT wrote it. Checked on the
// real Nametag and Eucalyptus letters that went out: the opening is your
// own story when one fits the job, the stock phrases go, nothing false is
// said about your right to work or where you used a tool.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const log = console.log; console.log = () => {};
global.window = global;
require(path.join(DIR, 'autofill-core.js'));
const P = require(path.join(DIR, 'cv-polish.js'));
const L = require(path.join(DIR, 'letter-story.js'));
console.log = log;
const A = globalThis.AutofillCore;

const STORIES = `[risk, fraud, identity, banking, compliance, verification]
At Citigroup, the anti money laundering team had a two-year backlog of alerts — most of them false. I reworked how those alerts were grouped and scored in Python, and the team cleared the backlog without missing genuine cases.

[health, clinical, patients, healthcare]
At SolimHealth, patients found cognitive screenings uncomfortable and often stopped halfway. We built a browser avatar that ran the assessment as a conversation, which kept them engaged to the end.

[security, cloud, audit, iso 27001]
At Accenture, a regulated financial services client faced an ISO 27001 pre-audit with gaps across access control and encryption. I led the security architecture work, and all but three of those gaps were closed before the audit.

My mother died when I was young and it taught me resilience in every job I have had since then.`;

console.log('\nTHE STORIES');
const S = L.parseStories(STORIES);
t('three usable stories; the personal one is never used', S.length === 3 && !S.some((s) => /mother/.test(s.text)), S.length);
t('tags are read', S[0].tags.includes('fraud'), JSON.stringify(S[0].tags));
t('no em dash in a story', !S.some((s) => /—|–/.test(s.text)), S[0].text);

console.log('\nTHE STORY THAT FITS THE ROLE');
const nametag = { title: 'Full Stack Engineer, Product Platform', description: 'Nametag builds identity verification for help desks. Stop account takeover and fraud. Verification flows in React and Go. Identity, security, fraud prevention.', keywords: ['React', 'Go', 'identity verification'] };
const euc = { title: 'Senior Product Designer - CRO', description: 'Eucalyptus is a digital healthcare company helping patients living with obesity. Improve conversion for patients. Patient journeys.', keywords: ['Figma', 'conversion', 'healthcare'] };
const field = { title: 'IT Field Operations Engineer', description: 'Hardware troubleshooting, retail PoS, networking, Meraki, Fortinet, on-site support, service requests.', keywords: ['Meraki', 'Fortinet'] };
t('identity verification gets the anti money laundering story', /Citigroup/.test((L.pickStory(S, nametag) || {}).text || ''));
t('a healthcare company gets the patients story', /SolimHealth/.test((L.pickStory(S, euc) || {}).text || ''));
t('a job no story fits gets none, so nothing is forced in', L.pickStory(S, field) === null);

console.log('\nTHE REAL NAMETAG LETTER');
const letter = ['Maxmilliam Okafor', 'Dublin, Ireland  |  +353 087 426 1508  |  maxokafordev@gmail.com', '', '5 October 2026', '', 'Dear Hiring Team,', '',
  'I am applying for the Full Stack Engineer, Product Platform position at Nametag, where my experience with PostgreSQL and Go aligns with your mission to enhance identity verification. At Accenture, I led the security architecture for a regulated financial services client, closing gaps found in their ISO 27001 pre-audit.', '',
  'My work at Meta involved building backend services using Go, which improved response times significantly. Js, having authored Terraform modules that streamlined environment provisioning for clients.', '',
  'Alongside that, I acted as technical lead on five pre-sales bids across engagements totalling £3.2m. Also, my experience at Meta involved improving services, where I implemented to refine user experiences.', '',
  'As an EU citizen, I am authorized to work in the United States without the need for visa sponsorship. I welcome the opportunity to discuss how my skills can contribute to your team.', '',
  'Sincerely,', 'Maxmilliam Okafor'].join('\n');
const cv = ['PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin, Ireland', '•  Build backend services in Python and C++.',
  'Accenture\tApril 2021 - July 2022', 'Solutions Architect\tLondon, United Kingdom', '•  Introduced Go based deployment tooling.', '',
  'TECHNICAL SKILLS', 'Programming: Python, SQL, C++, TypeScript', '', 'EDUCATION', 'MSc'].join('\n');
const irish = A.normaliseProfile({ citizenship: 'Irish', work_authorized_countries: ['IE'] });
const us = P.polishLetter(letter, { usStyle: true, company: 'Nametag', cvText: cv, jobLocation: 'Seattle, WA, United States',
  authorisedFor: (s) => A.authorisedForQuestion(s, irish) });
const done = L.applyOpening(us, L.pickStory(S, nametag), { title: nametag.title, company: 'Nametag' });
const body = done.slice(done.indexOf('Dear'));
t('it opens with your story', /^Dear Hiring Team,\n\nAt Citigroup, the anti money laundering team/.test(body), body.slice(0, 120));
t('...then one line naming the role', /That is what drew me to the Full Stack Engineer, Product Platform role at Nametag\./.test(done), done);
t('the stock opening sentence is gone', !/I am applying for/.test(done) && !/aligns with/.test(done), done);
t('...and what followed it is kept', /At Accenture, I led the security architecture/.test(done));
t('a false US right to work is never said', !/authori[sz]ed to work in the United States|without the need for visa sponsorship/i.test(done), done);
t('"Go at Meta" goes (the CV puts Go at Accenture)', /At Meta, I built backend services, which improved response times\./.test(done), done);
t('"significantly" goes', !/significantly/.test(done));
t('"Js, having authored..." goes', !/\bJs,/.test(done));
t('"where I implemented to refine" goes', !/implemented to/.test(done), done);
t('"Alongside that," and "Also," go', !/Alongside that|Also,/.test(done), done);
t('"£3.2m" is kept whole', /totalling £3\.2m\./.test(done), done);
t('the stock closing line is replaced', /I am available for a call whenever suits you\./.test(done) && !/welcome the opportunity/.test(done), done);
t('a US letter signs off "Sincerely"', /\nSincerely,\n/.test(done));
t('no em dashes', !/—/.test(done));
t('the story is not added twice', L.applyOpening(done, L.pickStory(S, nametag), { title: nametag.title, company: 'Nametag' }) === done);

{
  // The website kept the story but dropped the line naming the role.
  const story = L.pickStory(S, nametag);
  const fromSite = 'Dear Hiring Team,\n\n' + story.text + '\n\nAt Accenture, I led the work.\n\nSincerely,\nMax';
  const fixed = L.applyOpening(fromSite, story, { title: nametag.title, company: 'Nametag' });
  t('a story the website kept gets its line naming the role', fixed.indexOf(story.text + ' That is what drew me to the Full Stack Engineer, Product Platform role at Nametag.') !== -1, fixed);
  t('...and only once', L.applyOpening(fixed, story, { title: nametag.title, company: 'Nametag' }) === fixed);
}

console.log('\nTHE REAL EUCALYPTUS LETTER (UK)');
const ukIn = ['Maxmilliam Okafor', '5 October 2026', 'Dear Hiring Team,',
  'I am applying for the Senior Product Designer - CRO position at Eucalyptus. At SolimHealth, I designed AI systems that improved clinician interventions.',
  'At Accenture, I led the security architecture, covering access control and encryption effectively.',
  'I am an EU citizen with the right to work in the UK and can provide a one-month notice period.', 'Sincerely,', 'Maxmilliam Okafor'].join('\n');
let uk = P.polishLetter(ukIn, { usStyle: false, company: 'Eucalyptus', jobLocation: 'London, UK', authorisedFor: (s) => A.authorisedForQuestion(s, irish) });
uk = L.applyOpening(uk, L.pickStory(S, euc), { title: euc.title, company: 'Eucalyptus' });
t('a true UK right to work is kept', /right to work in the UK and can provide a one-month notice period/.test(uk), uk);
t('the same employer twice in a row reads "There, I also"', /\nThere, I also designed AI systems/.test(uk), uk);
t('"effectively" goes', !/effectively/.test(uk));
t('a UK letter signs off "Kind regards"', /\nKind regards,\n/.test(uk), uk);

console.log('\nA FALSE RIGHT TO WORK, THE NOTICE PERIOD KEPT');
const usJob = P.polishLetter('Dear Hiring Team,\nI built things.\nI do not need visa sponsorship and can provide a one-month notice period.\nSincerely,\nMax', {
  usStyle: true, jobLocation: 'New York, NY', authorisedFor: (s) => A.authorisedForQuestion(s, irish) });
t('the claim goes, the notice period stays', !/sponsorship/.test(usJob) && /I can give a one-month notice period\./.test(usJob), usJob);

console.log('\nTHE TWO LETTERS THE DEPLOYED WEBSITE WROTE');
{
  const cvFull = cv.replace('Software Engineer\tDublin, Ireland', 'Software Engineer\tDublin, Ireland').replace('TECHNICAL SKILLS', 'PROJECTS\nDesigned and delivered the AI systems.\n\nTECHNICAL SKILLS');
  const site1 = ['Dear Hiring Team,', '',
    'As a Full Stack Engineer, I have successfully cut response times for Meta\'s ads delivery platform by implementing parallel processing for downstream calls. This experience aligns well with the requirements at Nametag, where speed and efficiency are crucial for identity verification.', '',
    'In my previous role, I rebuilt an internal campaign diagnostics tool using React and TypeScript, which reduced the ticket queue for sales engineers through effective communication of the tool\'s improvements. I delivered ranking model improvements in Python, showcasing my ability to work with critical technologies.', '',
    'This mission resonates with my experience in developing secure applications that prioritise user safety and data integrity.', '',
    'As an EU citizen, I have a notice period of 1 month. I am available for a call whenever suits you.', '', 'Sincerely,', 'Max'].join('\n');
  const o1 = P.polishLetter(site1, { usStyle: true, company: 'Nametag', cvText: cvFull });
  t('"As a Full Stack Engineer, I" (never held) becomes "I"', /\nI have cut response times for Meta/.test(o1), o1);
  t('"successfully" goes', !/successfully/.test(o1));
  t('"aligns well with the requirements" goes', !/aligns/.test(o1), o1);
  t('"through effective communication of..." goes', !/effective communication/.test(o1), o1);
  t('"showcasing my ability" goes', !/showcasing/.test(o1), o1);
  t('"This mission resonates..." goes, with its empty paragraph', !/resonates/.test(o1) && !/\n\n\n/.test(o1), o1);
  t('"As an EU citizen" is not read as a job title', /As an EU citizen, I have a notice period/.test(o1), o1);

  const site2 = ['Dear Hiring Team,', '',
    'As a Software Engineer with a strong background in product design, I have successfully improved response times for backend services, enhancing user experience. My focus on end-to-end design has allowed me to create effective solutions that directly impact patient engagement and satisfaction.', '',
    'Eucalyptus\'s commitment to improving patient access to healthcare through innovative digital solutions resonates with my professional values. The opportunity to contribute to products that directly impact patient journeys is particularly motivating.', '',
    'I have a notice period of 1 month and am available for a call whenever suits you.', '', 'Kind regards,', 'Max'].join('\n');
  const o2 = P.polishLetter(site2, { usStyle: false, company: 'Eucalyptus', cvText: cvFull });
  t('a title the CV shows is kept', /As a Software Engineer, I have improved response times for backend services\./.test(o2), o2);
  t('"a strong background in product design" (not in the CV) goes', !/product design/.test(o2), o2);
  t('", enhancing user experience" goes', !/enhancing user experience/.test(o2), o2);
  t('"effective solutions that directly impact..." goes', !/effective solutions|directly impact/.test(o2), o2);
  t('"particularly motivating" and "professional values" go', !/motivating|professional values/.test(o2), o2);
}

console.log('\nTHE LETTERS FROM CHECKED PARTS');
{
  const nt = ['Dear Hiring Team,', '',
    'At Meta, I developed backend services in Python. During my time at SolimHealth, I developed a clinician dashboard in TypeScript and React. In my role at Accenture, I introduced Go-based deployment tools.', '',
    'Your posting says: "Nametag is building identity verification for the moments that matter most: account recovery and help desk resets". It connects to my fraud work.', '',
    'I am an EU citizen, no visa sponsorship needed. I am available for a call whenever suits you.', '', 'Sincerely,', 'Max'].join('\n');
  const a = P.polishLetter(nt, { usStyle: true, company: 'Nametag', cvText: cv });
  t('"During my time at X," and "In my role at X," read "At X,"', /At SolimHealth, I developed a clinician dashboard/.test(a) && /At Accenture, I introduced/.test(a), a);
  t('the advert is not quoted back: the fact is said plainly', /\nNametag is building identity verification for the moments that matter most: account recovery and help desk resets\. It connects/.test(a) && !/Your posting says/.test(a), a);
  t('"I am an EU citizen, no visa sponsorship needed." is a full sentence', /I am an EU citizen and do not need visa sponsorship\./.test(a), a);

  const eu = ['Dear Hiring Team,', '',
    'I am eager to apply for the Senior Product Designer role at Eucalyptus, where I owned the end-to-end design of a dementia detection product at SolimHealth.', '',
    'At SolimHealth, I designed the AI system for a dementia detection product. While at SolimHealth, I developed the clinician dashboard using React and TypeScript.', '',
    'I have a notice period of 1 month.', '', 'Kind regards,', 'Max'].join('\n');
  const b = P.polishLetter(eu, { usStyle: false, company: 'Eucalyptus', cvText: cv });
  t('"I am eager to apply" becomes "I am applying"', /\nI am applying for the Senior Product Designer role at Eucalyptus\./.test(b), b);
  t('"at Eucalyptus, where I owned..." (a job never held there) is cut', !/where I owned/.test(b), b);
  t('the same employer twice in a row reads "I also"', /At SolimHealth, I designed the AI system for a dementia detection product\. I also developed the clinician dashboard/.test(b), b);
}

{
  const story = L.pickStory(S, nametag);
  const site = 'Dear Hiring Team,\n\n' + story.text + ' That is what drew me to the Full Stack Engineer role at Nametag.\n\n'
    + 'I reworked the grouping and scoring of anti money laundering alerts in Python at Citigroup. I rewrote the internal campaign diagnostics tool in TypeScript at Meta.\n\nSincerely,\nMax';
  const o = L.applyOpening(P.polishLetter(site, { usStyle: true, company: 'Nametag', cvText: cv }), story, { title: 'Full Stack Engineer', company: 'Nametag' });
  t('a result that retells the story goes', (o.match(/anti money laundering/g) || []).length === 1, o);
  t('"...in TypeScript at Meta." reads "At Meta, I rewrote..."', /\nAt Meta, I rewrote the internal campaign diagnostics tool in TypeScript\./.test(o), o);
}

console.log('\nTHE COMPANY PARAGRAPH SAYS WHY (DRAGOS)');
{
  const d = ['Maxmilliam Okafor', 'Dublin, Ireland  |  +353 87 426 1508  |  Email: maxokafordev@gmail.com', '', 'Dear Hiring Team,', '',
    'I am applying for the Senior Customer Success Manager role at Dragos.', '',
    'At SolimHealth, I designed and delivered artificial intelligence and natural language processing systems for a dementia detection product.', '',
    'Dragos is the global leader in xOT cybersecurity, combining technology, threat intelligence and expert services to protect critical infrastructure systems.', '',
    'I am available for a call whenever suits you.', '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
  const o = P.polishLetter(d, { usStyle: false, company: 'Dragos', jobTitle: 'Senior Customer Success Manager', cvText: cv });
  // 4 Nov: the employer's own description alone, with a stock line after
  // it, read as their marketing handed back. Alone it goes.
  t('the employer\'s description alone goes, with no stock line', !/Dragos is the global leader|Dragos works in/.test(o) && !/That is the work I want to be part of/.test(o), o);
  const why = P.polishLetter(d.replace('protect critical infrastructure systems.', 'protect critical infrastructure systems. I spent a year securing patient data at SolimHealth.'),
    { usStyle: false, company: 'Dragos', jobTitle: 'Senior Customer Success Manager', cvText: cv });
  t('...with your own reason beside it, it stays, and the boast goes: "the global leader in" says "works in"',
    /\nDragos works in xOT cybersecurity, combining[^\n]+I spent a year securing patient data/.test(why) && !/global leader/.test(why), why);
  t('"artificial intelligence and natural language processing" reads "AI and NLP"', /delivered AI and NLP systems/.test(o), o);
  t('no "Email:" label in the letter header', /\|  maxokafordev@gmail\.com$/m.test(o) && !/Email:/.test(o), o);
  t('...and once only', P.polishLetter(o, { usStyle: false, company: 'Dragos', jobTitle: 'Senior Customer Success Manager', cvText: cv }) === o);
}

console.log('\nWIRED IN');
const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const man = fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8');
const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('the popup loads both before popup.js', html.indexOf('letter-story.js') > 0 && html.indexOf('autofill-core.js') > 0
  && html.indexOf('letter-story.js') < html.indexOf('src="popup.js"') && html.indexOf('autofill-core.js') < html.indexOf('src="popup.js"'));
t('job pages load both before content.js', man.indexOf('"letter-story.js"') > 0 && man.indexOf('"letter-story.js"') < man.indexOf('"content.js"')
  && man.indexOf('"autofill-core.js"') < man.indexOf('"content.js"'));
t('Settings has the "My stories" box', /id="myStories"/.test(html));
t('the story goes to the website with the request', /openingStory: this\._openingStory \? this\._openingStory\.text : undefined/.test(pop)
  && /openingStory: openingStory \? openingStory\.text : undefined/.test(content));
t('the popup opens with it after the final polish', pop.indexOf('LetterStory.applyOpening(g.coverLetter') > pop.indexOf('cvText: g.cv'));
t('...and so does the job page', content.indexOf('LetterStory.applyOpening(coverTextOut') > content.indexOf('cvText: cvTextOut'));

console.log(`the-cover-letter-sounds-like-you: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
