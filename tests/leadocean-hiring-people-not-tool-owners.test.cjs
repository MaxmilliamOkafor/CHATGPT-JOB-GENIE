// RANKED ON REAL TEAMS, 24 DEC 2026 (bunq, GitLab, Figma, Channable): who is
// written to is somebody who hires for the job. Names here are made up.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../flow-linkedin.js');
const L = require('../leadocean.js');
const row = (name, title, city, country, headline) => ({ name, title, headline: headline || title, location: city + ', ' + country, has_email: true, email_status: 'verified', email_type: 'work', person_id: name, public_identifier: name });
const best = (rows, title, location) => L.rankRecruiters(rows, L.briefOf({ title, location, company: 'Example' }))[0].row.name;

const team = [row('owner', 'Recruitment Product Owner', 'Amsterdam', 'Netherlands'), row('leaders', 'Recruitment Lead, Leadership', 'Amsterdam', 'Netherlands'), row('general', 'Recruiter', 'Amsterdam', 'Netherlands')];
test('the owner of the recruiting tools does not hire product managers', () => assert.equal(best(team, 'Product Manager', 'Amsterdam, Netherlands'), 'general'));
test('a leadership-only recruiter waits for leadership jobs', () => {
  assert.equal(best(team, 'Compliance Officer', 'Amsterdam, Netherlands'), 'general');
  assert.equal(best(team, 'Head of Engineering', 'Amsterdam, Netherlands'), 'leaders');
});
test('a hashtag is not a desk', () => {
  const r = [row('sales', 'Recruitment Manager', 'London', 'United Kingdom', 'Recruitment Manager leading a Sales Recruitment team across EMEA #remote #devops'), row('tech', 'Manager, Technical Recruiting', 'London', 'United Kingdom')];
  assert.equal(best(r, 'Backend Engineer', 'Remote, United Kingdom'), 'tech');
  assert.equal(best(r, 'Account Executive', 'Remote, United Kingdom'), 'sales');
});
test('"GTM & Leadership Hiring" still wins the sales job', () => assert.equal(best([row('any', 'Senior Talent Partner', 'London', 'United Kingdom'), row('gtm', 'Talent - GTM & Leadership Hiring', 'London', 'United Kingdom')], 'Account Executive', 'London, England'), 'gtm'));
test('an HR People Partner is behind a recruiter', () => assert.equal(best([row('hr', 'People Partner, Product & Design', 'San Francisco', 'United States'), row('rec', 'Technical Sourcer', 'San Francisco', 'United States')], 'Product Designer', 'San Francisco, CA'), 'rec'));
