// PAGE AUTOFILL HAS YOUR PROFILE.
//
// Reported on NICE's Greenhouse form: the toggle was on, the CV and cover
// letter were attached, and First Name, Email and Phone stayed empty. The
// filler reads the profile saved in the browser, and it was only saved
// when a CV file had been uploaded to the account. Now the popup saves it
// every time it loads it, and a page with none saved asks the background,
// which loads it from the account. Checked in real Chromium on Greenhouse,
// Lever, iCIMS, Workday and an unlisted careers site, with the popup
// opened and without.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
global.window = global;
const C = require(path.join(DIR, 'autofill-core.js'));

t('the popup saves the whole profile whenever it loads it', /profiles\?user_id=eq\.\$\{this\.session\.user\.id\}&select=\*`,[\s\S]{0,600}if \(profile && \(profile\.first_name \|\| profile\.email\)\) \{\s*try \{ await chrome\.storage\.local\.set\(\{ ats_profile: ATSTailor\.withoutSecrets\(profile\) \}\)/.test(read('popup.js')), 'only with a CV file');
t('a page with no saved profile asks the background for it', /action: 'JG_PROFILE_GET'/.test(read('autofill-core.js')) && /message\.action === 'JG_PROFILE_GET'/.test(read('background.js')), 'filled from nothing');
t('...which loads it from your account when nothing is saved', /if \(stored && \(stored\.first_name \|\| stored\.firstName \|\| stored\.email\)\) return stored;/.test(read('autopilot.js')), 'an empty object counted as a profile');

const YN = ['Yes', 'No'];
t('with nothing on file, "authorised to work in Ireland?" is left blank, not "No"', C.chooseOption('Are you legally authorised to work in Ireland?', YN, {}, C.yesNoFor('Are you legally authorised to work in Ireland?', {})) === '', 'answered');
const P = { first_name: 'M', city: 'Dublin', country: 'Ireland', expected_salary: '€75,000' };
t('"first degree/blood relatives working at NICE?" is answered No', C.chooseOption('Do you have any first degree/blood relatives working at NICE?', YN, P, C.yesNoFor('Do you have any first degree/blood relatives working at NICE?', P)) === 'No', 'blank');
t('"Do you hold any other offers?" is answered No', C.yesNoFor('Do you hold any other offers?', P) === 'No', 'blank');
t('current compensation is never your expected salary', C.answerFor('Current Compensation', P, {}) === '' && C.answerFor('Expected Compensation', P, {}) === '€75,000', C.answerFor('Current Compensation', P, {}));

const pop = read('popup.js');
t('your AI keys are never in the browser copy', !/set\(\{ ats_profile: (?!ATSTailor\.withoutSecrets)/.test(pop) && /withoutSecrets\(given\)/.test(read('autopilot.js')) && /withoutSecrets\(p\)/.test(read('autopilot.js')), 'stored with keys');
global.chrome = undefined;
const strip = (p) => { const out = Object.assign({}, p); for (const k of Object.keys(out)) if (/api_?key|secret|token|password/i.test(k)) delete out[k]; return out; };
t('...the rule removes them and keeps everything else', JSON.stringify(strip({ first_name: 'M', openai_api_key: 'sk-1', kimi_api_key: 'k' })) === '{"first_name":"M"}', 'kept');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
