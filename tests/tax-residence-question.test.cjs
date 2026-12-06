// "Are you for tax purposes residing in the country where this vacancy is
// based?" (AVEVA Cambridge, 6 Dec 2026). Max lives in Dublin: the honest
// answer is No for a UK job and Yes for an Irish one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../autofill-core.js');
const Q = 'Are you for tax purposes residing in the country where this vacancy is based?';
const P = (loc) => ({ city: 'Dublin', country: 'Ireland', _jobLocation: loc });
test('UK vacancy, Irish home: No', () => assert.equal(core.answerFor(Q, P('Cambridge, United Kingdom')), 'No'));
test('Irish vacancy, Irish home: Yes', () => assert.equal(core.answerFor(Q, P('Dublin, Ireland')), 'Yes'));
test('no job location: left for the user', () => assert.equal(core.answerFor(Q, P('')) || '', ''));
test('a work-permit question is not this one', () => assert.notEqual(core.answerFor('Do you need a work permit for the country where this vacancy is based?', P('Cambridge, United Kingdom')), 'No'));
