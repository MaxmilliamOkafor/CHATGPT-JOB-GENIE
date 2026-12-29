// Max's answer (29 Dec 2026): bound by no confidentiality, patent, non-compete or similar agreement.
// Wordings without "non-compete" were answered Yes, and "Are you free from any...?" No.
const fs = require('fs'), path = require('path'), test = require('node:test'), assert = require('node:assert');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8'));
const C = dom.window.AutofillCore, YN = ['Yes', 'No'];
const HELD = [
 "Are you bound by a continuing confidentiality or patent agreement or any agreements that contain a restrictive covenant including a non-compete, non-solicitation or non-disclosure?",
 "Are you subject to a non-compete agreement?",
 "Are you restricted by a non-competition clause?",
 "Are you bound by any confidentiality agreement?",
 "Are you currently bound by a confidentiality, non-disclosure or invention assignment agreement with a current or former employer?",
 "Are you party to any non-disclosure agreement (NDA) with a previous employer?",
 "Do you have any patent or invention assignment agreements with a former employer?",
 "Do you have any agreements with current or former employers that would restrict your ability to work for us?",
 "Have you signed a non-compete, non-solicit or confidentiality agreement with your current employer?",
 "Are you under any contractual obligation or restrictive covenant that could limit your ability to perform this job?",
 "Are you bound by any agreements, such as non-solicitation or trade secret agreements, that may affect your employment with us?",
 "Are you subject to any post-employment restrictions?",
 "Do you have a non-compete?"
];
const FREE = [
 "Are you free from any non-compete or restrictive covenant?",
 "Can you confirm that you are not bound by any non-compete agreement?"
];
const OTHER = [
 "Are you willing to sign a confidentiality agreement?",
 "Would you be willing to sign a non-disclosure agreement?",
 "Are you willing to sign a non-compete agreement?",
 "Do you agree to keep the interview process confidential?",
 "Do you have experience drafting non-disclosure agreements?",
 "Do you have experience with patent law?",
 "If you are bound by a non-compete agreement, please describe it.",
 "Do you have any prior inventions to exclude from the invention assignment agreement?"
];
const all = (q, p) => [C.yesNoFor(q, p), C.chooseOption(q, YN, p, ''), C.answerFor(q, p)];
test('bound by one: No, on lists, buttons and text boxes', () => { for (const q of HELD) assert.deepStrictEqual(all(q, {}), ['No', 'No', 'No'], q); });
test('free of any: Yes', () => { for (const q of FREE) assert.deepStrictEqual(all(q, {}), ['Yes', 'Yes', 'Yes'], q); });
test('your own setting wins', () => { assert.strictEqual(C.yesNoFor(HELD[1], { non_compete: 'Yes' }), 'Yes'); assert.strictEqual(C.yesNoFor(FREE[0], { non_compete: 'Yes' }), 'No'); });
test('experience with agreements is a skill, never a consent', () => { for (const q of OTHER.filter((x) => /experience/.test(x))) assert.deepStrictEqual(all(q, {}), ['', '', ''], q); });
