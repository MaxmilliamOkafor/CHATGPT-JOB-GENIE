// THE FOLLOW-UP GOES TO HIRING, IN THE BACKGROUND, SIGNED WITH YOUR NAME.
//
// Reported on Remote's "Team Leader, SRE": the note opened a Gmail tab
// instead of sending, it was addressed to dpo@remote.com (the data
// protection officer, from the posting's privacy line), and it was signed
// with the login email alone. Now a privacy, legal, security, support,
// sales, press or accessibility inbox is never a stand-in recipient; an
// address the employer published for hiring is sent in the background
// when Gmail is connected; and the note is signed from the profile the
// tailoring loaded, even when no CV file was uploaded.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const JD = require(path.join(DIR, 'jd-contact-extractor.js'));
const ex = (text) => JD.extract({ jdText: text, url: 'https://job-boards.greenhouse.io/remotecom/jobs/1', title: 'Team Leader, SRE', company: 'Remote' });

const legalOnly = ex('What you bring\n- Kubernetes\nFor data protection requests contact dpo@remote.com. Legal: legal@remote.com. Security: security@remote.com');
t('dpo@, legal@ and security@ are never a stand-in recipient', !legalOnly.email && !legalOnly.fallback, JSON.stringify({ e: legalOnly.email, f: legalOnly.fallback }));
const general = ex('What you bring\n- Kubernetes\nQuestions? info@remote.com. For data protection requests contact dpo@remote.com.');
t('...a general enquiries inbox still is, when nothing better was published', general.fallback && general.fallback.email === 'info@remote.com', JSON.stringify(general.fallback));
const both = ex('- Questions about the role? Email careers@remote.com\n- For data protection requests contact dpo@remote.com.');
t('a published recruiting address wins over the privacy one', both.email === 'careers@remote.com', both.email);
const glued = ex('Questions about the role? Email careers@remote.comStrong written communication');
t('an address glued to the next line is cut where the next word starts', glued.email === 'careers@remote.com', glued.email);

const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(pop)[0];
t('an address published for hiring is sent in the background', /publishedForHiring = sameAddress/.test(auto) && /company-careers-page/.test(auto) && /job-context\|recruiting-mailbox/.test(auto) && /await this\.followupSend\(\{ test: false \}\)/.test(auto), 'not sent');
t('...a built, looked-up or stand-in address opens Gmail to check first', /enriched\|company-email-format\|fallback/.test(auto), 'sent unchecked');
t('the tailoring stores the profile it loaded, so the note has your name', /if \(p && \(p\.first_name \|\| p\.email\)\) \{\s*try \{ await chrome\.storage\.local\.set\(\{ ats_profile: ATSTailor\.withoutSecrets\(savedProfile\) \}\)/.test(pop), 'not stored');
t('...and the note falls back to it when nothing is stored', /Object\.assign\(\{\}, this\._cachedProfile \|\| \{\}, storedProfile\)/.test(pop), 'no fallback');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
