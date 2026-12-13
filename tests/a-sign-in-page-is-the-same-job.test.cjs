// A SIGN-IN PAGE IS THE SAME JOB.
//
// McKesson Workday, Senior Data Platform Engineer (JR0156682), 13 Dec 2026:
// Apply for me stopped at Sign In, and pressed again from that page it said
// "Held: you already applied for this same role at McKesson (\"Senior Data
// Platform Engineer\"), posted for another place." Nothing had been sent:
// the "earlier application" was the first try of this very posting, from
// its .../apply/applyManually page, and ".../login?redirect=%2F...JR0156682
// %2Fapply%2FapplyManually" was not seen as the same job. The same role
// posted for another city is still held.
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../posting-gates.js');
const Q = require('../bulk-queue.js');
const now = Date.parse('2026-12-13T05:06:00Z');
const BASE = 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers';
const APPLY = BASE + '/job/Cork/Senior-Data-Platform-Engineer_JR0156682/apply/applyManually';
const LOGIN = BASE + '/login?redirect=%2Fen-US%2FExternal_Careers%2Fjob%2FCork%2FSenior-Data-Platform-Engineer_JR0156682%2Fapply%2FapplyManually';
const first = { title: 'Senior Data Platform Engineer', company: 'McKesson', url: APPLY, status: 'needs-you', finishedAt: now - 5 * 60000 };

test('the sign-in page and the application page are one posting', () => {
  assert.equal(Q.samePosting(LOGIN, APPLY), true);
  assert.equal(Q.samePosting(LOGIN, BASE + '/job/Cork/Senior-Data-Platform-Engineer_JR0156682'), true);
  assert.equal(Q.postingId(LOGIN), 'jr0156682');
  assert.equal(Q.anotherPosting(APPLY, LOGIN), false);
});
test('a sign-in page for another job is another job', () => {
  const other = BASE + '/login?redirect=%2Fen-US%2FExternal_Careers%2Fjob%2FCork%2FSr-Data-Visualization-Platform-Architect_JR0156680%2Fapply';
  assert.equal(Q.samePosting(other, APPLY), false);
  assert.equal(Q.anotherPosting(other, APPLY), true);
});
test('the first try of this posting does not hold it', () => {
  assert.equal(Q.holdFor({ title: 'Senior Data Platform Engineer', company: 'McKesson', url: LOGIN }, [first], { now }), '');
});
test('...nor does a submit of this posting recorded by its job page', () => {
  assert.equal(Q.holdFor({ title: 'Senior Data Platform Engineer', company: 'McKesson', url: LOGIN }, [], { now, submitted: { [APPLY]: now - 60000 } }), '');
});
test('the same role posted for another city is still held', () => {
  const dublin = { ...first, url: BASE + '/job/Dublin/Senior-Data-Platform-Engineer_JR0159999/apply/applyManually', status: 'submitted' };
  assert.match(Q.holdFor({ title: 'Senior Data Platform Engineer', company: 'McKesson', url: LOGIN }, [dublin], { now }), /same role at McKesson/);
});
test('a redirect to another site is never followed', () => {
  assert.equal(Q.postingId('https://acme.wd5.myworkdayjobs.com/login?redirect=%2F%2Fevil.example.com%2Fjob_JR1234'), '');
});
