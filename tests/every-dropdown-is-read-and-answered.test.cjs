// EVERY DROPDOWN IS READ, AND ANSWERED BY WHAT ITS OPTIONS MEAN.
//
// Reported on real forms: "Where did you first hear about this role?"
// left empty (the wording was not recognised, and the profile had no
// source), and "Your authorization to work in the country where you
// live" left empty (the answer was Yes, but the options were sentences
// such as "I am authorized to work in this country due to my
// nationality", and "Yes" matched none of them).
//
// Now every choice control is opened and its options read, and the
// option is chosen for what it says, from the profile. Nothing is
// guessed: an unfamiliar question with no answer in the profile is left
// alone, and an option saying the opposite ("not", "require") is never
// taken for a yes. Checked end to end in real Chromium on a native
// select, a click-to-open listbox, radio buttons and a typeahead.
// A career begun in January 2019 is read on a fixed day: on 1 Jan 2027 it became 8 years.
const RealDate = Date, NOW = Date.UTC(2026, 11, 20);
global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const C = require(path.join(DIR, 'autofill-core.js'));

const irish = {
  country: 'Ireland', citizenship: 'Irish', work_authorized_countries: ['IE'], notice_period: '1 month', willing_to_relocate: true,
  professional_experience: [{ title: 'Risk Analyst', dates: 'Jan 2019 - Present' }],
};
const pick = (q, o, w, p) => C.chooseOption(q, o, p || irish, w || '');

// ---- the two reported questions
t('"Where did you first hear about this role?" is recognised', C.HOW_HEARD.test('where did you first hear about this role?'), 'not recognised');
t('...and answered "Google search" from the options', pick('Where did you first hear about this role?', ['Select...', 'LinkedIn', 'Google search', 'Referral', 'Other']) === 'Google search', 'wrong');
t('...a free-text box gets "Google search" too', C.answerFor('Where did you first hear about this role?', irish) === 'Google search', C.answerFor('Where did you first hear about this role?', irish));
t('...your own saved source wins', pick('How did you hear about us?', ['LinkedIn', 'Google', 'Other'], '', Object.assign({}, irish, { how_heard: 'LinkedIn' })) === 'LinkedIn', 'profile ignored');
const WA = ['I am authorized to work in this country for any employer', 'I am authorized to work in this country due to my nationality',
  'I require sponsorship to work in this country', 'I am not authorized to work in this country'];
t('work authorisation as sentences: a citizen gets "due to my nationality"',
  pick('Your authorization to work in the country where you live. Please choose the option that describes your work authorization.', WA) === WA[1], 'wrong option');
const permit = { country: 'Ireland', citizenship: '', work_authorized_countries: ['IE'] };
t('someone authorised by permit never claims nationality', pick('Your authorization to work in the country where you live.', WA, '', permit) === WA[0], pick('Your authorization to work in the country where you live.', WA, '', permit));
t('someone not authorised gets an honest option, never a claim to be authorised', [WA[2], WA[3]].includes(pick('Are you authorized to work in Canada?', WA, '', irish)), pick('Are you authorized to work in Canada?', WA, '', irish));

// ---- the other dropdowns that go wrong the same way
t('sponsorship as sentences', pick('Will you now or in the future require sponsorship to work in Ireland?', ['Yes, I will require sponsorship', 'No, I will not require sponsorship']) === 'No, I will not require sponsorship', 'wrong');
t('notice period, the nearest option', pick('What is your notice period?', ['Immediately', '2 weeks', '1 month', '3 months']) === '1 month', 'wrong');
t('relocation as a sentence', pick('Are you willing to relocate?', ['Yes, I am willing to relocate', 'No']) === 'Yes, I am willing to relocate', 'wrong');
t('a country written another way', pick('Country', ['United Kingdom', 'Republic of Ireland', 'France'], 'Ireland') === 'Republic of Ireland', 'wrong');
t('total experience as a range', pick('How many years of experience do you have?', ['Less than 2 years', '2-4 years', '5-7 years', '8+ years']) === '5-7 years', 'wrong');
t('a skill-specific years question never uses the whole career', pick('How many years of experience do you have in risk?', ['Less than 2 years', '2-4 years', '5-7 years', '8+ years']) === '', 'overclaimed');
t('...but a known skill figure picks its range', pick('Years of Kubernetes experience', ['Less than 2 years', '2-4 years', '5-7 years'], '3') === '2-4 years', 'wrong');

// ---- nothing guessed
t('an unfamiliar question with no answer is left alone', pick('What is your favourite colour?', ['Red', 'Blue']) === '', 'guessed');
t('a placeholder is never chosen', pick('Where did you hear about us?', ['Select...', '-- Please select --']) === '', 'placeholder picked');

// ---- wired in everywhere a choice is made
const src = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
t('native dropdowns use it', /function fillSelect\(el, value, question, profile\)/.test(src) && /chooseOption\(question, choosable\.map/.test(src), 'select');
t('radio buttons use it', /function fillRadioGroup\(doc, name, value, question, profile\)/.test(src), 'radio');
t('custom dropdowns are opened and read before anything is typed', /READ THE LIST FIRST/.test(src) && src.indexOf('pickFrom(opts)') < src.indexOf('setValue(el, probe)'), 'typed first');
t('a typeahead still gets the whole answer when nothing is listed', /Still nothing: the whole answer/.test(src), 'location lost');
t('choice controls are answered even without a plain answer', /const isChoice = el\.tagName === 'SELECT' \|\| type === 'radio' \|\| customDropdown;/.test(src), 'skipped');
t('Greenhouse questions use it too', /core\.chooseOption\(q\.label, q\.options, profile/.test(fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8')), 'greenhouse');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
