// A FILTER THAT IS ON BEFORE YOU ASKED FOR IT SILENTLY LOSES JOBS.
//
// Four filters, added to both halves of the page at once: the search
// side, where they become Google operators, and the fetched-jobs side,
// where they run against the board's real title and description.
//
// Every one of them defaults to OFF. A search that returns nothing is
// indistinguishable from a search that is broken, and a filter nobody
// switched on is the hardest kind of nothing to explain.
//
// They all live in tailTerms, which is what chunkKeywords measures, so a
// heavily filtered run automatically fits fewer keywords per search and
// produces more searches. That is the real trade and it is asserted
// here rather than left to be discovered.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
const DIR = path.join(__dirname, '..');
const D = require(path.join(DIR, 'daily-job-search-engine.js'));
const A = require(path.join(DIR, 'job-board-api.js'));

const base = {
  keywords: 'Risk Analyst, Product Manager',
  platforms: ['greenhouse'], scopes: ['any'], combineBoards: false,
  countriesAsLocations: false, includeNoLocation: true, pages: 1,
  mode: 'boolean', engine: 'google', time: '24hours',
};
const q = (extra) => D.generate(Object.assign({}, base, extra)).searches[0].query;

console.log('NOTHING IS FILTERED UNTIL IT IS ASKED FOR');
{
  const plain = q({});
  t('  no exclusions', !/ -/.test(plain), plain);
  t('  no intitle:', !/intitle:/.test(plain), plain);
  for (const [k, v] of Object.entries({ requireTerms: '', excludeTerms: '', titleOnly: false })) {
    t('  ' + k.padEnd(13) + ' is off by default', D.DEFAULTS[k] === v, JSON.stringify(D.DEFAULTS[k]));
  }
  t('  excludeSeniority is off by default',
    Array.isArray(D.DEFAULTS.excludeSeniority) && D.DEFAULTS.excludeSeniority.length === 0,
    JSON.stringify(D.DEFAULTS.excludeSeniority));
}

console.log('\nEXCLUDE');
{
  const out = q({ excludeTerms: 'Salesforce, night shift' });
  t('  a single word needs no quotes', / -Salesforce\b/.test(out), out);
  t('  ...but a phrase does', / -"night shift"/.test(out), out);
  t('  and the keywords are untouched', /"Risk Analyst"/.test(out), out);
  t('  an empty box adds nothing', !/ -/.test(q({ excludeTerms: '  ,  ,' })), q({ excludeTerms: '  ,  ,' }));
}

console.log('\nMUST MENTION');
{
  const out = q({ requireTerms: 'visa sponsorship, hybrid' });
  t('  the phrase is quoted', /"visa sponsorship"/.test(out), out);
  t('  the single word is not', /\bhybrid\b/.test(out) && !/"hybrid"/.test(out), out);
  t('  and it is required, not excluded', !/-"visa sponsorship"/.test(out), out);
}

console.log('\nEXCLUDE SENIORITY');
{
  const out = q({ excludeSeniority: ['intern', 'director'] });
  t('  intern goes', / -intern\b/.test(out), out);
  t('  ...and the spelling beside it', / -internship\b/.test(out), out);
  t('  director goes', / -director\b/.test(out), out);
  t('  ...with the titles that mean the same thing', / -vp\b/.test(out), out);
  t('  what was not ticked stays', !/ -senior\b/.test(out), out);
  t('  an unknown key is ignored rather than fatal',
    D.seniorityTerms(['nonsense']).length === 0, JSON.stringify(D.seniorityTerms(['nonsense'])));
  t('  every level offered resolves to at least one term',
    Object.keys(D.SENIORITY).every((k) => D.seniorityTerms([k]).length > 0),
    'a checkbox that filters nothing');
}

console.log('\nTITLE ONLY');
{
  const out = q({ titleOnly: true });
  t('  every phrase carries the operator',
    (out.match(/intitle:"/g) || []).length === 2, out);
  t('  ...and the OR group still holds', /\(intitle:"[^"]+" OR intitle:"[^"]+"\)/.test(out), out);
  // A posting page names the role in its sidebar, its footer and its
  // breadcrumbs. Only one of those is the job.
  const one = D.generate(Object.assign({}, base, { keywords: 'Risk Analyst', titleOnly: true })).searches[0].query;
  t('  a single keyword too', /^intitle:"Risk Analyst"/.test(one), one);
  t('  and it costs no extra words',
    D.wordCount(q({ titleOnly: true })) === D.wordCount(q({})),
    D.wordCount(q({ titleOnly: true })) + ' vs ' + D.wordCount(q({})));
}

console.log('\nAND A FILTER SPENDS PART OF THE SAME 32 WORDS');
{
  // This is the trade, and it is the reason the search count moves when
  // a filter goes on. Better asserted than discovered.
  const many = Array.from({ length: 40 }, (_, i) => 'Keyword' + (i + 1)).join(', ');
  const plain = D.generate(Object.assign({}, base, { keywords: many })).searches.length;
  const filtered = D.generate(Object.assign({}, base, { keywords: many,
    excludeTerms: 'Salesforce, night shift, unpaid', excludeSeniority: ['intern', 'director'],
    requireTerms: 'visa sponsorship' })).searches.length;
  t('  filters make more searches, not fewer', filtered > plain, plain + ' -> ' + filtered);
  const over = D.generate(Object.assign({}, base, { keywords: many,
    excludeTerms: 'Salesforce, night shift, unpaid', excludeSeniority: ['intern', 'director'],
    requireTerms: 'visa sponsorship' })).searches;
  t('  ...and every one still fits inside the 32-word limit',
    over.every((s) => D.wordCount(s.query) <= 32),
    JSON.stringify(over.map((s) => D.wordCount(s.query)).filter((n) => n > 32)));
  t('  no keyword is dropped to make room',
    new Set(over.flatMap((s) => s.keywords)).size === 40,
    String(new Set(over.flatMap((s) => s.keywords)).size));
}

console.log('\nAND THE SAME FILTERS RUN AGAINST THE FETCHED JOBS');
{
  // The search side asks Google to apply them. The board side has the
  // real title and the real description, so it applies them itself.
  const jobs = [
    { title: 'Risk Analyst', text: 'Risk Analyst Dublin We sponsor visas for this role.', remote: false, location: 'Dublin' },
    { title: 'Senior Risk Analyst', text: 'Senior Risk Analyst Dublin No visa sponsorship available.', remote: false, location: 'Dublin' },
    { title: 'Risk Analyst Intern', text: 'Risk Analyst Intern summer programme', remote: false, location: 'Dublin' },
  ];
  const kept = (o) => A.matchJobs(jobs, o).map((j) => j.title);

  t('  exclude reads the title', kept({ exclude: ['senior'] }).join() === 'Risk Analyst,Risk Analyst Intern',
    JSON.stringify(kept({ exclude: ['senior'] })));
  t('  ...and the seniority terms are the same list',
    kept({ exclude: D.seniorityTerms(['intern', 'senior']) }).join() === 'Risk Analyst',
    JSON.stringify(kept({ exclude: D.seniorityTerms(['intern', 'senior']) })));
  t('  exclude reads the description too',
    kept({ exclude: ['summer programme'] }).join() === 'Risk Analyst,Senior Risk Analyst',
    JSON.stringify(kept({ exclude: ['summer programme'] })));
  t('  must mention reads the description',
    kept({ require: ['sponsor'] }).join() === 'Risk Analyst',
    JSON.stringify(kept({ require: ['sponsor'] })));
  t('  ...and every required term has to be there, not just one',
    kept({ require: ['sponsor', 'nonsense'] }).length === 0,
    JSON.stringify(kept({ require: ['sponsor', 'nonsense'] })));

  // The one case where the filter cannot be answered at all. All three
  // boards normally send a description; when one does not, the answer is
  // "unknown", and dropping a job on an unknown empties the list over a
  // term the board simply never sent.
  const noText = [{ title: 'Risk Analyst', remote: false, location: 'Dublin' }];
  t('  unknown keeps the job rather than dropping it',
    A.matchJobs(noText, { require: ['visa sponsorship'] }).length === 1,
    'the list would empty for a reason nothing on screen explains');
  // Exclusion is the other way round, and deliberately so: it falls back
  // to the title, because a Senior role is a Senior role whether or not
  // the description arrived.
  t('  ...but an exclusion still reads the title',
    A.matchJobs(noText, { exclude: ['Risk Analyst'] }).length === 0, 'the title was ignored');
}

console.log('\nAND THE PATTERNS ARE BUILT ONCE, NOT ONCE PER POSTING');
{
  // matchJobs built a fresh RegExp inside the filter, so a hundred
  // keywords against two thousand postings compiled two hundred thousand
  // identical patterns: 57ms, the slowest thing in a fetch. The pattern
  // for a phrase never changes.
  const src = require('fs').readFileSync(path.join(DIR, 'job-board-api.js'), 'utf8');
  const body = src.slice(src.indexOf('function matchJobs'),
    src.indexOf('function matchJobs') + 2000);
  t('  nothing is compiled inside the loop', !/new RegExp/.test(body), 'back to per-job compilation');
  t('  ...and the per-phrase cache exists', /_reCache/.test(src), 'no cache to compile into');
  t('  ...which is bounded', /_RE_CACHE_MAX/.test(src), 'unbounded input would grow it forever');
  t('  the long field is normalised once per posting',
    /norm === null \? \(norm = _norm\(/.test(body),
    'the description would be re-normalised for every exclusion and every required term');

  // Behaviour is the thing, not the speed: the same answers as before.
  const jobs = Array.from({ length: 300 }, (_, i) => ({
    title: i % 2 ? 'Risk Analyst' : 'Rust Engineer',
    location: 'Dublin', remote: false,
    text: 'we sponsor visas', url: 'https://jobs.lever.co/acme/' + i,
  }));
  t('  and the answers are unchanged',
    A.matchJobs(jobs, { titles: ['Risk Analyst'] }).length === 150
    && A.matchJobs(jobs, { titles: ['Risk Analyst'], exclude: ['senior'] }).length === 150
    && A.matchJobs(jobs, { titles: ['Risk Analyst'], require: ['sponsor'] }).length === 150
    && A.matchJobs(jobs, { titles: ['Risk Analyst'], require: ['nonsense'] }).length === 0,
    'the fast path answers differently from the slow one');
}

console.log('\nAND THE DESCRIPTION IS READ AS TEXT, NOT AS MARKUP');
{
  // Greenhouse sends the description as escaped HTML. A <strong> in the
  // middle of the phrase should not defeat the filter.
  const parsed = A.parseJobs('greenhouse', { jobs: [{
    title: 'Risk Analyst', absolute_url: 'https://boards.greenhouse.io/acme/jobs/1',
    content: '<p>We offer <strong>visa</strong>&nbsp;sponsorship for this role.</p>',
  }] }, 'acme');
  t('  the tags are gone', !/</.test(parsed.jobs[0].text), parsed.jobs[0].text);
  t('  ...and the entity became a space', /visa sponsorship/.test(parsed.jobs[0].text),
    parsed.jobs[0].text);
  t('  so the filter finds it',
    A.matchJobs(parsed.jobs, { require: ['visa sponsorship'] }).length === 1, 'markup defeated it');
  t('  and the description stays out of the CSV',
    A.CSV_COLUMNS.indexOf('text') === -1, 'a whole job description in a spreadsheet cell');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
