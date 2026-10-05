// The person Apollo finds gets the note with the tailored CV and cover
// letter through the Gmail connection, as "Send test to me" does, as soon
// as the documents exist.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
global.self = globalThis;
const C = require('../contact-enrichment.js');
const CE = C.relevance ? C : globalThis.ContactEnrichment;
const job = { title: 'Risk Analyst', location: 'Dublin, Ireland' };
const role = (title, loc) => CE.relevance({ title, location: loc || 'Dublin, Ireland' }, job);

t('a Talent Lead is read as a recruiter', role('Talent Lead').role === 'recruiter');
t('a People Business Partner is read as a recruiter', role('People Business Partner').role === 'recruiter');
t('a Head of Risk is the hiring manager for a risk job', role('Head of Risk').role === 'hiring-manager');
t('a sales manager is neither', role('Sales Manager').role === 'other');

const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(pop)[0];
t('a shown-by-Apollo recruiter or hiring manager is sent in the background wherever they are based',
  /\(recipient\.contactRole === 'recruiter' \|\| recipient\.contactRole === 'hiring-manager'\)/.test(auto) && !/contactCountry/.test(auto));
t('a warned or unverified address still opens in Gmail', /recipient\.verified === true && !recipient\.personal/.test(auto));
t('it is sent through the same path as Send test to me, with the documents', /this\.followupSend\(\{ test: false \}\)/.test(auto) && /const files = this\.followupAttachments\(\);/.test(auto));
t('tailored by hand, it does not wait for the site to confirm', /waitForSubmit: o\.waitForSubmit === true/.test(pop));
t('it waits for the documents and the lookup first',
  pop.indexOf('if (this.contactDetection) { try { await this.contactDetection; }') !== -1
  && pop.indexOf("// Documents exist and are stored: the note can now carry them.") < pop.indexOf("else if (!(await this.handOffFollowup())) await this.autoSendFollowup();"));

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
