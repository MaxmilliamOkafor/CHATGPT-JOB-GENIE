// THE KEYWORDS ARE THE POSTING'S REQUIREMENTS, NOT ITS COMMONEST WORDS.
//
// Four real-shaped postings. The popup's local fallback was a word count:
// "team", "work", "months", "madrid", "looking", "money", "massive" went
// to the CV as requirements. The tools a posting names but the taxonomy
// did not know (Loki, Tempo, Pyroscope, PowerPoint, Excel, Google Drive,
// gRPC, DAX, IFRS 9) were never extracted. "Grafana Cloud Metrics", a
// product, was read as a KPI requirement.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'keyword-exclusions.js', 'jd-requirements.js']) require(path.join(DIR, f));
const src = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const lift = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i + a.length)); };
global.ATSTailor = { dropExcluded: (l) => (Array.isArray(l) ? l : []) };
const sweepSrc = lift('  sweepKnownRequirements(jobDescription, keywords) {', '  extractKeywordsOptimized(jobDescription) {');
const optSrc = lift('  extractKeywordsOptimized(jobDescription) {', '\n  /**\n   * View Extracted Keywords');
const self = eval('({' + sweepSrc.replace(/^  /, '') + ',' + optSrc.replace(/^  /, '') + '})');
self.keywordCache = new Map(); self.currentJob = { url: '' };
self.fastKeywordExtraction = () => { throw new Error('the word count must not run'); };
global.performance = { now: () => 0 }; global.CACHE_EXPIRY_MS = 1;
const origLog = console.log; console.log = (...a) => { if (!/^\[ATS Tailor\]/.test(String(a[0]))) origLog(...a); };

const JD = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', n + '.txt'), 'utf8');
const local = (n) => self.extractKeywordsOptimized(JD(n)).all;
const has = (list, term) => list.some((k) => k.toLowerCase() === term.toLowerCase());

const JUNK = ['team', 'work', 'months', 'madrid', 'spain', 'looking', 'money', 'massive', 'behind',
  'experience', 'about', 'equity', 'benefits', 'celonis', 'stripe', 'bank', 'dublin', 'ireland', 'help'];
console.log('NO COMMON WORDS, NO EMPLOYER, NO PLACE');
for (const n of ['grafana_em', 'celonis_intern', 'stripe_backend', 'data_analyst', 'nasty']) {
  const k = local(n);
  const bad = k.filter((x) => JUNK.includes(x.toLowerCase()));
  t('  ' + n.padEnd(15) + ' ' + k.length + ' keywords, none of them filler', bad.length === 0 && k.length >= 8, JSON.stringify(bad));
}

console.log('\nTHE TOOLS EACH POSTING NAMES');
for (const [n, want] of [
  ['grafana_em', ['Prometheus', 'Grafana', 'Loki', 'Tempo', 'Pyroscope', 'Mimir', 'OpenTelemetry', 'Kubernetes', 'Go']],
  ['celonis_intern', ['PowerPoint', 'Excel', 'Google Drive', 'Salesforce', 'Spanish', 'German']],
  ['stripe_backend', ['Java', 'Ruby', 'Kafka', 'MySQL', 'MongoDB', 'gRPC', 'Terraform', 'Scala']],
  ['data_analyst', ['SQL', 'Power BI', 'DAX', 'Snowflake', 'IFRS 9', 'Airflow', 'Tableau', 'pandas']],
  ['nasty', ['Figma', 'Framer', 'ProtoPie']],
]) {
  const k = local(n);
  const miss = want.filter((w) => !has(k, w));
  t('  ' + n.padEnd(15) + ' ' + want.join(', '), miss.length === 0, 'missing ' + JSON.stringify(miss) + ' from ' + JSON.stringify(k));
}

console.log('\nNOTHING THAT IS NOT A SKILL');
{
  t('  "Grafana Cloud Metrics" is not a KPI requirement', !has(local('grafana_em'), 'KPI'), '');
  t('  "track program KPIs" still is', has(local('celonis_intern'), 'KPI'), '');
  t('  "BI" is not listed beside "Power BI"', !has(local('data_analyst'), 'BI'), '');
  const n = local('nasty');
  for (const x of ['Sequoia', 'Index Ventures', 'London', 'Manchester', 'PMs', 'MacBook Pro', 'Vitality', 'LinkedIn', 'Acme Health', 'CEO'])
    t('  ' + x + ' is not a keyword', !has(n, x), JSON.stringify(n));
  const c = local('celonis_intern');
  t('  departments in "Coordinate with Sales, Customer Success and Marketing stakeholders" are not tools',
    !has(c, 'Sales') && !has(c, 'Marketing'), JSON.stringify(c));
  t('  degree subjects are not tools', !has(c, 'Business') && !has(c, 'Communications'), JSON.stringify(c));
}

console.log('\nTHE SAME TOOLS REACH THE AI PATH');
{
  // The sweep runs over the AI's list too, so a tool the model missed is
  // added rather than lost.
  const ai = { all: ['Distributed Systems', 'Go', 'Kubernetes'], highPriority: ['Go'], mediumPriority: [], lowPriority: [] };
  const out = self.sweepKnownRequirements(JD('grafana_em'), ai).all;
  t('  Loki, Tempo and Pyroscope added to a model list that lacked them',
    ['Loki', 'Tempo', 'Pyroscope'].every((w) => has(out, w)), JSON.stringify(out));
  t('  ...and nothing the model returned is lost', ai.all.every((w) => has(out, w)), JSON.stringify(out));
}

console.log('\nTIER 1 EMPLOYERS GET THE FULL PIPELINE');
{
  const c = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const init = c.slice(c.indexOf('  function initAutoTailor() {'), c.indexOf('  // ============ TIER 1 TURBO PIPELINE ============'));
  t('  the auto-trigger no longer runs the local Turbo pipeline', !/runTier1TurboPipeline\(/.test(init), '');
  t('  ...and falls through to the popup pipeline', /triggerPopupExtractApply\(\)/.test(init.slice(init.indexOf('TIER 1-2'))), '');
}

console.log = origLog;
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
