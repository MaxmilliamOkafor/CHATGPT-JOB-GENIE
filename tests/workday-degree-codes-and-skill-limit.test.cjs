// Salesforce, 24 Dec 2026: an MSc went in as "MA" and 24 skills where ten fit.
const test = require('node:test'), assert = require('node:assert');
global.window = global; if (!global.document) global.document = {}; if (!global.location) global.location = { hostname: '', pathname: '' };
require('../workday-steps.js');
const W = global.JGWorkday;
test('a degree is its exact code, or none', () => {
  for (const [d, c] of [['MSc Artificial Intelligence and Machine Learning', 'MS'], ['BSc Computer Science', 'BS'], ['Bachelor of Science (Hons)', 'BS'], ['Master of Science', 'MS'],
    ['BA History', 'BA'], ['Master of Arts', 'MA'], ['MBA', 'MBA'], ['Master of Business Administration', 'MBA'], ['Master of Business Administration (MBA)', 'MBA'], ['Bachelor of Business Administration', ''], ['PhD Physics', 'PhD'], ['MEng Software Engineering', ''], ["Master's Degree", ''], ['', '']]) assert.equal(W.degreeCode(d), c, d);
});
test('a stated skill limit is read; anything else is no limit', () => {
  assert.equal(W.skillLimit('Add up to 10 hard and/or soft skills that highlight your professional abilities.'), 10);
  assert.equal(W.skillLimit('Maximum of 15 skills'), 15);
  assert.equal(W.skillLimit('Type to Add Skills'), 0);
  assert.equal(W.skillLimit('Upload up to 5 files. Skills'), 0);
});
