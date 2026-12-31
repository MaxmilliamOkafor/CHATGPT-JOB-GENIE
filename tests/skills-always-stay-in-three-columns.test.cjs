// Max, 31 Dec 2026: one long skill turned the whole Skills grid into a comma
// paragraph ("your messing around with skills format").
const test = require('node:test');
const assert = require('node:assert');
const F = require('../aiapply-format.js');
const cv = (skills, bullets) => ['Maxmilliam Okafor', 'Customer Success Manager', 'Dublin, Ireland', '+353 87 000 0000 · a@b.com', '', 'PROFESSIONAL SUMMARY', 'Technologist with experience at Meta.', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tDublin, Ireland', 'Software Engineer', 'Jan 2023 - Present', ...Array.from({ length: bullets }, (_, n) => '- Rebuilt reporting service number ' + n + ' for the finance team, so the figures were ready before the deadline every working day of the month.'), '', 'TECHNICAL SKILLS', 'Tools: ' + skills.join(', '), '', 'EDUCATION', 'BSc Computer Science', 'University of Derby 2020'].join('\n');
const texts = (pdf) => Array.from(String(pdf).matchAll(/([\d.]+) ([\d.]+) T[dm][^(]*\(((?:\\.|[^\\)])*)\) ?Tj/g)).map((m) => ({ x: +m[1], s: m[3].replace(/\\(.)/g, '$1') }));
const pages = (pdf) => (String(pdf).match(/\/Type\s*\/Page[^s]/g) || []).length;
const LONG = 'Communication and presentation skills';
const S = ['Tableau', 'Power BI', LONG, 'Looker', 'SQL', 'Excel', 'Python', 'AWS'];

test('a long skill stays whole and the others keep their three columns', () => {
  F.setPosting(S.join(', '));
  const t = texts(F.buildCv(cv(S, 5)));
  S.forEach((v) => assert.ok(t.some((q) => q.s === v), v + ' is drawn on its own'));
  const xs = new Set(S.filter((v) => v !== LONG).map((v) => Math.round(t.find((q) => q.s === v).x)));
  assert.strictEqual(xs.size, 3);
  assert.ok(!t.some((q) => /Tableau, Power BI/.test(q.s)), 'no comma paragraph');
});
test('a CV too long for two pages keeps the grid and every skill the ad asks for', () => {
  const many = Array.from({ length: 60 }, (_, n) => 'Zeta' + String.fromCharCode(65 + (n % 26)) + n);
  F.setPosting('We need ' + many[59] + ' and ' + many[58] + '.');
  let seen = false;
  for (let b = 20; b < 120; b += 2) {
    const pdf = F.buildCv(cv(many, b)); const t = texts(pdf);
    assert.ok(!t.some((q) => /Zeta\w+, Zeta/.test(q.s)), 'never a paragraph');
    const n = many.filter((v) => t.some((q) => q.s === v)).length;
    if (n < 60 && pages(pdf) <= 2) { seen = true; [58, 59].forEach((k) => assert.ok(t.some((q) => q.s === many[k]))); }
  }
  assert.ok(seen, 'the shortened case was reached');
});
