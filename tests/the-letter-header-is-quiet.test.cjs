// Max, 25 Dec 2026, on the letter: first a plain emergency page went out
// (the read-back missed the links the header leaves off), then a copy of the
// CV header looked "so messy". Now: name, one contact line, a hairline.
const path = require('path'), R = path.join(__dirname, '..');
const test = require('node:test'), assert = require('node:assert');
const F = require(path.join(R, 'aiapply-format.js')), B = require(path.join(R, 'pdf-readback.js')), T = require(path.join(R, 'text-pdf.js'));
global.window = global; require(path.join(R, 'plain-wording.js')); const CP = require(path.join(R, 'cv-polish.js'));
const ITEMS = ['Lucan, Co. Dublin, Ireland', '+353 87 123 4567', 'jane@example.com', 'linkedin.com/in/jane', 'github.com/jane', 'jane.example.app'];
const body = '\n\nDear Fin team,\n\nI am applying for the Data Engineer role at Fin because it centres on data pipelines, the work I do now.\n\nKind regards,\nJane Doe';
const full = 'Jane Doe\nData Engineer\n' + ITEMS.join(' | ') + body;
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2Q==';
const go = (t, o) => B.best(t, 'cover', { name: 'Jane Doe', email: 'jane@example.com', phone: '+353 87 123 4567' }, [(x) => F.buildLetter(x, o || {}), (x) => T.build(x)]);
const at = (pdf, s) => { const m = new RegExp('([\\d.]+) ([\\d.]+) Td \\(' + s.replace(/[.+/()]/g, '\\$&') + '\\)').exec(pdf); return m && { x: +m[1], y: +m[2] }; };

test('the full header goes out on the proper page: name, then one line of contact', () => {
  const r = go(full);
  assert.equal(r.layout, 0); assert.deepEqual(r.problems, []);
  const row = ITEMS.slice(0, 4).map((v) => at(r.pdf, v));
  assert.ok(row.every(Boolean));
  assert.equal(new Set(row.map((p) => p.y)).size, 1);
  // The name in the CV's small capitals, centred over the contact line (31 Dec 2026).
  const j = at(r.pdf, 'J'), oe = at(r.pdf, 'OE'); assert.ok(j && oe && j.y === oe.y);
  const last = row[3].x + F.width(ITEMS[3], 9.5, false);
  assert.ok(Math.abs((j.x + oe.x + F.width('OE', 17.6, false)) / 2 - (row[0].x + last) / 2) < 1);
  assert.ok(!at(r.pdf, 'Data Engineer') && !at(r.pdf, ITEMS[4]) && !at(r.pdf, ITEMS[5]));
});
test('a letter with only a name on top gets the contact details from the profile', () => {
  const { pdf } = go('Jane Doe' + body, { name: 'Jane Doe', email: 'jane@example.com', phone: '+353 87 123 4567', linkedin: 'https://www.linkedin.com/in/jane/' });
  for (const v of ITEMS.slice(1, 4)) assert.ok(at(pdf, v), v);
});
test('an old P:/E: header and its date are read, and today is written once', () => {
  const { pdf } = go('Jane Doe\nP: +353 87 123 4567\nE: jane@example.com\n8 December 2026' + body);
  assert.ok(at(pdf, 'jane@example.com')); assert.ok(!/\b8 December 2026/.test(pdf)); assert.ok(!/\((?:P|E):/.test(pdf));
});
test('words lost from the letter itself are still caught', () => {
  assert.ok(B.check(F.buildLetter('Jane Doe\n\nDear team,\n\nShort.', {}), { kind: 'cover', source: full }).problems.some((p) => p.code === 'words'));
});
test('a drawn signature is printed, a typed script copy of the name is not', () => {
  const sig = (source) => F.buildLetter(full, { signature: { jpg: JPG, w: 600, h: 120, size: 'M', source } });
  assert.match(sig('draw'), /\/Sig Do/); assert.match(sig('upload'), /\/Sig Do/); assert.doesNotMatch(sig('type'), /\/Sig/);
  assert.equal((sig('type').match(/\(Jane Doe\)/g) || []).length, 1);
});
test('one employer is not named twice in a row', () => {
  const l = 'Jane Doe\n\nDear Fin team,\n\nAs a Solutions Architect at Accenture, I acted as technical lead on 5 pre-sales bids for client CTOs. At Accenture, I led the security architecture for a regulated financial services client.\n\nAt Meta, I rewrote the campaign diagnostics tool in React.\n\nKind regards,\nJane Doe';
  const r = CP.lastChecks('', l, {}); const out = r.letter || r.coverLetter || r.cover || r.l || JSON.stringify(r);
  assert.match(out, /client CTOs\. I also led the security architecture/);
  assert.match(out, /At Meta, I rewrote/);
});
