// AI APPLY'S CV AND COVER LETTER (3 Dec, Max: "build from exactly AI Apply's
// tailoring CV and cover letter generator", "I like its colouring, font...").
//
// The PDFs follow AI Apply's template (Times, slate navy #2E3D50, "Role |
// Company" with MM/YYYY dates, the letter in AI Apply's four paragraphs),
// keep every word as real text, and use only bullets the CV states.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const A = require(path.join(DIR, 'aiapply-format.js'));

const CV = [
  'Maxmilliam Okafor', 'Staff Security Engineer', 'Dublin, Ireland | +353 08 742 61508 | maxokafordev@gmail.com', 'linkedin.com/in/maxokafor', '',
  'PROFESSIONAL SUMMARY', 'Software Engineer working across Incident Response, AI and AWS. Led the security architecture for a regulated client. Bringing this experience to the Staff Security Engineer role.', '',
  'PROFESSIONAL EXPERIENCE',
  'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present',
  '- Held primary on-call responsibility for two critical services and wrote the incident response documentation.',
  '- Rewrote the internal campaign diagnostics tool in React.', '',
  'Accenture\tLondon, United Kingdom', 'Solutions Architect', 'April 2021 - July 2022',
  '- Led the security architecture for a regulated financial services client, covering access control and encryption.',
  '- Acted as technical lead on five pre-sales bids, presenting proposed solutions to client CTOs.', '',
  'Citi\tLondon, United Kingdom', 'Data Analyst', 'May 2019 - March 2021',
  '- Replaced a 40 tab Excel reporting pack with a Power BI suite.', '',
  'TECHNICAL SKILLS', 'Cloud & DevOps: AWS, Terraform, Monitoring', 'Languages: English (fluent), French (fluent)', '',
  'EDUCATION', 'MSc Artificial Intelligence and Machine Learning', 'Imperial College London', '2021',
].join('\n');
const LETTER = 'Maxmilliam Okafor\nStaff Security Engineer\nDublin, Ireland | +353 08 742 61508 | maxokafordev@gmail.com\n\n3 December 2026\n\nDear Hiring Team,\n\nThe Staff Security Engineer role at Paddle asks for incident response, and I have done it.\n\nAt Accenture, I acted as technical lead on five pre-sales bids.\n\nAs an EU citizen, I have the right to work in Ireland without visa sponsorship.\n\nKind regards,\nMaxmilliam Okafor';
const JD = 'Staff Security Engineer. Lead incident response, detection and access control across our cloud (AWS). Security automation with Terraform. Incident response on call.';

// Phone
t('the phone is written the way it is dialled', A.phone('+353 08 742 61508') === '+353 87 426 1508', A.phone('+353 08 742 61508'));
t('an Irish number without the trunk zero is unchanged', A.phone('+353874261508') === '+353 87 426 1508');
// Dates and role lines
t('dates read MM/YYYY to Present, as AI Apply writes them', A.dates('January 2023 - Present') === '01/2023 to Present', A.dates('January 2023 - Present'));
const r = A.roleOf(['Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present', '- Did a thing.']);
t('a role block gives role, company and dates', r.role === 'Software Engineer' && r.company === 'Meta' && r.when === '01/2023 to Present', JSON.stringify(r));

// Summary
const S = A.summary(CV, { now: new Date(2026, 11, 3) });
// AWS is only in this CV's Skills line, so it is not claimed as experience
// (Max's rule, Ketch 7 Dec 2026).
t('the summary says who, how long and where', /Software engineer with 7\+ years of experience across incident response and AI, at Meta, Accenture and Citi\./.test(S.text), S.text.split('\n')[6]);
t('the summary no longer talks about bringing the experience', !/Bringing this experience/.test(S.text));
t('the rest of the CV is untouched', S.text.includes('PROFESSIONAL EXPERIENCE') && S.text.includes('- Replaced a 40 tab Excel'));

// Letter
const L = A.letter(LETTER, { cv: CV, jobTitle: 'Staff Security Engineer', company: 'Paddle', jobDescription: JD }).text;
t('the letter greets the company team', /\nDear Paddle team,\n/.test(L), L);
t('the letter opens "I am applying for the X role at Y because"', /I am applying for the Staff Security Engineer role at Paddle because it centres on incident response/.test(L));
t('the current role leads with the bullet that answers the job', /In my current role at Meta, I held primary on-call responsibility/.test(L));
t('earlier roles bring their best matching bullet', /Previously, at Accenture, I led the security architecture/.test(L));
t('a pre-sales line stays out of an engineering letter', !/pre-sales/i.test(L));
t('the right to work is kept', /EU citizen/.test(L));
t('it closes as AI Apply does', /I would welcome the opportunity to discuss how I can contribute\.\n\nSincerely,\nMaxmilliam Okafor$/.test(L));
t('the header stays for the PDF', L.startsWith('Maxmilliam Okafor\n'));
t('no sentence the CV does not state: every "I ..." clause quotes a CV bullet', L.split(/(?<=\.)\s+/).filter((s) => /^(?:In my current role at|Previously, at|At) [^,]+, I /.test(s)).every((s) => {
  const b = s.replace(/^.*?, I /, '').replace(/\.$/, '').toLowerCase();
  return CV.toLowerCase().includes(b.slice(0, 40));
}));

// PDFs
const cvPdf = A.buildCv(S.text, { style: 'blue' });
t('the CV PDF uses AI Apply\'s blue template: Helvetica, italics for the company', ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'].every((f) => cvPdf.includes('/BaseFont /' + f + ' ')));
t('headline, headings and rules in navy #2B4C7E, body near-black', /0\.169 0\.298 0\.494 rg/.test(cvPdf) && /0\.114 0\.114 0\.122 rg/.test(cvPdf) && !/0 0 0 rg BT/.test(cvPdf));
t('role, company and dates are real text ("Jan 2023 – Present")', cvPdf.includes('(Software Engineer)') && cvPdf.includes('( \xB7 Meta Platforms, Inc.)') && cvPdf.includes('(Jan 2023 \x96 Present)'));
t('AI Apply\'s headings', ['(PROFESSIONAL SUMMARY)', '(PROFESSIONAL EXPERIENCE)', '(SKILLS)', '(LANGUAGES)', '(EDUCATION)'].every((h) => cvPdf.includes(h)));
t('the phone in the header is +353 87 426 1508, with no Email: or Phone: label', cvPdf.includes('+353 87 426 1508') && !/\((?:[^)]*\xB7 )?(?:Email|Phone):/.test(cvPdf));
t('no typed icon or separator glyph between contact items', !/\((?:\||\x95)\)/.test(cvPdf));
const classic = A.buildCv(S.text, { style: 'classic' });
t('the older Times template is kept as "classic"', /\/BaseFont \/Times-Roman/.test(classic) && /0\.180 0\.239 0\.314 rg/.test(classic) && classic.includes('(Software Engineer | Meta Platforms, Inc.)'));
const lPdf = A.buildLetter(L, {});
// Max, 25 Dec 2026: the letter carries the CV's own header.
t('the letter PDF: the name as on the CV, the contact items beside each other, no labels', /0\.180 0\.239 0\.314 rg \/F2 22\.5 Tf/.test(lPdf) && !lPdf.includes('(P:)') && !lPdf.includes('(E:)') && lPdf.includes('(+353 87 426 1508)'));
t('every text object sets its own word spacing', (lPdf.match(/BT /g) || []).length === (lPdf.match(/ Tw /g) || []).length);

// Wiring
const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
const M = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const H = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
t('loaded in the popup and the page', H.includes('<script src="aiapply-format.js"></script>') && M.content_scripts.some(c => c.js.includes('aiapply-format.js')));
t('the popup PDFs use AI Apply\'s template first', /\(t\) => this\._aiApplyPdf\(isCover \? 'cover' : 'cv', t\),\s*\(t\) => \(isCover \? TextPdf\.build/.test(P) && (P.match(/this\._aiApplyPdf\('cover', /g) || []).length >= 2);
t('the form uploads use it too', /\(t\) => \(typeof AiApplyFormat !== 'undefined' \? \(isLetter \? AiApplyFormat\.buildLetter\(t, \{\}\) : AiApplyFormat\.buildCv\(t\)\)/.test(C));
t('the letter and summary are rebuilt last, after every Job Genie pass', P.indexOf('AiApplyFormat.letter(') > P.indexOf('CvPolish.letterReadsOnce(g.coverLetter'));

// A label-like opener the model sometimes returns gets AI Apply's opener too.
{
  const weakCv = CV.replace(/PROFESSIONAL SUMMARY\n[^\n]+/, 'PROFESSIONAL SUMMARY\nBackground in IT security. Led the security architecture for a regulated client.');
  const s2 = A.summary(weakCv, { jobDescription: 'We need AWS and incident response skills.' }).text;
  t('a "Background in X." opener becomes who, years and where', /Software engineer with \d+\+ years of experience across IT security/.test(s2), s2.slice(0, 400));
  t('...and never carries a skills-group label', !/across[^.]*\b(Frameworks|Programming|Cloud & DevOps)\b/.test(s2), s2.slice(0, 400));
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
