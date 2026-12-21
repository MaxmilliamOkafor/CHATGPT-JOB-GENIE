// "TELL US ABOUT YOURSELF", "SUMMARY", "ADDITIONAL INFORMATION": NO
// "DEAR HIRING MANAGER", NO "WARM REGARDS" (3.13.73).
//
// With no summary in the profile these boxes fell back to the cover letter,
// greeting and sign-off included, so the box read as a pasted letter.
// Now they get the letter's paragraphs only. A box that asks for a cover
// letter, or a message to the hiring team, still gets the whole letter.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP about-you boxes: jsdom not installed'); process.exit(0); }
const fs = require('fs');
const path = require('path');
const ROOT = process.env.JG_ROOT || path.join(__dirname, '..');

const LETTER = 'Maxmilliam Okafor\nDublin, Ireland | maxokafordev@gmail.com\n\nDear Hiring Manager,\n\n' +
  "I'm reaching out because the role sits where I do my best work: solving hard technical problems with customers.\n\n" +
  'At Accenture I led the architecture of five pre-sales bids.\n\n' +
  "Thank you for taking the time to read my application. I'd love to talk more.\n\nWarm regards,\nMaxmilliam Okafor";
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', cover_letter: LETTER };

function core() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://job-boards.greenhouse.io/acme/jobs/1', runScripts: 'outside-only' });
  const w = dom.window;
  w.chrome = { storage: { local: { get: (k, cb) => { cb && cb({}); return Promise.resolve({}); }, set() {} }, onChanged: { addListener() {} } },
    runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage() {} } };
  w.eval(fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8'));
  return w;
}

for (const q of ['Tell us about yourself', 'Summary', 'Bio', 'Additional information', 'Anything else you would like us to know?']) {
  test(`"${q}" gets the letter's paragraphs, no greeting and no sign-off`, () => {
    const w = core();
    const a = String(w.AutofillCore.answerFor(q, P, {}));
    w.close();
    assert.ok(a.startsWith("I'm reaching out"), a.slice(0, 80));
    assert.ok(!/dear hiring manager/i.test(a), 'greeting left in');
    assert.ok(!/warm regards/i.test(a), 'sign-off left in');
    assert.ok(!/Maxmilliam Okafor\s*$/.test(a), 'name under the sign-off left in');
    assert.ok(!/@/.test(a), 'contact block left in');
    assert.ok(/five pre-sales bids/.test(a) && /read my application/.test(a), 'body cut');
  });
}

for (const q of ['Cover letter', 'Message to the hiring team']) {
  test(`"${q}" still gets the whole letter`, () => {
    const w = core();
    const a = String(w.AutofillCore.answerFor(q, P, {}));
    w.close();
    assert.ok(a.startsWith('Dear Hiring Manager,'), a.slice(0, 60));
    assert.ok(/Warm regards,\nMaxmilliam Okafor$/.test(a));
  });
}

test('a summary in the profile still wins over the letter', () => {
  const w = core();
  const a = String(w.AutofillCore.answerFor('Tell us about yourself', Object.assign({ summary: 'Solutions architect.' }, P), {}));
  w.close();
  assert.equal(a, 'Solutions architect.');
});
