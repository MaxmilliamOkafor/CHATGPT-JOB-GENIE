// "I am a protected veteran, but I choose not to self-identify the classifications"
// says the user IS one: never the way of not answering (seen on Pinpoint, 29 Dec 2026).
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'workday-engine.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)) + b.length);
const rx = new Function(cut('  const rx = ', ';\n') + cut('  const saysNothing = ', ';\n') + cut('  const DECLINE_RX = ', ']));') + 'return DECLINE_RX')();
let bad = 0; const t = (n, ok) => { if (!ok) { bad++; console.log('FAIL ' + n); } else console.log('ok ' + n); };
t('a claim is not a decline', !rx.test('I am a protected veteran, but I choose not to self-identify the classifications to which I belong'));
t('"Yes, but I prefer not to say more" is a claim', !rx.test('Yes, but I prefer not to say more'));
for (const x of ['I choose not to identify', "I don't wish to answer", 'Prefer not to say', 'Decline to self-identify']) t('"' + x + '" is a decline', rx.test(x));
process.exit(bad ? 1 : 0);
