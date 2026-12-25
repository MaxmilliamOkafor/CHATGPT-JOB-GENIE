const test = require('node:test'), assert = require('node:assert');
const M = require('../mailbox-codes.js');
const H = ['globex.wd5.myworkdayjobs.com'];
const L = (h, p) => 'https://' + h + '/en-US/External/' + p;
test('a reset link is followed only on the same employer\'s Workday', () => {
  assert.equal(M.extract('Reset your password: ' + L('acme.wd3.myworkdayjobs.com', 'passwordreset/abc'), H, 0, 'reset'), null);
  assert.equal(M.extract('Reset your password: ' + L(H[0], 'passwordreset/abc') + '.', H, 0, 'reset').link, L(H[0], 'passwordreset/abc'));
  assert.ok(M.extract(L('globex.wd103.myworkdayjobs.com', 'passwordreset/abc'), H, 0, 'reset'));
});
test('waiting for a reset, a code in another email is not an answer', () => assert.equal(M.extract('Your verification code: 123456', H, 0, 'reset'), null));
test('a reset link never confirms an account, nor the other way round', () => {
  assert.equal(M.extract(L(H[0], 'passwordreset?resetToken=x'), H, 0), null);
  assert.equal(M.extract('Verify your account ' + L(H[0], 'activate/tok?token=1'), H, 0, 'reset'), null);
});
test('no code box on the page: the link, not the digits', () => {
  const mail = 'Requisition code 123456. Verify: ' + L(H[0], 'activate/tok');
  assert.ok(M.extract(mail, H, 0, '', true).link); assert.equal(M.extract(mail, H, 0).code, '123456');
});
test('a link that leads elsewhere is never followed', () => assert.equal(M.extract('reset ' + L('evil.example', 'passwordreset/x'), H, 0, 'reset'), null));
