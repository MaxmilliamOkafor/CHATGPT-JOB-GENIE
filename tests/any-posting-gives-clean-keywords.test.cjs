// ANY POSTING, AS WRITTEN OR SQUASHED, GIVES CLEAN KEYWORDS AND A CLEAN LETTER.
// Built from a sweep of 120 real postings across 19 ATS (4 Dec 2026), each
// read as written and with every line break removed, the way some pages
// scrape. Every junk shape found there is pinned here.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'keyword-exclusions.js', 'jd-requirements.js']) require(path.join(DIR, f));
const J = global.JDRequirements;
const quiet = console.log; console.log = (...a) => { if (!/^\[/.test(String(a[0]))) quiet(...a); };
const labels = (jd) => J.extract(jd).requirements.map((r) => r.label);

console.log('A SQUASHED POSTING IS SPLIT BACK WHERE IT WAS JOINED, AND ONLY THERE');
const U = (s, co) => J.unglue(s, co || '');
t('  heading run into text', U('The roleOur team').includes('role\nOur'), U('The roleOur team'));
t('  word repeated', U('HubSpotHubSpot is').includes('HubSpot\nHubSpot'), U('HubSpotHubSpot is'));
t('  "About Us" run into "J.P. Morgan"', U('About UsJ.P. Morgan').includes('Us\nJ'), U('About UsJ.P. Morgan'));
t('  literal \\n from a feed', U('done.\\nHow we work').includes('\nHow'), U('done.\\nHow we work'));
for (const w of ['LLMs', 'LinkedIn', 'YouTube', 'GitHub', 'PowerShell', 'macOS', 'iOS', 'SentinelOne', 'ServiceNow', 'McKinsey', "YOU'LL"]) {
  t('  "' + w + '" stays whole', U('Use ' + w + ' daily.') === 'Use ' + w + ' daily.', JSON.stringify(U('Use ' + w + ' daily.')));
}

console.log('\nTHE LETTERS C AND R ARE LANGUAGES ONLY WHEN THEY ARE');
const has = (jd, k) => labels(jd).includes(k);
t('  C-level is not C', !has('Requirements:\n- Present to C-level executives using Python.', 'C'));
t('  Series C is not C', !has("Requirements:\n- Join as we scale after our Series C, using Go.", 'C'));
t('  R&D is not R', !has('Requirements:\n- Lead R&D programmes with Python.', 'R'));
t('  "C and C++" is C', has('Requirements:\n- Strong proficiency in C and C++ for embedded systems.', 'C'));
t('  "Python, R and SQL" is R', has('Requirements:\n- Proficiency in Python, R and SQL.', 'R'));

console.log('\nNOT SKILLS: HEADINGS IN CAPITALS, DEGREES, DATES, TICKERS, PLACES');
const jd = "WHAT YOU'LL DO\n- Build services in Python.\nPREFERRED SKILLS AND EXPERIENCE:\n- A PhD or MBA is a plus.\n- Start by June 2027.\n- Travel to Dubai and Orlando.\n- Engineer III, SRD II.\nAbout us: HubSpot (NYSE: HUBS).";
const got = labels(jd);
for (const k of ['WHAT', 'DO', 'SKILLS', 'LL', 'PhD', 'MBA', 'June 2027', 'Dubai', 'Orlando', 'III', 'II', 'HUBS', 'NYSE']) t('  not "' + k + '"', !got.includes(k), JSON.stringify(got));
t('  ...and Python is still read', got.includes('Python'), JSON.stringify(got));

console.log('\nEVERY FIXTURE POSTING, AS WRITTEN AND SQUASHED, GIVES NO JUNK SHAPE');
const SHAPE = /[a-z][A-Z]$|^(?:or|and|the|role|do)[A-Z]|^(?:WHAT|DO|SKILLS|LL|II|III)$|^[A-Z][a-z]+(?:We|You|Our|At|The)$/;
const dir = path.join(__dirname, 'fixtures', 'jds');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt'))) {
  const raw = fs.readFileSync(path.join(dir, f), 'utf8');
  const squashed = raw.replace(/\n+/g, '');
  const bad = [...new Set([...labels(raw), ...labels(J.unglue(squashed, ''))])].filter((k) => SHAPE.test(k) && !/^g:/.test(String(global.KeywordTaxonomy.keyOf(k))));
  t('  ' + f, bad.length === 0, JSON.stringify(bad));
}

console.log('\nTHE LETTER NAMES THE ROLE, NOT ITS LOCATION TAG');
const src = fs.readFileSync(path.join(DIR, 'aiapply-format.js'), 'utf8');
const ct = new Function(src.slice(src.indexOf('  const TITLE_PLACE'), src.indexOf('  function needsOf')) + ';return cleanTitle;')();
const T = [['Network Engineer , European Sovereign Cloud', 'Network Engineer, European Sovereign Cloud'],
  ['Inside Sales Representative – AI Tech | Dublin', 'Inside Sales Representative – AI Tech'],
  ['Bioprocess Engineer - IRELAND', 'Bioprocess Engineer'], ['Data Engineer - Dublin, Ireland', 'Data Engineer'],
  ['Applied AI Co-Founder / CEO (100 % remote) (m/f/d)', 'Applied AI Co-Founder / CEO'],
  ['Senior Engineer - SRE', 'Senior Engineer - SRE'], ['Software Engineer - Platform', 'Software Engineer - Platform']];
for (const [a, b] of T) t('  "' + a + '"', ct(a) === b, JSON.stringify(ct(a)));

console.log = quiet;
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
