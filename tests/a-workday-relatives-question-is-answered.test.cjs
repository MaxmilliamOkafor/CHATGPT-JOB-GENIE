// Analog Devices Workday live test, 25 Dec 2026: "ADI has a policy addressing
// the employment of relatives. Do you currently have relatives working at
// Analog Devices?" was left for you as "a question only you can answer".
// The word "relatives" in the list of questions your profile answers had
// been written with two backspace characters (a "\b" that lost its
// backslash, 31 Oct 2026), so it never matched.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(DIR, 'workday-steps.js'), 'utf8');
test('the relatives question is one your profile answers', () => {
  const m = SRC.match(/const DOCUMENTED = (\/.*\/i);/);
  assert.ok(m);
  const re = new Function('return ' + m[1])();
  assert.ok(re.test('ADI has a policy addressing the employment of relatives. Do you currently have relatives working at Analog Devices?'));
  assert.ok(re.test('Do you have a relative employed by Acme?'));
});
test('no shipped script carries a stray control character', () => {
  for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(DIR, f), 'utf8');
    // A NUL used on purpose as a join separator is the one exception.
    const bad = s.match(/[\x01-\x08\x0B\x0C\x0E-\x1F]/);
    assert.ok(!bad, f + ' has control character ' + (bad && bad[0].charCodeAt(0)));
  }
});
