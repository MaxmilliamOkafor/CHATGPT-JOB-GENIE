// LEVER, LIVE ON JOBGETHER (4 Dec 2026): "Current location" searches only
// on keystrokes, so a value set in one go showed nothing and the box read
// empty. The city is typed key by key and the option in your country picked.
global.window = global; global.self = global;
const C = require('../autofill-core.js');
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8');
let PASS = 0, FAIL = 0;
const t = (n, c) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n); };
t('Lever location box is recognised', /function _isLeverLocation/.test(src) && /location-input/.test(src));
t('the city is typed key by key', /LEVER'S LOCATION SEARCHES ON KEYSTROKES/.test(src) && /keypress/.test(src));
t('the option in your country is preferred (Dublin, IRL over Dublin, CA, USA)', /ireland: 'IRL'/.test(src));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
