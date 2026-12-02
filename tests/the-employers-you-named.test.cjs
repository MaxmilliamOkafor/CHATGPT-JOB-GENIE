// The employers you named are looked up a few at a time, a board joins
// your list only when its name is the employer's, and one you removed is
// not added back.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const N = require('../named-employers.js');
const S = require('../starter-companies.js');
const by = (n) => N.LIST.find((e) => e.name === n);
t('the list is there', N.LIST.length > 100);
const fold = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const starter = new Set(S.map((x) => fold(x.token)).concat(S.map((x) => fold(x.name.replace(/\(.*\)/, '')))));
t('none is already on the starter list', !N.LIST.some((e) => [e.name].concat(e.also).some((a) => starter.has(fold(a)))), N.LIST.filter((e) => starter.has(fold(e.name))).map((e) => e.name));
t('the board your list linked is on the starter list', S.some((x) => x.board === 'greenhouse' && x.token === 'scout24'));
t('a board with the employer\'s name matches', N.matches(by('Octopus Energy'), 'octopusenergy') && N.matches(by('Teamwork.com'), 'teamwork'));
t('...with a careers or jobs ending too', N.matches(by('BrowserStack'), 'browserstackjobs'));
t('...or a name listed for it', N.matches(by('Nord Security'), 'nordsec') && N.matches(by('Engel & Völkers Technology'), 'engelvoelkers'));
t('a shorter board name is not taken for it', !N.matches(by('Octopus Energy'), 'octopus'));
t('another company\'s board is not taken for it', !N.matches(by('Test Double'), 'tesla') && !N.matches(by('Tes'), 'testdouble') && !N.matches(by('Close'), 'closefuture'));
t('the search asks Workday and the three boards for the exact name', /^"BrowserStack" \(site:myworkdayjobs\.com OR site:job-boards\.greenhouse\.io OR site:boards\.greenhouse\.io OR site:jobs\.lever\.co OR site:jobs\.ashbyhq\.com\)$/.test(N.queryFor(by('BrowserStack'))));
const now = Date.parse('2026-10-18');
let st = {};
t('a few are looked up each run', N.due(st, 8, now).length === 8);
st = N.record(st, by('BrowserStack'), [{ board: 'lever', token: 'browserstack' }], now);
t('one found is not looked up again', !N.due(st, 1000, now).some((e) => e.name === 'BrowserStack'));
for (let i = 0; i < 3; i++) st = N.record(st, by('Nitro'), [], now);
t('one with no board after three looks is left alone', !N.due(st, 1000, now + 86400000).some((e) => e.name === 'Nitro'));
t('...for 60 days', N.due(st, 1000, now + 61 * 86400000).some((e) => e.name === 'Nitro'));
const ap = fs.readFileSync(path.join(__dirname, '..', 'autopilot.js'), 'utf8');
const bg = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
t('Autopilot looks them up after its own searches', /named = await lookUpNamed\(NAMED_PER_RUN\)/.test(ap) && ap.indexOf('lookUpNamed(NAMED_PER_RUN)') > ap.indexOf('found = await discover(form, c.searches)'));
t('...keeps only boards that match the employer', /harvestTokens\(links\)\.filter\(\(h\) => N\.matches\(e, h\.token\)\)/.test(ap));
t('...and never adds back one you removed', /if \(have\.has\(k\) \|\| seen\.has\(k\)\) continue;/.test(ap));
t('loaded in the worker before Autopilot', /'named-employers\.js', 'my-search-list\.js', 'autopilot\.js'/.test(bg));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
