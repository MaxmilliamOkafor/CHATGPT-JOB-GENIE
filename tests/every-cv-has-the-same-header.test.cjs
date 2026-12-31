// Max, 30 Dec 2026: "permanently fix the CV header for every possible scenario,
// I keep seeing a new format every time"; the letter that came with that CV was
// written to Betclic for another job, in a file named "Major Account Manager, Federal".
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
require(path.join(R, 'location-db.js'));
const A = require(path.join(R, 'aiapply-format.js')), PR = require(path.join(R, 'pdf-readback.js'));
const body = fs.readFileSync(path.join(R, 'tests/fixtures/live-18dec/tines-cv-from-extension.txt'), 'utf8').split('\n').slice(3).join('\n').replace(/^\s+/, '');
const REACH = ['+353 87 426 1508', 'maxokafordev@gmail.com', 'linkedin.com/in/maxokafor', 'github.com/MaxmilliamOkafor', 'maxmilliamlabs-ai.web.app'];
const PROFILE = { first_name: 'Maxmilliam', last_name: 'Okafor', city: 'Dublin', country: 'Ireland', phone: '+353874261508', email: REACH[1], linkedin: 'https://www.linkedin.com/in/maxokafor/', github: 'https://github.com/MaxmilliamOkafor', portfolio: 'https://maxmilliamlabs-ai.web.app' };
const L = 36, RIGHT = 595.92 - 36;
const rows = (cv) => {
  const by = {}; let done = false;
  A.buildCv(cv).replace(/\/F(\d) ([\d.]+) Tf [-\d.]+ Tw [-\d.]+ Tc ([\d.]+) ([\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj/g, (m, f, s, x, y, t) => {
    t = t.replace(/\\(.)/g, '$1');
    if (/^PROFESSIONAL SUMMARY/.test(t)) done = y;
    if (!done) (by[y] = by[y] || []).push({ x: +x, end: +x + A.width(t, +s, f === '2'), s: +s, t });
    return m;
  });
  return { ys: Object.keys(by).sort((a, b) => b - a), r: Object.keys(by).sort((a, b) => b - a).map((y) => by[y]), head: done };
};
const near = (a, b, say) => assert.ok(Math.abs(a - b) < 0.6, say + ': ' + a + ' for ' + b);
let YS = null;
// Max's own header since 31 Dec 2026: the name in small capitals, the job title,
// then two contact lines, every line centred.
const same = (cv, say) => {
  const { ys, r, head } = rows(cv);
  assert.equal(r.length, 4, say + ' four lines: ' + JSON.stringify(r.map((x) => x.map((y) => y.t))));
  YS = YS || ys.concat(head).join();
  assert.equal(ys.concat(head).join(), YS, say + ' same heights');
  assert.deepEqual(r[0].map((o) => o.t), ['M', 'AXMILLIAM', 'O', 'KAFOR'], say);
  assert.deepEqual(r[0].map((o) => o.s), [24, 19.2, 24, 19.2], say);
  r.forEach((row, n) => { near((row[0].x + row[row.length - 1].end) / 2, 595.92 / 2, say + ' line ' + n + ' centred'); assert.ok(row[0].x >= L - 0.6 && row[row.length - 1].end <= RIGHT + 0.6, say + ' inside the margins'); });
  assert.equal(r[1].length, 1, say); assert.equal(r[1][0].s, 11, say);
  const words = (row) => row.map((o) => o.t).filter((t) => t !== ' | ');
  assert.equal(words(r[2])[0], 'Dublin, Ireland', say);
  assert.deepEqual(words(r[2]).slice(-2), REACH.slice(0, 2), say);
  assert.deepEqual(words(r[3]), REACH.slice(2), say);
  return [r[0], r[1].concat(r[2].filter((o) => o.t !== ' | ').slice(0, -2)), r[3]];
};
const TITLES = ['Major Account Manager', 'Analyst', 'Stage - Data Engineer F/M', 'Senior Consultant (m/w/d)', 'Account Manager, Neurovascular', 'Product Owner | Payments', 'Ingénieur Données & IA',
  'Senior Staff Machine Learning Engineer, Ranking and Discovery Platform, Growth and Monetisation', 'Senior Management & Technology Consultant - Polizei / Bundeswehr', 'Technischerprojektleiterinformationssicherheitsmanagementsystemeundnochvielmehralsdasnurzumtesten', 'Customer Success', 'GRC'];
const PLACES = ['Dublin, Ireland', 'Dublin, IE', 'Lucan, Co. Dublin, Ireland', 'Lucan, County Dublin, Ireland', ''];
const MOVES = ['', 'Relocating to Munich, Germany', 'Relocating to North Rhine-Westphalia, Germany (EU citizen)', 'Relocating to San Francisco, California, United States', 'Relocating within Europe', 'Relocating to London, United Kingdom', 'Open to relocation'];
const EXTRA = ['', 'EU work authorised', 'EU citizen, no visa sponsorship needed'];

test('every title, place, move, order and separator gives the one header', () => {
  A.setWho(PROFILE);
  let seed = 7, n = 0; const rnd = (k) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  const SEPS = ['  |  ', ' | ', ' · ', ' • ', '   ', '\n', '\n\n'];
  for (const title of TITLES) for (const place of PLACES) for (const move of MOVES) for (const extra of EXTRA) {
    let items = [place, move, extra].filter(Boolean).concat(REACH.map((v, k) => (rnd(3) ? v : ['+353 087 426 1508', 'Email: ' + v, 'https://www.' + v + '/', 'https://' + v, 'https://' + v + '/'][k])));
    if (rnd(4) === 0) items = items.sort(() => rnd(3) - 1);
    if (rnd(4) === 0) items = items.filter(() => rnd(4));
    const sep = SEPS[rnd(SEPS.length)], name = ['Maxmilliam Okafor', 'MAXMILLIAM OKAFOR', 'MAXMILLIAM OKAFOR, Master of Science'][rnd(3)];
    const cv = name + (rnd(3) ? '\n' : '\n\n') + title + '\n' + items.join(sep) + '\n\n' + body;
    same(cv, JSON.stringify(cv.slice(0, cv.length - body.length))); n++;
  }
  assert.ok(n > 1200);
  A.setWho(null);
});
test('the title is the ad\'s, whole parts only; a long move is short', () => {
  const head = (t, m) => same(['Maxmilliam Okafor', t, ['Dublin, Ireland'].concat(m || [], REACH).join('  |  '), '', body].join('\n'), t)[1].map((o) => o.t);
  assert.deepEqual(head('Major Account Manager'), ['Major Account Manager', 'Dublin, Ireland']);
  assert.deepEqual(head('Stage - Data Engineer F/M'), ['Stage - Data Engineer', 'Dublin, Ireland']);
  assert.deepEqual(head('Senior Staff Machine Learning Engineer, Ranking and Discovery Platform, Growth and Monetisation', 'Relocating to San Francisco, US'), ['Senior Staff Machine Learning Engineer, Ranking and Discovery Platform, Growth and Monetisation', 'Dublin, Ireland', 'Relocating to San Francisco, US']);
  assert.deepEqual(head('Analyst', 'Relocating to North Rhine-Westphalia, Germany (EU citizen)'), ['Analyst', 'Dublin, Ireland', 'Relocating to Germany']);
});
test('no title: the role held now; no profile: nothing is made up', () => {
  same(['Maxmilliam Okafor', ['Dublin, Ireland'].concat(REACH).join('  |  '), '', body].join('\n'), 'no title');
  const h = A.headerOf(['Maxmilliam Okafor', 'Analyst', REACH[1], '', body].join('\n'));
  assert.deepEqual([h.place, h.move, h.reach], ['', '', ['', REACH[1], '', '', '']]);
});
test('a CV is never sent in another layout; a letter may still be', () => {
  const calls = []; const b = [(t) => { calls.push('one'); return A.buildCv(t); }, () => { calls.push('two'); return A.buildCv('X'); }];
  PR.best('Maxmilliam Okafor\nAnalyst\n' + body, 'cv', { name: 'Someone Else', phone: '+1 555 000 9999' }, b);
  assert.deepEqual(calls, ['one']);
  assert.equal(PR.best('x', 'cv', {}, [() => { throw new Error('no'); }, () => A.buildCv('Maxmilliam Okafor\nAnalyst\n' + body)]).layout, 1);
});

// The popup's own methods, lifted.
const src = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
const lift = (name) => { const a = src.search(new RegExp('\\n  ' + name + '\\([^)]*\\) \\{')) + 1; const b = src.indexOf('\n  }\n', a) + 4; assert.ok(a > 0, name); return src.slice(a, b); };
const Popup = new Function('DocxGenerator', 'CvPolish', 'return class { ' + ['docsForThisJob', '_employerName', '_docsAreForCurrentJob', '_forTheirOwnJob', 'prepareDocumentText', 'buildDocxArtifact'].map(lift).join('\n') + ' calculateMatchScore() { return {}; } _pdfOf(k) { return { b64: k + ":" + (this.generatedDocuments[k === "cv" ? "cv" : "coverLetter"]), name: k + ".pdf" }; } }')({ normalizeText: (x) => x },
  { jobPlaceFor: () => '', polishCv: (t) => ({ text: t }), polishLetter: (t, o) => 'Letter to ' + o.company + ' for ' + o.jobTitle });
global.DocumentSync = { save: () => Promise.resolve() };
const FED = { title: 'Major Account Manager, Federal', company: 'Fortinet', url: 'https://jobs.example.com/a/1', description: 'x'.repeat(300) };
const BET = { title: 'Stage - Data Engineer F/M', company: 'Betclic Group', url: 'https://jobs.example.com/b/2', description: 'y'.repeat(300) };
const held = () => { const p = new Popup(); p.generatedDocuments = { forUrl: FED.url, cv: 'CV', coverLetter: 'Letter to Fortinet', cvFileName: 'Federal_CV.pdf' }; p._docsForUrl = FED.url; return p; };
test('while the next job is being tailored, the last job\'s letter stays the last job\'s', () => {
  const p = held(); p.currentJob = BET; p._tailoringInProgress = true; p._preparedSig = '';
  p.buildDocxArtifact();
  assert.equal(p.generatedDocuments.coverLetter, 'Letter to Fortinet');
});
test('files finished after you moved to another ad are finished for their own job', () => {
  const p = held(); p._docsJob = FED; p.currentJob = BET; p._tailoringInProgress = true; p._preparedSig = '';
  p.buildDocxArtifact();
  assert.equal(p.generatedDocuments.coverLetter, 'Letter to Fortinet for Major Account Manager, Federal');
  assert.equal(p.currentJob, BET);
});
test('files stored by a run are marked with the job it started on', () => {
  const run = src.slice(src.indexOf('  async tailorDocuments('), src.indexOf('  async regeneratePDFAfterBoost()'));
  assert.doesNotMatch(run, /jg_last_tailored_for: \{ url: this\.currentJob/);
  assert.doesNotMatch(run, /_docsForUrl = this\.currentJob/);
  assert.match(fs.readFileSync(path.join(R, 'content.js'), 'utf8'), /ats_lastGeneratedDocuments: \{\s*forUrl: currentJobUrl/);
});
