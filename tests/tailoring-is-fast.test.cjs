// TAILORING IS FAST (4 Dec 2026, Max: "why did the Tailor take forever").
// A run took 134s: ~10s of deliberate "throttle" waits, the files built
// seven times, and every job tab that loaded started its own run.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
t('no throttle wait before or after an AI call', !/OpenAI throttle/.test(src), 'a throttle remains');
t('retries still back off', /backoffDelay = Math\.min\(BASE_DELAY_MS/.test(src), 'backoff gone');
const b = src.slice(src.indexOf('  buildDocxArtifact() {'), src.indexOf('  buildDocxArtifact() {') + 900);
t('the files are built once per text', /this\._builtFor/.test(b) && /return;/.test(b.slice(b.indexOf('_builtFor'))), 'no memo');
const l = src.slice(src.indexOf("message.action === 'TRIGGER_EXTRACT_APPLY'"), src.indexOf("message.action === 'TRIGGER_EXTRACT_APPLY'") + 3600);
t('a background tab starts no tailoring', /not-the-active-tab/.test(l), 'missing');
t('a job tailored in the last 30 minutes is not tailored again by itself', /already-tailored/.test(l) && (/30 \* 60000/.test(l) || (/alreadyDoneFor\(/.test(l) && /async alreadyDoneFor[\s\S]{0,1600}30 \* 60000/.test(src))), 'missing');
t('a run in progress is not queued behind', /'busy'/.test(l), 'missing');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
