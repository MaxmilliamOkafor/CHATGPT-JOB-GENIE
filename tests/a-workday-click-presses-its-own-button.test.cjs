// "Create Account" on Workday presses Create Account, not the cover over "Sign In" beside it (30 Dec 2026).
// Workday lays an invisible cover over some buttons. The first cover found beside "Create Account" is the one over "Sign In".
const fs = require('fs'), path = require('path');
let PASS = 0, FAIL = 0;
const t = (n, c) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n); };
const src = fs.readFileSync(path.join(__dirname, '..', 'workday-engine.js'), 'utf8');
const i = src.indexOf('  function clickFilterOf(el) {'), code = src.slice(i, src.indexOf('\n  }\n', i) + 5);
const box = (l) => ({ getBoundingClientRect: () => ({ left: l, top: 0, right: l + 100, bottom: 20, width: 100, height: 20 }) });
const cover = box(0), signIn = box(0), create = box(200), parent = { querySelector: () => cover, querySelectorAll: () => [cover] };
[cover, signIn, create].forEach((b) => { b.parentElement = parent; });
const of = new Function('qa', 'sel', 'isVisible', code + '\nreturn clickFilterOf;')((s, r) => r.querySelectorAll(s), (k) => k, () => true);
t('Create Account is not pressed through the cover over Sign In', of(create) === null);
t('Sign In is pressed through its own cover', of(signIn) === cover);
t('no button, no cover', of(null) === null);
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
