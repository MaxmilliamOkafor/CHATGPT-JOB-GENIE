// A real CV and letter that went out wrong (Senior Product Designer - CRO,
// Eucalyptus). Every fault in them is checked here, end to end, through the
// same polish step and DOCX builder the extension uses.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const path = require('path');
const DIR = path.join(__dirname, '..');
const log = console.log; console.log = () => {};
const P = require(path.join(DIR, 'cv-polish.js'));
const D = require(path.join(DIR, 'docx-generator.js'));
const R = require(path.join(DIR, 'recruiter-audit.js'));
console.log = log;
let JSZip; try { JSZip = require('jszip'); } catch (e) {}

const cvIn = [
  'Maxmilliam Okafor',
  'Senior Product Designer - CRO, London, UK',
  'Software Engineer | Go and AI',
  'Dublin, Ireland  |  +353 087 426 1508  |  maxokafordev@gmail.com  |  EU citizen, no visa sponsorship needed',
  'https://linkedin.com/in/maxokafor  |  https://github.com/MaxmilliamOkafor  |  https://maxmilliamlabs-ai.web.app',
  '',
  'PROFESSIONAL SUMMARY',
  'Background in AI product management. Cut the overnight run from six hours to under one. Interested in applying this experience to the Senior Product Designer - CRO, London, UK role, bringing 9 years of relevant experience that meets the position’s stated experience requirement.',
  '',
  'PROFESSIONAL EXPERIENCE',
  'Meta\tJanuary 2023 - Present',
  'Software Engineer\tDublin, Ireland',
  '•  Improved response times for Meta\'s ads delivery platform by running downstream calls in parallel, serving billions of requests daily, enhancing overall system efficiency and user experience.',
  'SolimHealth\tAugust 2022 - December 2022',
  'AI Product Manager\tDallas, Texas, United States',
  '•  Contract.',
  '•  Designed and delivered the AI systems behind a dementia detection product.',
  'Accenture\tApril 2021 - July 2022',
  'Solutions Architect\tLondon, United Kingdom',
  '•  Closed all but three gaps found in their ISO 27001 pre-audit by leading the security architecture for a regulated financial services client, covering access control and encryption effectively.',
  '',
  'TECHNICAL SKILLS',
  'English (fluent), French (fluent), Spanish (advanced), German (advanced) - EU Citizen, Python, Java, TypeScript, C++, SQL, React, Node.js, AWS, Azure, Google Cloud Platform, Kubernetes, Docker, Terraform, Machine Learning, PyTorch, TensorFlow, NLP, Apache Spark, Airflow, Communication, A/B Testing',
  '',
  'PROJECTS',
  'SignalDesk\tPython, LLMs (RAG), Kafka, FastAPI, React, AWS',
  '•  Streams live financial news and filings through an LLMs that extracts ticker level sentiment.',
  'DriftGuard\tPython, MLflow, Docker, GitHub Action',
  '',
  'EDUCATION',
  'MSc Artificial Intelligence and Machine Learning',
].join('\n');

const located = R.ensureTruthfulLocation(cvIn, 'Dublin, Ireland', 'Hq - London, UK', 'EU citizen', {}).text;
const cv = P.polishCv(located, { keep: ['Python', 'AWS'] }).text;
const lines = cv.split('\n');

// Header
t('one headline under the name', lines[1] === 'Senior Product Designer - CRO' && !cv.includes('Software Engineer | Go and AI'), JSON.stringify(lines.slice(0, 4)));
t('the headline carries no place', !/,\s*London/.test(lines[1]));
t('"Hq - London, UK" is read as London', /Relocating to London, United Kingdom/.test(cv) && !/Hq/.test(cv), lines[2]);
// The header TEXT (what the popup preview and Copy show) matches the DOCX.
t('the preview text says "EU work authorised", not the long wording', /\|  EU work authorised$/m.test(cv) && !/visa sponsorship/i.test(cv), lines[2]);
const labelled = P.polishCv('Max\nAnalyst\nDublin, Ireland  |  Email: max@x.com  |  Phone: +353 087 426 1508\n\nPROFESSIONAL SUMMARY\nx', {}).text.split('\n')[2];
t('no "Email:" or "Phone:" label in the header text', labelled === 'Dublin, Ireland  |  max@x.com  |  +353 087 426 1508', labelled);
// Summary
// The owner wants the role named in the summary (an ATS reads the job
// title there): the polish keeps it, and the audit names it without the place.
t('the polish keeps the line naming the role, in the new words, without the place',
  /Bringing 9 years of relevant experience to the Senior Product Designer - CRO role\./.test(cv) && !/Interested in applying/.test(cv), lines[6]);
{
  const plain = 'Max\nAnalyst\n\nPROFESSIONAL SUMMARY\nBackground in AI product management. Cut the overnight run from six hours to under one.\n\nPROFESSIONAL EXPERIENCE\nMeta\tJanuary 2023 - Present\nSoftware Engineer\tDublin, Ireland\n•  Built things.';
  const st = R.ensureTitleInSummary(plain, 'Senior Product Designer - CRO, London, UK', 'Eucalyptus', '');
  t('the audit names the role, without its place', st.sentence === 'Bringing this experience to the Senior Product Designer - CRO role.' && !/London/.test(st.text), st.text);
}
// Bullets
t('padding cut: "enhancing overall system efficiency and user experience"', !/enhancing overall/i.test(cv) && /serving billions of requests daily\./.test(cv));
t('padding cut: "covering access control and encryption effectively"', !/encryption effectively/i.test(cv) && /financial services client\./.test(cv));
t('no lone "Contract." bullet', !/^\s*•\s*Contract\.?\s*$/m.test(cv));
t('"(Contract)" after the job title', /^AI Product Manager \(Contract\)\tDallas, Texas, United States$/m.test(cv), JSON.stringify(lines.filter((l) => /Product Manager/.test(l))));
t('"an LLMs" is "an LLM"', /through an LLM that/.test(cv));
t('"GitHub Action" is "GitHub Actions"', /GitHub Actions/.test(cv) && !/GitHub Action\b(?!s)/.test(cv));
// Skills
const sk = lines.slice(lines.indexOf('TECHNICAL SKILLS') + 1, lines.indexOf('PROJECTS')).filter(Boolean);
t('skills in labelled lines', sk.length >= 4 && sk.every((l) => /^[A-Z][\w &]+: /.test(l)), JSON.stringify(sk));
t('no citizenship in the skills', !/citizen/i.test(sk.join(' ')));
t('spoken languages on their own line', sk.includes('Languages: English (fluent), French (fluent), Spanish (advanced), German (advanced)'));

// The letter as it came back: no name, the date first, "Careers at".
const letterIn = ['5 October 2026', '', 'Re: Senior Product Designer - CRO, London, UK', '', 'Dear Hiring Team,', '',
  'I am applying for the Senior Product Designer - CRO position at Careers at Eucalyptus, where my background fits. At SolimHealth, I designed AI systems for clinicians, showing my ability to create impactful solutions.',
  '', 'Sincerely,', 'Maxmilliam Okafor'].join('\n');
const letter = P.polishLetter(letterIn, { name: 'Maxmilliam Okafor', location: 'Dublin, Ireland', email: 'maxokafordev@gmail.com',
  phone: '+353 087 426 1508', linkedin: 'https://linkedin.com/in/maxokafor', portfolio: 'https://maxmilliamlabs-ai.web.app', company: 'Careers at Eucalyptus' });
const ll = letter.split('\n');
t('the letter starts with your name', ll[0] === 'Maxmilliam Okafor', JSON.stringify(ll.slice(0, 4)));
t('then your contact line and links', /maxokafordev@gmail\.com/.test(ll[1]) && /linkedin\.com\/in\/maxokafor/.test(ll[2]));
t('the date after the header', ll.indexOf('5 October 2026') > 2);
t('the company is "Eucalyptus", not "Careers at Eucalyptus"', /position at Eucalyptus,/.test(letter) && !/Careers at/.test(letter));
t('the subject line names the job, not its place', ll.includes('Re: Senior Product Designer - CRO'));
t('no "showing my ability to..." clause', !/showing my ability/i.test(letter) && /designed AI systems for clinicians\./.test(letter));

// The job names cleaned at the start of a run.
t('employer: "Careers at Eucalyptus" is "Eucalyptus"', P.cleanEmployerName('Careers at Eucalyptus') === 'Eucalyptus' && P.cleanEmployerName('Stripe Careers') === 'Stripe' && P.cleanEmployerName('Acme') === 'Acme');
t('title: "Senior Product Designer - CRO, London, UK" loses its place', P.cleanJobTitle('Senior Product Designer - CRO, London, UK', 'HQ - London, UK') === 'Senior Product Designer - CRO');
for (const [a, loc, want] of [['Product Designer - London', 'London, UK', 'Product Designer'], ['Analyst - Remote', 'Remote', 'Analyst'],
  ['Risk Analyst, Dublin', 'Dublin, Ireland', 'Risk Analyst'], ['Engineer - Payments', 'London', 'Engineer - Payments']])
  t('title: "' + a + '" -> "' + want + '"', P.cleanJobTitle(a, loc) === want, P.cleanJobTitle(a, loc));
t('a title with a real comma is kept', P.cleanJobTitle('Manager, Risk and Controls', 'Dublin, Ireland') === 'Manager, Risk and Controls');

(async () => {
  if (JSZip) {
    const r = D.fromCvText(cv, { name: 'cv', filename: 'cv.docx' });
    const zip = await JSZip.loadAsync(Buffer.from(r.base64, 'base64'));
    const xml = await zip.file('word/document.xml').async('string');
    const paras = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map((p) => (p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join(''));
    const end = paras.indexOf('');
    t('the DOCX header: name, one headline, two contact lines', end === 4 && paras[1] === 'Senior Product Designer - CRO', JSON.stringify(paras.slice(0, end)));
    t('the contact lines hold no headline', !paras.slice(2, end).some((p) => /Software Engineer|Go and AI/.test(p)));
    const c = D.fromCoverLetterText(letter, { name: 'cl', filename: 'cl.docx' });
    const cz = await JSZip.loadAsync(Buffer.from(c.base64, 'base64'));
    const cx = await cz.file('word/document.xml').async('string');
    const first = ((cx.match(/<w:p[ >][\s\S]*?<\/w:p>/) || [''])[0].match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join('');
    t('the letter DOCX opens with the name, not the date', first === 'Maxmilliam Okafor', first);
  } else console.log('SKIP docx checks: jszip not installed');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
