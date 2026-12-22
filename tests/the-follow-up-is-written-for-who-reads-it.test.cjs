// The follow-up note, written for who reads it: a recruiter is helped to
// find and screen the application, the hiring manager is given the one
// result most worth their time and a short ask. Under 130 words, no filler.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { if (c) PASS++; else { FAIL++; console.log('FAIL', n, x || ''); } };
const fs = require('fs');
const path = require('path');
global.window = global;
let store = {};
global.chrome = { storage: { local: { get(k, cb) { cb(Object.assign({}, store)); }, set(o, cb) { Object.assign(store, o); cb && cb(); } } } };
require(path.join(__dirname, '..', 'followup-email.js'));
const F = global.FollowupEmail;
const smart = F.BUILT_IN_TEMPLATES.find((x) => x.id === 'smart');

const cv = ['PROFESSIONAL EXPERIENCE',
  'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin, Ireland',
  '•  Build and own backend services written in Python and C++ for the ads platform, which serves billions of requests daily.',
  '•  Mentored two engineers.',
  'Accenture\tApril 2021 - July 2022', 'Solutions Architect\tLondon, United Kingdom',
  '•  Led the migration from a legacy application to AWS microservices, delivering all 47 services in 11 months.',
  'Citigroup\tAugust 2017 - March 2021', 'Data Analyst\tLondon, United Kingdom',
  '•  Rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn portfolio, consolidating four sources into one set of figures.',
  '', 'TECHNICAL SKILLS', 'Programming: Python, SQL'].join('\n');

const p1 = F.bestProof(cv, ['AWS', 'migration', 'Terraform']);
t('a cloud job gets the AWS migration', p1.line === 'At Accenture, I led the migration from a legacy application to AWS microservices, delivering all 47 services in 11 months.', p1.line);
t('...with the keywords as the CV writes them', p1.keywords.join(',') === 'AWS,migration', p1.keywords.join(','));
t('a risk-data job gets the credit risk suite', /^At Citigroup, I rebuilt the credit risk reporting suite/.test(F.bestProof(cv, ['credit risk', 'SQL', 'reporting']).line));
t('a backend job gets the Meta backend work', /^At Meta, I build and own backend services/.test(F.bestProof(cv, ['backend', 'Python', 'C++']).line));
t('nothing relevant and no figure: no proof line', F.bestProof('PROFESSIONAL EXPERIENCE\nAcme\t2020 - 2021\n•  Mentored two engineers.', ['Kotlin']).line === '');

const base = { contactName: 'Jane Doe', contactEmail: 'jane@acme.com', email: 'jane@acme.com', title: 'Cloud Engineer', company: 'Acme', jobId: '4012',
  referenceBlock: 'Job title: Cloud Engineer\nJob ID: 4012', attachmentNames: ['cv.pdf', 'cl.pdf'], myName: 'Maxmilliam Okafor', myEmail: 'maxokafordev@gmail.com',
  myPhone: '+353 87 426 1508', myLinkedin: 'https://www.linkedin.com/in/maxokafor/',
  proofLine: p1.line, proofKeywords: p1.keywords };
const rec = F.renderBlock(smart.body, F.buildTokens({ ...base, contactRole: 'recruiter' }));
const hm = F.renderBlock(smart.body, F.buildTokens({ ...base, contactRole: 'hiring-manager' }));
const words = (x) => x.split('\n\nKind regards')[0].split(/\s+/).length;

t('recruiter: how to find the application', /through your careers page under maxokafordev@gmail\.com\./.test(rec) && /Details to locate my application:\nJob title: Cloud Engineer\nJob ID: 4012/.test(rec), rec);
t('recruiter: the reference is not said twice', (rec.match(/4012/g) || []).length === 1, rec);
t('recruiter: offers to help the screening', /If anything would help your screening, I am happy to answer it straight away\./.test(rec));
t('hiring manager: "your team", the reference once, no ATS details', /role on your team at Acme today, reference 4012\./.test(hm) && !/Details to locate/.test(hm), hm);
t('hiring manager: why the proof matters to the role', /That is the AWS and migration work the role asks for\./.test(hm), hm);
t('hiring manager: a short call', /happy to talk for 15 minutes whenever suits you\./.test(hm));
t('both carry the proof', rec.includes(p1.line) && hm.includes(p1.line));
t('both under 130 words', words(rec) < 130 && words(hm) < 130, words(rec) + ' / ' + words(hm));
t('your sign-off, as in Standard', /Kind regards,\n\nMaxmilliam Okafor\n\+353 87 426 1508\nmaxokafordev@gmail\.com\nhttps:\/\/www\.linkedin\.com\/in\/maxokafor\/$/.test(hm));
t('no filler or AI phrasing', !/hope you|reaching out|excited|passionate|aligns|leverage|I wanted to/i.test(rec + hm));
t('no em dashes', !/—/.test(rec + hm + smart.subject));
t('no unfilled tokens', !F.findUnfilledTokens(rec + hm).length);
const noProof = F.renderBlock(smart.body, F.buildTokens({ ...base, contactRole: 'hiring-manager', proofLine: '', proofKeywords: [] }));
t('without a proof the note still reads cleanly', !/That is the/.test(noProof) && !/\n\n\n/.test(noProof), noProof);

const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
t('the popup passes who reads it and the proof', /contactRole: detected\.contactRole \|\| ''/.test(pop) && /FollowupEmail\.bestProof\(this\.generatedDocuments\?\.cv/.test(pop));

console.log(`the-follow-up-is-written-for-who-reads-it: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
