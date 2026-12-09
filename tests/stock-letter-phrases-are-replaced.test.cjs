// STOCK LETTER PHRASES ARE REPLACED WITH WHAT A PERSON WRITES.
//
// Reported: a letter closed "I look forward to the opportunity to discuss
// how my skills and experiences can contribute to the success of DLR
// Group. Thank you for considering my application." The swaps written for
// exactly this never ran: content-quality-engine.js is not loaded in the
// popup (loaded whole, its other passes turn "maxokafordev@gmail.com" into
// "gmail. Com" and cut the closing to "To discuss how..."). Only its
// phrase list now runs, on the letter, replacing and never deleting.
// Checked by replaying that letter through the full pipeline in Chromium.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
// eslint-disable-next-line no-eval
eval(src.slice(src.indexOf('function plainLetterPhrases'), src.indexOf("if (typeof window !== 'undefined') { window.JGIsNotAJobTitle")));

const close = 'I look forward to the opportunity to discuss how my skills and experiences can contribute to the success of DLR Group. Thank you for considering my application.';
t('the DLR closing reads as a person wrote it', plainLetterPhrases(close) === 'I would welcome the chance to discuss how I could contribute at DLR Group. Thank you for reading this.', plainLetterPhrases(close));
t('"I have successfully designed" -> "I designed"', plainLetterPhrases('I have successfully designed and delivered it.') === 'I designed and delivered it.', plainLetterPhrases('I have successfully designed and delivered it.'));
t('"I am excited about the opportunity to" -> "I would like to"', /^I would like to bring/.test(plainLetterPhrases('I am excited about the opportunity to bring my skills.')), plainLetterPhrases('I am excited about the opportunity to bring my skills.'));
t('"...aligns with your goals." -> a plain close', plainLetterPhrases('I look forward to discussing how my experience aligns with your goals.') === 'I would welcome the chance to talk it through.', plainLetterPhrases('I look forward to discussing how my experience aligns with your goals.'));
const header = 'Dublin, Ireland | Email: maxokafordev@gmail.com | +353 087 426 1508\nhttps://maxmilliamlabs-ai.web.app';
t('addresses and links are never touched', plainLetterPhrases(header) === header, plainLetterPhrases(header));
t('it runs on the cover letter, not the CV', /const sanitisedCover = polishLetter\(plain\(plainLetterPhrases\(sanitise\(/.test(src) && !/const sanitisedCv = plainLetterPhrases/.test(src), 'wrong document');
t('the whole engine is still not loaded in the popup', !/content-quality-engine\.js/.test(fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8')), 'loaded');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
