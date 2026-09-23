// THE GAUGE COUNTS THE CHIPS.
//
// Reported: every chip green (20/20, 28/28, 13/13) above "60 of 61
// keywords matched" and 98%. The gauge counted a separately cleaned list
// that drops two-letter terms ("IC"), while the chips counted everything
// drawn. Now the gauge is set from the chips the renderer drew. Also:
// "SLOs" and "SLO" were two chips for one requirement, and "IC"
// (individual contributor) and "ERG" (employee resource group) are not
// skills.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
const J = require(path.join(DIR, 'jd-requirements.js'));
const T = global.KeywordTaxonomy;

const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the chip renderer reports what it drew', /hits \+= matchCount;\s*total \+= keywords\.length;[\s\S]{0,120}return \{ hits, total \};/.test(pop), 'no counts');
t('...and the gauge is set from those counts', /const drawn = this\.batchUpdateKeywordChips\(keywordsObj, cvText, matchedKeywords\);\s*[\s\S]{0,300}this\.updateMatchGauge\(matchScore, drawn\.hits, drawn\.total\)/.test(pop), 'separate count');

const d = T.dedupe(['SLOs', 'SLO', 'KPIs', 'KPI', 'APIs', 'API']).map((e) => e.label);
t('an acronym and its plural are one chip', d.length === 3, JSON.stringify(d));

const jd = 'The position\nThis is a 60% IC / 40% people leadership role owning Kubernetes.\nWhat you bring\n- Join our ERGs\n- Kubernetes and AWS';
const kept = J.filterAgainstPosting(['IC', 'ERG', 'Kubernetes', 'People Leadership'], jd).kept;
t('"IC" and "ERG" are not keywords', !kept.includes('IC') && !kept.includes('ERG') && kept.includes('Kubernetes') && kept.includes('People Leadership'), kept.join(', '));
t('...nor added by the sweep', !J.extract(jd).requirements.some((r) => /^(IC|ERG)$/.test(r.label)), J.extract(jd).requirements.map((r) => r.label).join(', '));

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
