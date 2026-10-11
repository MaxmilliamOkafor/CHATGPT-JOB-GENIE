// APOLLO KEEPS WORKING WHEN THE REAL SITE BEHAVES LIKE A REAL SITE.
//
// Reported: Apollo is not finding emails. Reproduced in Chromium, each
// ending the whole lookup with "apollo-ui-changed" after 20s:
//   - Apollo re-writes its own address after loading (titles lowercased,
//     a sort added), which read as "the page moved";
//   - a country search with nobody in it, worded unfamiliarly, stopped the
//     lookup before the worldwide search could run.
// And a job opened from a job board (irishjobs.ie, Wellfound, applytojob)
// took that board as the employer's domain, rejecting every real address.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ab = read('apollo-browser.js'), pop = read('popup.js');

t('the search is compared by what it asks for, ignoring case and added settings',
  /const norm = \(vals\) => JSON\.stringify\(vals\.map\(v => String\(v\)\.toLowerCase\(\)/.test(ab) && /\['qkeywords', 'persontitles\[\]', 'qorganizationdomainslist\[\]'\]\.every\(k => norm\(actual\.getAll\(k\)\) === norm\(desired\.getAll\(k\)\)\)/.test(ab), 'exact spelling');
t('a search with nothing readable moves on to the next', /if \(!snapshot\.ready\) \{[\s\S]{0,300}continue;\s*\}/.test(ab) && !/if \(!snapshot\.ready\) throw new Error\('apollo-ui-changed'\);/.test(ab), 'stops');
t('...and once one country search reads nothing, the rest go worldwide', /if \(skipScoped && !isDomain && \/personLocations\/\.test\(query\)\) continue;/.test(ab), 'waits on each');
t('...the page is called unreadable only if no search read at all', /if \(!readable\) throw new Error\('apollo-ui-changed'\);/.test(ab), 'first failure');
t('"0 people" and "no records match" read as empty, not as a broken page', /\\b0 \(\?:people\|results\|contacts\|records\)\\b\|no records match/.test(ab), 'missing');

const ATS = eval(pop.match(/const ATS = (\/\(\?:\^\|\\\.\)\(greenhouse[^\n]+\/);/)[1]);
const board = ['www.irishjobs.ie', 'jobs.ie', 'wellfound.com', 'app.otta.com', 'acme.applytojob.com', 'acme.breezy.hr', 'uk.indeed.com', 'jobs.lever.co', 'acme.wd1.myworkdayjobs.com'];
const employer = ['stripe.com', 'driggsbillsday.com', 'careers.acme.com', 'acmejobs.com', 'clever.com'];
t('job boards and hiring systems are never taken as the employer', board.every((h) => ATS.test(h)), board.filter((h) => !ATS.test(h)).join());
t('...while employers whose names merely contain one still count', employer.every((h) => !ATS.test(h)), employer.filter((h) => ATS.test(h)).join());
t('the page reader ignores the same boards when reading the employer\'s website', /irishjobs\\\.ie\|jobs\\\.ie\|wellfound\\\.com/.test(pop), 'missing');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
