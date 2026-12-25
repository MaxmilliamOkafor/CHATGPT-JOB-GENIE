// Max, 25 Dec 2026: "is the cover letter header perfect, does that even look
// professional?" The proper page dropped LinkedIn, GitHub and the website, so
// the read-back refused it and the plain emergency page went out instead.
const path = require('path'), R = path.join(__dirname, '..');
const test = require('node:test'), assert = require('node:assert');
const F = require(path.join(R, 'aiapply-format.js')), B = require(path.join(R, 'pdf-readback.js')), T = require(path.join(R, 'text-pdf.js'));
const ITEMS = ['Lucan, Co. Dublin, Ireland', '+353 87 123 4567', 'jane@example.com', 'linkedin.com/in/jane', 'github.com/jane', 'jane.example.app'];
const body = '\n\nDear Fin team,\n\nI am applying for the Data Engineer role at Fin because it centres on data pipelines, the work I do now.\n\nKind regards,\nJane Doe';
const full = 'Jane Doe\nData Engineer\n' + ITEMS.join(' | ') + body;
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2Q==';
const go = (t, o) => B.best(t, 'cover', { name: 'Jane Doe', email: 'jane@example.com', phone: '+353 87 123 4567' }, [(x) => F.buildLetter(x, o || {}), (x) => T.build(x)]);
const at = (pdf, s) => { const m = new RegExp('([\\d.]+) ([\\d.]+) Td \\(' + s.replace(/[.+/()]/g, '\\$&')).exec(pdf); return m && { x: +m[1], y: +m[2] }; };

test('a letter with the whole header goes out on the proper page, every item whole', () => {
  const r = go(full);
  assert.equal(r.layout, 0); assert.deepEqual(r.problems, []);
  for (const v of ['Jane Doe', 'Data Engineer', ...ITEMS]) assert.ok(at(r.pdf, v), v);
});
test('the name is centred over the job title, and the contact rows are level and on the page', () => {
  const { pdf } = go(full);
  assert.ok(at(pdf, 'Jane Doe').x > 200);
  assert.ok(at(pdf, 'Jane Doe').y > at(pdf, 'Data Engineer').y);
  assert.equal(at(pdf, ITEMS[0]).y, at(pdf, ITEMS[2]).y);
  assert.equal(at(pdf, ITEMS[3]).y, at(pdf, ITEMS[5]).y);
  assert.ok(!/\(\|\)|\| *\)/.test(pdf));
});
test('a letter with only a name on top gets the contact details from the profile', () => {
  const { pdf } = go('Jane Doe' + body, { name: 'Jane Doe', email: 'jane@example.com', phone: '+353 87 123 4567', linkedin: 'https://www.linkedin.com/in/jane/', github: 'https://github.com/jane' });
  for (const v of ['jane@example.com', '+353 87 123 4567', 'linkedin.com/in/jane', 'github.com/jane']) assert.ok(at(pdf, v), v);
});
test('an old P:/E: header and its date are read, and the date is written once', () => {
  const { pdf } = go('Jane Doe\nP: +353 87 123 4567\nE: jane@example.com\n8 December 2026' + body);
  assert.ok(at(pdf, 'jane@example.com')); assert.ok(!/8 December 2026/.test(pdf)); assert.ok(!/\((?:P|E):/.test(pdf));
});
test('the saved signature is drawn; without one the name still closes the letter', () => {
  const signed = F.buildLetter(full, { signature: { jpg: JPG, w: 600, h: 120, size: 'M' } });
  assert.match(signed, /\/Sig Do/); assert.match(signed, /\/XObject << \/Sig \d+ 0 R >>/);
  assert.ok(!/\/Sig/.test(F.buildLetter(full, { signature: null })));
  assert.equal((signed.match(/\(Jane Doe\)/g) || []).length, 2);
  assert.equal((signed.match(/\/Type \/Page /g) || []).length, 1);
});
