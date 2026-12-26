// Hostaway (26 Dec 2026, live): careers.hostaway.com/o/<job> is Recruitee on
// the employer's own address. The form comes only after Apply, so Job Genie
// never loaded there and nothing was tailored on opening the ad.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LD = '<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script>';
const REC = '<link rel="icon" href="https://careers.recruiteecdn.com/image/x.png">';
const TT = '<script src="https://assets-aws.teamtailor-cdn.com/assets/careersite.js"></script>';
function sent(html, url) {
  const d = new JSDOM('<h1>Engineer</h1>' + html, { url, runScripts: 'outside-only' });
  d.window.chrome = { runtime: { sendMessage: (m) => { d.window.__sent = m; } } };
  d.window.eval(read('careers-site-form.js'));
  const r = d.window.__sent && d.window.__sent.action, api = d.window.JGCareersSiteForm;
  d.window.close();
  return { r, api };
}
test('one ad on Recruitee or Teamtailor under the employer\'s address starts', () => {
  assert.equal(sent(LD + REC, 'https://careers.hostaway.com/o/senior-backend-engineer').r, 'JG_CAREERS_SITE_FORM');
  assert.equal(sent(LD + REC, 'https://careers.hostaway.com/o/senior-backend-engineer/c/new').r, 'JG_CAREERS_SITE_FORM');
  assert.equal(sent(LD + TT, 'https://careers.ek.co/jobs/8796289-security-solutions-architect').r, 'JG_CAREERS_SITE_FORM');
});
test('the list of jobs, another site and a page that is no job do not', () => {
  assert.ok(!sent(LD + REC, 'https://careers.hostaway.com/').r);
  assert.ok(!sent(LD, 'https://shop.example.com/o/blue-shirt').r);
  assert.ok(!sent(REC, 'https://careers.hostaway.com/o/about-us').r);
});
test('the ad and its form are one job, and the page script knows the site', () => {
  const w = {};
  new Function('window', 'self', 'globalThis', 'module', read('job-key.js'))(w, w, w, undefined);
  const a = 'https://careers.hostaway.com/o/senior-backend-engineer';
  assert.ok(w.JobKey.same(a, a + '/c/new'));
  assert.ok(!w.JobKey.same(a, 'https://careers.hostaway.com/o/other-engineer/c/new'));
  assert.equal(sent('', a).api.postingPathOf('/o/senior-backend-engineer/c/new'), '/o/senior-backend-engineer');
  assert.match(read('content.js'), /JGCareersSiteForm\.adOf\(document, window\.location\.pathname\)/);
});
test('how remote a job is does not stay in its title', () => {
  require(path.join(ROOT, 'cv-polish.js'));
  const c = globalThis.CvPolish.cleanJobTitle;
  assert.equal(c('Senior Backend Engineer, AI Platform - 100% Remote - Europe', ''), 'Senior Backend Engineer, AI Platform');
  assert.equal(c('Data Engineer (100% remote)', ''), 'Data Engineer');
  assert.equal(c('Remote Systems Engineer', ''), 'Remote Systems Engineer');
});
test('open in twenty countries, yours among them: nobody relocates to the first one', () => {
  const C = globalThis.CvPolish, me = { city: 'Dublin', country: 'Ireland' };
  assert.equal(C.jobPlaceFor({ location: 'Vienna, Austria', rawLocation: 'Vienna, Austria - Remote', placeCountries: ['Austria', 'Ireland', 'Spain'] }, me), 'Dublin, Ireland - Remote');
  assert.equal(C.jobPlaceFor({ location: 'Munich, Germany', placeCountries: ['Germany', 'Ireland'] }, me), 'Dublin, Ireland');
  assert.equal(C.jobPlaceFor({ location: 'Vienna, Austria', placeCountries: ['Austria'] }, me), 'Vienna, Austria');
  for (const f of ['content.js', 'popup.js']) {
    const s = read(f);
    assert.match(s, /TELECOMMUTE\/i\.test\(\[\]\.concat\(p\.jobLocationType/);
    assert.match(s, /CvPolish\.jobPlaceFor\(/);
  }
});
test('the opening names the employer the letter tells first', () => {
  const C = globalThis.CvPolish;
  const cv = 'Sam Lee\nBackend Engineer\n\nPROFESSIONAL EXPERIENCE\nMeta\tDublin, Ireland\nSoftware Engineer\nJanuary 2023 - Present\n- Build and own Python and C++ backend services serving billions of requests daily.\n\nCiti\tLondon, United Kingdom\nData Analyst\nMay 2019 - March 2021\n- Redesigned the scoring of alerts in Python and its backend services, cutting false alerts.\n\nEDUCATION\nBSc';
  const letter = 'Dear Acme team,\n\nI am applying for the Backend Engineer role at Acme. It centres on Python and backend services, work I have done at Accenture and Citi.\n\nIn my current role, I build and own Python and C++ backend services serving billions of requests daily.\n\nPreviously, at Citi, I redesigned the scoring of alerts in Python.\n\nKind regards,\nSam Lee';
  const out = C.lastChecks(cv, letter, { posting: 'We need Python and backend services.', company: 'Acme' }).letter;
  assert.match(out, /backend services, [^.]*Meta/);
  assert.doesNotMatch(out, /Accenture/);
});
