// A RESTORED PROFILE BULLET CARRIES NO KEYWORD TAGS.
//
// Reported 17 Dec 2026 (2K Sr. Data Analyst, Greenhouse): the tailored CV
// ended bullets with "(MLOps) (distributed systems at scale, model serving,
// latency p99, throughput)" and "(vector databases, Pinecone/pgvector)",
// none of it in the job ad. polishCv cuts these tags, but yourToolsStay then
// put the saved profile bullet back word for word, tags included.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
const meta1 = "Build and own Python and C++ backend services for Meta's ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel (MLOps) (distributed systems at scale, model serving, latency p99, throughput).";
const meta2 = 'Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one so the data is ready before the deadline.';
const solim = "Integrated FLUX Kontext with MongoDB for memory reconstruction, so each screening session drew on the patient's own history instead of generic test material (vector databases, Pinecone/pgvector).";
const tools = 'Monitored the platform with Prometheus, Grafana and Datadog across all regions (Prometheus, Grafana, Datadog).';
const experience = [
  { company: 'Meta', bullets: [meta1, meta2] },
  { company: 'Solim Health', bullets: [solim, 'Owned the product roadmap and wrote requirements and acceptance criteria for every release across a five month contract.'] },
];
const cv = [
  'Maxmilliam Okafor', 'Sr. Data Analyst', '',
  'PROFESSIONAL EXPERIENCE',
  'Meta\tDublin, Ireland', 'Software Engineer', 'Jan 2023 - Present',
  '- ' + meta2,
  '',
  'Solim Health\tDallas, Texas', 'AI Product Manager', 'Aug 2022 - Dec 2022',
  '- Owned the product roadmap and wrote requirements and acceptance criteria for every release across a five month contract.',
  '',
  'SKILLS', 'Python, SQL',
].join('\n');
const out = P.yourToolsStay(cv, { experience });
t('the missing profile bullets come back', /Integrated FLUX Kontext/.test(out) && /Python and C\+\+ backend/.test(out), out);
t('no "(MLOps)" tag', !/\(MLOps\)/.test(out), out);
t('no "(distributed systems at scale, ...)" tag', !/\(distributed systems at scale/.test(out), out);
t('no "(vector databases, Pinecone/pgvector)" tag', !/Pinecone\/pgvector/.test(out), out);
t('each restored bullet still ends in a full stop', /in parallel\.$/m.test(out) && /generic test material\.$/m.test(out), out);
const own = P.yourToolsStay(cv, { experience: [{ company: 'Meta', bullets: [tools, meta2] }] });
t("a bullet's own tool list in brackets stays", /\(Prometheus, Grafana, Datadog\)/.test(own), own);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
