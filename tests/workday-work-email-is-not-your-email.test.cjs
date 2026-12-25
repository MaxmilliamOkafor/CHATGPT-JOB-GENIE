// Citi Workday live test, 25 Dec 2026: "What was your work email?" (asked
// about a past job at Citi) got your personal email, because Workday's own
// email box was found by the word "email" in any label.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
function page(label) {
  const dom = new JSDOM('<!doctype html><body><div data-automation-id="formField-x"><label>' + label + '</label><input type="text"></div></body>',
    { url: 'https://citi.wd5.myworkdayjobs.com/en-US/2/job/X_1/apply', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  for (const f of ['autofill-core.js', 'workday-engine.js']) w.eval(fs.readFileSync(path.join(DIR, f), 'utf8'));
  return w.JGWorkdayDom;
}
test('a past job\'s work email box is not your email box', () => {
  assert.strictEqual(page('What was your work email?').field('email'), null);
  assert.strictEqual(page('Referrer email').field('email'), null);
});
test('your own email box is still found', () => {
  assert.ok(page('Email Address').field('email'));
  assert.ok(page('E-mail').field('email'));
});
