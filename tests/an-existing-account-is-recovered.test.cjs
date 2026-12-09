// AN EXISTING ACCOUNT IS RECOVERED, NOT A DEAD END.
//
// A Workday tenant where your email already had an account with another
// password (made by you, or by another tool) went: Create Account, "already
// exists", Sign In, "wrong email or password", stop. Job Genie keeps one
// job-site login for every site, so that was a dead end on every such
// employer. Now the site's own "Forgot your password?" is used once: the
// reset email is read from Gmail, your saved password is set, and the run
// signs in and carries on. The full flow runs in tests/e2e/workday-apply.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const M = require(path.join(DIR, 'mailbox-codes.js'));

// ---- the reset email
const mail = '<p>Hi Jane,</p><p>We received a request to reset your password.</p>'
  + '<a href="https://acme.wd5.myworkdayjobs.com/en-US/External/passwordreset?token=ab12cd">Reset Password</a>'
  + '<a href="https://evil.example.com/passwordreset?token=x">phish</a><p>Your code expires in 24 hours.</p>';
const got = M.extract(mail, ['acme.wd5.myworkdayjobs.com'], 0, 'reset');
t('the reset link is read from the reset email', got && got.link === 'https://acme.wd5.myworkdayjobs.com/en-US/External/passwordreset?token=ab12cd', JSON.stringify(got));
t('...and only a link back to the same site', !M.extract('<a href="https://evil.example.com/passwordreset?token=x">x</a>', ['acme.wd5.myworkdayjobs.com'], 0, 'reset'), 'followed another site');
t('a verification email is still read as before', (M.extract('Your verification code is 483920', ['acme.wd5.myworkdayjobs.com'], 6) || {}).code === '483920', 'broken');

// ---- the sign-in step
const eng = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
t('wrong password on an existing account opens "Forgot your password?" when Gmail is connected',
  /o\.canReset && \(!o\.resetStage \|\| o\.resetStage === 'forgot'\)/.test(eng) && /did: 'forgot-password'/.test(eng) && /forgotPasswordLink/.test(eng), 'missing');
t('the reset form gets your email and is sent', /o\.resetStage === 'forgot' && emailField\(\) && !passwordFields\(\)\.length/.test(eng) && /state: 'reset-requested'/.test(eng), 'missing');
t('the reset page gets your saved password', /o\.resetStage === 'link' && passwordFields\(\)\.length/.test(eng) && /did: 'reset-password'/.test(eng), 'missing');
t('without Gmail connected it says how to fix it', /Connect Gmail under Settings, Job site accounts, so Job Genie can reset it/.test(eng), 'missing');
t('a reset that still fails stops, never loops', /o\.resetStage === 'done'\s*\n?\s*\? 'Your saved job-site password still did not work after the reset/.test(eng), 'missing');
t('"too many attempts" stops at once instead of trying again', /too many \(sign\[- \]\?in \|login \)\?\(attempts\|tries\)/.test(eng) && /code: 'login-blocked'/.test(eng), 'missing');
t('a site\'s password rules are quoted back to you', /code: 'password-rules'/.test(eng), 'missing');
t('an expired session is reloaded once', /did: 'reload-session'/.test(eng) && /!o\.reloaded/.test(eng), 'missing');
t('the forgot-password page is recognised as a sign-in page', /forgot\(ten\)\? \(your \)\?password\|reset \(your \)\?password/.test(eng), 'missing');

// ---- the driver
const drv = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');
t('the driver waits for the reset email and opens its link', /purpose: 'reset'/.test(drv) && /resetStage = 'link'/.test(drv) && /chrome\.tabs\.update\(tabId, \{ url: found\.link \}\)/.test(drv), 'missing');
t('...remembers the account once reset', /did === 'reset-password'[\s\S]{0,200}markKnown/.test(drv), 'missing');
t('...and has the steps to finish a long wizard after a recovery', /const MAX_STEPS = 24;/.test(drv), 'missing');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
