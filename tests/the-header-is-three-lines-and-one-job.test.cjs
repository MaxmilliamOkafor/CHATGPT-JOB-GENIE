// Max, 29 Dec 2026: "my generated Cv was saying Lucan, Ireland on the header",
// "make header longer", "three line", and "Relocating to North Rhine-Westphalia,
// Germany (EU citizen)" took most of a line. The same CV mixed two jobs.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
require(path.join(R, 'location-db.js'));
const A = require(path.join(R, 'aiapply-format.js')), RA = require(path.join(R, 'recruiter-audit.js'));
const M = require(path.join(R, 'cv-polish.js')), P = M && M.jobscanFit ? M : global.CvPolish;
const base = fs.readFileSync(path.join(R, 'tests/fixtures/live-18dec/tines-cv-from-extension.txt'), 'utf8').split('\n');
const make = (title, place) => {
  const l = base.slice(); l[1] = title;
  l[2] = 'Lucan, Co. Dublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com  |  linkedin.com/in/maxokafor  |  github.com/MaxmilliamOkafor  |  maxmilliamlabs-ai.web.app';
  let s = RA.ensureTruthfulLocation(l.join('\n'), 'Dublin, Ireland', place, 'EU citizen', {}).text;
  s = P.jobscanFit(s, { posting: 'We need a person. '.repeat(40), jobTitle: title, company: 'Acme', address: '21 Mount Andrew Crescent, Lucan' }).text;
  return s;
};
const rows = (cv) => {
  const pdf = A.buildCv(cv); const by = {};
  let done = false;
  String(pdf).replace(/\/F\d ([\d.]+) Tf [-\d.]+ Tw [-\d.]+ Tc ([\d.]+) ([\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj/g, (m, s, x, y, t) => {
    if (/^PROFESSIONAL SUMMARY/.test(t)) done = true;
    if (!done) (by[y] = by[y] || []).push({ x: +x, s: +s, t });
    return m;
  });
  return Object.keys(by).sort((a, b) => b - a).map((y) => by[y]);
};
for (const [title, place, move] of [
  ['Account Manager', 'North Rhine-Westphalia, Germany', 'Relocating to Germany'],
  ['Senior Management & Technology Consultant - Polizei / Bundeswehr', 'Munich, Germany', 'Relocating to Munich, Germany'],
  ['Data Engineer', 'San Francisco, California, United States', 'Relocating to San Francisco, US'],
  ['Solutions Architect', 'Dublin, Ireland', '']]) {
  test('four centred lines, the city: ' + title + ' / ' + place, () => {
    const r = rows(make(title, place));
    assert.equal(r.length, 4, JSON.stringify(r.map((x) => x.map((y) => y.t))));
    const words = (row) => row.map((o) => o.t).filter((t) => t !== ' | ');
    assert.deepEqual(words(r[1]).concat(words(r[2]).slice(0, -2)), [title, 'Dublin, Ireland'].concat(move || []));
    assert.equal(words(r[3]).length, 3);
    for (const row of r) for (const o of row) assert.ok(o.x >= 35.5 && o.x + A.width(o.t, o.s, false) <= 560.5, o.t + ' stays on the page');
  });
}
test('a header the postal town reached gives it up', () => {
  assert.doesNotMatch(make('Analyst', 'Dublin, Ireland').split('\n').slice(0, 4).join(' '), /Lucan/);
});
test('"the same day" is said once', () => {
  const out = P.polishCv(base.join('\n').replace(/to (?:the )?same day/g, 'to the same day'), {}).text;
  assert.doesNotMatch(out, /\bthe the\b/);
});

// The popup's own methods, lifted.
const src = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
const lift = (name) => { const a = src.indexOf('\n  ' + name + '() {') + 1; const b = src.indexOf('\n  }\n', a) + 4; assert.ok(a > 0, name); return src.slice(a, b); };
const Popup = new Function('DocxGenerator', 'return class { ' + ['docsForThisJob', '_docsAreForCurrentJob', '_jobHeldByRun', 'prepareDocumentText', 'buildDocxArtifact'].map(lift).join('\n') + ' _pdfOf() { this.built = (this.built || 0) + 1; return null; } }')({ normalizeText: (x) => x, fixOwnedBrands: (x) => x });
const saved = [];
global.DocumentSync = { save: (j) => { saved.push(j.title); return Promise.resolve(); } };
const NEURO = { title: 'Account Manager, Neurovascular', company: 'Acme Medical', url: 'https://jobs.example.com/a/1', description: 'x'.repeat(300) };
const CELONIS = { title: 'Senior Consultant', company: 'Celonis', url: 'https://jobs.example.com/b/2', description: 'y'.repeat(300) };
test('files made for one job are never rewritten for the ad now in front', () => {
  const p = new Popup();
  p.generatedDocuments = { cv: 'CV for Neurovascular', coverLetter: 'Letter to Acme Medical', cvPdf: 'JVBER' };
  p._docsForUrl = NEURO.url; p.currentJob = CELONIS;
  p.buildDocxArtifact();
  assert.equal(p.generatedDocuments.cv, 'CV for Neurovascular');
  assert.equal(p.generatedDocuments.cvExportText, 'CV for Neurovascular');
  assert.equal(p.built || 0, 0); assert.deepEqual(saved, []);
  p.currentJob = NEURO; p.buildDocxArtifact();
  assert.ok(p.built > 0); assert.deepEqual(saved, [NEURO.title]);
});
test('a run keeps its job; without a run the tab in front is read', () => {
  const p = new Popup(); p.currentJob = NEURO;
  assert.equal(p._jobHeldByRun(), false);
  p._tailoringInProgress = true; p._tailoringStartedAt = Date.now();
  assert.equal(p._jobHeldByRun(), true); assert.equal(p._followPending, true);
  p.currentJob = { url: NEURO.url }; assert.equal(p._jobHeldByRun(), false);
  const d = src.slice(src.indexOf('  async detectCurrentJob() {'), src.indexOf('  async ensureFullDescription() {'));
  assert.equal((d.match(/this\.currentJob = (?:null|reconciled);/g) || []).length, (d.match(/_jobHeldByRun\(\)\) return true;\n +this\.currentJob = /g) || []).length);
});
