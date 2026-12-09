// A follow-up written with no job open must not read
// "the the advertised role role at your team".
const assert = require('assert');
global.chrome = { storage: { local: { get: (k, cb) => cb && cb({}), set: (o, cb) => cb && cb() } }, runtime: {} };
const F = require('../followup-email.js');
let pass = 0;
const t = (name, fn) => { fn(); pass++; };
const tok = F.buildTokens({ myEmail: 'a@b.co', myName: 'Max Okafor' });
t('no job: title and company', () => {
  const out = F.renderBlock('I applied for the {{job_title}} role at {{company}} today.', tok);
  assert.strictEqual(out, 'I applied for the advertised role on your team today.');
});
t('no job: subject', () => {
  assert.strictEqual(F.renderBlock('Application submitted - {{job_title}}', tok), 'Application submitted - the advertised role');
});
t('real job untouched', () => {
  const real = F.buildTokens({ title: 'Data Engineer', company: 'Stripe' });
  assert.strictEqual(F.renderBlock('I applied for the {{job_title}} role at {{company}} today.', real), 'I applied for the Data Engineer role at Stripe today.');
});
t('title only, no company', () => {
  const real = F.buildTokens({ title: 'Data Engineer' });
  assert.strictEqual(F.renderBlock('I applied for the {{job_title}} role at {{company}}.', real), 'I applied for the Data Engineer role on your team.');
});
t('a {{job_title}}', () => {
  assert.strictEqual(F.renderBlock('I am applying for a {{job_title}} position.', tok), 'I am applying for the advertised role position.');
});
console.log('followup-no-job-wording: ' + pass + ' passed');
