// THE CV, COVER LETTER AND FOLLOW-UP DO NOT READ AS MACHINE-WRITTEN.
//
// Recruiters bin applications that read as generated. The tell-tale words
// ("spearheaded", "leveraged", "in today's fast-paced world", "I am
// excited to apply", dashes used as pauses) are swapped for what a person
// writes. These are not keywords and are never added: every keyword from
// the job posting is protected and left word for word, and so are email
// addresses and links. No fact, skill or number is removed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const W = require('../plain-wording.js');

test('the giveaway words become plain ones, keeping grammar and capitals', () => {
  const cv = 'SUMMARY\nResults-driven, highly motivated risk analyst with a proven track record in third-party risk.\n'
    + '- Spearheaded the ServiceNow GRC rollout, leveraging ISO 27001 controls.\n- Utilised Power BI dashboards \u2014 cutting review time by 30%.';
  assert.equal(W.clean(cv, 'cv', ['ServiceNow', 'ISO 27001', 'Power BI']),
    'SUMMARY\nRisk analyst with experience in third-party risk.\n- Led the ServiceNow GRC rollout, using ISO 27001 controls.\n- Used Power BI dashboards, cutting review time by 30%.');
});
test('letters and emails lose the stock openers', () => {
  assert.equal(W.clean('I am excited to apply for the role. Furthermore, my work aligns perfectly with your needs. In today\'s fast-paced world, risk matters.', 'letter'),
    'I would like to apply for the role. Also, my work matches your needs. Risk matters.');
});
test('a job keyword is never changed, even one that looks like a giveaway', () => {
  assert.equal(W.clean('Leveraged buyout modelling and seamless integration testing', 'cv', ['leveraged buyout', 'seamless integration']),
    'Leveraged buyout modelling and seamless integration testing');
});
test('email addresses, links, numbers and date ranges are untouched', () => {
  assert.equal(W.clean('Contact max.leveraged@gmail.com or https://example.com/spearheaded. 2019 \u2013 2021, 30%.', 'email'),
    'Contact max.leveraged@gmail.com or https://example.com/spearheaded. 2019-2021, 30%.');
});
test('it runs on the CV, the cover letter and both follow-up email paths', () => {
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.match(pop, /const sanitisedCv = polishCv\(plain\(sanitise\(/);
  assert.match(pop, /const sanitisedCover = polishLetter\(plain\(plainLetterPhrases\(/);
  assert.equal((pop.match(/PlainWording\.clean : \(t\) => t\)\(\(FollowupEmail\.renderBody \|\| FollowupEmail\.renderBlock\)/g) || []).length, 2);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8'), /<script src="plain-wording\.js"><\/script>\s*<script src="cv-polish\.js"><\/script>\s*<script src="role-cv\.js"><\/script>\s*<script src="popup\.js">/);
});
