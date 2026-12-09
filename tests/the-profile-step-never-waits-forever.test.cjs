// THE PROFILE STEP NEVER WAITS FOREVER.
//
// "Step 2/3: Loading profile & generating tailored CV..." was on screen
// while the popup fetched your profile from the website. That fetch had no
// time limit, so a database that did not answer left the step showing with
// nothing happening, and the words said a CV was being generated when it
// was not yet. It now says what it is doing, gives up after 20 seconds,
// tries once more, and then says plainly what happened.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
t('the step says what it is doing', /updateProgress\(20, 'Step 2\/3: Loading your profile\.\.\.'\)/.test(src) && !/Loading profile & generating tailored CV/.test(src), 'old label');
t('the profile fetch has a 20 second limit', /const timer = setTimeout\(\(\) => ctl\.abort\(\), 20000\);/.test(src) && /const profileRes = await fetchProfileOnce\(/.test(src), 'no limit');
t('...is tried once more, saying so', /The website is slow to send your profile; trying again/.test(src), 'no retry');
t('...and then says plainly what happened', /Your profile did not load from the website \(no answer in 40 seconds\)/.test(src), 'no message');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
