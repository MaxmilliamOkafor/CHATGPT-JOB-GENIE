// EVERY EMPLOYER GETS ITS HEADER, BLANK LINE OR NOT.
//
// Only a blank line or a heading told the DOCX generator a new role had
// started. A CV whose roles were not separated by blank lines rendered
// every employer after the first as body text: company, title and dates
// as three loose paragraphs under the previous role's last bullet, which
// a parser files into that role's description.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), Module = require('module');
const DIR = path.join(__dirname, '..');
global.window = global;
const file = path.join(DIR, 'docx-generator.js');
const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(DIR);
m._compile(fs.readFileSync(file, 'utf8'), file);
const DG = (m.exports && m.exports.DocxGenerator) || m.exports;

const HEAD = ['Maxmilliam Okafor', 'Dublin, IE  |  +353 87 426 1508  |  maxokafordev@gmail.com', '',
  'PROFESSIONAL EXPERIENCE'];
const ROLES = [
  ['Meta', 'Software Engineer', 'January 2023 - Present', ['Built backend services in Python.', 'Rebuilt the reporting pipeline.']],
  ['SolimHealth', 'AI Product Manager', 'August 2022 - December 2022', ['Owned the product roadmap.']],
  ['Accenture', 'Solutions Architect', 'April 2021 - July 2022', ['Architected the AWS migration.']],
];
const cv = (gap) => HEAD.concat(...ROLES.map(([c, ti, d, bs], i) =>
  (i && gap ? [''] : []).concat([c, ti, d], bs.map((b) => '•  ' + b)))).concat(['', 'EDUCATION', 'Imperial College London']).join('\n');

for (const gap of [true, false]) {
  console.log(gap ? 'ROLES SEPARATED BY BLANK LINES' : 'ROLES WITH NO BLANK LINE BETWEEN THEM');
  const r = DG.fromCvText(cv(gap), { name: 'T' });
  t('  the document generates', r.success === true, r.error);
  const lines = String(r.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const [c, ti, d] of ROLES) {
    const at = lines.findIndex((l) => l.startsWith(c));
    t('  ' + c + ' carries its dates on its own line',
      at !== -1 && /\t|\s{2,}|\s/.test(lines[at]) && lines[at].includes(d), JSON.stringify(lines[at]));
    t('  ...and its title follows directly', lines[at + 1] === ti, JSON.stringify(lines.slice(at, at + 3)));
  }
  t('  no date floats on a line of its own',
    !lines.some((l) => /^(January|August|April)\s+\d{4}\s+-/.test(l)), JSON.stringify(lines));
}

console.log('\nA SENTENCE INSIDE A ROLE IS NOT MISTAKEN FOR AN EMPLOYER');
{
  const text = HEAD.concat(['Meta', 'Software Engineer', 'January 2023 - Present',
    '•  Built backend services in Python.', 'Worked across the ads and integrity teams.',
    '•  Rebuilt the reporting pipeline.', '', 'EDUCATION', 'Imperial College London']).join('\n');
  const r = DG.fromCvText(text, { name: 'T' });
  const lines = String(r.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const at = lines.indexOf('Worked across the ads and integrity teams.');
  t('  kept as body text', at !== -1, JSON.stringify(lines));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
