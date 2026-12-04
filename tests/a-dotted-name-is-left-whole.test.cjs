// A DOTTED NAME IS LEFT WHOLE.
//
// The vocabulary mirror swaps a CV's "js" for the posting's "JavaScript".
// It matched the ".js" of "TensorFlow.js avatar" and ate the space after
// it, and a real CV shipped "TensorFlow.Javascriptavatar".
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
require(require('path').join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;
const JD = 'We use JavaScript and TypeScript daily, with Node.js services.';
const run = (s) => RA.mirrorJdVocabulary(s, JD).text;
for (const [cv, want] of [
  ['with a TensorFlow.js avatar, keeping patients engaged', 'with a TensorFlow.js avatar, keeping patients engaged'],
  ['services in Node.js and Next.js', 'services in Node.js and Next.js'],
  ['services in JS and Python', 'services in JavaScript and Python'],
  ['wrote js tooling', 'wrote JavaScript tooling'],
  ['wrote ts scripts', 'wrote TypeScript scripts'],
  ['the file main.ts compiles', 'the file main.ts compiles'],
  ['its costs rose', 'its costs rose'],
]) t('  ' + JSON.stringify(cv), run(cv) === want, JSON.stringify(run(cv)));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
