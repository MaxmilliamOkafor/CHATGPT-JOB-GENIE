// Analog Devices Workday live test, 25 Dec 2026: My Experience had a
// Websites list but no LinkedIn field, and the Review page showed your
// portfolio and GitHub without your LinkedIn.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(DIR, 'workday-steps.js'), 'utf8');
function sitesFor(me, hasLinkedinBox) {
  const m = SRC.match(/\n    const sites = (.*);\n/);
  assert.ok(m, 'the Websites list is worked out from your LinkedIn too');
  const d = { field: (k) => (k === 'linkedin' && hasLinkedinBox ? {} : null) };
  return new Function('me', 'd', 'return ' + m[1] + ';')(me, d);
}
const ME = { linkedin: 'https://www.linkedin.com/in/x/', sites: ['https://x.dev/', 'https://github.com/x'] };
test('no LinkedIn box: LinkedIn goes first in Websites', () => {
  assert.deepStrictEqual(sitesFor(ME, false), ['https://www.linkedin.com/in/x/', 'https://x.dev/', 'https://github.com/x']);
});
test('a LinkedIn box: Websites keep only your other sites', () => {
  assert.deepStrictEqual(sitesFor(ME, true), ME.sites);
});
test('LinkedIn is never listed twice', () => {
  const me = { linkedin: ME.linkedin, sites: [ME.linkedin] };
  assert.deepStrictEqual(sitesFor(me, false), [ME.linkedin]);
});
