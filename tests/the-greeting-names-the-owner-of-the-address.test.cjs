// THE GREETING NAMES THE PERSON ONLY WHEN THE ADDRESS IS THEIRS.
//
// Every note opened "Dear Hiring Manager", including one going to
// aoife.byrne@, which reads as a mass mailing. The first name is used
// only when the mailbox is spelled from that name, so it cannot be wrong.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
global.chrome = { storage: { local: { get() {}, set() {} } } };
require(require('path').join(__dirname, '..', 'followup-email.js'));
const F = global.FollowupEmail;
const g = (name, email) => F.buildTokens({ contactName: name, email }).greeting_name;
for (const [name, email, want] of [
  ['Aoife Byrne', 'aoife.byrne@acme.ie', 'Aoife'],
  ['Aoife Byrne', 'abyrne@acme.ie', 'Aoife'],
  ['Aoife Ní Bhriain', 'aoife.nibhriain@acme.ie', 'Aoife'],
  ['AOIFE BYRNE', 'aoife_byrne@acme.ie', 'Aoife'],
  ['Aoife Byrne', 'careers@acme.ie', 'Hiring Manager'],
  ['Tom Lead', 'aoife.byrne@acme.ie', 'Hiring Manager'],
  ['Aoife', 'aoife@acme.ie', 'Hiring Manager'],
  ['', 'talent@acme.ie', 'Hiring Manager'],
]) {
  t('  ' + JSON.stringify(name).padEnd(20) + ' ' + email.padEnd(26) + ' -> ' + want, g(name, email) === want, g(name, email));
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
