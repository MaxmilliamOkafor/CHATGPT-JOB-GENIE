// 14 DEC 2026. With no location, LinkedIn's guest search guessed a place
// from the caller (US results) and never showed the job, so jobs without a
// location never got their poster. Live, "Worldwide" finds the job (Kintary
// 4500979264 came back second, poster Esperanza Durán Escalante).
// Now: the job's place, else the place on its Greenhouse/SmartRecruiters/
// Lever page, and Worldwide when that place shows nothing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const mem = {};
global.window = global;
global.chrome = { runtime: {}, storage: { local: {
  get: (ks, cb) => { const r = {}; if (cb) cb(r); return Promise.resolve(r); },
  set: (o, cb) => { Object.assign(mem, o); if (cb) cb(); return Promise.resolve(); },
  remove: (k, cb) => { if (cb) cb(); return Promise.resolve(); } } } };
require('../recruiter-owner.js');
const O = global.RecruiterOwner;
const I = O._internal;
const LIVE = require(path.join(__dirname, 'fixtures', 'linkedin-poster-blocks-14dec.json'));

const card = (id, title, company) => '<li><div class="base-card" data-entity-urn="urn:li:jobPosting:' + id + '"><h3 class="base-search-card__title">' + title + '</h3><h4 class="base-search-card__subtitle"><a>' + company + '</a></h4></div></li>';
const reset = () => { I.LI.used = 0; I.LI.blocked = false; I.liCache.clear(); I.findCache.clear(); };
// A LinkedIn that only lists the Kintary job under the places in `where`.
function linkedin(where, calls) {
  return async (url) => {
    calls.push(url);
    if (/seeMoreJobPostings/.test(url)) {
      const place = new URL(url).searchParams.get('location');
      const html = where.includes(place) ? card('4500979264', 'Senior Software Engineer', 'Kintary') + card('1', 'Senior Software Engineer', 'Canonical') : card('2', 'Staff Engineer', 'Other Co');
      return { ok: true, status: 200, text: async () => html };
    }
    if (/jobPosting\//.test(url)) return { ok: true, status: 200, text: async () => LIVE.kintary };
    if (/greenhouse/.test(url)) return { ok: true, status: 200, json: async () => ({ id: 7777777, metadata: [], departments: [], location: { name: 'Dublin, Ireland' } }) };
    return { ok: false, status: 404 };
  };
}
const searches = (calls) => calls.filter((u) => /seeMoreJobPostings/.test(u)).map((u) => new URL(u).searchParams.get('location'));

test('places to search: the job’s own place, then Worldwide; never an empty one', () => {
  assert.deepEqual(O.searchPlaces(''), ['Worldwide']);
  assert.deepEqual(O.searchPlaces('Remote'), ['Worldwide']);
  assert.deepEqual(O.searchPlaces('Multiple Locations'), ['Worldwide']);
  assert.deepEqual(O.searchPlaces('Dublin, Ireland'), ['Dublin, Ireland', 'Worldwide']);
  assert.deepEqual(O.searchPlaces('Hybrid - London, UK'), ['London, UK', 'Worldwide']);
  assert.deepEqual(O.searchPlaces('Remote (Worldwide)'), ['Worldwide']);
});

test('a job with no location is searched Worldwide and finds its poster', async () => {
  reset(); const calls = [];
  const p = await O.fromLinkedIn({ title: 'Senior Software Engineer', company: 'Kintary', location: '' }, linkedin(['Worldwide'], calls));
  assert.equal(p.name, 'Esperanza Durán Escalante');
  assert.deepEqual(searches(calls), ['Worldwide']);
  assert.equal(calls.length, 2);
});

test('a place that does not list the job falls back to Worldwide once', async () => {
  reset(); const calls = [];
  const p = await O.fromLinkedIn({ title: 'Senior Software Engineer', company: 'Kintary', location: 'Tokyo, Japan' }, linkedin(['Worldwide'], calls));
  assert.equal(p && p.name, 'Esperanza Durán Escalante');
  assert.deepEqual(searches(calls), ['Tokyo, Japan', 'Worldwide']);
});

test('a place that lists the job is the only search', async () => {
  reset(); const calls = [];
  await O.fromLinkedIn({ title: 'Senior Software Engineer', company: 'Kintary', location: 'Dublin, Ireland' }, linkedin(['Dublin, Ireland'], calls));
  assert.deepEqual(searches(calls), ['Dublin, Ireland']);
});

test('no Worldwide retry once LinkedIn says slow down', async () => {
  reset(); const calls = [];
  const f = async (url) => { calls.push(url); return { ok: false, status: 429 }; };
  assert.equal(await O.fromLinkedIn({ title: 'Senior Software Engineer', company: 'Kintary', location: 'Dublin, Ireland' }, f), null);
  assert.equal(calls.length, 1);
});

test('a job with no location takes the place from its job site page', async () => {
  reset(); const calls = [];
  const out = await O.find({ title: 'Senior Software Engineer', company: 'Kintary', location: '', url: 'https://job-boards.greenhouse.io/kintary/jobs/7777777' },
    { fetchImpl: linkedin(['Dublin, Ireland'], calls) });
  assert.equal(out.location, 'Dublin, Ireland');
  assert.equal(out.person && out.person.name, 'Esperanza Durán Escalante');
  assert.deepEqual(searches(calls), ['Dublin, Ireland']);
});

test('job site feeds carry the place', () => {
  assert.equal(I.fromGreenhouse({ metadata: [], departments: [], location: { name: 'Dublin, Ireland' } }).location, 'Dublin, Ireland');
  assert.equal(I.fromSmartRecruiters({ location: { city: 'Dublin', region: 'County Dublin', country: 'ie' } }).location, 'Dublin, County Dublin');
  assert.equal(I.fromSmartRecruiters({ location: { fullLocation: 'Dublin, County Dublin, Ireland' } }).location, 'Dublin, County Dublin, Ireland');
  assert.equal(I.fromLever({ categories: { location: 'London' } }).location, 'London');
});
