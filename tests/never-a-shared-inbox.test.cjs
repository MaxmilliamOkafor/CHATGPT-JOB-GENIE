// A follow-up never goes to a shared inbox (billing@, support@,
// all-staff@...), however the address was found. Hiring inboxes and
// people are fine.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const S = require('../shared-inboxes.js');
for (const e of ['billing@acme.com', 'support-eu@acme.com', 'all-staff@acme.com', 'admin@acme.com', 'noreply@acme.com', 'no-reply@acme.com',
  'press@acme.com', 'accessibility@acme.com', 'privacy@acme.com', 'legal@acme.com', 'security@acme.com', 'sales@acme.com', 'ar@acme.com', 'invoices@acme.com', 'everyone@acme.com'])
  t(e + ' is shared', S.isShared(e), S.why(e));
for (const e of ['careers@acme.com', 'jobs@acme.com', 'recruiting@acme.com', 'talent.acquisition@acme.com', 'hr@acme.com', 'people@acme.com',
  'sales.recruiting@acme.com', 'sarah.kelly@acme.com', 'ar.smith@acme.com', 'pr.kumar@acme.com', 'careyann@acme.com'])
  t(e + ' is not', !S.isShared(e), S.why(e));
const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const gates = (pop.match(/SharedInboxes\.why\(ctx\.email\)/g) || []).length;
t('checked in the run, in the Gmail window and in the background send', gates >= 3, gates);
t('loaded in the popup', /<script src="shared-inboxes\.js"><\/script>/.test(fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8')));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
