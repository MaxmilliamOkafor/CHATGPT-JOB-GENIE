const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../followup-email.js'), 'utf8'));
const F = global.FollowupEmail;
test('linked Apollo contact greets by first name even when address is opaque', () => {
  const t = F.buildTokens({ contactName: 'Aoife Byrne', contactEmail: 'employee123@acme.test', email: 'employee123@acme.test' });
  assert.equal(t.greeting_name, 'Aoife');
  assert.equal(F.renderBlock('Dear {{greeting_name}},', t), 'Dear Aoife,');
});
test('changing recipient breaks the old contact-name association', () => {
  assert.equal(F.buildTokens({ contactName: 'Aoife Byrne', contactEmail: 'employee123@acme.test', email: 'someoneelse@acme.test' }).greeting_name, 'Hiring Manager');
});
test('honorifics, casing, apostrophes and missing or masked names', () => {
  for (const [name, first] of [['Dr. Aoife Byrne', 'Aoife'], ['ANNA JONES', 'Anna'], ['Mary-Jane Smith', 'Mary-Jane'], ["D’Arcy Smith", 'D’Arcy'], ['隐藏', '隐藏'], ['Hidden', 'Hiring Manager'], ['J*** Smith', 'Hiring Manager'], ['', 'Hiring Manager']]) {
    assert.equal(F.buildTokens({ contactName: name, contactEmail: 'person@acme.test', email: 'person@acme.test' }).greeting_name, first);
  }
});
