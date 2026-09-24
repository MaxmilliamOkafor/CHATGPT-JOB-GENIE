// DAILY JOB SEARCH OPENS ON YOUR LIST.
//
// Asked for: the job titles and places pasted in every day become the
// default, so nothing is copied in again, with one click to get back to
// them. The titles go in Keywords and the places in Locations (a place in
// Keywords is searched as a job title).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'daily-job-search.js'), 'utf8');
const shared = fs.readFileSync(path.join(__dirname, '..', 'my-search-list.js'), 'utf8');
const L = require(path.join(__dirname, '..', 'my-search-list.js'));
const kw = L.TITLES, pl = L.PLACES;
const list = (x) => x.split(',').map((s) => s.trim()).filter(Boolean);
t('your job titles are the default keywords', list(kw).length === 157 && list(kw)[0] === 'Risk Analyst' && list(kw).includes('Consultant Fonctionnel') && list(kw).includes('EU AI Act'), list(kw).length);
t('your places are the default locations, not keywords', list(pl).length === 55 && list(pl).includes('Zürich') && list(pl).includes('Remote UK') && !list(kw).includes('London'), list(pl).length);
t('applied once over what was saved, so the page opens on it', /if \(got\[K\.applied\]\) return/.test(shared) && /keywords: TITLES, extraLocations: PLACES, scopes: \['remote', 'any'\]/.test(shared) && /MySearchList\.applyOnce\(\)/.test(src), 'not applied');
t('...a list you saved before is kept as a backup', /write\[K\.preset \+ 'Backup'\] = got\[K\.preset\]/.test(shared), 'overwritten');
const ap = fs.readFileSync(path.join(__dirname, '..', 'autopilot.js'), 'utf8');
t('"Apply for me" searches the same list', /root\.MySearchList\.applyOnce\(\)/.test(ap) && /keywords: L\.TITLES, extraLocations: L\.PLACES/.test(ap)
  && /'my-search-list\.js', 'autopilot\.js'/.test(fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8')), 'not shared');
t('"Load my saved list" brings back the titles and the places in one click', /\$\('extraLocations'\)\.value = places != null \? places : DEFAULT_PLACES;/.test(src), 'titles only');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
