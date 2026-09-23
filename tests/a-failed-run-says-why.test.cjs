// A FAILED RUN SAYS WHY, AND KEEPS SAYING IT.
//
// Reported: tailoring "just randomly stops". The run had failed, but the
// progress card was hidden and the reason lived only in a toast that
// vanished after a few seconds, as raw JSON ({"error":"..."}). Now the
// reason stays in the card, in the server's own sentence.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');

const start = src.indexOf('async triggerExtractApplyWithUI(');
const body = src.slice(start, src.indexOf('updateStepUI(stepNum, status) {', start));
const onError = body.slice(body.indexOf('} catch (error) {'), body.indexOf('} finally {', body.indexOf('} catch (error) {')));
t('the error keeps the progress card on screen', /progressContainer\?\.classList\.remove\('hidden'\)/.test(onError) && !/progressContainer\?\.classList\.add\('hidden'\)/.test(onError), 'card hidden on error');
t('...with the reason written in it', /progressText\.textContent = `Error: \$\{error\.message\}`/.test(onError), 'no reason');
t('the server\'s own sentence is shown, not its JSON', /j\.userMessage \|\| j\.message \|\| j\.error/.test(src), 'raw JSON');
t('a dropped connection gets a sentence too', /The tailoring service did not answer/.test(src), 'bare throw');
t('the chosen AI model is never switched behind your back', !/setPreferred\(other\)/.test(src), 'switches model');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
