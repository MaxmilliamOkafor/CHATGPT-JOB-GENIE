/**
 * THE CV WRITTEN FOR THE JOB'S OWN ROLE (version C, Max, 31 Dec 2026).
 *
 * Runs last, on the finished tailored CV. It reads which kind of job the ad is
 * for (one of the families below), then writes
 *   - a professional summary for that role: who you are for it, where you
 *     worked, the three results that prove THIS job, the tools the ad names;
 *   - your bullets, one line each, the ones that prove the job first;
 *   - your core competencies, the closest to the job first;
 *   - Skills with the ad's own skills first (the layout is never touched);
 *   - certificates only when the ad asks for them.
 * It invents nothing: every line below carries the fact it rests on, and a
 * line whose fact is not in your own profile or CV is never written. A CV it
 * does not recognise comes back exactly as it was.
 */
(function (root) {
  'use strict';

  const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A name as the ad writes it: "Go", "R" and "C++" never inside another word.
  const nameRe = (t) => new RegExp('(^|[^A-Za-z0-9+#])' + esc(t).replace(/\\?[ -]/g, '[ -]?') + '(?![A-Za-z0-9+#])', /^(?:Go|EKS|ECS|IAM|DMS|MGN|UAT|SQL)$/.test(t) ? '' : 'i');
  const has = (text, t) => (t === 'Go' ? /\bGo\b(?![\s-]+(?:to|above|beyond|through|live|the extra|out|further|far)\b)|\bgolang\b/.test(text) : nameRe(t).test(text));
  const ALIAS = { 'Power BI': /power ?bi/i, EKS: /\bEKS\b|kubernetes/i, 'GitHub Actions': /github actions/i, PySpark: /\b(?:py)?spark\b/i, 'ISO 27001': /iso(?:\/iec)?[ -]?27001/i, UAT: /\bUAT\b|acceptance test/i, 'SQL Server': /sql server|\bmssql\b/i };
  const named = (ad, t) => (ALIAS[t] ? ALIAS[t].test(ad) : has(ad, t));

  // ---- your work: the fact each line rests on, the line, what it proves ----
  // co: where. fact: what your profile has to say for the line to be yours.
  // t: the bullet ({} takes the tools). s: the same work in the summary.
  // w: what it proves, by theme. ad: the ad's words that ask for it.
  const WORK = [
    { id: 'svc', co: 'meta', fact: /billions of requests/i, tools: ['Python', 'C++'], w: { be: 5, sre: 2, arch: 1, cloud: 2, client: 2, sales: 1 }, ad: /back-?end|distributed|scalab|high[- ](?:volume|throughput|traffic)|\bAPIs?\b|microservice/gi,
      t: "Build and own backend services for Meta's ads platform, serving billions of requests daily{}.", s: "built services for Meta's ads platform that handle billions of requests daily" },
    { id: 'lat', co: 'meta', fact: /downstream (?:service )?calls in parallel/i, tools: ['Python', 'C++'], w: { be: 4, sre: 2 }, ad: /latency|performance|response time|optimi[sz]/gi,
      t: 'Cut response times by running downstream service calls in parallel{}.' },
    { id: 'tool', co: 'meta', fact: /\bdiagnostics\b[^.\n]{0,40}\btool\b/i, tools: ['React', 'TypeScript', 'GraphQL'], w: { web: 6, client: 3, support: 3, prod: 2, sales: 2, ops: 2, design: 4 }, ad: /\breact\b|typescript|graphql|front-?end|internal tool|full[- ]?stack|user experience/gi,
      t: "Rewrote a slow diagnostics tool, *clearing most of the sales engineers' ticket queue*{}.", s: 'rewrote a slow diagnostics tool in React, clearing most of its ticket queue' },
    { id: 'rank', co: 'meta', fact: /ranking (?:and \w+ )?models?|4-week live test|four-week live test/i, tools: ['Python', 'PyTorch'], w: { ml: 6, data: 1, be: 1, prod: 1, mkt: 3 }, ad: /pytorch|ranking|recommend|machine learning|experiment|a\/b test|\bmodels?\b/gi,
      t: 'Improved ad ranking models, for a revenue increase that *held across a 4-week live test*{}.', s: 'improved ad ranking models at Meta for a revenue increase that held in a 4-week live test' },
    { id: 'pipe', co: 'meta', fact: /(?:6|six) hours to under one/i, tools: ['PySpark', 'Presto'], w: { data: 6, bi: 3, be: 2, ops: 2, ml: 2, support: 1, client: 1, fin: 2 }, ad: /\bspark\b|pyspark|pipeline|\bETL\b|\bELT\b|big data|batch/gi,
      t: "Cut the overnight reporting run *from 6 hours to under one*, ready before the team's deadline{}.", s: 'cut an overnight PySpark run from 6 hours to under one' },
    { id: 'oncall', co: 'meta', fact: /primary on-call/i, tools: [], w: { sre: 6, sec: 3, devops: 3, be: 2, support: 5, ops: 2, cloud: 3, net: 3 }, ad: /on-?call|incident|runbook|production support|24\/7/gi,
      t: 'Held primary on-call for 2 critical services and wrote the incident response runbooks the team uses.', s: 'held primary on-call for 2 critical services' },
    { id: 'review', co: 'meta', fact: /recur(?:ring|red) monthly/i, tools: [], w: { support: 5, ops: 4, sre: 3, qa: 3, client: 2, lead: 2, risk: 2, proj: 2, audit: 2 }, ad: /root cause|post-?mortem|troubleshoot|problem[- ]solving|escalation|continuous improvement/gi,
      t: 'Led the review that ended a service failure recurring monthly for over a year.', s: 'ended a service failure that had recurred monthly for over a year' },
    { id: 'test', co: 'meta', fact: /production rollbacks/i, tools: ['pytest'], w: { qa: 6, devops: 3, be: 3, sre: 3, sec: 1 }, ad: /test automation|automated test|unit test|quality|pytest|\bTDD\b|release/gi,
      t: 'Ended routine production rollbacks with automated tests and checks that block unsafe queries{}.', s: 'ended routine production rollbacks with automated release checks' },
    { id: 'mentor', co: 'meta', fact: /2 junior engineers|two junior engineers/i, tools: [], w: { lead: 6, train: 4, client: 1, proj: 2, hr: 5 }, ad: /mentor|coach|junior|people management|grow (?:the|a) team/gi,
      t: 'Mentored 2 junior engineers and an intern who converted to a permanent role.', s: 'mentored 2 junior engineers and an intern' },
    { id: 'design', co: 'meta', fact: /design documents/i, tools: [], w: { arch: 4, be: 3, lead: 3, proj: 2, write: 6 }, ad: /design doc|technical design|system design|documentation|technical writing/gi,
      t: 'Authored the design documents for cross-team changes, including merging 3 duplicated services into one.', s: 'merged 3 duplicated services behind one interface' },

    { id: 'road', co: 'solim', fact: /product roadmap/i, tools: [], w: { prod: 7, proj: 6, req: 4, client: 3, lead: 2, ops: 3, sales: 2, mkt: 3, design: 3, base: 2 }, ad: /roadmap|backlog|prioriti|product owner|acceptance criteria|on time|deadline/gi,
      t: 'Owned the product roadmap and requirements, *shipping every release on the date promised* to the clinical team.', s: 'shipped every release of an AI health product on the date promised' },
    { id: 'hipaa', co: 'solim', fact: /HIPAA/i, tools: ['HIPAA'], w: { audit: 6, sec: 4, req: 3, prod: 3, risk: 2, data: 2, client: 1, sales: 1, arch: 2, cloud: 1, base: 1 }, ad: /hipaa|privacy|\bgdpr\b|healthcare|patient|data protection|personal data/gi,
      t: 'Defined patient data requirements, including audit logging, access control and data de-identification{}.', s: 'set the patient data and access rules for a health product under HIPAA' },
    { id: 'dem', co: 'solim', fact: /dementia/i, tools: ['NLP'], w: { ml: 6, prod: 3, research: 5, design: 1, client: 1, sales: 1 }, ad: /\bnlp\b|natural language|healthcare|clinical|artificial intelligence|life sciences/gi,
      t: 'Designed and delivered AI and natural language systems for a dementia detection product.', s: 'delivered AI and natural language systems for dementia detection' },
    { id: 'speech', co: 'solim', fact: /speech analysis/i, tools: ['AWS Transcribe', 'NLTK'], w: { ml: 5, data: 4, cloud: 3, be: 2, arch: 2, research: 4, devops: 3, sre: 3, qa: 2, bi: 2 }, ad: /speech|voice|audio|\bnlp\b|transcri|conversational/gi,
      t: 'Built a speech analysis pipeline with better accuracy than the manual scoring it replaced{}.', s: 'built speech analysis more accurate than the manual scoring it replaced' },
    { id: 'dash', co: 'solim', fact: /clinician dashboard/i, tools: ['React', 'TypeScript', 'TensorFlow.js'], w: { web: 6, client: 2, prod: 2, be: 2, design: 6, support: 2, sales: 2, train: 2, mkt: 1, bi: 2 }, ad: /dashboard|\breact\b|typescript|front-?end|user interface|tensorflow/gi,
      t: 'Developed a clinician dashboard that ran cognitive screenings in the browser{}.', s: 'built a clinician dashboard in React and TypeScript' },
    { id: 'mem', co: 'solim', fact: /memory reconstruction|patient's own history/i, tools: ['MongoDB'], w: { be: 3, web: 3, data: 2, ml: 3 }, ad: /mongodb|nosql|personali[sz]/gi,
      t: "Built memory reconstruction that drew on each patient's own history, not generic test material{}." },

    { id: 'mig', co: 'acc', fact: /47 services/i, tools: ['AWS', 'EKS'], w: { cloud: 7, arch: 6, client: 4, proj: 5, devops: 4, be: 4, sales: 4, net: 5, ops: 2, sre: 3, support: 3, prod: 2, consult: 5, lead: 2, fin: 1, web: 3, base: 3 }, ad: /migrat|microservice|\bcloud\b|\baws\b|moderni[sz]|transformation/gi,
      t: { client: 'Moved a UK retail client to the cloud, *47 services in 11 months*, and cut running costs{}.', '': "Delivered a UK retail client's cloud migration to microservices, *47 services in 11 months*{}." }, s: 'moved 47 services to AWS in 11 months for a UK retail client' },
    { id: 'iac', co: 'acc', fact: /multi[- ]week request/i, tools: ['Terraform', 'Helm'], w: { devops: 6, cloud: 6, sre: 4, arch: 3, net: 4, sec: 1, be: 2, ops: 2 }, ad: /terraform|infrastructure[- ]as[- ]code|\bIaC\b|\bhelm\b|provision|automation/gi,
      t: 'Cut environment set-up from a multi-week request to a single automated pipeline run{}.', s: 'cut environment set-up from weeks to one Terraform pipeline run' },
    { id: 'sec', co: 'acc', fact: /security architecture/i, tools: ['ISO 27001'], w: { sec: 8, audit: 7, arch: 5, cloud: 4, client: 3, risk: 5, fin: 2, net: 5, sre: 1, proj: 2, sales: 2, consult: 3, support: 1, prod: 1, base: 1 }, ad: /security|encryption|iso ?27001|access control|complian|zero trust|network/gi,
      t: { sec: "Led a regulated client's security architecture: access control, network segmentation, encryption{}.", '': 'Led the security architecture for a financial services client, closing all but 3 pre-audit gaps{}.' },
      s: { audit: 'closed all but 3 ISO 27001 pre-audit gaps for a financial services client', '': 'led the security architecture for a regulated financial services client' } },
    { id: 'cicd', co: 'acc', fact: /release every (?:2|two) weeks/i, tools: ['GitHub Actions', 'ArgoCD', 'Go'], w: { devops: 7, proj: 5, cloud: 4, qa: 5, sre: 5, be: 5, lead: 5, client: 2, arch: 3, web: 4, ops: 4, prod: 3, ml: 4, data: 3, consult: 3, support: 2, base: 2 }, ad: /ci\/cd|continuous (?:integration|delivery|deployment)|github actions|argocd|jenkins|gitops|devops|release/gi,
      t: 'Took 4 delivery teams from a release every 2 weeks to daily deployment{}.', s: 'took 4 delivery teams from a release every 2 weeks to daily deployment' },
    { id: 'bids', co: 'acc', fact: /pre-sales bids/i, tools: [], w: { sales: 8, client: 6, arch: 5, consult: 6, lead: 3, prod: 3, mkt: 5, write: 4, proj: 2, train: 4, cloud: 2, sec: 1, audit: 1, support: 2, req: 3, design: 2, ml: 1, base: 3, fin: 1 }, ad: /pre-?sales|\bbids?\b|\bRF[PI]s?\b|proposal|customer-facing|client-facing|present(?:ation|ing)|c-level|executives?\b/gi,
      t: { arch: 'Led the technical side of 5 pre-sales bids, wrote the architecture sections and *presented to client CTOs*.', '': 'Led the technical side of 5 pre-sales bids and *presented the proposed solutions to client CTOs*.' }, s: 'presented solutions to client CTOs on 5 pre-sales bids' },
    { id: 'mon', co: 'acc', fact: /Prometheus|monitoring (?:and alerting|that caught)/i, tools: ['Prometheus', 'Grafana', 'Datadog'], w: { sre: 7, devops: 5, support: 5, cloud: 4, ops: 3, net: 4, ml: 3, data: 2, be: 3, client: 1, sec: 3, qa: 3 }, ad: /monitor|observab|prometheus|grafana|datadog|\bSLOs?\b|alert|reliab/gi,
      t: 'Set up monitoring that caught production issues before customers reported them{}.', s: 'set up monitoring that caught production issues before customers reported them' },
    { id: 'board', co: 'acc', fact: /architecture reviews?\b/i, tools: [], w: { arch: 6, lead: 6, client: 5, train: 4, cloud: 3, proj: 3, consult: 5, sales: 4, hr: 3, audit: 3, sec: 3, prod: 1, ml: 2, data: 2, be: 2, web: 2, bi: 1, risk: 2, base: 1 }, ad: /architecture review|governance|technical leadership|best practice|mentor|standards/gi,
      t: 'Chaired architecture reviews for 3 client accounts and mentored 4 consultants through AWS certification.', s: { train: 'mentored 4 consultants through AWS certification', '': 'chaired architecture reviews for 3 client accounts' } },

    { id: 'feed', co: 'cda', fact: /regulatory (?:data )?feed/i, tools: ['Airflow', 'SQL Server'], w: { data: 6, audit: 5, risk: 4, ops: 5, fin: 4, bi: 3, devops: 2, support: 3, sre: 2, proj: 3, client: 1, sec: 2, be: 2, cloud: 2, arch: 2 }, ad: /airflow|regulat|automat|schedul|reporting|sql server/gi,
      t: 'Automated the daily regulatory feed after 3 late submissions; it met every deadline thereafter{}.', s: 'automated a daily regulatory feed that then met every deadline' },
    { id: 'one', co: 'cda', fact: /(?:4|four) conflicting/i, tools: ['SQL', 'Python'], w: { data: 5, bi: 5, risk: 4, fin: 5, gov: 7, arch: 3, client: 2, be: 1, req: 3, ops: 2, consult: 2, prod: 2, base: 1, sales: 1, web: 2, ml: 2, cloud: 2 }, ad: /\bSQL\b|credit|\brisk\b|data quality|single source|data model|reconcil/gi,
      t: 'Replaced 4 conflicting credit risk sources with one agreed set, used daily by risk and finance{}.', s: 'replaced 4 conflicting credit risk sources with one agreed set' },
    { id: 'aml', co: 'cda', fact: /money[- ]laundering/i, tools: ['Python'], w: { fraud: 9, risk: 5, audit: 4, ml: 4, sec: 3, data: 3, bi: 3, fin: 2, research: 3, support: 1, ops: 2, qa: 1 }, ad: /\baml\b|fraud|money[- ]launder|financial crime|false positive|\bkyc\b|anomal|detection/gi,
      t: 'Cut false anti-money-laundering alerts, so investigators could *clear a 2-year backlog*{}.', s: 'cut false money-laundering alerts so investigators could clear a 2-year backlog' },
    { id: 'ifrs', co: 'cda', fact: /IFRS 9/i, tools: [], w: { risk: 7, fin: 7, bi: 5, client: 4, audit: 4, req: 4, consult: 4, sales: 3, lead: 3, prod: 3, proj: 3, research: 3, ds: 4, base: 3, mkt: 3, write: 3, train: 2, ops: 2 }, ad: /ifrs|credit risk|committee|\bpolicy\b|stakeholder|recommendation|statistic/gi,
      t: 'Led the IFRS 9 staging analysis and presented the recommendation *the risk committee adopted into policy*.', s: 'led IFRS 9 analysis the risk committee adopted into policy' },

    { id: 'uat', co: 'cja', fact: /9 stakeholder groups|nine stakeholder groups/i, tools: ['UAT'], w: { req: 8, proj: 5, client: 3, qa: 6, prod: 5, data: 3, gov: 4, arch: 3, consult: 4, sales: 2, be: 2, ops: 3, audit: 3, cloud: 2, sec: 2, devops: 2, sre: 2, web: 2, ml: 2, design: 5, write: 2, support: 2, base: 2, risk: 2 }, ad: /requirements|acceptance test|\buat\b|stakeholder|specification/gi,
      t: { data: 'Collected data warehouse requirements from 9 stakeholder groups and led testing for 3 defect-free releases{}.', '': 'Collected requirements from 9 stakeholder groups and led acceptance testing for 3 defect-free releases{}.' },
      s: { qa: 'led acceptance testing for 3 releases that went live without a defect', '': 'gathered requirements from 9 stakeholder groups for 3 defect-free releases' } },
    { id: 'xl', co: 'cja', fact: /40[- ]tab Excel|40-tab/i, tools: ['Power BI', 'Tableau'], w: { bi: 8, data: 4, fin: 6, ops: 5, client: 4, risk: 3, prod: 2, gov: 2, sales: 3, mkt: 4, hr: 3, be: 2, web: 2, ml: 2, cloud: 2, arch: 2, base: 3, consult: 3, support: 2, design: 2, req: 3 }, ad: /power ?bi|tableau|dashboard|report|\bexcel\b|business intelligence|visuali[sz]/gi,
      t: 'Cut month-end reporting *from 9 working days to 3* by replacing a 40-tab Excel pack{}.', s: 'cut month-end reporting from 9 working days to 3 with Power BI and Tableau' },
    { id: 'tr', co: 'cja', fact: /24 analysts/i, tools: ['SQL', 'Power BI'], w: { train: 9, client: 5, bi: 4, lead: 2, support: 4, hr: 5, sales: 3, ops: 3, consult: 3, gov: 3, mkt: 2, base: 2, write: 3, risk: 1 }, ad: /\btrain(?:ing|ed)?\b|enablement|workshop|onboard|adoption|self-service/gi,
      t: '*Trained 24 analysts* in London and Belfast, cutting routine data requests to same day{}.', s: 'trained 24 analysts in SQL and Power BI' },
    // Side projects: in the summary only, and always named as projects.
    { id: 'sig', co: 'proj', fact: /SignalDesk/, tools: [], w: {}, ad: /\bLLMs?\b|\brag\b|retrieval|generative|gen ?ai|agent|prompt|openai|anthropic/gi, s: 'built SignalDesk, a personal LLM project that cites the source behind every signal' },
    { id: 'drift', co: 'proj', fact: /DriftGuard/, tools: [], w: {}, ad: /mlops|model monitoring|\bdrift\b|mlflow|retrain|model deployment/gi, s: 'built DriftGuard, an open source tool that catches model drift and retrains the model' },
    { id: 'ledger', co: 'proj', fact: /LedgerLens/, tools: [], w: {}, ad: /explainab|fairness|credit scor|responsible ai|\bshap\b|xgboost/gi, s: 'built LedgerLens, a personal credit risk project that explains every score' },
  ];
  const BY = Object.fromEntries(WORK.map((x) => [x.id, x]));

  // ---- the kinds of job ----------------------------------------------------
  const COMP = { SM: 'Stakeholder Management', RM: 'Risk Mitigation', PM: 'Project Management', AG: 'Agile & Hybrid Environments', GR: 'Gap & Root Cause Analysis', US: 'User Stories, Use Cases', BC: 'Business & Cultural Acumen', DD: 'Data-Driven Decision Making', DP: 'Data Pipeline Architecture', ET: 'ETL/ELT Development', DW: 'Data Warehousing', IS: 'Investigative Skills' };
  const ORDER = {
    client: 'SM PM BC DD US GR RM AG IS DW ET DP', arch: 'SM RM PM AG GR US BC DD DP ET DW IS', data: 'DP ET DW DD GR IS SM US AG RM PM BC', bi: 'DD DW GR IS SM US BC ET DP PM RM AG',
    sec: 'RM GR IS SM PM AG DD BC US DP ET DW', prod: 'US SM DD AG PM GR BC RM IS DP ET DW', proj: 'PM SM RM AG GR US BC DD IS DP ET DW', eng: 'AG DP GR US DD ET DW IS RM PM SM BC', req: 'US GR SM DD BC IS PM AG RM DW ET DP',
  };
  // Who you are for each kind of job. Only roles you held, certificates you
  // hold and work your bullets show.
  const ARCH = 'former Accenture Solutions Architect', ANALYST = 'former Citi Data Analyst', PROD = 'former AI Product Manager';
  // [id, label, title, w, lead proofs, competencies, identity, uses tools]
  const F = (id, label, title, w, lead, comp, who, tech) => (typeof w === 'string' ? { id, label, title, as: w } : { id, label, title, w, lead: lead.split(' '), comp, who, tech: !!tech });
  const cloudCert = (c) => (/ and /.test(c.cloud) ? c.cloud + ' certified' : c.cloud + '-certified');
  const FAMILIES = [
    // Work far from yours first, so "data centre technician" is never "data".
    F('datacentre', 'Data centre and hardware', /data ?cent(?:er|re).*(?:technician|operations|engineer|delivery|account|estimator|project)|\btechnician\b|field service|hardware (?:design|technician|engineer)|\bracks?\b/i, { net: 3, support: 3, ops: 2, base: 1 }, 'oncall mon mig review iac', 'proj', () => 'Infrastructure-minded technologist and ' + ARCH),
    F('engmgr0', 'Engineering management', /^(?!.*(?:\bai\b|\bml\b|machine learning|\bdata\b|security|devops|platform|forward|sales|business))(?=.*(?:engineering manager|manager,? (?:of )?(?:software )?engineering|head of (?:software )?engineering|(?:director|vp|vice president),? (?:of )?(?:software )?(?:engineering|software|technology)|\bcto\b|chief technology))/i, 'engmgr'),
    F('sales0', 'Sales and account management', /account exec|account director|sales (?:develop|manager|director|represent|associate)|business develop|\bbdr\b|\bsdr\b/i, 'sales'),
    F('legal0', 'Legal and policy', /counsel|lawyer|solicitor|paralegal|legal (?:operations|engineer|manager)/i, 'legal'),
    F('ops0', 'Operations and business operations', /logistics|transportation|customs broker|supply chain|procurement|warehouse operat/i, 'ops'),
    F('trust', 'Trust, safety and content', /trust (?:and|&) safety|content (?:moderat|review)|\bmoderator/i, { audit: 2, fraud: 3, risk: 2, support: 2, base: 1 }, 'aml hipaa review feed tr', 'sec', () => 'Risk-minded technologist and ' + ANALYST),
    F('aitutor', 'AI training and evaluation', /\btutor\b|annotat|\brater\b|data label|ai trainer|model evaluat|record videos/i, { ml: 3, research: 2, train: 3, base: 1 }, 'dem speech tr rank sig', 'data', () => 'Software Engineer and ' + PROD, true),
    F('fde', 'Forward deployed engineering', /forward[- ]?deployed|deployment strateg|\bfde\b/i, { client: 3, be: 3, sales: 2, web: 2, ml: 2, arch: 2, cloud: 1 }, 'bids mig tool svc dem uat sig', 'client', () => 'Client-facing Software Engineer and ' + ARCH, true),
    F('presales', 'Pre-sales and solutions engineering', /pre-?sales|sales engineer|solutions? (?:engineer|consult|specialist|advis|lead)|solution engineering|customer engineer|value engineer|demo engineer|technical sales|solutions? sales/i, { sales: 4, client: 3, arch: 2, cloud: 1 }, 'bids mig sec board xl uat', 'client', () => 'Pre-sales technologist and ' + ARCH),
    F('csm', 'Customer success', /customer success|client success|success (?:architect|manager|engineer)|adoption (?:manager|strateg|lead)|customer experience|customer outcome|\bonboarding (?:manager|specialist|lead|consult)|client solutions manager|customer (?:solutions )?manager/i, { client: 5, train: 2, bi: 1, sales: 1, support: 1 }, 'xl tr bids mig road board', 'client', () => 'Client-facing technologist and ' + ARCH),
    F('tam', 'Technical account management', /technical account|service delivery manager|customer reliab|partner engineer|technical relationship/i, { client: 4, support: 3, cloud: 2, arch: 2, sre: 1 }, 'mig bids mon board oncall tr', 'client', () => 'Client-facing technologist and ' + ARCH),
    F('support', 'Technical and IT support', /support (?:engineer|specialist|analyst|manager|lead|associate)|help ?desk|service desk|technical support|escalation|it (?:support|admin|specialist)|desktop|systems? admin|application support|customer service/i, { support: 5, sre: 2, client: 1, ops: 1 }, 'oncall review mon tool tr', 'sec', () => 'Support-minded Software Engineer and ' + ARCH, true),
    F('aipm', 'AI product management', /(?=.*(?:\bai\b|\bml\b|machine learning|agentic|llm|genai|generative|data science))(?=.*(?:product (?:manager|owner|lead|management|director|strateg|marketing)|head of product|\bpm\b))/i, { prod: 4, ml: 3, req: 2, client: 1 }, 'road dem rank uat speech sig', 'prod', () => 'Product-focused engineer and ' + PROD),
    F('datapm', 'Data and platform product management', /(?=.*(?:data|platform|analytics|technical|infrastructure|api))(?=.*(?:product (?:manager|owner|lead|management)|\bproduct mgr))(?!.*product marketing)/i, { prod: 4, data: 2, req: 2, cloud: 1, arch: 1 }, 'road one mig uat pipe rank', 'prod', () => 'Product-focused engineer and ' + PROD),
    F('pmm', 'Marketing', /marketing|marketer|\bseo\b|growth (?:manager|lead)|brand (?:manager|lead|strateg)|content (?:strateg|manager)|communications|campaign/i, { mkt: 4, prod: 2, bi: 2, client: 2 }, 'road rank xl bids tool', 'client', () => 'Technologist in advertising products and ' + PROD),
    F('pm', 'Product management', /product (?:manager|owner|lead|management|director|strateg|specialist|analyst.*owner)|head of product|director.*product\b|\bproduct mgr/i, { prod: 5, req: 2, client: 2, proj: 1 }, 'road uat tool mig ifrs rank', 'prod', () => 'Product-focused engineer and ' + PROD),
    F('credit0', 'Credit, market and model risk', /credit risk|market risk|model risk|risk model|quantitative risk/i, 'credit'),
    F('fincrime', 'Fraud and financial crime', /fraud|\baml\b|\bkyc\b|financial crime|fincrime|sanctions|money laundering/i, { fraud: 6, risk: 3, data: 2, audit: 2, ml: 1 }, 'aml one feed ifrs sec ledger', 'sec', () => 'Risk-focused technologist and ' + ANALYST),
    F('datagov', 'Data governance and quality', /data (?:governance|quality|steward|management|protection data)|master data|metadata|data catalog/i, { gov: 4, data: 3, audit: 2, req: 2, bi: 1 }, 'one uat feed hipaa pipe', 'data', () => 'Data-focused technologist and ' + ANALYST),
    F('privacy', 'Privacy', /privacy|data protection|\bdpo\b/i, { audit: 5, sec: 2, req: 2, gov: 2 }, 'hipaa sec one feed uat', 'sec', () => 'CISSP-certified technologist and ' + ARCH),
    F('grc', 'Governance, risk and compliance', /\bgrc\b|complian|\baudit|governance|regulatory|information risk|(?:it|cyber|tech(?:nology)?|operational|security|ai|model|third[- ]party|vendor|enterprise) risk|risk (?:manager|analyst|officer|consult|advis|engineer|lead|specialist|management)|policy/i, { audit: 5, risk: 3, sec: 3, req: 1, fin: 1 }, 'sec feed ifrs hipaa one aml', 'sec', () => 'CISSP-certified technologist and ' + ARCH),
    F('secarch', 'Security architecture', /security.*architect|architect.*security|identity.*architect|zero trust/i, { sec: 5, arch: 4, cloud: 2, audit: 2, sales: 1 }, 'sec mig board bids iac hipaa', 'sec', () => 'CISSP-certified security technologist and ' + ARCH, true),
    F('security', 'Security engineering', /security|cyber|\bsoc\b|devsecops|penetration|pentest|\biam\b|\bpam\b|appsec|threat|incident resp|vulnerab|infosec|red team|cryptograph|identity/i, { sec: 5, sre: 2, cloud: 2, audit: 2, devops: 1, fraud: 1, be: 1 }, 'sec oncall aml iac hipaa mig test', 'sec', () => 'CISSP-certified Software Engineer and ' + ARCH, true),
    F('credit', 'Credit, market and model risk', /\brisk\b|credit|actuar|underwrit|quantitative|\bquant\b|pricing/i, { risk: 5, fin: 3, bi: 2, data: 2, ds: 2, ml: 1 }, 'ifrs one aml feed xl ledger', 'bi', () => 'Risk-focused technologist and ' + ANALYST),
    F('mlops', 'MLOps and AI platforms', /ml ?ops|llm ?ops|ai ?ops|(?:ml|ai|machine learning)(?: |\/|-|&|and)*(?:platform|infra|systems|reliab|devops|sre|cloud|operations)|(?:platform|infra\w*|sre|reliability|devops|cloud)\b.*\b(?:ml|ai|machine learning|gpu|inference)\b|inference|gpu|training infra/i, { ml: 3, devops: 4, sre: 3, cloud: 3, data: 2, be: 2 }, 'rank iac cicd mon pipe drift', 'eng', () => 'Software Engineer in machine learning and ' + ARCH, true),
    F('aiarch', 'AI architecture', /(?=.*(?:\bai\b|\bml\b|machine learning|genai|generative|llm|agentic))(?=.*architect)/i, { arch: 4, ml: 4, cloud: 2, client: 2, sales: 2 }, 'mig dem bids rank sec sig', 'arch', () => 'AI and cloud technologist and ' + ARCH, true),
    F('aiconsult', 'AI consulting and transformation', /^(?!.*(?:architect|engineer|developer|data cent))(?=.*(?:\bai\b|genai|automation|digital|data))(?=.*(?:consult|transformation|strateg|advis|enablement|adoption|solutions))/i, { consult: 4, client: 3, ml: 3, req: 2, proj: 1 }, 'bids dem mig uat xl ifrs', 'client', () => ARCH.replace('former', 'Former') + ' and AI Product Manager'),
    F('dataleader', 'Data leadership', /^(?!.*(?:architect|\bai\b|\bml\b|machine learning))(?=.*(?:\bdata\b|analytics))(?=.*(?:head of|director|\bvp\b|vice president|chief|engineering manager|manager,|manager -))/i, { lead: 4, data: 5, bi: 2, gov: 2, arch: 1, client: 1 }, 'pipe one board feed xl tr', 'data', () => 'Data-focused Software Engineer and ' + ANALYST),
    F('aileader', 'AI and data leadership', /^(?!.*architect)(?=.*(?:\bai\b|\bml\b|machine learning|\bdata\b|analytics))(?=.*(?:head of|director|\bvp\b|vice president|chief|engineering manager|manager,|manager -))/i, { lead: 4, ml: 3, data: 2, prod: 2, client: 2, arch: 1 }, 'road dem board rank pipe bids', 'proj', () => 'AI and data technologist, ' + PROD + ' and ' + ARCH),
    F('tpm', 'Technical programme management', /technical (?:program|project|delivery)|\btpm\b|programm?e? manag|program manag|release manag|(?:program|programme) (?:lead|director|specialist)/i, { proj: 5, prod: 2, cloud: 2, lead: 3, req: 2, client: 1, devops: 1 }, 'mig road cicd uat board review', 'proj', () => 'Delivery-focused technologist, ' + PROD + ' and ' + ARCH),
    F('project', 'Project, delivery and Agile', /project|scrum|agile|\bpmo\b|delivery (?:manager|lead|director|consult)|\bdelivery\b|coordinator/i, { proj: 5, req: 3, client: 3, prod: 2, lead: 2 }, 'mig road uat cicd feed bids', 'proj', () => 'Delivery-focused technologist, ' + PROD + ' and ' + ARCH),
    F('dataarch', 'Data architecture', /^(?!.*data ?cent)(?=.*(?:data|analytics|lakehouse|warehouse))(?=.*architect)/i, { data: 5, arch: 4, cloud: 2, gov: 2, sales: 1 }, 'pipe one mig feed uat board', 'data', () => ARCH.replace('former', 'Former') + ' and Citi Data Analyst', true),
    F('cloudarch', 'Cloud architecture', /(?=.*(?:cloud|\baws\b|azure|\bgcp\b|google|infrastructure|platform|devops|kubernetes|network))(?=.*(?:architect|arquitect))/i, { cloud: 5, arch: 5, devops: 3, sales: 2, sec: 2 }, 'mig bids sec iac board mon', 'arch', (c) => cloudCert(c) + ' engineer and ' + ARCH, true),
    F('entarch', 'Enterprise architecture', /enterprise architect|business architect|domain architect|technical design authority|chief architect/i, { arch: 6, client: 3, lead: 2, gov: 2, sec: 2 }, 'board mig sec ifrs bids design', 'arch', () => ARCH.replace('former', 'Former')),
    F('softarch', 'Software and application architecture', /(?=.*(?:software|application|java|\.net|python|full|web|systems?|integration|api|principal|technical|backend))(?=.*architect)/i, { arch: 5, be: 4, devops: 2, cloud: 2 }, 'mig svc design board cicd test', 'arch', () => 'Software Engineer and ' + ARCH, true),
    F('solarch', 'Solutions architecture', /architect|arquitect/i, { arch: 6, sales: 3, client: 3, cloud: 3, sec: 1 }, 'mig bids sec board iac cicd', 'arch', (c) => cloudCert(c) + ' engineer and ' + ARCH, true),
    F('research', 'Research and applied science', /research (?:scientist|engineer|associate|fellow|lead|analyst)|researcher|applied scien|\bphd\b|post-?doc|research/i, { research: 4, ml: 4, data: 2, be: 1 }, 'rank dem speech aml pipe sig', 'data', () => 'Software Engineer in machine learning', true),
    F('datasci', 'Data science', /data scien|decision scien|statistic|scientist/i, { ml: 4, ds: 3, bi: 2, data: 2, risk: 1 }, 'rank aml ifrs pipe speech ledger', 'bi', () => 'Software Engineer in machine learning and ' + ANALYST, true),
    F('swe-ai', 'Software engineering on AI products', /(?=.*(?:\bai\b|\bml\b|genai|llm|agentic))(?=.*(?:software|full[- ]?stack|back-?end|front-?end|product engineer|developer|\bswe\b|python))/i, { be: 4, ml: 4, web: 2, cloud: 1, devops: 1 }, 'svc rank dem tool pipe sig', 'eng', () => 'Software Engineer in production machine learning', true),
    F('aieng', 'AI and LLM engineering', /\bai\b|artificial intelligence|genai|gen ai|generative|llm|agentic|\bagents?\b|prompt|nlp|language model|conversational/i, { ml: 5, be: 3, cloud: 2, prod: 1, web: 1, devops: 1 }, 'dem rank speech svc pipe sig', 'eng', () => 'Software Engineer in production AI and machine learning', true),
    F('mleng', 'Machine learning engineering', /\bml\b|machine learning|deep learning|computer vision|recommend|ranking|reinforcement|perception|robotic/i, { ml: 6, be: 3, data: 3, devops: 1, cloud: 1 }, 'rank svc speech pipe dem drift', 'eng', () => 'Software Engineer in machine learning', true),
    F('dba', 'Databases', /database|\bdba\b|postgres|sql server|oracle d|\bsql\b/i, { data: 5, sre: 3, be: 2, devops: 1 }, 'pipe one test feed mig oncall', 'data', () => 'Data-focused Software Engineer and ' + ANALYST, true),
    F('analyticseng', 'Analytics engineering', /analytics engineer|\bbi engineer|\bbi developer|business intelligence (?:engineer|developer)|\bdbt\b/i, { data: 5, bi: 4, req: 1, gov: 1 }, 'pipe one xl feed uat', 'data', () => 'Data-focused Software Engineer and ' + ANALYST, true),
    F('dataeng', 'Data engineering', /data (?:platform|engineer|infra|warehouse|reliab|pipeline|integration|lake|developer|ops|migration|systems?|service|transfer)|\betl\b|big data|spark|databricks|snowflake|\bdata\b.*(?:engineer|developer)|engineer.*\bdata\b/i, { data: 6, be: 3, cloud: 2, devops: 1, bi: 1 }, 'pipe feed one svc mig uat', 'data', () => 'Data-focused Software Engineer and ' + ANALYST, true),
    F('finance', 'Finance and accounting', /^(?!.*(?:engineer|developer)).*(?:financ|account(?:ant|ing)|treasur|\bfp&a\b|controller|\btax\b|payroll|billing|\bifrs\b|investment|banking|\bfunds?\b|trading)/i, { fin: 6, risk: 3, bi: 3, req: 1, data: 1 }, 'xl ifrs one feed aml', 'bi', () => 'Finance-focused technologist and ' + ANALYST),
    F('dataanalyst', 'Data and BI analysis', /(?:data|\bbi\b|insight|reporting|business intelligence|decision|product|marketing|commercial|operations|people|performance|web|customer|fleet|spatial|revenue|pricing|strategy) analy|power ?bi|tableau|looker|analytics|\bintelligence\b|\binsights?\b/i, { bi: 6, data: 3, req: 2, fin: 1, risk: 1, client: 1 }, 'xl one ifrs tr pipe aml', 'bi', () => 'Data-driven technologist and ' + ANALYST, true),
    F('ba', 'Business and systems analysis', /business analyst|systems? analyst|process (?:analyst|improve|excellence|engineer|manager)|business systems|\bcrm\b|requirements|business process|functional (?:analyst|consult)|\banalyst\b/i, { req: 6, bi: 3, client: 3, proj: 2, prod: 2, risk: 1, gov: 1 }, 'uat xl ifrs road one feed', 'req', () => ANALYST.replace('former', 'Former') + ' and AI Product Manager'),
    F('sre', 'Site reliability', /\bsre\b|reliability|relability|observab|production engineer|incident|resilien/i, { sre: 6, devops: 4, cloud: 3, be: 2 }, 'mon oncall review test iac cicd', 'eng', () => 'Reliability-focused Software Engineer and ' + ARCH, true),
    F('devops', 'DevOps and release engineering', /devops|dev ops|ci\/cd|release engineer|build engineer|gitops|automation engineer/i, { devops: 6, cloud: 4, sre: 3, be: 1, sec: 1 }, 'cicd iac mon mig test oncall', 'eng', () => 'Kubernetes-certified Software Engineer and ' + ARCH, true),
    F('platform', 'Platform engineering', /platform|kubernetes|developer (?:experience|productivity)|infrastructure as code|openshift/i, { devops: 5, cloud: 4, be: 3, sre: 3, arch: 1 }, 'iac cicd mon svc mig test', 'eng', () => 'Kubernetes-certified Software Engineer and ' + ARCH, true),
    F('cloudeng', 'Cloud engineering', /cloud|\baws\b|azure|\bgcp\b/i, { cloud: 6, devops: 4, sre: 2, sec: 2, arch: 2 }, 'mig iac cicd mon sec oncall', 'eng', (c) => cloudCert(c) + ' engineer and ' + ARCH, true),
    F('infra', 'Infrastructure, network and systems', /infrastructure|network|systems? engineer|linux|storage|virtuali[sz]|vmware|telecom|wireless|\bvoip\b|data ?cent/i, { net: 5, cloud: 4, sre: 3, sec: 2, devops: 3 }, 'mig iac mon sec oncall cicd', 'eng', (c) => cloudCert(c) + ' engineer and ' + ARCH, true),
    F('engmgr', 'Engineering management', /engineering manager|manager.*(?:engineer|software|development)|(?:head|director|vp|vice president|chief).*(?:engineer|technology|software|technical)|\bcto\b|software development manager|team lead|tech(?:nical)? lead/i, { lead: 6, be: 3, devops: 3, arch: 2, proj: 2, client: 1 }, 'cicd board mentor mig design svc', 'proj', () => 'Software Engineer and ' + ARCH),
    F('qa', 'Quality and test engineering', /\bqa\b|\bsdet\b|\btest(?:er|ing)?\b|quality/i, { qa: 7, be: 2, devops: 2, req: 1 }, 'test uat cicd review svc', 'eng', () => 'Quality-focused Software Engineer', true),
    F('design', 'Design and user experience', /\bux\b|\bui\b|user experience|interaction design|product design|service design|visual design|\bdesigner\b/i, { design: 6, web: 4, prod: 2, req: 2 }, 'dash tool uat road tr', 'prod', () => 'User-focused Software Engineer and ' + PROD, true),
    F('frontend', 'Front-end engineering', /front[- ]?end|\breact\b|\bvue\b|angular|\bweb (?:developer|engineer)|javascript|typescript|\bui engineer/i, { web: 7, be: 2, qa: 1, design: 1 }, 'tool dash svc test cicd', 'eng', () => 'Software Engineer in front-end and back-end products', true),
    F('fullstack', 'Full-stack engineering', /full[- ]?stack|product engineer/i, { web: 5, be: 5, cloud: 1, devops: 1 }, 'tool svc dash cicd mig test', 'eng', () => 'Full-stack Software Engineer', true),
    F('mobile', 'Mobile engineering', /mobile|\bios\b|android|flutter|react native|swift|kotlin/i, { web: 5, be: 4, qa: 1 }, 'tool svc dash test lat', 'eng', () => 'Software Engineer in web and back-end products', true),
    F('devrel', 'Developer relations', /advocate|evangel|developer relations|devrel|community/i, { train: 4, sales: 3, client: 3, web: 1, write: 3 }, 'tr bids board tool mig', 'client', () => 'Client-facing Software Engineer and ' + ARCH, true),
    F('writer', 'Technical writing', /writer|documentation|technical editor/i, { write: 6, train: 3, req: 3 }, 'uat bids tr road design', 'req', () => 'Documentation-minded Software Engineer and ' + ARCH),
    F('training', 'Training and enablement', /train(?:er|ing)|enablement|instructor|teach|lecturer|learning|education/i, { train: 6, client: 3, bi: 2, sales: 2 }, 'tr board bids xl road', 'client', () => 'Training-minded technologist and ' + ARCH),
    F('backend', 'Back-end engineering', /back[- ]?end|\bapi\b|microservice|distributed|\bjava\b|golang|\bgo\b|python|c\+\+|scala|node|\.net|rust|ruby|php/i, { be: 7, sre: 2, data: 2, cloud: 1, devops: 2 }, 'svc mig pipe test cicd design', 'eng', () => 'Back-end Software Engineer', true),
    F('swe', 'Software engineering', /software|developer|programmer|\bswe\b|\bsde\b|member of technical staff|\bmts\b|founding engineer|application engineer|entwickler|firmware|embedded/i, { be: 6, web: 3, devops: 2, sre: 1, data: 1, qa: 1 }, 'svc tool mig pipe cicd test', 'eng', () => 'Software Engineer', true),
    F('sales', 'Sales and account management', /account (?:exec|manag|director|strateg)|sales|business develop|\bbdr\b|\bsdr\b|revenue|\bgtm\b|go-to-market|commercial|partner(?:ship)?s?\b|alliances|deal/i, { sales: 6, client: 4, bi: 1, prod: 1 }, 'bids mig xl board road ifrs', 'client', () => 'Commercially minded technologist and ' + ARCH),
    F('implement', 'Implementation and professional services', /implementation|professional services|integration|deployment|workstream/i, { client: 4, req: 4, proj: 3, cloud: 2, arch: 2, train: 1 }, 'mig uat road bids tr sec', 'client', () => 'Client-facing technologist and ' + ARCH),
    F('consult', 'Technology consulting', /consult|advis|strateg|transformation|\bsap\b|oracle|workday|servicenow|salesforce/i, { consult: 6, client: 3, req: 2, arch: 2, risk: 1 }, 'bids mig sec uat ifrs xl', 'client', () => ARCH.replace('former', 'Former')),
    F('people', 'People, talent and HR', /recruit|talent|\bhr\b|human resources|people (?:partner|operations|solutions)|payroll/i, { hr: 6, train: 3, bi: 2, client: 2 }, 'tr mentor xl uat board', 'client', () => 'People-minded technologist and ' + ANALYST),
    F('ops', 'Operations and business operations', /operations?\b|\bops\b|supply chain|logistics|procurement|warehouse|manufactur|business manager|chief of staff|office/i, { ops: 6, proj: 3, bi: 3, req: 2, client: 1 }, 'feed xl review road uat one', 'proj', () => ANALYST.replace('former', 'Former') + ' and AI Product Manager'),
    F('legal', 'Legal and policy', /legal|counsel|lawyer|solicitor|paralegal/i, { audit: 5, risk: 3, req: 3, write: 1 }, 'hipaa sec ifrs feed uat', 'sec', () => 'Compliance-minded technologist and ' + ARCH),
    F('engineer', 'Other engineering', /engineer|construction|mechanical|electrical|civil|\bbim\b|geotech|estimator|metering/i, { be: 3, proj: 3, arch: 2, ops: 2, cloud: 2, base: 2 }, 'mig svc cicd uat review feed', 'proj', () => 'Software Engineer and ' + ARCH, true),
  ];
  const GENERAL = F('general', 'General', /^$/, { base: 4, client: 2, prod: 1, be: 1, cloud: 1, bi: 1 }, 'mig bids road xl svc ifrs', 'client', () => 'Technologist and ' + ARCH);
  const FAM = Object.fromEntries(FAMILIES.concat(GENERAL).filter((f) => !f.as).map((f) => [f.id, f]));

  // A title that only says a rank ("Manager", "Director", "Associate") is read
  // from the ad: what it asks for most often.
  const AD_SIGNS = [
    ['presales', /pre-?sales|\bproof of concept|\bdemos?\b|sales team|\bRFPs?\b/gi], ['csm', /customer success|\brenewals?\b|\badoption\b|\bchurn\b/gi], ['sales', /\bquota\b|\bsales pipeline|new business|prospecting|closing deals/gi],
    ['pm', /product roadmap|\bbacklog\b|product strategy|user stories|product vision/gi], ['tpm', /program(?:me)? management|milestones|dependencies|project plan|cross-functional program/gi],
    ['security', /\bsecurity\b|\bthreat|vulnerabilit|\bSIEM\b/gi], ['grc', /\bcompliance\b|\baudits?\b|\bcontrols\b|risk management|\bregulat/gi],
    ['mleng', /machine learning|\bmodels?\b|\bpytorch\b|deep learning/gi], ['aieng', /\bLLMs?\b|generative ai|\bagentic\b|\bAI agents?\b/gi], ['dataeng', /data pipelines?|\bETL\b|\bspark\b|data warehouse|\bairflow\b/gi],
    ['dataanalyst', /dashboards?|\btableau\b|power bi|data analysis|reporting/gi], ['cloudarch', /cloud architect|solution design|reference architecture/gi], ['devops', /\bkubernetes\b|\bterraform\b|ci\/cd|\bdevops\b/gi],
    ['swe', /software engineer|\bcode\b|programming|\bAPIs?\b|software development/gi], ['consult', /\bclients?\b|consult(?:ing|ant)|advisory/gi], ['finance', /financial (?:reporting|statements)|accounting|month-end|\btax\b/gi], ['ops', /operational|\bprocesses\b|logistics|supply chain/gi], ['engmgr', /engineering team|manage engineers|team of engineers/gi],
  ];
  const cleanTitle = (t) => String(t || '').replace(/\([^)]*\b(?:m|w|f|d|x|h)\s*\/[^)]*\)/gi, ' ').replace(/\s+/g, ' ').trim();
  /** What kind of job this is: { id, label, by }. The title decides; the ad only when the title names no kind. */
  function familyOf(title, posting) {
    const t = cleanTitle(title);
    // "AI" in a company team's name after the role does not turn a Sales or
    // Legal job into engineering: the words before a comma or dash speak first
    // when they name a kind on their own.
    const head = t.split(/\s*(?:,|\s[-–—|:]\s|\()\s*/)[0];
    const first = (v) => { const f = FAMILIES.find((q) => q.title.test(v)); return f && f.as ? FAM[f.as] : f; };
    const whole = first(t), own = head && head !== t ? first(head) : whole;
    const VAGUE = /^(?:engineer|ba|consult|ops|swe|general|project|implement|platform|cloudeng|softarch|solarch|backend|infra)$/;
    let f = own && !VAGUE.test(own.id) ? own : whole || own;
    // A product manager for AI or for a data platform is that product manager.
    if (own && whole && own.id === 'pm' && /^(?:aipm|datapm)$/.test(whole.id)) f = whole;
    if (f && f.id !== 'engineer') return { id: f.id, label: f.label, by: 'title' };
    const ad = String(posting || '');
    if (ad.length > 200) {
      const best = AD_SIGNS.map(([id, re]) => [id, (ad.match(re) || []).length]).sort((a, b) => b[1] - a[1])[0];
      if (best[1] >= 4) return { id: best[0], label: FAM[best[0]].label, by: 'ad' };
    }
    return f ? { id: f.id, label: f.label, by: 'title' } : { id: 'general', label: GENERAL.label, by: 'none' };
  }
  const LEADS = /\b(?:lead|manager|head|director|principal|staff|vp|vice president|chief)\b/i;

  // ---- choosing ------------------------------------------------------------
  function context(title, posting, facts) {
    const kind = familyOf(title, posting), fam = FAM[kind.id];
    const ad = String(posting || ''), all = title + '\n' + ad;
    const n = (re) => (all.match(re) || []).length;
    const t3 = (re) => (re.test(title) ? 50 : 0);
    const aws = n(/\baws\b|amazon web services/gi) + t3(/\baws\b/i), az = n(/\bazure\b/gi) + t3(/azure|microsoft cloud/i), gcp = n(/\bgcp\b|google cloud/gi) + t3(/\bgcp\b|google/i);
    const cloud = gcp > aws && gcp > az ? 'AWS and Azure' : az > aws * 1.2 ? 'Azure' : aws > az * 1.2 ? 'AWS' : 'AWS and Azure';
    return { kind, fam, title, ad, all, facts, cloud, leads: LEADS.test(title) };
  }
  const mine = (x, c) => x.fact.test(c.facts);
  function asked(x, c) {
    const hits = (c.ad.match(x.ad) || []).length;
    return (hits ? 0.8 + Math.min(hits, 6) * 0.2 : 0) + (x.tools || []).filter((t) => named(c.ad, t)).length * 0.7;
  }
  const themes = (x, c) => Object.keys(x.w).reduce((a, k) => a + x.w[k] * (c.fam.w[k] || 0), 0);
  // The variant written for this kind of job.
  function pickText(v, c) {
    if (typeof v === 'string') return v;
    const top = Object.keys(v).filter(Boolean).filter((k) => (c.fam.w[k] || 0) >= 3).sort((a, b) => c.fam.w[b] - c.fam.w[a])[0];
    return v[top || ''] || v[''];
  }
  const LINE = 493.9, BODY = 10.5;
// Times widths, so the website's server measures as the extension does.
  const TR = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541], TB = [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520];
  const wide = (s, bold) => { let w = 0; for (const ch of String(s)) { const k = ch.charCodeAt(0) - 32; w += (bold ? TB : TR)[k] || 500; } return w / 1000 * BODY; };
  /** Does this bullet stay on one line of the PDF? */
  function oneLine(marked) { return marked.split('*').reduce((a, p, n) => a + wide(p, n % 2 === 1), 0) <= LINE; }
  function write(x, c) {
    const text = pickText(x.t, c);
    let tools = (x.tools || []).filter((t) => t === 'Go' ? has(c.ad, 'Go') && /\bGo\b/.test(c.facts) : has(c.facts, t) || (t === 'NLP'));
    tools = tools.filter((t) => named(c.ad, t)).concat(tools.filter((t) => !named(c.ad, t)));
    // The ad says Kubernetes: the client's EKS is Kubernetes, and says so.
    tools = tools.map((t) => (t === 'EKS' && /kubernetes/i.test(c.ad) && !/\bEKS\b/.test(c.ad) ? 'Kubernetes' : t));
    for (let k = Math.min(3, tools.length); k >= 0; k--) {
      const s = text.replace('{}', k ? ' (' + tools.slice(0, k).join(', ') + ')' : '');
      if (oneLine(s) || !k) return s;
    }
    return text.replace('{}', '');
  }
  const BASE = { meta: 5, solim: 3, acc: 5, cda: 3, cja: 2 };
  // How many lines each job gets: about nineteen, more where the work is closest.
  function room(c) {
    const w = c.fam.w, r = Object.assign({}, BASE);
    const arch = (w.arch || 0) + (w.cloud || 0) + (w.devops || 0) + (w.sales || 0) + (w.consult || 0) + (w.sec || 0) + (w.sre || 0) + (w.net || 0) + (w.lead || 0);
    const data = (w.data || 0) + (w.bi || 0) + (w.risk || 0) + (w.fin || 0) + (w.fraud || 0) + (w.req || 0) + (w.gov || 0) + (w.train || 0) + (w.audit || 0);
    if (arch >= 6 && arch >= data) { r.acc = 7; r.cda = 2; } else if (data >= 6) { r.cda = 4; r.cja = 3; r.meta = 4; } else { r.cja = 3; }
    return r;
  }
  function bulletsFor(c) {
    const r = room(c), out = {};
    const scored = WORK.filter((x) => x.t && mine(x, c)).map((x) => ({ x, s: themes(x, c) + asked(x, c) * 4 + (c.fam.lead.includes(x.id) ? 8 - c.fam.lead.indexOf(x.id) : 0) + (c.leads && x.w.lead ? x.w.lead : 0) }));
    Object.keys(r).forEach((co) => {
      const all = scored.filter((q) => q.x.co === co).sort((a, b) => b.s - a.s);
      out[co] = all.slice(0, r[co]);
      // "More if keywords are missing": a tool the ad names that only a line
      // left out shows brings that line back, one per job at most.
      const shown = out[co].flatMap((q) => q.x.tools || []);
      const extra = all.slice(r[co]).find((q) => (q.x.tools || []).some((t) => named(c.ad, t) && !shown.includes(t)));
      if (extra && c.extra-- > 0) out[co].push(extra);
    });
    return out;
  }
  function proofs(c) {
    const fam = c.fam;
    const pool = fam.lead.map((id, n) => [BY[id], 13 - n * 1.7 + (n ? 0 : 3)]).filter(([x]) => x && x.s && mine(x, c)).map(([x, s]) => ({ x, s: s + asked(x, c) * 1.5 }));
    // Work the ad asks for by name can join even when it does not usually lead.
    WORK.filter((x) => x.s && x.co !== 'proj' && !fam.lead.includes(x.id) && mine(x, c)).forEach((x) => { const a = asked(x, c); if (a >= 2) pool.push({ x, s: 1 + a * 1.5 + Math.min(3, themes(x, c) / 8) }); });
    if (c.leads && !['engmgr', 'aileader'].includes(fam.id)) pool.forEach((q) => { if ((q.x.w.lead || 0) >= 5) q.s += 2.5; });
    // One side project at most, and only where the ad is about that work.
    let proj = false;
    const got = [];
    pool.sort((a, b) => b.s - a.s).forEach((q) => {
      if (got.length === 3) return;
      if (q.x.co === 'proj') { if (proj || !(c.ad.match(q.x.ad) || []).length || got.length < 2) return; proj = true; }
      got.push(q.x);
    });
    // A phrase with a comma of its own closes the list.
    const tabFirst = /tableau/i.test(c.title) || (/tableau/i.test(c.ad) && !/power ?bi/i.test(c.ad));
    const said = got.map((x) => pickText(x.s, c)).map((v) => (tabFirst ? v.replace('Power BI and Tableau', 'Tableau and Power BI') : v));
    // Power BI is said once.
    if (said.some((v) => /month-end reporting/.test(v))) said.forEach((v, n) => { said[n] = v.replace('trained 24 analysts in SQL and Power BI', 'trained 24 analysts'); });
    let built = false;
    return said.filter((s) => !s.includes(',')).concat(said.filter((s) => s.includes(','))).map((s) => { if (!/^built /.test(s)) return s; const v = built ? s.replace(/^built /, 'developed ') : s; built = true; return v; });
  }
  const TOOLS_AT_WORK = ['Python', 'C++', 'SQL', 'TypeScript', 'React', 'GraphQL', 'PySpark', 'Presto', 'PyTorch', 'TensorFlow.js', 'AWS', 'EKS', 'Terraform', 'Helm', 'GitHub Actions', 'ArgoCD', 'Go', 'Prometheus', 'Grafana', 'Datadog', 'Airflow', 'SQL Server', 'MongoDB', 'Power BI', 'Tableau', 'NLTK'];
  // Whole years since the first job on this CV: a "7+ years" left in an old
  // profile text never wins over the dates (31 Dec 2026).
  function yearsOf(c) {
    const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), now = new Date();
    const starts = Array.from(c.expText.matchAll(/(?:([A-Za-z]{3})[a-z]*\.?\s+|(\d{1,2})\/)?((?:19|20)\d{2})\s*(?:[-\u2013\u2014]|to\b)/g)).map((m) => +m[3] * 12 + (m[1] ? Math.max(0, MON.indexOf(m[1].toLowerCase())) : m[2] ? +m[2] - 1 : 11));
    return starts.length ? Math.floor((now.getFullYear() * 12 + now.getMonth() - Math.min(...starts)) / 12) : 0;
  }
  const EMPLOYERS = [['Meta', /\bMeta\b/], ['Accenture', /Accenture/], ['Citi', /Citi/], ['Solim Health', /Solim/]];
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  function summary(c) {
    const who = c.fam.who(c), at = EMPLOYERS.filter(([, re]) => re.test(c.cv)).map((e) => e[0]), y = yearsOf(c);
    const p = proofs(c);
    let s = who + ' with ' + (y ? y + '+ years at ' : 'experience at ') + list(at) + '.';
    if (p.length) { const j = p.length > 2 ? p.slice(0, -1).join(', ') + ', and ' + p[p.length - 1] : p.join(' and '); s += ' ' + j[0].toUpperCase() + j.slice(1) + '.'; }
    if (c.fam.tech) {
      const t = TOOLS_AT_WORK.filter((v) => (v === 'EKS' ? false : named(c.ad, v)) && has(c.facts, v) && !has(s, v)).slice(0, 4);
      if (/kubernetes/i.test(c.ad) && /\bEKS\b|Kubernetes/.test(c.facts) && !/Kubernetes/.test(s)) t.splice(Math.min(2, t.length), 0, 'Kubernetes');
      if (t.length >= 2) s += ' Hands-on with ' + list(t.slice(0, 4)) + '.';
    }
    if (/Imperial College/i.test(c.facts) && /MSc/i.test(c.facts)) s += ' MSc in AI and Machine Learning, Imperial College London.';
    return s;
  }

  // ---- Skills: the ad's first, each one yours ------------------------------
  // Tools you confirmed on 31 Dec 2026; in Skills only when the ad names them.
  const CONFIRMED = [['Looker', /\blooker\b/i], ['Amazon ECS', /\bECS\b/], ['Serverless', /serverless|\blambda\b/i], ['AWS CloudTrail', /cloudtrail/i], ['AWS IAM', /\bAWS IAM\b|\bIAM\b/], ['AWS DMS', /\bDMS\b|database migration service/i], ['AWS MGN', /\bMGN\b|application migration service/i]];
  // Not yours, whatever an earlier step let through.
  const NOT_YOURS = /^(?:qlik\w*|vpc|transit gateway|direct connect|guard ?duty|security hub|salesforce(?: crm)?|customer success|(?:technical )?recruit(?:ment|ing)|talent acquisition|(?:cloud )?landing zones?|mendix|sap(?: .*)?|abap|servicenow|workday|power (?:apps|automate|platform)|dataverse)$/i;
  const NOT_SKILLS = /^(?:committed|executive leadership|ambitious|passionate|identify trends|provide guidance|resolve issues|driven|self-starter|best practices?|design methodologies|solutions development|client requirements|customer needs|cloud environments|data-driven|communication skills)$/i;
  // A practice, not a product: your bullets are the proof of it.
  const PRACTICES = /^(?:(?:rest(?:ful)? )?apis?|scripting|troubleshooting|debugging|root cause analysis|incident (?:management|response)|generative ai|gen ?ai|large language models?|llms?|ai(?:\/ml)?(?: systems| models)?|ml ?ops|machine learning|natural language processing|nlp|distributed systems|observability|monitoring|automation|ci\/cd|code reviews?|coding(?: skills)?|programming(?: skills)?|unit testing|test automation|testing|prototyping|microservices|containers?|containeri[sz]ation|k8s|infrastructure as code|cloud(?:[- ]native| computing| engineering| infrastructure| migrations?| security| architecture)|solutions? (?:architecture|design)|system design|software (?:development|engineering|design)|data (?:analysis|analytics|engineering|modell?ing|pipelines?|quality|visuali[sz]ation|warehous\w+|science|governance|integration|migration)|analytics|statistical analysis|business (?:intelligence|analysis|requirements)|reporting|dashboards?|requirements(?: analysis| gathering)?|process improvement|kpis?|slas?|slos?|scalability|cross-functional teams?|stakeholder (?:management|engagement)|project management|program(?:me)? management|product (?:strategy|management|development|roadmaps?)|roadmap\w*|agile|scrum|kanban|technical (?:documentation|proposals|writing|leadership|consulting|advisor|support|presentations?)|technology consulting|pre-?sales|proposals?|runbooks?|user training|training|customer-facing|client-facing|executive presentations?|compliance(?: controls)?|risk (?:management|assessment)|(?:cyber ?|information |application |network )?security|access control|network segmentation|encryption|audit\w*|regulatory reporting|credit risk|reconciliation|microsoft (?:excel|power bi|azure)|excel|git|sre|devops|relational databases|user stories|acceptance testing|uat|a\/b testing|experimentation|financial services|cybersecurity|back-?end|front-?end|full[- ]stack|documentation|reliability|security|programming|algorithms|neural networks|deep learning|data[- ]warehouses?|customer needs|agent orchestration|operational excellence|cloud hosting)$/i;
  const PLAIN_NAME = { k8s: 'Kubernetes', 'large language model': 'Large language models', coding: 'Programming', 'coding skills': 'Programming', 'programming skills': 'Programming', troubleshoot: 'Troubleshooting', 'solving problems': 'Problem-solving' };
  const SOFT = /^(?:creative|curious|resilient|adaptable|analytical|proactive|pragmatic|organi[sz]ed|self-motivated|detail-oriented|empathetic|supportive)$|communicat|presentation skill|teamwork|team player|collaborat|leadership|mentor|interpersonal|problem[- ]solving|critical thinking|time management|organi[sz]ation(?:al)? skills|initiative|adaptab|creativity|curiosity|negotiat|influenc|attention to detail|prioriti|decision[- ]making|ownership|accountab|analytical skills|resilience|judg(?:e)?ment|listening|independently|autonomously|cross-functionally/i;
  const splitItems = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d = Math.max(0, d - 1); if (/[,;|·]/.test(ch) && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()).filter(Boolean); };
  const CORE = { ml: ['PyTorch', 'TensorFlow', 'Scikit-learn', 'MLflow', 'Pandas', 'Python'], be: ['Python', 'C++', 'Java', 'PostgreSQL', 'Redis', 'Kafka', 'FastAPI', 'GraphQL'], web: ['React', 'TypeScript', 'JavaScript', 'Node.js', 'GraphQL', 'HTML5', 'CSS3'], data: ['SQL', 'Python', 'PySpark', 'Airflow', 'Snowflake', 'BigQuery', 'Kafka', 'SQL Server'], bi: ['SQL', 'Power BI', 'Tableau', 'Python', 'Pandas'],
    cloud: ['AWS', 'Azure', 'Kubernetes', 'Docker', 'Terraform', 'Helm', 'GCP'], arch: ['Solution Architecture', 'Cloud Migration', 'System Design', 'AWS', 'Azure', 'Kubernetes'], devops: ['GitHub Actions', 'ArgoCD', 'Jenkins', 'Kubernetes', 'Docker', 'Terraform', 'Helm'], sre: ['Prometheus', 'Grafana', 'Datadog', 'Kubernetes', 'ELK Stack'], sec: ['Security Architecture', 'ISO 27001', 'SIEM tools', 'SOC 2', 'GDPR', 'AWS'], audit: ['ISO 27001', 'SOC 2', 'GDPR', 'HIPAA', 'Risk & Regulatory Reporting'],
    client: ['Stakeholder Management', 'Requirements Analysis', 'Pre-Sales Support', 'Power BI', 'SQL', 'AWS'], sales: ['Pre-Sales Support', 'Solution Architecture', 'Stakeholder Management', 'AWS', 'Azure'], prod: ['Product Roadmaps', 'Requirements Analysis', 'Stakeholder Management', 'Acceptance Testing (UAT)', 'SQL'], proj: ['Project Delivery', 'Stakeholder Management', 'Requirements Analysis', 'Acceptance Testing (UAT)'], req: ['Requirements Analysis', 'Acceptance Testing (UAT)', 'Stakeholder Management', 'SQL', 'Power BI'],
    fin: ['Risk & Regulatory Reporting', 'SQL', 'Power BI', 'Tableau', 'Python'], risk: ['Risk & Regulatory Reporting', 'SQL', 'Python', 'Power BI'], fraud: ['SQL', 'Python', 'Risk & Regulatory Reporting'] };
  // What the ad asks for in general words, and the work of yours that shows it.
  const SHOWN = [
    ['Troubleshooting', /troubleshoot/i, /recurring monthly|diagnostics/i], ['Documentation', /\bdocument(?:ation|ing)\b/i, /documentation|design documents|specification/i], ['Reliability', /\breliab(?:ility|le)\b/i, /on-call|reliability targets|monitoring/i], ['Security', /\bsecurity\b/i, /security architecture/i],
    ['Analytics', /\banalytics\b/i, /credit risk|Power BI/i], ['Encryption', /\bencryption\b/i, /encryption/i], ['Access control', /\baccess controls?\b/i, /access control/i], ['Natural language processing (NLP)', /\bNLP\b|natural language processing/i, /natural language|NLTK/i],
    ['Distributed systems', /distributed systems?/i, /billions of requests/i], ['Microservices', /microservices?/i, /microservices/i], ['CI/CD', /\bCI\s?\/\s?CD\b/i, /GitHub Actions/i], ['Infrastructure as code', /infrastructure[- ]as[- ]code|\bIaC\b/i, /Terraform/i], ['Observability', /observability/i, /Prometheus/i],
    ['Data warehouse', /data warehous(?:e|es|ing)/i, /data warehouse/i], ['Data analysis', /data analysis/i, /Data Analyst/], ['Data quality', /data quality/i, /conflicting/i], ['Data modelling', /data model(?:l?ing|s)\b/i, /snowflake|warehouse/i], ['Test automation', /test automation|automated test/i, /automated test|pytest/i], ['A/B testing', /a\/b test|experimentation/i, /live test/i],
    ['Machine learning', /machine learning/i, /ranking model|PyTorch/i], ['Large language models (LLMs)', /\bLLMs?\b|large language model/i, /\bLLM/], ['Generative AI', /generative ai|gen ?ai\b/i, /\bLLM/], ['MLOps', /ml ?ops/i, /DriftGuard|MLflow/i], ['APIs', /\bAPIs?\b/, /FastAPI|GraphQL|backend services/i],
    ['Solutions architecture', /solutions? architect/i, /Solutions Architect/], ['Pre-sales', /pre-?sales/i, /pre-sales/i], ['Presentations', /present(?:ations?|ing) /i, /present(?:ing|ed)/i], ['Technical proposals', /proposals?\b/i, /pre-sales bids/i], ['Cross-functional teams', /cross-functional/i, /roadmap|cross-team/i], ['Requirements gathering', /requirements? (?:gathering|elicitation)|gather(?:ing)? requirements/i, /requirements/i],
    ['Technology consulting', /technology consult/i, /Accenture/], ['Containers', /\bcontainers?\b|containeri[sz]/i, /\bEKS\b|Docker/], ['Network segmentation', /\bnetwork(?:ing|s)?\b/i, /network segmentation/i], ['Data visualisation', /data visuali[sz]ation/i, /Tableau/],
    ['Stakeholder management', /stakeholders?/i, /stakeholder/i], ['Risk management', /risk management/i, /risk/i], ['Compliance', /\bcomplian(?:ce|t)\b/i, /ISO 27001|HIPAA/i], ['Root cause analysis', /root[- ]cause/i, /recurring monthly/i], ['Incident response', /incident (?:response|management)/i, /incident response/i], ['Product roadmaps', /roadmaps?\b/i, /roadmap/i], ['Agile', /\bagile\b/i, /every release|delivery teams/i], ['Dashboards', /dashboards?\b/i, /dashboard|Power BI/i], ['Training', /\btraining\b/i, /Trained 24/i], ['User acceptance testing (UAT)', /\bUAT\b|acceptance test/i, /acceptance testing/i], ['Cloud migration', /cloud migration|migrat(?:e|ing|ion)/i, /47 services/i], ['Cost optimisation', /cost optimi[sz]/i, /infrastructure cost|right-sizing/i], ['Excel', /\bexcel\b(?! (?:in|at|as)\b)/, /Excel/],
  ];
  const SOFT_ASKED = [['Communication', /\bcommunicat(?:ion|e|or)/i], ['Collaboration', /\bcollaborat(?:ion|e|ing)\b/i], ['Leadership', /\bleadership\b/i], ['Mentoring', /\bmentor(?:ing|ship)?\b/i], ['Problem-solving', /problem[- ]solv/i], ['Teamwork', /\bteamwork|team player/i], ['Attention to detail', /attention to detail|detail-oriented/i]];
  function skillsFor(c, items) {
    const seen = new Set(), hard = [], soft = [], rest = [];
    const key = (v) => v.toLowerCase().replace(/&/g, 'and').replace(/solutions? architect(?:ure)?/, 'solution architecture').replace(/\bmicrosoft (?=power|azure)/, '').replace(/\bgcp\b/, 'google cloud').replace(/^amazon |^aws (?=eks|ecs|iam)/, '').replace(/[^a-z0-9+#]/g, '').replace(/s$/, '');
    const inAd = (v) => has(c.ad, v) || (ALIAS[v] ? ALIAS[v].test(c.ad) : false) || new RegExp('(^|[^a-z0-9])' + esc(v.replace(/\s*\([^)]*\)/, '')).replace(/s$/i, 's?').replace(/ /g, '[- ]') + '([^a-z0-9]|$)', 'i').test(c.ad);
    const yours = (v) => CONFIRMED.some((x) => x[0] === v) || has(c.own, v.replace(/\s*\([^)]*\)$/, '')) || (ALIAS[v] ? ALIAS[v].test(c.own) : false);
    const add = (v) => {
      v = v.replace(/^[\s•*-]+/, '').replace(/[.;]+$/, '').trim();
      const raw = v; v = PLAIN_NAME[v.toLowerCase()] || v;
      if (!v || NOT_YOURS.test(v) || NOT_SKILLS.test(v) || seen.has(key(v))) return;
      const shown = SHOWN.find((x) => x[0] === v);
      const said = shown ? shown[1].test(c.ad) : inAd(v) || inAd(raw) || SOFT_ASKED.some((x) => x[0] === v && x[1].test(c.ad));
      if (!SOFT.test(v) && !PRACTICES.test(v) && !(shown && shown[2].test(c.own)) && !yours(v)) return;
      if (SOFT.test(v)) { if (!said || (/communicat/i.test(v) && soft.some((x) => /communicat/i.test(x)))) return; seen.add(key(v)); soft.push(v); return; }
      seen.add(key(v)); (said ? hard : rest).push(v);
    };
    CONFIRMED.filter(([, re]) => re.test(c.ad)).forEach(([v]) => add(v));
    // The confirmed ones the ad writes another way still count as asked for.
    rest.splice(0).forEach((v) => hard.push(v));
    items.forEach(add);
    const got = (v) => hard.concat(soft).some((x) => key(x) === key(v) || (SOFT.test(v) && x.toLowerCase().slice(0, 7) === v.toLowerCase().slice(0, 7)) || x.toLowerCase().includes(v.replace(/\s*\(.*$/, '').toLowerCase()));
    SHOWN.forEach(([v, ad, proof]) => { if (hard.length + soft.length < 27 && ad.test(c.ad) && proof.test(c.own) && !got(v)) { seen.add(key(v)); hard.push(v); } });
    SOFT_ASKED.forEach(([v, ad]) => { if (soft.length < 4 && ad.test(c.ad) && !got(v)) { seen.add(key(v)); soft.push(v); } });
    // Tools before phrases, as an ad's reader looks for them.
    const general = new Set(SHOWN.map((x) => x[0]));
    const isTool = (v) => !general.has(v) && !PRACTICES.test(v) && /[A-Z].*[A-Z0-9+#.]|^[A-Z][a-z]+(?:\.js)?$/.test(v) && !/ (?:Management|Analysis|Design|Delivery|Architecture|Migration|Engineering|Reporting|Support|Roadmaps)$/.test(v);
    const conf = CONFIRMED.map((x) => x[0]);
    const front = hard.filter((v) => isTool(v) && !conf.includes(v)).concat(hard.filter((v) => conf.includes(v)), hard.filter((v) => !isTool(v) && !conf.includes(v)));
    // Then your own closest to this kind of job, until the grid holds a page's worth.
    const near = Object.keys(c.fam.w).filter((k) => c.fam.w[k] >= 2).sort((a, b) => c.fam.w[b] - c.fam.w[a]).flatMap((k) => CORE[k] || []);
    // From your own list, so the same ad always gives the same Skills.
    const taken = new Set(hard.concat(soft).map(key));
    const more = near.concat(c.fam.tech ? ['Python', 'SQL', 'AWS', 'Docker', 'Kubernetes', 'Terraform', 'PostgreSQL', 'React', 'TypeScript', 'Kafka', 'Airflow', 'Power BI', 'Tableau'] : ['SQL', 'Power BI', 'Tableau', 'Project Delivery', 'Requirements Analysis', 'Stakeholder Management', 'Solution Architecture', 'Pre-Sales Support', 'Risk & Regulatory Reporting', 'Acceptance Testing (UAT)', 'Product Roadmaps', 'AWS', 'Azure', 'Python'])
      .filter((v) => has(c.own, v.replace(/\s*\([^)]*\)$/, '')) && !taken.has(key(v)) && taken.add(key(v)));
    // A job outside engineering is filled up with the general work you did.
    if (!c.fam.tech) SHOWN.filter((x) => /^(?:Stakeholder management|Requirements gathering|Presentations|Technical proposals|Risk management|Compliance|Dashboards|Training|Cloud migration|Solutions architecture|Pre-sales|Data analysis|Product roadmaps|Agile|Root cause analysis)$/.test(x[0]) && x[2].test(c.own) && !taken.has(key(x[0]))).forEach((x) => { taken.add(key(x[0])); more.push(x[0]); });
    // A tool your bullets name is always on the list.
    const inWork = ['Tableau', 'Power BI', 'PyTorch', 'GraphQL', 'Prometheus', 'Grafana', 'Datadog', 'PySpark', 'Presto'].filter((v) => has(c.shown || '', v) && !hard.includes(v))
      .concat(more.filter((v) => has(c.shown || '', v))).filter((v, n, a) => a.indexOf(v) === n);
    const cap = 33, softKept = soft.filter((v) => !soft.some((x) => x !== v && x.toLowerCase().includes(v.toLowerCase()))).slice(0, 6);
    const out = front.slice(0, cap - softKept.length - Math.min(inWork.length, 12));
    inWork.forEach((v) => { if (out.length + softKept.length < cap) out.push(v); });
    const want = Math.max(c.fam.tech ? 21 : 18, Math.min(cap, Math.ceil((out.length + softKept.length) / 3) * 3));
more.filter((v) => !inWork.includes(v)).forEach((v) => { if (out.length + softKept.length < want) out.push(v); });
    // Whole rows of three: the last general one gives way when nothing fills it.
    while ((out.length + softKept.length) % 3 && out.length > 12 && !inWork.includes(out[out.length - 1])) out.pop();
    return { hard: out, soft: softKept };
  }
  const CERTS = [
    [/aws certified solutions architect[^,\n;|"]*/i, 'AWS Certified Solutions Architect – Professional', /\baws\b[^.\n]{0,60}certif|certif[^.\n]{0,80}\baws\b|aws certified/i, 'cloud'],
    [/microsoft (?:certified: )?azure solutions architect[^,\n;|"]*/i, 'Microsoft Azure Solutions Architect Expert', /azure[^.\n]{0,60}certif|certif[^.\n]{0,80}azure|\baz-?30[0-9]\b/i, 'cloud'],
    [/certified kubernetes administrator/i, 'Certified Kubernetes Administrator (CKA)', /\bCKA[DS]?\b|kubernetes[^.\n]{0,40}certif|certif[^.\n]{0,60}kubernetes/i, 'k8s'],
    [/CISSP/, 'CISSP', /\bCISSP\b|\bCISM\b|\bCISA\b|security certif/i, 'sec'],
    [/security\+/i, 'CompTIA Security+', /security\+|security certif/i, 'sec'],
  ];
  function certsFor(c) {
    const cloudAny = /(?:cloud|relevant|industry|professional|technical)[ -]certif|certifications? (?:in|from|with|such as)[^.\n]{0,40}(?:cloud|aws|azure|gcp)/i.test(c.ad) && ((c.fam.w.cloud || 0) >= 2 || (c.fam.w.arch || 0) >= 4);
    const secAny = /certif/i.test(c.ad) && (c.fam.w.sec || 0) >= 5;
    return CERTS.filter(([re, , ask, k]) => re.test(c.facts) && (ask.test(c.ad) || (k === 'cloud' && cloudAny) || (k === 'sec' && secAny))).map((x) => x[1]);
  }

  // ---- the CV text ---------------------------------------------------------
  const HEAD = /^(?:[A-Z][A-Z &/-]{3,})$/;
  const BUL = /^\s*(?:[-•●▪◦‣*])\s+/;
  const isSec = (re) => (s) => re.test(s.title);
  function split(cv) {
    const lines = String(cv || '').replace(/\r/g, '').split('\n'), out = { top: [], secs: [] };
    let cur = null;
    lines.forEach((l) => { if (HEAD.test(l.trim()) && (cur || out.top.some((x) => x.trim()))) { if (!cur && out.top.filter((x) => x.trim()).length < 2) { out.top.push(l); return; } cur = { title: l.trim(), lines: [] }; out.secs.push(cur); } else (cur ? cur.lines : out.top).push(l); });
    return out;
  }
  const coOf = (head) => (/solim/i.test(head) ? 'solim' : /accenture/i.test(head) ? 'acc' : /\bmeta\b/i.test(head) ? 'meta' : /citi/i.test(head) ? (/junior|intern/i.test(head) ? 'cja' : 'cda') : '');
  const plain = (s) => s.replace(/\*/g, '');
  /**
   * The finished CV, written for this job.
   * opts: { title, posting, facts (your profile and base CV as text) }
   * Returns { text, changed, family }.
   */
  function finish(cv, opts) {
    const o = opts || {}, title = String(o.title || '').trim(), posting = String(o.posting || '');
    const same = (why) => ({ text: cv, changed: false, family: '', why });
    if (!cv || !title) return same('no CV or title');
    const doc = split(cv);
    const c = context(title, posting, [cv, o.facts || ''].join('\n'));
    c.cv = cv; c.extra = 2;
    // What is yours: your profile and base CV; the tailored Skills list proves nothing.
    c.own = [o.facts || ''].concat(doc.secs.filter((s) => !/SKILL|PROFICIENC/.test(s.title) || String(o.facts || '').length < 400).map((s) => s.lines.join('\n'))).join('\n');
    const exp = doc.secs.find(isSec(/EXPERIENCE|EMPLOYMENT|WORK HISTORY/)), sum = doc.secs.find(isSec(/SUMMARY|PROFILE/));
    if (!exp || !sum) return same('no summary or experience section');
    // Your five jobs, or nothing is touched.
    const roles = []; let r = null;
    exp.lines.forEach((l) => {
      if (BUL.test(l)) { if (r) { r.b.push(l.replace(BUL, '').trim()); r.done = true; } return; }
      if (!l.trim()) return;
      if (!r || r.done) { r = { h: [], b: [] }; roles.push(r); }
      r.h.push(l);
    });
    roles.forEach((x) => { x.co = coOf(x.h.join(' ')); });
    const cos = roles.map((x) => x.co);
    if (['meta', 'solim', 'acc', 'cda', 'cja'].some((k) => cos.filter((v) => v === k).length !== 1)) return same('not the five jobs this step knows');
    const pick = bulletsFor(c);
    if (Object.keys(pick).some((k) => pick[k].length < 2)) return same('too few of your own lines found');
    const body = [];
    roles.forEach((x, n) => {
      if (n) body.push('');
      x.h.forEach((l) => body.push(l));
      const mineNow = pick[x.co] || [];
      mineNow.forEach((q) => body.push('- ' + plain(write(q.x, c))));
      // A line of yours this step does not know (added in Settings) stays.
      const known = (b) => WORK.some((w) => w.fact.test(b)) || /\b(?:HIPAA|patient data)\b/i.test(b);
      if (x.co) x.b.filter((b) => !known(b)).slice(0, 2).forEach((b) => body.push('- ' + b)); else x.b.forEach((b) => body.push('- ' + b));
    });
    c.expText = roles.map((x) => x.h.join('\n')).join('\n');
    exp.lines = body.concat('');
    c.shown = body.filter((l) => /^- /.test(l)).join('\n');
    sum.lines = [summary(c), ''];
    // Skills: the same section, the ad's own first.
    const sk = doc.secs.find(isSec(/SKILL|PROFICIENC/));
    if (sk) {
      const items = sk.lines.filter((l) => l.trim() && !/^\s*(?:spoken )?languages?:/i.test(l)).flatMap((l) => splitItems(l.replace(/^\s*[A-Za-z][\w &/+().-]{1,40}:\s*/, '')));
      if (items.length >= 6) {
        const s = skillsFor(c, items);
        // One row under the label both PDF builders print exactly as written.
        sk.lines = ['Job skills: ' + s.hard.concat(s.soft).join(', '), ''];
      }
    }
    // Core competencies: your twelve, the closest to the job first.
    doc.secs = doc.secs.filter((s) => s.title !== 'CORE COMPETENCIES');
    const comp = { title: 'CORE COMPETENCIES', lines: ORDER[c.fam.comp].split(' ').map((k) => '- ' + COMP[k]).concat('') };
    const at = doc.secs.indexOf(sk);
    doc.secs.splice(at < 0 ? doc.secs.length : at, 0, comp);
    // Two projects, the closest to the job.
    const pr = doc.secs.find(isSec(/PROJECT/));
    if (pr) {
      const blocks = []; let b = [];
      pr.lines.concat('').forEach((l) => { if (l.trim()) b.push(l); else if (b.length) { blocks.push(b); b = []; } });
      if (blocks.length > 2) {
        const w = c.fam.w, val = (t) => (/SignalDesk/.test(t) ? 3 + (w.ml || 0) + (w.web || 0) + (w.be || 0) / 2 : /DriftGuard/.test(t) ? 2.5 + (w.devops || 0) + (w.sre || 0) + (w.ml || 0) / 2 + (w.cloud || 0) : /LedgerLens/.test(t) ? 1 + 2 * ((w.risk || 0) + (w.fin || 0) + (w.fraud || 0)) + (w.audit || 0) : 9);
        const keep = blocks.map((x, n) => [x, val(x.join(' ')), n]).sort((a, z) => z[1] - a[1]).slice(0, 2);
        pr.lines = keep.flatMap((k) => k[0].concat(''));
      }
    }
    // Certificates only when the ad asks for them.
    doc.secs = doc.secs.filter((s) => !/CERTIF/.test(s.title));
    const cs = certsFor(c);
    if (cs.length) {
      const sec = { title: 'CERTIFICATIONS', lines: cs.concat('') }, ed = doc.secs.findIndex(isSec(/EDUCATION/));
      doc.secs.splice(ed < 0 ? doc.secs.length : ed + 1, 0, sec);
    }
    const text = doc.top.join('\n').replace(/\s+$/, '') + '\n\n' + doc.secs.map((s) => s.title + '\n' + s.lines.join('\n').replace(/^\n+|\s+$/g, '')).join('\n\n') + '\n';
    return { text, changed: text !== cv, family: c.kind.label, id: c.kind.id };
  }

  // The strong words of a bullet, drawn bold by the PDF. The text itself
  // carries no mark, so a pasted or parsed CV reads clean.
  const STRONG = Array.from(new Set(WORK.flatMap((x) => (x.t ? (typeof x.t === 'string' ? [x.t] : Object.values(x.t)) : [])).flatMap((t) => (t.match(/\*([^*]+)\*/g) || []).map((m) => m.slice(1, -1))))).sort((a, b) => b.length - a.length);
  function strong(line) {
    const s = String(line || ''), hit = STRONG.find((v) => s.includes(v));
    if (!hit) return null;
    const i = s.indexOf(hit);
    return [s.slice(0, i), hit, s.slice(i + hit.length)];
  }

  /** Your profile as plain text: the only proof a line may rest on. */
  function factsOf(p, own) {
    const q = p || {}, j = (v) => (typeof v === 'string' ? v : v ? JSON.stringify(v) : '');
    return [own || '', q.base_cv, q.professional_experience || q.work_experience || q.experience, q.relevant_projects || q.projects, q.skills, q.technical_skills, q.certifications, q.education, q.achievements, q.summary].map(j).join('\n');
  }

  const api = { finish, factsOf, familyOf, strong, summary: (title, posting, facts, cv) => { const c = context(title, posting, facts); c.cv = cv || facts; c.expText = c.cv; return summary(c); }, FAMILIES: FAMILIES.filter((f) => !f.as).map((f) => ({ id: f.id, label: f.label })), oneLine, _work: WORK, _context: context, _fam: FAM };
  root.RoleCv = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
