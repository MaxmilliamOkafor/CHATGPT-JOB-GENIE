// Octopus Energy on Lever, 25 Dec 2026: only the introduction was read, not
// "What you'll have", so its requirements never reached the CV.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const { JSDOM } = require((process.env.D || path.join(R, 'node_modules')) + '/jsdom');
const test = require('node:test'), assert = require('node:assert');
const src = fs.readFileSync(path.join(R, 'popup.js'), 'utf8').replace(/\r/g, '');
const grab = (a) => { const i = src.indexOf(a); return src.slice(i, src.indexOf('\n}\n', i) + 3); };
const read = (body) => {
  const d = new JSDOM('<!doctype html><body>' + body + '</body>', { url: 'https://jobs.lever.co/acme/ce379206-47ec-4e86-a30d-6daa2ad80527', runScripts: 'outside-only' });
  return d.window.eval('(' + grab('function extractJobInfoFromPageInjected') + ')()');
};
const page = '<div class="posting-page"><div class="content"><div class="section posting-header"><div class="posting-headline"><h2>Backend Engineer</h2></div></div><div class="section-wrapper"><div class="section page-centered" data-qa="job-description">We build chargers for electric cars all over the country.</div>'
  + '<div class="section page-centered"><h3>What you will have</h3><ul data-qa="posting-requirements"><li>Django and Celery</li></ul></div><div class="section page-centered" data-qa="closing-description">Hybrid working.</div><div class="section last-section-apply">Apply for this job</div></div></div></div>';
test('the requirements and the closing are read with the introduction, once each', () => {
  const j = read(page);
  assert.equal(j.title, 'Backend Engineer');
  for (const w of ['electric cars', 'Django and Celery', 'Hybrid working']) assert.equal(j.description.split(w).length, 2, w);
  assert.ok(!/Apply for this job/.test(j.description));
});
