// 24 DEC 2026: 28 of 128 generated CVs left EDUCATION as the last line of
// page 1. Whatever the length, a section heading is never a page's last line.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path'), fs = require('fs');
const R = require('../pdf-readback.js');
const F = require('../aiapply-format.js');
const HEAD = /^(?:EDUCATION|CERTIFICATIONS?|(?:TECHNICAL )?SKILLS|(?:PROFESSIONAL |WORK )?EXPERIENCE|PROJECTS|ACHIEVEMENTS|LANGUAGES)$/i;
test('no heading ends a page, at any length', () => {
  const bad = []; let read = 0;
  for (const f of ['abbyy-live-cv.txt', 'dell-live-cv.txt', 'max-base-cv.txt', 'ptc-cv.txt', 'workday-cv.txt']) {
    const lines = fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8').split(/\r?\n/);
    const at = lines.map((l, i) => (/^\s*[-•]\s/.test(l) ? i : -1)).filter((i) => i >= 0);
    for (let cut = 0; cut < at.length; cut++) {
      const drop = new Set(at.slice(at.length - cut));
      const pages = R.read(F.buildCv(lines.filter((_, i) => !drop.has(i)).join('\n'))).pages;
      pages.forEach((p, n) => { read++; const last = String(p.lines[p.lines.length - 1] || '').trim(); if (HEAD.test(last)) bad.push(f + ' -' + cut + ' p' + (n + 1) + ': ' + last); });
    }
  }
  assert.ok(read > 40);
  assert.deepEqual(bad, []);
});
