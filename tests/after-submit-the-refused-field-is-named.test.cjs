// AFTER SUBMIT, THE FIELD THE BROWSER REFUSES IS NAMED.
//
// A page that does not move after Submit often holds a field its own
// validation refuses ("Please fill out this field") with no red text
// anywhere. Apply for me names each one by its label, so "fields need
// you" points at the exact field. Bot traps are never named, and before
// Submit nothing extra is listed (the required-field check covers it).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const engine = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');

t('the browser\'s refusals are read only after Submit', /if \(afterSubmitNow\) \{ try \{ errors\.push\(\.\.\.refusedByBrowser\(\)\); \} catch \(e\) \{\} \}/.test(engine)
  && /afterSubmitNow = !!o\.afterSubmit;/.test(engine), 'guard missing');
t('Submit is still pressed only on a clean page', (engine.match(/realClick\(submit\)/g) || []).length === 1, 'presses');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (!JSDOM) { console.log('  SKIP  page check (jsdom not installed)'); finish(); }
else {
  const dom = new JSDOM('<!doctype html><body><form>'
    + '<label for="em">Email address *</label><input id="em" type="email" required value="max@">'
    + '<label for="fn">First name</label><input id="fn" required value="Max">'
    + '<label for="ln">Last name *</label><input id="ln" required>'
    + '<label for="bot">This input is for robots only, do not enter if you are human</label><input id="bot" name="website" required>'
    + '<input type="hidden" name="token" required>'
    + '</form></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  // jsdom lays nothing out: every field gets a size.
  w.Element.prototype.getBoundingClientRect = function () { return { width: 120, height: 20, top: 0, left: 0, right: 120, bottom: 20 }; };
  w.eval(engine);
  const E = w.JGApplyEngine;
  const named = E.refusedByBrowser();
  t('the empty required field is named', named.some((x) => /^Last name \(/.test(x)), JSON.stringify(named));
  t('...and the email the browser refuses', named.some((x) => /^Email address \(/.test(x)), JSON.stringify(named));
  t('...each with the browser\'s own message', named.every((x) => /\(.+\)$/.test(x)), JSON.stringify(named));
  t('a filled field is not', !named.some((x) => /^First name/.test(x)), JSON.stringify(named));
  t('a bot trap is never named', !named.some((x) => /robots/i.test(x)), JSON.stringify(named));
  t('a hidden input is never named', named.length === 2, JSON.stringify(named));
  finish();
}
function finish() { console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0); }
