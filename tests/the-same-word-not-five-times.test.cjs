// THE SAME WORD, NOT FIVE TIMES.
//
// Enhancv's checker flags repetition, and a recruiter notices it before
// anything else on the page. Measured on seven real tailored CVs: no
// spelling mistakes and almost no vague words, but "cutting" four times,
// "rather than" four, "authored" four, "daily" five, "Led" opening three
// bullets. From the third use on, a style word now gets a plain synonym.
// A word the posting uses is a keyword and is never changed, and neither
// is anything outside the bullets.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const cv = ['PROFESSIONAL EXPERIENCE', 'Meta January 2023 - Present', 'Software Engineer',
  '- Rewrote the ads platform, cutting latency by 40% rather than adding servers.',
  '- Moved two services, cutting review time rather than headcount.',
  '- Migrated the ledger, cutting costs by 30% rather than hiring.',
  '- Authored design docs; authored runbooks; authored the API guide.',
  '- Automated the daily regulatory feed, meeting every deadline; released every two weeks; checked it daily.',
  '- Reported every week and every month and every quarter.',
  'TECHNICAL SKILLS', 'Cutting tools: none, cutting, cutting, cutting'].join('\n');
const r = RA.varyRepetition(cv, '', null);
const lines = r.text.split('\n');
t('the first two uses stay as written', /cutting latency by 40% rather than/.test(lines[3]) && /cutting review time rather than/.test(lines[4]), lines.slice(3, 5).join(' | '));
t('the third use gets a synonym', /reducing costs by 30% instead of hiring/.test(lines[5]), lines[5]);
t('"authored" three times becomes authored, authored, wrote', /Authored design docs; authored runbooks; wrote the API guide/.test(lines[6]), lines[6]);
t('numbers never change', (r.text.match(/\d+%?/g) || []).join() === (cv.match(/\d+%?/g) || []).join(), 'changed');
t('"daily" before a noun stays an adjective', /the daily regulatory feed/.test(lines[7]), lines[7]);
t('"every" before a number stays', /every two weeks/.test(lines[7]), lines[7]);
t('nothing outside the bullets is touched', lines[10] === 'Cutting tools: none, cutting, cutting, cutting', lines[10]);
t('a capitalised opener stays capitalised', RA.varyRepetition('- Led a.\n- Led b.\n- Led c.', '', null).text.split('\n')[2].startsWith('- Headed'), RA.varyRepetition('- Led a.\n- Led b.\n- Led c.', '', null).text);

// a word the posting uses is a keyword
const kw = RA.varyRepetition('- Led a.\n- Led b.\n- Led c.\n- Built x.\n- Built y.\n- Built z.', 'You have led teams and built data platforms.', null);
t('a word the posting uses is never varied', !kw.varied.length && kw.text === '- Led a.\n- Led b.\n- Led c.\n- Built x.\n- Built y.\n- Built z.', JSON.stringify(kw.varied));

// it runs in the audit every tailored CV goes through
const audited = RA.runRecruiterAudit({ cvText: cv, jdText: 'Senior engineer for payments', jdTitle: 'Senior Engineer', jdCompany: 'Acme', originalCV: cv });
t('the recruiter audit varies repetition and says so', audited.report.fixes.some((x) => /^repetition: /.test(x)), audited.report.fixes.join(' || '));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
