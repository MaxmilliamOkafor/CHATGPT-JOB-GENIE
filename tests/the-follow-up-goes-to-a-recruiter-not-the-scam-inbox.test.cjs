// THE JUMP TRADING FOLLOW-UP (20 Dec 2026).
//
// After the Lead Data Analyst application went in, the follow-up went to
// recruitingsecurity@jumptrading.com, the inbox the page's "Beware of
// scams" box publishes so candidates can check a message is genuine. It
// carried "Team: Serve as the primary point of contact for" (a duty, not a
// team), a one-time embedded-form address as the posting link and no Job
// ID, and was signed "Maxmilliam" alone.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
let store = {};
global.chrome = { storage: { local: { get(k, cb) { cb(Object.assign({}, store)); }, set(o, cb) { Object.assign(store, o); cb && cb(); } } } };
const path = require('path');
require(path.join(__dirname, '..', 'jd-contact-extractor.js'));
require(path.join(__dirname, '..', 'followup-email.js'));
const X = global.JDContactExtractor, F = global.FollowupEmail;

const EMBED = 'https://job-boards.greenhouse.io/embed/job_app?for=jumptrading&validityToken=L_D5-EHyARYX1K_boclChwFOT%3D%3D&token=8236517';
const JD = [
  'Lead Data Analyst',
  'Our Data team is responsible for building a world-class data platform.',
  'What You\'ll Do:',
  'Lead and mentor a team -',
  'Serve as the primary point of contact for the team: Understand the business needs, communicate findings and status clearly.',
  'Beware of scams: Jump Trading will never ask you for money. If you are unsure whether a message from a recruiter is genuine, contact recruitingsecurity@jumptrading.com to verify.',
].join('\n');
const none = { emails: [], names: [] };
const d = X.extract({ jdText: JD, url: EMBED, title: 'Lead Data Analyst', company: 'Jump Trading', pageSources: none });

console.log('The recipient');
t('the scam-report inbox is not the recipient', d.email === '', d.email);
t('...and is not offered as a stand-in', !d.fallback, JSON.stringify(d.fallback));
t('...it is listed as declined, with why', (d.declined[0] || {}).email === 'recruitingsecurity@jumptrading.com' && /scam/.test(d.declined[0].reason), JSON.stringify(d.declined));
const viaMailto = X.extract({ jdText: 'Lead Data Analyst', url: EMBED, pageSources: { emails: [{ email: 'recruitingsecurity@jumptrading.com', context: 'Beware of scams: verify a recruiter is genuine', source: 'mailto' }], names: [] } });
t('...also when it is a mailto link on the careers page', viaMailto.email === '' && !viaMailto.fallback, viaMailto.email);
for (const a of ['fraud@acme.com', 'recruitment.fraud@acme.com', 'talent-security@acme.com', 'scamreport@acme.com']) {
  const r = X.extract({ jdText: 'Questions about this role? Contact ' + a, url: '', pageSources: none });
  t('...nor ' + a, r.email === '' && !r.fallback, r.email);
}
const both = X.extract({ jdText: 'Send your CV to careers@acme.com.\nBeware of scams: report anything suspicious to security@acme.com.', url: '', pageSources: none });
t('a real recruiting inbox on the same page is still chosen', both.email === 'careers@acme.com', both.email);
const person = X.extract({ jdText: 'Questions about this role? Contact our recruiter jane.doe@acme.com.', url: '', pageSources: none });
t('...and a named recruiter still is', person.email === 'jane.doe@acme.com', person.email);

console.log('The Team line');
t('a duty is not a team', d.department === '' && !/^Team:/m.test(d.referenceBlock), d.department);
for (const [txt, want] of [['Department: Research and Development\nLocation: London', 'Research and Development'], ['You will join the Data Platform team in London.', 'Data Platform'], ['Team: Serve as the primary point of contact for', ''], ['team - Serve as the primary point of contact for', ''], ['Team: Data Engineering', 'Data Engineering']]) {
  t(JSON.stringify(txt.split('\n')[0]) + ' -> ' + JSON.stringify(want), X.extractDepartment(txt) === want, X.extractDepartment(txt));
}

console.log('Where to find the application');
t('the posting link is the public job page', /^Posting: https:\/\/job-boards\.greenhouse\.io\/jumptrading\/jobs\/8236517$/m.test(d.referenceBlock), d.referenceBlock);
t('...never the one-time form address', !/validityToken|embed\/job_app/.test(d.referenceBlock), d.referenceBlock);
t('the Job ID is read from the form address', /^Job ID: 8236517$/m.test(d.referenceBlock), d.referenceBlock);
t('a posting address with a session token loses it', X.postingLink('https://acme.wd3.myworkdayjobs.com/x/job/Dublin/Analyst_R123?validityToken=abc&source=li') === 'https://acme.wd3.myworkdayjobs.com/x/job/Dublin/Analyst_R123?source=li', X.postingLink('https://acme.wd3.myworkdayjobs.com/x/job/Dublin/Analyst_R123?validityToken=abc&source=li'));
t('an ordinary posting link is unchanged', X.postingLink('https://job-boards.greenhouse.io/braze/jobs/8306112') === 'https://job-boards.greenhouse.io/braze/jobs/8306112', '');

console.log('The sign-off');
const tokens = F.buildTokens({ title: 'Lead Data Analyst', company: 'Jump Trading', referenceBlock: d.referenceBlock, attachmentNames: ['cv.pdf', 'cl.pdf'],
  myName: 'Maxmilliam Okafor', myEmail: 'maxokafordev@gmail.com', myPhone: '+353 87 426 1508', myLinkedin: 'https://www.linkedin.com/in/maxokafor/' });
for (const id of ['standard', 'smart']) {
  const tpl = F.BUILT_IN_TEMPLATES.find((x) => x.id === id);
  const out = F.renderBlock(tpl.body, tokens);
  t(id + ' is signed with the full name', /Kind regards,\n\nMaxmilliam Okafor\n\+353 87 426 1508\n/.test(out), out.slice(-140));
}
(async () => {
  store = { followup_templates: [{ id: 'standard', builtIn: true, name: 'Standard follow-up (recommended)', subject: 's', body: 'Kind regards,\n\nMaxmilliam\n+353 87 426 1508' }], followup_active_template: 'standard', followup_default_standard_v3: true, followup_default_smart_v1: true };
  const r = await F.listTemplates();
  // The name now comes from the profile ({{my_name}}), which renders to the full name above.
t('a saved, unedited Standard takes the full name too', r.templates.find((x) => x.id === 'standard').body === F.BUILT_IN_TEMPLATES.find((x) => x.id === 'standard').body && /\{\{my_name\}\}/.test(r.templates.find((x) => x.id === 'standard').body), r.templates.find((x) => x.id === 'standard').body.slice(-120));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
