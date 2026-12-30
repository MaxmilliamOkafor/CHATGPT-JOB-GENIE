// THE BEST PERSON, AND A BUILT ADDRESS IS NEVER SENT UNATTENDED.
//
// Everyone found for a role is ranked by who can move this application:
// the recruiter who owns it, the manager it reports into, the talent team,
// then a peer. An address built from the company's format is not verified,
// so the automatic send must stop and hand it to the user.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'linkedin-people-search.js'));
const L = global.LinkedInPeopleSearch;

console.log('RANKING');
const CTX = { company: 'Acme', title: 'Engineering Manager, Observability', location: 'Dublin, Ireland' };
{
  const r = L.rankPeople([
    { name: 'Sam Peer', title: 'Senior Software Engineer at Acme' },
    { name: 'Tom Lead', title: 'Engineering Manager, Observability' },
    { name: 'Aoife Byrne', title: 'Senior Technical Recruiter at Acme | Dublin' },
    { name: 'Tal Ent', title: 'Talent Acquisition Partner' },
    { name: 'Old Rec', title: 'Ex-Recruiter at Acme, now at Foo' },
  ], CTX).map((p) => p.name);
  t('  recruiter, manager, talent, peer, then someone who left',
    JSON.stringify(r) === JSON.stringify(['Aoife Byrne', 'Tom Lead', 'Tal Ent', 'Sam Peer', 'Old Rec']), JSON.stringify(r));
}
{
  const r = L.rankPeople([
    { name: 'Rec London', title: 'Technical Recruiter, London' },
    { name: 'Rec Dublin', title: 'Technical Recruiter, Dublin' },
  ], CTX).map((p) => p.name);
  t('  the recruiter in the role\'s city first', r[0] === 'Rec Dublin', JSON.stringify(r));
}
{
  const r = L.rankPeople([
    { name: 'Tom Lead', title: 'Engineering Manager' },
    { name: 'Named Person', source: 'posting' },
  ], CTX).map((p) => p.name);
  t('  a contact the posting names beats any search result', r[0] === 'Named Person', JSON.stringify(r));
}
{
  const r = L.rankPeople([{ name: 'Aoife Byrne', profile: 'aoife' }, { name: 'Aoife Byrne', profile: 'aoife' }], CTX);
  t('  the same person is listed once', r.length === 1, r.length);
}

console.log('\nNEVER SENT UNATTENDED');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const fmt = SRC.slice(SRC.indexOf('  async followupFormatEmail() {'), SRC.indexOf('  async followupEnrich() {'));
t('  the built address is marked for review', /requiresReview: true/.test(fmt), fmt.slice(0, 200));
t('  ...with its own source label', /emailSource: 'company-email-format'/.test(fmt), '');
t('  ...and the panel says it is not verified', /Not verified\. Review before sending/.test(fmt), '');
const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(SRC)[0];
// Not sent silently: a built address waits in the popup, where the user
// looks at it and presses Send.
t('  a recipient that needs review waits instead of being sent',
  /const needsReview = !typedByYou && !publishedForHiring && !verifiedContact && !\(anyone && !recipient\.personal\);/.test(auto) && /enriched\|company-email-format\|fallback/.test(auto) && /if \(needsReview \|\| !gmailReady\)/.test(auto)
    && /followupCompose\(\{ auto: true, why: needsReview \? 'check' : 'gmail' \}\)/.test(auto), '');
// The exception the owner chose: a looked-up contact whose work email the
// lookup showed at this employer with no warning, who can act on THIS job:
// a recruiter for its field or a hiring manager for it. The lookup ranks
// the job's own country first; the owner asked for it all done without
// them, so the best one found is sent. Anyone else opens in Gmail.
t('  ...except a verified recruiter or hiring manager for this role, sent in the background',
  /recipient\.emailSource === 'enriched'\s*&& recipient\.verified === true && !recipient\.personal/.test(auto)
    && /\(recipient\.contactRole === 'recruiter' \|\| recipient\.contactRole === 'hiring-manager'\)/.test(auto)
    && /detected\.verified = hit\.verified === true;/.test(SRC) && /detected\.contactRole = \(hit\.relevance && hit\.relevance\.role\) \|\| 'other';/.test(SRC), 'wider or missing');
{
  global.chrome = global.chrome || { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } } };
  const E = require('../contact-enrichment.js');
  const job = { title: 'Risk Analyst', location: 'Dublin, Ireland' };
  const R = (title, location) => E.relevance({ title, location }, job);
  t('  the head of the role\'s own field in its country is its hiring manager', R('Head of Risk', 'Dublin, Ireland').role === 'hiring-manager' && R('Head of Risk', 'Dublin, Ireland').country === 'same');
  t('  ...one in another country is labelled so, and is not sent unattended', R('Risk Manager', 'London, United Kingdom').country === 'other');
  t('  a recruiter who hires for another field is not this job\'s recruiter', R('Technical Recruiter', 'Dublin, Ireland').role === 'other');
  t('  a general talent partner is', R('Talent Acquisition Partner', '').role === 'recruiter');
  t('  a manager of a different field is not the hiring manager', R('Engineering Manager', 'Dublin, Ireland').role === 'other');
  t('  a salesperson is nobody to this application', R('Account Executive', 'Dublin, Ireland').role === 'other');
  const L = require('../my-search-list.js');
  const titles = typeof L.TITLES === 'string' ? L.TITLES.split(/,\s*|\n/).filter(Boolean) : L.TITLES;
  const none = titles.filter((x) => !E.disciplineOf(x));
  t('  every title on the owner\'s search list has a field, so its owners can be found', none.length === 0, none.join(', '));
  t('  existing fields are unchanged', E.disciplineOf('Quality Assurance Engineer') === 'engineering' && E.disciplineOf('Senior Software Engineer') === 'engineering'
    && E.disciplineOf('Sales Recruiter') === 'sales' && E.disciplineOf('Data Scientist') === 'data', 'moved');
}
t('  ...and a format-built address can never qualify', !/verified = true/.test(fmt), 'format marked verified');
t('  it only runs after the provider lookup', SRC.indexOf('const viaProvider = await this.followupEnrich();')
  < SRC.indexOf('return this.followupFormatEmail();'), '');
t('  ...and never overwrites an address already found', /if \(!detected\.email\)/.test(fmt) && /!this\.followupToTaken\(\)/.test(fmt), '');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
