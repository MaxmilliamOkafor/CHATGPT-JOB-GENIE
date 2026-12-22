// A follow-up with no job ID never carries an empty "Details to locate my
// application:" heading; with one, the heading and the ID both stay. The
// signature carries the owner's real details from the profile (+353 87 426 1508).
const assert = require('node:assert/strict');
global.window = global;
global.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } } };
const F = require('../followup-email.js');
(async () => {
  const a = await F.compose({ email: 'elena@acme.io', contactEmail: 'elena@acme.io', contactName: 'Elena Example', title: 'Platform Engineer', company: 'Acme', attachmentNames: ['cv.pdf', 'cl.pdf'], myName: 'Maxmilliam Okafor', myEmail: 'maxokafordev@gmail.com', myPhone: '+353 87 426 1508', myLinkedin: 'https://www.linkedin.com/in/maxokafor/' });
  assert.ok(!/Details to locate my application:/.test(a.body), a.body);
  assert.ok(/^Dear Elena,/.test(a.body), 'the name LeadOcean linked to the address');
  assert.ok(/\n\+353 87 426 1508\nmaxokafordev@gmail\.com\n/.test(a.body), 'signature');
  assert.ok(!/maps[^.]*maps/.test(a.body), 'no repeated word in one sentence');
  const b = await F.compose({ email: 'x@acme.io', title: 'T', company: 'Acme', jobId: 'R123', referenceBlock: 'Job ID: R123' });
  assert.ok(/Details to locate my application:\nJob ID: R123/.test(b.body), b.body);
  console.log('the-follow-up-has-no-empty-heading: 5 passed');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
