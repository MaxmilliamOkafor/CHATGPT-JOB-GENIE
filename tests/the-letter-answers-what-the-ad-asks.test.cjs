// The letter quotes the reference the ad asks for, says you will move
// when the CV header says "Relocating to", and names what the ad asks
// that the profile cannot answer.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const log = console.log; console.log = () => {};
const R = require('../recruiter-audit.js');
console.log = log;
const cvAbroad = 'Max\nAnalyst\nDublin, Ireland  |  Relocating to London, United Kingdom  |  max@x.com\n\nSUMMARY\nx';
const cvHome = 'Max\nAnalyst\nDublin, Ireland  |  max@x.com\n\nSUMMARY\nx';
const cl = 'Max\n16 October 2026\n\nRe: Risk Analyst\n\nDear Sarah,\n\nI applied today.\n\nI rebuilt the model. I am available for a call whenever suits you.\n\nKind regards,\nMax';
let r = R.letterAnswersTheAd(cvAbroad, cl, { jdText: 'Please quote reference HR-2291 in your application.' });
t('the reference the ad asks for is quoted', /^Re: Risk Analyst, reference HR-2291$/m.test(r.text));
t('moving for the job is said, before the call line', /I am happy to relocate to London\. I am available for a call/.test(r.text));
r = R.letterAnswersTheAd(cvHome, cl, { jdText: 'Risk Analyst in Cork. Reference: R-1.' });
t('no relocation line for a job at home', !/relocate/.test(r.text));
t('no reference added when the ad does not ask for one', !/reference/.test(r.text));
r = R.letterAnswersTheAd(cvAbroad, cl.replace('I rebuilt the model.', 'I am relocating to London in May.'), { jdText: '' });
t('not said twice', (r.text.match(/relocat/g) || []).length === 1);
r = R.letterAnswersTheAd(cvHome, cl, { jdText: 'Please tell us your notice period and salary expectations.' });
t('a notice period the profile lacks is named', r.asks.some((a) => /notice period/.test(a)));
t('salary expectations are named, never written', r.asks.some((a) => /salary/.test(a)) && !/salary/.test(r.text));
r = R.letterAnswersTheAd(cvHome, cl.replace('I applied today.', 'I applied today. My notice period is one month.'), { jdText: 'State your notice period.' });
t('a letter that states the notice period is fine', !r.asks.length);
t('no em dash', !/—/.test(R.letterAnswersTheAd(cvAbroad, cl, { jdText: 'Please quote reference HR-2291.' }).text));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
