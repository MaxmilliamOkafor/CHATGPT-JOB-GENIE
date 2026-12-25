// AI Apply's tailoring engine, as Job Genie now runs it (Max, 5 Dec 2026).
//
// Read from the CVs AI Apply wrote for Max (the ones that got him interviews):
//   1. The keywords come from the ROLE ONLY: what you'll do and what they
//      want. Never the company pitch, the benefits, the legal footer, the
//      company's own name or the language the office speaks.
//   2. A keyword goes on the CV only where the CV can back it.
//   3. Every employer and EVERY bullet stays. Bullets are reordered so the
//      ones that prove the job's keywords come first.
//   4. The keyword is written INTO the bullet that proves it, as AI Apply
//      does: "Drove CI/CD and developer productivity by replacing Jenkins
//      with GitHub Actions...", not tacked on in brackets.
//   5. The summary leads with the job's keywords and the proof behind them.
//   6. Skills: the job's backed keywords first, nothing the profile lacks.
//   7. The match score counts what is really on the page, so a keyword the
//      CV cannot back is reported missing, never stuffed into Skills.
// Not copied: AI Apply's raised job titles and merged roles. Your titles
// stay as they are.
(function (global) {
  'use strict';
  const K = () => global.KeywordTaxonomy || (typeof require === 'function' ? (() => { try { return require('./keyword-taxonomy.js'); } catch (e) { return null; } })() : null);

  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
  const START = /^(?:what you'?ll (?:do|own|work on)|what you will (?:do|own)|responsibilities|key responsibilities|your responsibilities|the role|about the role|about this role|role overview|your role|in this role|what the job involves|the job|job description|position summary|your mission|your impact|what you'?ll be doing)\b/i;
  const REQ = /^(?:requirements|must[- ]haves?|qualifications|minimum qualifications|basic qualifications|preferred qualifications|what we'?re looking for|what you'?ll (?:bring|need)|what you bring|who you are|about you|you have|you are|skills (?:and|&) experience|experience|nice[- ]to[- ]haves?|bonus points|preferred|desired)\b/i;
  const STOP = /^(?:why join|why work|benefits|perks|what we offer|we offer|our offer|compensation|salary|pay range|the pay|equal opportunit|eeo|diversity|location disclaimer|our company language|about (?:us|the company|[a-z0-9]+$)|who we are|our values|our culture|how to apply|the process|interview process|privacy|data protection|accommodations?|apply now|sound like)/i;
  const LEGAL = /equal opportunity|does not discriminate|non-discrimination|sponsor visas|right to work|company language|reasonable accommodation|privacy notice|we are an equal/i;
  // A paragraph about pay, benefits, perks, office policy or culture.
  const PERKS = /\b(?:benefits?|compensation|salary|remuneration|pay range|base pay|bonus|equity|stock options?|401\(?k\)?|pension|paid time off|pto|parental leave|holidays?|wellbeing|well-being|hybrid working policy|in-office|office days|our culture|accepting culture|perks|healthcare plan|medical, dental)\b/i;
  // The pitch before the role: who the company is, its mission, its backers.
  const ROLEISH = /\byou(?:'ll|'re| will| are| have| bring)?\b|\bthis role\b|\bthe role\b|\bin this position\b|\bresponsib/i;

  // Only the part of the posting that describes the role.
  // A posting whose line breaks were lost on the way ("What you'll doSet
  // direction and own the outcomeIdentify where..."): its headings, list
  // items and paragraphs are put back on their own lines, so the role can
  // be told from the pitch, the benefits and the footer on ANY site.
  const HEADS = ["what you'll do", "what you will do", "what you'll bring", "what you bring", "what we're looking for",
    'responsibilities', 'key responsibilities', 'requirements', 'must-haves', 'must haves', 'nice-to-haves', 'nice to haves',
    'qualifications', 'minimum qualifications', 'preferred qualifications', 'basic qualifications', 'about the role', 'about you',
    'about us', 'the role', 'who you are', 'your role', 'bonus points', 'why join us', 'why join us?', 'benefits', 'what we offer',
    'perks', 'compensation', 'location disclaimer', 'basic requirements', 'minimum requirements', 'job summary', 'job description',
    'preferred requirements', 'required qualifications', 'what you need', 'skills and experience', 'your experience', 'we are looking for'];
  function reflow(jd) {
    let t = String(jd || '').replace(/\r/g, '');
    if (t.length < 600 || (t.match(/\n/g) || []).length * 400 >= t.length) return t;
    t = t.replace(EMOJI, '\n');
    // A sentence glued to the next ("time.You'll", "use it?At n8n").
    t = t.replace(/([a-z0-9)%\]][.!?:])(?=[A-Z][a-z'’])/g, '$1\n');
    // A heading glued to its text ("Must-havesFrontier", "doSet direction").
    HEADS.forEach((h) => {
      const re = new RegExp('(^|[^A-Za-z])(' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]") + ')(?=[A-Z])', 'gi');
      t = t.replace(re, '$1\n$2\n');
    });
    // A posting with no line breaks at all, its blocks only spaced (McKesson
    // on Workday, 6 Dec 2026: "What You'll Do Design, develop..."): each
    // sentence and each heading goes on its own line.
    // Workday's own site (6 Dec 2026): the whole posting on one 9,000-
    // character line, then a few short footer lines. Any line that long is
    // split the same way, not only a posting with no break at all.
    const split = (blk) => {
      let u = blk.replace(/([.!?;])\s+(?=[A-Z0-9])/g, '$1\n');
      // The longest heading first: "About the Role", never "About" + "the Role".
      HEADS.slice().sort((x, y) => y.length - x.length).forEach((h) => {
        const re = new RegExp('(^|\\s)(' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]") + ':?)[ \\t]+(?=[A-Z0-9])', 'gi');
        u = u.replace(re, '$1\n$2\n');
      });
      return u;
    };
    if (!/\n/.test(t.trim())) t = split(t);
    else t = t.split('\n').map((l) => (l.length > 1500 ? split(l) : l)).join('\n');
    // Two words glued where a block ended ("the outcomeIdentify where").
    t = t.replace(/(\b[a-z]{3,})([A-Z][a-z]{2,})/g, (m, x, y) => (/^(?:type|java|post|my|no|dev|mongo|power|py|pay)$/i.test(x) ? m : x + '\n' + y));
    return t.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n');
  }

  function roleText(jd) {
    jd = reflow(jd);
    const lines = String(jd || '').replace(/\r/g, '').replace(EMOJI, '').split('\n').map((l) => l.trim());
    const head = (l) => l.length < 70 && !/[.;]$/.test(l) && !/^[-*•]/.test(l);
    let from = lines.findIndex((l) => head(l) && START.test(l));
    if (from < 0) from = lines.findIndex((l) => head(l) && REQ.test(l));
    if (from < 0) {
      // No heading: start at the first paragraph that speaks about the role.
      from = lines.findIndex((l, i) => i > 0 && l.length > 40 && ROLEISH.test(l) && !/\bmission\b|\bwe(?:'re| are) building\b/i.test(l));
      if (from < 0) from = 0;
    }
    const out = [];
    for (let i = from; i < lines.length; i++) {
      const l = lines[i];
      // "About You" is the asks, not the company (Workday, 6 Dec 2026).
      if (head(l) && STOP.test(l) && !REQ.test(l)) break;
      if (LEGAL.test(l) || (!/^[-*•]/.test(l) && PERKS.test(l))) continue;
      if (/\b(?:workplace type|track & grade|department|job id|req(?:uisition)? id|job type|employment type)\s*:/i.test(l)) continue; // board metadata
      out.push(l);
    }
    return out.join('\n');
  }
  // THE POSTING'S MUST-HAVES FIRST (Workday, 6 Dec 2026): "incident
  // response" led a summary for an AI backend role because the blurb talks
  // of incidents; Java and distributed systems were the basic asks.
  function basicAsks(jd) {
    const lines = roleText(jd).split('\n');
    // "Core Skills and Qualifications:" (AVEVA, 6 Dec 2026) was missed, so
    // "agile" led the summary of a cloud-native API role.
    const at = lines.findIndex((l) => l.length < 70 && /^(?:basic qualifications|minimum qualifications|required qualifications|requirements|must[- ]haves?|what you'?ll need|what we'?re looking for|you have|about you|(?:core|key|essential|required) (?:skills|qualifications|requirements)(?: (?:and|&) (?:qualifications|experience|skills))?|skills (?:and|&) (?:qualifications|experience)|qualifications)\b/i.test(l));
    if (at < 0) return '';
    const out = [];
    for (let i = at + 1; i < lines.length; i++) {
      const l = lines[i];
      if (l.length < 70 && /^(?:other|preferred|nice[- ]to[- ]haves?|bonus|desired|additional|pluses)\b/i.test(l)) break;
      // The next heading ("R&D at AVEVA", "Benefits") ends the list.
      if (out.length >= 2 && l.length < 45 && !/^[-*•]/.test(l) && !/[.,;:)]$/.test(l) && !/\b(?:years?|experience|knowledge|degree)\b/i.test(l) && /^[A-Z0-9&][\w&'’/-]*(?:\s+(?:[A-Z0-9&][\w&'’/-]*|at|of|and|the|for|to|in|with|our)){0,5}$/.test(l)) break;
      out.push(l);
    }
    return out.join('\n');
  }
  // A way of working is never what a job centres on: "experience in
  // Kubernetes, agile and backend" (AVEVA, 6 Dec 2026). It stays in Skills.
  const WAYS = /^(?:agile|scrum|kanban|lean|waterfall|agile\/scrum|agile methodolog(?:y|ies)|agile software development)$/i;
  function mustFirst(terms, jd) {
    const ways = terms.filter((t) => WAYS.test(String(t).trim()));
    terms = terms.filter((t) => !WAYS.test(String(t).trim())).concat(ways);
    const basic = lc(basicAsks(jd));
    if (!basic) return terms.slice();
    const inBasic = (t) => { const p = (PHRASES.find((x) => x[0] === t) || [])[1]; return p ? p.test(basic) : basic.includes(lc(t)); };
    return terms.map((t, i) => ({ t, i, b: inBasic(t) ? 0 : 1 })).sort((a, b) => a.b - b.b || a.i - b.i).map((x) => x.t);
  }
  // The strap-line under the title ("Developer Productivity · AI Coding Agents").
  function strapline(jd) {
    const l = String(jd || '').replace(EMOJI, '').split('\n').map((x) => x.trim())
      .find((x) => x.length < 120 && (x.match(/\s[·|•]\s/g) || []).length >= 1 && !/@|https?:/i.test(x) && x.split(/\s[·|•]\s/).every((p) => p.split(' ').length <= 4));
    return l ? l.split(/\s[·|•]\s/).map((p) => p.trim()).filter(Boolean) : [];
  }

  // Words that the dictionary finds on a posting but that are never a skill
  // to tailor to.
  const NOISE = new Set(['make', 'delivery', 'languages', 'english', 'german', 'french', 'remote-first', 'remote', 'hiring', 'ownership',
    'kpi', 'invoicing', 'billing', 'sap', 'notion', 'performance management', 'tradeoffs', 'trade-offs', 'execution', 'pr', 'ai',
    'organisation', 'organization', 'initiative', 'autonomous', 'equity', 'decision making', 'leadership', 'architecture', 'security',
    'automation', 'documentation', 'b2b', 'resilience', 'reliability', 'strategic planning', 'prioritisation', 'prioritization',
    'bias for action', 'empathy', 'training', 'storytelling', 'innovation', 'collaboration', 'policy', 'compensation', 'benefits administration', 'help desk', 'r', 'internal platform',
    'accuracy', 'segment', 'multi-country', 'constructive feedback', 'mentorship', 'problem solving', 'attention to detail', 'business acumen', 'escalation management', 'inventory management']);

  // A dictionary word that a common word also triggers counts only with its
  // own cue: a SALES pipeline is not a data pipeline or CI/CD, business
  // "models" are not machine learning, "at scale" is not distributed systems.
  const GUARD = {
    'data pipelines': /\bdata pipelines?\b|\betl\b|\belt\b|\bdata engineering\b|\bingestion\b|\bairflow\b|\bdbt\b|\bstreaming data\b/i,
    'ci/cd': /\bci\s*\/\s*cd\b|\bcontinuous (?:integration|delivery|deployment)\b|\b(?:deployment|release) pipelines?\b|\bbuild pipelines? (?:checks?|for|that|and ci)\b|\bgithub actions\b|\bjenkins\b|\bgitlab ci\b|\bci\b(?= |,|\/)/i,
    'machine learning': /\bmachine learning\b|\bml\b|\bdeep learning\b|\b(?:ml|ai|predictive|statistical|language) models?\b|\bai\/ml\b|\bmodel (?:training|serving|evaluation)\b/i,
    'distributed systems': /\bdistributed (?:systems?|computing|architecture)\b/i,
    'monitoring & observability': /\bobservability\b|\bmonitoring (?:and|&) alerting\b|\b(?:system|application|infrastructure|network|production) monitoring\b|\bprometheus\b|\bgrafana\b|\bdatadog\b|\bapm\b|\bslos?\b|\btelemetry\b/i,
    'postmortem': /\bpost-?mortems?\b|\bblameless\b/i,
    'code review': /\bcode reviews?\b|\bpull requests?\b|\bpr reviews?\b/i,
    'agile': /\bagile\b|\bscrum\b|\bkanban\b/i,
    // "AI-assisted tools (e.g., GitHub Copilot)" asks for Copilot, not
    // GitHub; it led an AVEVA summary through GitHub Actions (6 Dec 2026).
    'github': /\bgithub\b(?!\s+copilot)/i,
    'embeddings': /\bembeddings?\b/i,
    // "A number moved after a certification window opened" (ABBYY treasury,
    // 6 Dec 2026) asked for no operating system: Windows is written with
    // its capital, and never as "window(s)" of time.
    'windows': /\bWindows\b/,
    'microsoft windows': /\bWindows\b/,
    // "The last control before cash leaves" is a payment control, not an
    // audit: Audit only when the posting writes the word.
    'audit': /\baudit/i,
    '.net': /(?:^|[\s(,])\.NET\b|\bASP\.NET\b|\bdotnet\b|\bC#/,
    'product design': /\bproduct design(?:er)?\b/i,
    'payments': /\bpayments? (?:industry|platform|processing|systems?|infrastructure|products?)\b|\bfintech\b|\bcard (?:schemes?|payments)\b/i,
    'testing': /\btest(?:ing)? (?:automation|frameworks?|strategy|plans?|cases?)\b|\bunit tests?\b|\bqa\b|\bquality assurance\b|\bvalidation\b|\banalytical testing\b/i,
    'fine-tuning': /\bfine-?tun/i,
    'reliability engineering': /\breliability engineer|\bsre\b/i,
  };


  // Phrases a posting uses for the work itself. A dictionary word and its
  // proof on a CV: what AI Apply writes for "platform engineering" is the
  // Terraform and Helm work, for "CI/CD" the build pipeline work.
  const PHRASES = [
    ['Platform Engineering', /\bplatform engineer(?:ing)?\b|\bdeveloper platforms?\b|\binternal (?:developer )?platforms?\b/i, /terraform modules|helm charts|environment provisioning|internal platform|platform foundations|developer platform/i],
    ['Developer Productivity', /\b(?:developer|engineering) productivity\b|\bdevex\b|\bdeveloper experience\b/i, /deployment tooling|release every|daily deploy|developer tooling|build pipeline|internal (?:campaign )?(?:diagnostics )?tool/i],
    ['CI/CD', /\bci\s*\/\s*cd\b|\bci\b|\bcontinuous (?:integration|delivery|deployment)\b|\bdeployment pipelines?\b/i, /github actions|jenkins|argocd|build pipeline|ci\/cd|continuous (?:integration|deployment)|daily deployment/i],
    ['Infrastructure as Code', /\binfrastructure[- ]as[- ]code\b|\biac\b|\bterraform\b/i, /terraform|helm|cloudformation|pulumi/i],
    ['Test Infrastructure', /\btest infrastructure\b|\btestability\b|\btest automation\b/i, /test coverage|pytest|test scripts|acceptance testing/i],
    ['Design Reviews', /\bdesign reviews?\b|\btechnical proposals?\b|\bdesign documents?\b|\brfcs?\b/i, /design documents?|architecture review board|architecture sections/i],
    ['Technical Direction', /\btechnical direction\b|\bset (?:the )?(?:technical )?strategy\b|\bdirection without authority\b|\bstaff[- ]scope\b/i, /architecture review board|technical lead|led the security architecture|design documents/i],
    ['Mentoring', /\bmentor(?:ing|ed|s)?\b|\bgrowing a team\b|\bcoach/i, /\bmentor|trained \d+|coached/i],
    ['Code Review', /\bcode reviews?\b|\bpr[- ]review\b|\bpull request reviews?\b/i, /code review|reviewed pull requests/i],
    ['Security', /\bsecurity\b|\bsecrets\b|\bpermissions\b|\bsandbox/i, /security architecture|access control|credential rotation|encryption|iso 27001/i],
    ['Access Control', /\bpermissions\b|\baccess control\b|\brbac\b|\bleast privilege\b/i, /access control|role based access|role-based access/i],
    ['Incident Response', /\bincident\b|\bon-?call\b|\bproduction risk\b/i, /incident response|on-call/i],
    ['Monitoring & Observability', /\bmonitoring\b|\bobservability\b|\bproduction metrics\b|\bslos?\b/i, /prometheus|grafana|datadog|monitoring|alerting/i],
    ['Stakeholder Management', /\bstakeholders?\b|\bacross teams\b|\bcross[- ]functional\b|\balignment\b/i, /stakeholder|client ctos|cross team|risk committee/i],
    ['Workflow Automation', /\bworkflow automation\b|\bautomat(?:e|ion) (?:workflows?|pipelines?)\b|\bworkflow orchestration\b/i, /automated the|airflow|single automated pipeline/i],
    ['Monorepos', /\bmonorepos?\b/i, /monorepo/i],
    ['AI Agents', /\b(?:ai |coding )?agents?\b|\bagentic\b/i, /\b(?:ai|coding|llm) agents?\b|\bagentic\b/i],
    ['Machine Learning', /\bmachine learning\b|\bml\b|\bmodels?\b/i, /pytorch|tensorflow|model|machine learning/i],
    ['Data Pipelines', /\bdata pipelines?\b|\betl\b|\bdata engineering\b/i, /pyspark|airflow|pipeline|etl|data warehouse/i],
    ['Distributed Systems', /\bdistributed systems?\b|\bat scale\b|\bhigh[- ]throughput\b/i, /billions of requests|distributed|at scale/i],
    ['Microservices', /\bmicroservices?\b/i, /microservices/i],
    ['Kubernetes', /\bkubernetes\b|\bk8s\b|\beks\b|\bgke\b/i, /kubernetes|\beks\b|helm/i],
  ];

  const lc = (s) => String(s || '').toLowerCase();
  // The keywords AI Apply writes into a bullet. The rest (mentoring, AI
  // agents, machine learning) only lead the summary and Skills.
  const WEAVE = new Set(['Platform Engineering', 'Developer Productivity', 'CI/CD', 'Infrastructure as Code', 'Test Infrastructure',
    'Design Reviews', 'Monitoring & Observability', 'Data Pipelines', 'Distributed Systems', 'Microservices', 'Security',
    'Access Control', 'Workflow Automation', 'Incident Response', 'Stakeholder Management']);
  const SOFT = new Set(['Technical Direction', 'Mentoring', 'Stakeholder Management', 'Design Reviews']);
  const tight = (s) => lc(s).replace(/[^a-z0-9+#]/g, '');
  function skillNames(profile) {
    return (profile && Array.isArray(profile.skills) ? profile.skills : [])
      .map((s) => (typeof s === 'string' ? s : s && (s.name || s.skill)) || '').filter(Boolean);
  }
  // Everything the candidate has written: every bullet and every skill.
  function evidenceText(profile, cvText) {
    const p = profile || {};
    const parts = [];
    (p.professional_experience || []).forEach((e) => { parts.push(e.title || '', e.company || ''); (e.bullets || []).forEach((b) => parts.push(cleanBullet(b))); });
    [].concat(p.relevant_projects || []).filter(Boolean).forEach((x) => parts.push(typeof x === 'string' ? x : [x.name, x.description, [].concat(x.technologies || []).join(', '), [].concat(x.bullets || []).join(' ')].join(' ')));
    parts.push(skillNames(p).join(', '));
    (p.certifications || []).forEach((c) => parts.push(typeof c === 'string' ? c : c.name || ''));
    if (!parts.join('').trim()) parts.push(String(cvText || ''));
    return parts.join('\n');
  }
  function backed(term, proof, evidence, skills) {
    const kt = K();
    if (proof && proof.test(evidence)) return true;
    if (skills.some((s) => tight(s) === tight(term))) return true;
    if (kt && kt.appearsIn && kt.appearsIn(evidence, term)) return true;
    if (kt && kt.impliedIn && kt.impliedIn(evidence, term)) return true;
    return new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(evidence);
  }

  // The job's keywords, most important first.
  const SENIOR = /\b(?:senior|sr\.?|junior|jr\.?|lead|staff|principal|head of|director,?|associate|assistant|deputy|chief|vp|vice president|global|expert|i{1,3}|iv|v|\d)\b\.?/gi;
  const ROLE_NOUN = { engineer: 'Engineering', developer: 'Development', manager: 'Management', designer: 'Design', analyst: 'Analysis',
    consultant: 'Consulting', architect: 'Architecture', scientist: 'Science', counsel: 'Counsel', specialist: '', executive: '', director: '',
    lead: '', reviewer: 'Review', administrator: 'Administration', strategist: 'Strategy', researcher: 'Research', recruiter: 'Recruitment', officer: '' };
  const GENERIC_FIELD = /^(?:software|data|product|sales|account|security|solutions?|customer success|marketing|project|programme|program|network|systems?|cloud|platform|support|business|technical|legal|finance|financial|people|hr|operations|quality|design|devops|reliability|infrastructure)$/i;
  function titleSkills(title) {
    const out = [];
    const main = String(title || '').replace(/^register your interest:\s*/i, '').replace(/\(.*?\)/g, ' ').split(/\s[-–|]\s|,\s|\s\/\s/)[0];
    const words = main.replace(SENIOR, ' ').replace(/[^\w&+ ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return out;
    const last = words[words.length - 1].toLowerCase();
    if (ROLE_NOUN[last] !== undefined && words.length >= 2) {
      const field = words.slice(0, -1).join(' ');
      if (field.split(' ').length <= 3) {
        const lastField = field.split(' ').pop();
        const cap = (x) => x.replace(/\b[a-z]/g, (c) => c.toUpperCase());
        if (GENERIC_FIELD.test(field) && ROLE_NOUN[last]) out.push(cap(field) + ' ' + ROLE_NOUN[last]);
        else if (GENERIC_FIELD.test(field) || (!ROLE_NOUN[last] && GENERIC_FIELD.test(lastField))) { /* "Account Executive": no discipline in the words */ }
        // "Application Engineer" is Application Engineering, never the bare
        // word "Application" (EPRI, 6 Dec 2026).
        else if (ROLE_NOUN[last] && /(?:ed|solution|data|technical|applications?|systems?|product|field)$/i.test(lastField)) out.push(cap(field) + ' ' + ROLE_NOUN[last]);
        else out.push(cap(field));
      }
    }
    return out.filter((t) => t.length > 2 && !/^(?:it|ai)$/i.test(t));
  }
  const ACRO_STOP = new Set(['US', 'USA', 'UK', 'EU', 'EMEA', 'APAC', 'AMER', 'LATAM', 'DACH', 'CEO', 'CTO', 'CFO', 'COO', 'CISO', 'VP', 'AI', 'IT', 'OK', 'PHD', 'BSC',
    'MSC', 'BA', 'BS', 'MS', 'MBA', 'NYC', 'USD', 'EUR', 'GBP', 'KPI', 'KPIS', 'OKR', 'OKRS', 'FAQ', 'ASAP', 'LLC', 'INC', 'LTD', 'GMBH', 'HQ', 'PTO', 'EEO',
    'ADA', 'DEI', 'WFH', 'TBD', 'ETA', 'PM', 'AM', 'ID', 'II', 'III', 'IV', 'NA', 'HR', 'RSVP', 'FTE', 'Q1', 'Q2', 'Q3', 'Q4', 'ROI', 'B2B', 'B2C', 'SME', 'SMES']);
  const WORDY = new Set(['MUST', 'CORE', 'NOTE', 'PLEASE', 'NEW', 'ALL', 'OUR', 'YOU', 'THE', 'AND', 'WHO', 'WHAT', 'WHY', 'HOW', 'JOIN', 'TEAM', 'ROLE', 'KEY',
    'STEM', 'NOT', 'ARE', 'CAN', 'WILL', 'YOUR', 'BONUS', 'PLUS', 'NICE', 'REQUIRED', 'PREFERRED', 'IMPORTANT', 'REMOTE', 'HYBRID', 'ONSITE', 'FULL', 'TIME', 'NYSE', 'NASDAQ']);
  function specialist(body, reqText, company, owners, companyRaw) {
    const count = new Map();
    const initials = String(companyRaw || '').split(/[\s,.&-]+/).filter((w) => /^[A-Z]/.test(w) && !/^(?:Inc|LLC|Ltd|Co|Corp|GmbH|The|and|of)$/i.test(w)).map((w) => w[0]).join('').toUpperCase();
    String(body || '').split('\n').forEach((line) => {
      const letters = line.replace(/[^A-Za-z]/g, '');
      if (letters.length > 6 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6) return; // a heading in capitals
      // The employer's client list ("client names such as DHL, FDA, DMV
      // ... H&R BLOCK", ABBYY 6 Dec 2026) names customers, not skills.
      if (/\bnames such as\b|\b(?:clients?|customers?)\b[^.]{0,60}\b(?:such as|including|include)\b|\bfortune\s+500\b/i.test(line)) return;
      // A shouted legal line run into a sentence ("... equipment. EEO IS THE LAW
      // NOTIFICATION OF EMPLOYEE RIGHTS UNDER FEDERAL LABOR LAWS", Rubrik 19 Dec
      // 2026) is words in capitals: three or more in a row are never acronyms.
      line = line.replace(/\b[A-Z]{2,}(?: [A-Z]{2,}){2,}\b/g, (x) => ' '.repeat(x.length));
      const re = /(?:^|[\s(,;:/])((?:[a-z]?[A-Z]{3,6}[a-z]?\+?(?: (?:[A-Z]{2,6}|\d{1,5})(?![\w/]))?)|(?:[A-Z][a-z]+[A-Z][A-Za-z]+))(?=$|[\s),;:./])/g;
      let m;
      while ((m = re.exec(line))) {
        const t = m[1];
        const u = t.toUpperCase().replace(/\+$/, '');
        if (ACRO_STOP.has(u) || ACRO_STOP.has(u.split(' ')[0]) || u.length < 3) continue;
        if (/^[A-Z]{2,}s$/.test(t) || WORDY.has(u)) continue; // "FDEs", "CTOs"; a word in capitals
        if (initials && u === initials) continue; // the company's own initials
        if (line.charAt(m.index + m[0].indexOf(t) - 1) === '#') continue; // a hashtag
        if (company && (lc(t).includes(company.replace(/\s+/g, '')) || company.includes(lc(t)))) continue;
        if (owners.includes(lc(t))) continue;
        count.set(t, (count.get(t) || 0) + 1);
      }
    });
    const out = [];
    count.forEach((n, t) => {
      const inReq = new RegExp('(?:^|[^A-Za-z])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z])').test(reqText);
      if (n >= 2 || inReq) out.push([t, Math.min(n, 3) + (inReq ? 2 : 0)]);
    });
    return out;
  }

  function keywords(jd, opts) {
    const o = opts || {};
    const company = lc(o.company).trim();
    // The parent or owner named in the pitch ("Fin, now part of Salesforce").
    const owners = [];
    String(jd || '').replace(/\b(?:now part of|part of|together with|acquired by|a subsidiary of|owned by)\s+([A-Z][\w.&-]+)/g, (m0, n) => { owners.push(lc(n)); return m0; });
    const body = roleText(jd);
    const reqStart = body.split('\n').findIndex((l) => l.length < 70 && REQ.test(l));
    const reqText = reqStart >= 0 ? body.split('\n').slice(reqStart).join('\n') : body;
    const score = new Map();
    // The employer's own short name too: "EPRI" for "EPRI Europe DAC".
    const coHead = company.split(/\s+/)[0] || '';
    const add = (t, w) => {
      // "Presentation" alone reads as a subject; the ask is presenting work.
      if (/^presentations?$/i.test(String(t).trim())) t = 'Technical Presentations';
      const key = lc(t).trim();
      // "Java Software" is half of the title "Java Software Engineer", not a skill.
      if (/\s(?:software|senior|junior|staff|lead)$/.test(key)) return;
      if (!key || NOISE.has(key) || (company && (key === company || key.includes(company) || (coHead.length >= 3 && key === coHead))) || owners.includes(key)) return;
      if (GUARD[key] && !GUARD[key].test(body)) return;
      // A two-letter name ("Go") counts only when the posting writes it as one.
      if (key.length <= 2 && !new RegExp('(?:[,(/]\\s*|\\band\\s+|\\bin\\s+)' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(body)) return;
      const cur = score.get(key) || { term: t, w: 0 };
      cur.w += w; score.set(key, cur);
    };
    // The title, the strap-line, then the work and the asks.
    const title = String(o.title || '');
    PHRASES.forEach(([term, re]) => {
      let w = 0;
      if (re.test(title)) w += 6;
      if (strapline(jd).some((s) => re.test(s))) w += 5;
      const hits = (body.match(new RegExp(re.source, 'gi')) || []).length;
      const reqHits = (reqText.match(new RegExp(re.source, 'gi')) || []).length;
      w += Math.min(hits, 4) + Math.min(reqHits, 3);
      if (w) add(term, w);
    });
    strapline(jd).forEach((s) => add(s.replace(/\b\w/g, (c) => c.toUpperCase()), 5));
    const kt = K();
    if (kt && kt.sweep) {
      (kt.sweep(body, 60) || []).forEach((h) => add(h.label, Math.min(h.hits, 4) + ((reqText.match(new RegExp('\\b' + String(h.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi')) || []).length ? 2 : 0)));
    }
    // THE ROLE'S OWN DISCIPLINE, from its title, as AI Apply always lists it
    // ("Product Manager" -> Product Management, "Legal Operations Analyst"
    // -> Legal Operations, "Lead Sales Engineer" -> Sales Engineering).
    titleSkills(title).forEach((t) => add(t, 8));
    // SPECIALIST TERMS THE DICTIONARY DOES NOT KNOW: the acronyms and
    // product names a posting asks for in its own words (HPLC, cGMP, ALCOA+,
    // FinOps, NetSuite). Counted when the role text names them twice, or
    // once in what it asks of you.
    specialist(body, reqText, company, owners, o.company).forEach(([t, w]) => {
      if (kt && kt.groupOf && kt.groupOf(t) && [...score.values()].some((v) => kt.groupOf(v.term) === kt.groupOf(t))) return;
      add(t, w);
    });
    // One entry per idea: "CI/CD" swallows "GitHub Actions"? No, both are real.
    // But "Developer Experience" and "Developer Productivity" are one ask.
    const merged = [...score.values()];
    const has = (t) => merged.some((m) => m.term === t);
    const drop = new Set();
    if (has('Developer Productivity')) drop.add('developer experience');
    if (has('Platform Engineering')) { drop.add('internal developer platforms'); drop.add('production engineering'); drop.add('developer platform'); }
    if (has('Monorepos')) drop.add('typescript monorepos');
    if (has('Monitoring & Observability')) { drop.add('monitoring'); drop.add('observability'); }
    if (merged.some((m) => /coding agents/i.test(m.term))) drop.add('ai agents');
    const list = merged.filter((m) => !drop.has(lc(m.term))).sort((a, b) => b.w - a.w);
    return list.slice(0, o.limit || 18).map((m) => m.term);
  }

  // ---- bullets --------------------------------------------------------------
  // The profile's bullets carry bracketed keyword lists an older tailoring
  // added ("(MLOps) (distributed systems at scale, ...)"). AI Apply's bullets
  // never do. Kept: a real abbreviation ("(RAG)") or a figure.
  // Product names written the way their makers write them.
  const PROPER = [[/\bGitHub Action\b(?!s)/g, 'GitHub Actions'], [/\bGithub\b/g, 'GitHub'], [/\bJavascript\b/g, 'JavaScript'], [/\bTypescript\b/g, 'TypeScript'], [/\bPostgresql\b/g, 'PostgreSQL']];
  // Compound modifiers take their hyphen ("a multi-week request").
  [/\bmulti week\b/g, /\bcross team\b/g, /\brole based\b/g, /\bfour week\b/g, /\bfive month\b/g, /\bGo based\b/g, /\bright sizing\b/g,
    /\bmonth end\b/g, /\btwo year\b/g, /\b(\d+) tab\b/g, /\banti money laundering\b/g, /\bticker level\b/g, /\bsame day\b(?= \w)/g,
    /\bend to end\b/g, /\breal time\b(?= [a-z])/g, /\bopen source\b(?= [a-z])/g].forEach((re) => PROPER.push([re, (m) => m.replace(/ /g, '-')]));
  PROPER.push([/\bto same day\b/g, 'to the same day']);
  const proper = (t) => PROPER.reduce((x, [re, to]) => x.replace(re, to), String(t));
  function cleanBullet(b) {
    return String(b || '')
      .replace(/\s*\((?![A-Z0-9/&+.-]{2,8}\))(?![^)]*[£$€%])[^)]{2,120}\)/g, '')
      .replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1')
      .replace(/\s+([,.;])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  }
  const IRREG = { led: 'leading', built: 'building', rebuilt: 'rebuilding', wrote: 'writing', rewrote: 'rewriting', ran: 'running', drove: 'driving', took: 'taking', cut: 'cutting', held: 'holding', set: 'setting', made: 'making', grew: 'growing', won: 'winning', began: 'beginning', brought: 'bringing', taught: 'teaching', sold: 'selling', put: 'putting', kept: 'keeping', chose: 'choosing', shipped: 'shipping', planned: 'planning', scoped: 'scoping', mapped: 'mapping' };
  const PAST_IRREG = new Set(['led', 'built', 'rebuilt', 'wrote', 'rewrote', 'ran', 'drove', 'took', 'held', 'made', 'grew', 'won', 'began', 'brought', 'taught', 'sold', 'kept', 'chose']);
  function gerund(verb) {
    const v = lc(verb);
    if (IRREG[v]) return IRREG[v];
    if (/ed$/.test(v) && v.length > 4) return v.replace(/ed$/, '') + 'ing';
    if (/ie$/.test(v)) return v.replace(/ie$/, 'ying');
    if (/[^aeiou]e$/.test(v) && v !== 'be') return v.replace(/e$/, 'ing');
    if (/^(?:set|cut|run|put|get|ship|plan)$/.test(v)) return v + v.slice(-1) + 'ing';
    return v + 'ing';
  }
  const isPast = (verb) => /ed$/i.test(verb) || PAST_IRREG.has(lc(verb));
  const LEADS_PAST = ['Drove', 'Strengthened', 'Advanced', 'Led'];
  const LEADS_NOW = ['Drive', 'Strengthen', 'Advance', 'Lead'];
  // Names keep their capitals: "incident response, Java and SaaS", never "java".
  const prose = (t) => (/^[A-Z0-9/&+.-]{2,8}$|[a-z][A-Z]|^[A-Z][a-z]+[A-Z]|GitHub|TypeScript|JavaScript|Node\.js|Kubernetes|Terraform|AI\b|^(?:Java|Kotlin|Scala|Python|Go|Rust|Ruby|Swift|React|Angular|Vue|Azure|Docker|Spark|Kafka|Linux|PyTorch|TensorFlow|Spring(?: Boot)?|Airflow|Snowflake|Databricks|Salesforce|Tableau|Excel|Helm|Jenkins|ArgoCD|Grafana|Prometheus|Datadog|PostgreSQL|MongoDB|Redis|GraphQL|FastAPI|Django|Flask|Rails)\b/.test(t) ? t : lc(t));
  const joinAnd = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  // The keyword's own noun already in the bullet ("pipeline" for "Data
  // Pipelines", "test" for "Test Infrastructure").
  function saysItAlready(bullet, term) {
    const stems = (String(term).toLowerCase().split(/[\s/&,-]+/).filter((w) => w.length > 3 && !/^(?:data|code|with|and|from)$/.test(w))
      .map((w) => w.replace(/(?:ations?|ing|ies|es|s)$/, '')).filter((w) => w.length >= 4));
    return stems.some((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i').test(bullet));
  }

  // "Replaced Jenkins with..." -> "Drove CI/CD and developer productivity by replacing Jenkins with..."
  function weave(bullet, terms, n) {
    const m = /^([A-Z][a-z]+)(\s+(?:up|out)\b)?\s+(.*)$/.exec(bullet);
    if (!m || !terms.length) return bullet;
    const [, verb, particle, rest] = m;
    if (/^(?:by|and|the|a|an|as|in|on|for|with|to)$/i.test(verb)) return bullet;
    const past = isPast(verb);
    const lead = (past ? LEADS_PAST : LEADS_NOW)[n % 4];
    if (lc(lead) === lc(verb)) return bullet;
    const cut = rest.search(/,\s|;\s|\.\s/);
    const head = cut < 0 ? rest : rest.slice(0, cut), tail = cut < 0 ? '' : rest.slice(cut);
    const fixed = head.replace(/\band ([a-z]+ed|built|wrote|led|ran|set up|cut)\b(?=\s)/, (m0, v) => 'and ' + gerund(v.split(' ')[0]) + (v.includes(' ') ? ' up' : ''));
    const out = lead + ' ' + joinAnd(terms.map(prose)) + ' by ' + gerund(verb) + (particle || '') + ' ' + fixed + tail;
    return out.length > 330 ? bullet : out;
  }

  // ---- the CV text Job Genie writes ------------------------------------------
  const HEAD = /^[A-Z][A-Z &/-]{3,}$/;
  const BUL = /^(\s*(?:[-•●▪*])\s+)(.*)$/;
  function sections(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const out = [{ title: '', start: 0, lines: [] }];
    lines.forEach((l, i) => { if (HEAD.test(l.trim())) out.push({ title: l.trim(), start: i, lines: [] }); else out[out.length - 1].lines.push(l); });
    return out;
  }
  const join = (secs) => secs.map((s) => (s.title ? [s.title] : []).concat(s.lines).join('\n')).join('\n');
  const words = (s) => new Set(lc(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const sim = (a, b) => { const A = words(a), B = words(b); let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n / Math.max(1, Math.min(A.size, B.size)); };

  // The finished CV, AI Apply's way.
  function tailor(cvText, jd, opts) {
    const o = opts || {};
    const profile = o.profile || {};
    const skills = skillNames(profile);
    const evidence = evidenceText(profile, cvText);
    const core = keywords(jd, { title: o.title, company: o.company, limit: 18 });
    const proofOf = (t) => (PHRASES.find((p) => p[0] === t) || [])[2];
    const backedTerms = core.filter((t) => backed(t, proofOf(t), evidence, skills));
    const proves = (b, t) => { const p = proofOf(t); return p ? p.test(b) : new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(b); };
    const roles = profile.professional_experience || [];
    const secs = sections(cvText);
    let woven = 0; const usedTerms = new Map();

    secs.forEach((sec) => {
      const t = sec.title;
      if (/EXPERIENCE|EMPLOYMENT|WORK HISTORY/.test(t)) {
        // role blocks: header lines then bullets
        const blocks = []; let cur = null;
        sec.lines.forEach((l) => {
          if (BUL.test(l)) { if (!cur) { cur = { head: [], bullets: [], tail: [] }; blocks.push(cur); } cur.bullets.push(l); return; }
          if (!l.trim()) { if (cur) cur.tail.push(l); else blocks.push({ head: [l], bullets: [], tail: [], blank: true }); return; }
          if (!cur || cur.bullets.length || cur.tail.length) { cur = { head: [], bullets: [], tail: [] }; blocks.push(cur); }
          cur.head.push(l);
        });
        const lines = [];
        const usedRoles = new Set();
        blocks.forEach((b) => {
          if (b.blank) { lines.push(...b.head); return; }
          const headTxt = lc(b.head.join(' '));
          const ri = roles.findIndex((r, i) => !usedRoles.has(i) && r.company && headTxt.includes(lc(r.company)) && (!r.title || headTxt.includes(lc(r.title).split(' ')[0])));
          let list = b.bullets.map((l) => BUL.exec(l)[2]);
          const mark = b.bullets.length ? BUL.exec(b.bullets[0])[1] : '- ';
          if (ri >= 0) {
            usedRoles.add(ri);
            // Every bullet the profile holds for this role, in its own words.
            const base = (roles[ri].bullets || []).map(cleanBullet).filter(Boolean);
            list = base;
          } else list = list.map(cleanBullet);
          // Most relevant first.
          const rank = (x) => backedTerms.reduce((a, k, i) => a + (proves(x, k) ? (backedTerms.length - i) : 0), 0);
          list = list.map((x, i) => ({ x, i, r: rank(x) })).sort((a, b2) => b2.r - a.r || a.i - b2.i).map((e) => e.x);
          // The keyword written into the bullet that proves it.
          let wovenHere = 0;
          list = list.map((x) => {
            if (woven >= (o.maxWoven || 4) || wovenHere >= 1) return x;
            const clause = x.split(/,\s|;\s|\.\s/)[0];
            // A bullet that already says the keyword in its own words is left
            // alone: "Drove data pipelines by rebuilding the PySpark and Presto
            // pipeline" (Elastic, 13 Dec 2026) says pipeline twice.
            const terms = backedTerms.filter((k) => WEAVE.has(k) && !usedTerms.has(k) && proves(clause, k)
              && !lc(x).includes(lc(k).slice(0, 6)) && !saysItAlready(x, k)).slice(0, 2);
            if (!terms.length) return x;
            const y = weave(x, terms, woven);
            if (y !== x) { terms.forEach((k) => usedTerms.set(k, (usedTerms.get(k) || 0) + 1)); woven++; wovenHere++; }
            return y;
          });
          lines.push(...b.head, ...list.map((x) => mark + x), ...b.tail);
        });
        sec.lines = lines;
      } else if (/SKILL|COMPETENC|TECHNOLOG/.test(t)) {
        const ok = (item) => {
          const it = item.trim();
          if (!it) return false;
          if (skills.some((s) => tight(s) === tight(it))) return true;
          return backed(it, null, evidence, skills) && !NOISE.has(lc(it));
        };
        const jdFirst = (a) => a.map((x, i) => ({ x, i, j: core.some((k) => tight(k) === tight(x) || lc(jd).includes(lc(x))) ? 0 : 1 })).sort((p, q) => p.j - q.j || p.i - q.i).map((e) => e.x);
        // Spoken languages and citizenship are not skills: one Languages row.
        const LANG = /^(?:english|french|spanish|german|italian|portuguese|dutch|irish|polish|arabic|hindi|mandarin|chinese|japanese|korean|russian|turkish|swedish|danish|norwegian|finnish|greek|romanian|hungarian|czech|ukrainian|yoruba|igbo|hausa|swahili)\b(?:\s*\([^)]*\))?$|citizen\b/i;
        const langs = [];
        const seen = new Set();
        const uniq = (a) => a.filter((x) => { const k = tight(x); if (seen.has(k)) return false; seen.add(k); return true; });
        let rows = sec.lines.map((l) => {
          const m = /^(\s*[^:]{2,40}):\s*(.+)$/.exec(l);
          if (m && /^\s*languages?\b/i.test(m[1])) { m[2].split(/\s*,\s*/).forEach((x) => langs.push(x.trim())); return null; }
          if (!m) {
            // A row with no label: the same filter, item by item.
            if (!/,/.test(l)) return l.trim() ? { l } : null;
            const parts = l.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
            const kept = [];
            parts.forEach((x) => {
              x.split(/\s+-\s+/).forEach((y) => { if (LANG.test(y.trim())) langs.push(y.trim()); else if (ok(y)) kept.push(y.trim()); });
            });
            const items = uniq(jdFirst(kept));
            return items.length ? { l: 'Other: ' + items.join(', ') } : null;
          }
          const items = uniq(jdFirst(m[2].split(/\s*,\s*/).filter((x) => !LANG.test(x.trim()) && ok(x))));
          return items.length ? { l: m[1] + ': ' + items.join(', '), hits: items.filter((x) => lc(jd).includes(lc(x))).length } : null;
        }).filter(Boolean);
        const present = lc(rows.map((r) => r.l).join(' '));
        const lead = backedTerms.filter((k) => !SOFT.has(k) && !present.includes(lc(k)));
        if (lead.length) {
          const at = rows.findIndex((r) => r.l.trim());
          rows.splice(Math.max(0, at), 0, { l: 'Core: ' + lead.join(', ') });
        }
        // One Core row, and unlabelled items sorted into named rows by kind
        // (Programming, Cloud & DevOps, Data & ML, Professional), joined to a
        // row of that name when the CV already has one.
        const LABEL = { 'Machine Learning': 'Data & ML', 'Analytics & Reporting': 'Data & ML', 'Data Engineering': 'Data & ML', 'Domain Expertise': 'Professional', 'Soft Skills': 'Professional' };
        const coreItems = [];
        rows = rows.filter((r) => { const m = /^Core: (.+)$/.exec(r.l); if (!m) return true; m[1].split(/\s*,\s*/).forEach((x) => { if (!coreItems.some((c) => tight(c) === tight(x))) coreItems.push(x); }); return false; });
        const oi = rows.findIndex((r) => /^Other: /.test(r.l));
        if (oi >= 0) {
          const items = rows[oi].l.replace(/^Other: /, '').split(/\s*,\s*/);
          rows.splice(oi, 1);
          const byLabel = new Map();
          items.forEach((x) => {
            const kx = K(); let c = (kx && kx.categoryOf && kx.categoryOf(x)) || 'Tools';
            if (c === 'Tools' && /team|agile|scrum|planning|management|leadership|mentor|communication|stakeholder/i.test(x)) c = 'Domain Expertise';
            if (c === 'Tools' && /spark|tensor|presto|pandas|kafka|airflow|dbt|snowflake|bigquery|hadoop|hive|flink/i.test(x)) c = 'Machine Learning';
            const lab = LABEL[c] || c;
            if (!byLabel.has(lab)) byLabel.set(lab, []);
            byLabel.get(lab).push(x);
          });
          const order = ['Programming', 'Cloud & DevOps', 'Data & ML', 'Tools', 'Professional'];
          [...byLabel.keys()].sort((x, y) => (order.indexOf(x) + 1 || 9) - (order.indexOf(y) + 1 || 9)).forEach((lab) => {
            const at = rows.findIndex((r) => r.l.startsWith(lab + ': '));
            if (at >= 0) rows[at].l += ', ' + byLabel.get(lab).join(', ');
            else rows.push({ l: lab + ': ' + byLabel.get(lab).join(', ') });
          });
        }
        if (coreItems.length) rows.unshift({ l: 'Core: ' + coreItems.join(', ') });
        // A row of ways of working ("Tools: Team Building, Agile/Scrum") joins Professional.
        const SOFTROW = /team|agile|scrum|planning|management|leadership|mentor|communication|stakeholder/i;
        const ti = rows.findIndex((r) => /^Tools: /.test(r.l) && r.l.replace(/^Tools: /, '').split(/\s*,\s*/).every((x) => SOFTROW.test(x)));
        if (ti >= 0) {
          const items = rows[ti].l.replace(/^Tools: /, '');
          rows.splice(ti, 1);
          const pi = rows.findIndex((r) => /^Professional: /.test(r.l));
          if (pi >= 0) rows[pi].l += ', ' + items; else rows.push({ l: 'Professional: ' + items });
        }
        // AI Apply's Skills, the version that gets interviews: one plain
        // list under SKILLS, no labels. The job's own backed terms first, then
        // every other skill the posting names, then the rest of the profile.
        const inJd = (x) => { const v = lc(x).trim(); return v.length > 1 && new RegExp('(?:^|[^a-z0-9])' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(lc(jd)); };
        const all = [].concat(...rows.filter((r) => r.l.trim()).map((r) => { const m = /^\s*[^:,]{2,40}:\s*(.+)$/.exec(r.l); return (m ? m[1] : r.l).split(/\s*,\s*/); }));
        // Everything the candidate really has: the profile's own skills and
        // the stacks named under their projects, never anything else.
        skills.forEach((x) => { if (!LANG.test(x.trim())) all.push(x); });
        secs.filter((x) => /PROJECT/i.test(x.title || '')).forEach((x) => x.lines.forEach((l) => {
          const v = l.trim();
          if (!v || BUL.test(l) || /https?:|:\s/.test(v) || (v.match(/,/g) || []).length < 2) return;
          v.split(/\s*,\s*/).forEach((y) => { const z = y.replace(/\s*\([^)]*\)/g, '').trim(); if (z && z.length < 30 && !/^(?:llms?)$/i.test(z)) all.push(z); });
        }));
        const flat = [];
        const seen2 = new Set();
        // "Agile, Scrum, Agile/Scrum" says one thing three times (AVEVA,
        // 6 Dec 2026): a pair is skipped when both halves are listed.
        const pairDup = (v) => { const m = /^([^/]+)\/([^/]+)$/.exec(v); return !!m && [...all, ...coreItems].some((y) => tight(y) === tight(m[1])) && [...all, ...coreItems].some((y) => tight(y) === tight(m[2])); };
        const put = (x) => { const v = String(x || '').trim(); const k = tight(v).replace(/s$/, ''); if (!v || seen2.has(k) || pairDup(v)) return; seen2.add(k); flat.push(v); };
        // Within the job's own terms, the named tools before the practices:
        // "Azure, Audit, Roadmap, Python" led a cloud security CV (Dell,
        // 6 Dec 2026). Order is otherwise kept.
        const PRACTICEK = /^(?:audits?|roadmaps?|governance|compliance|strategy|strategic planning|planning|scalability|reliability|technical debt|technical leadership|people management|team building|mentoring|leadership|stakeholder management|documentation|agile|scrum|agile\/scrum)$/i;
        const toolsFirst = (list) => list.map((x, i) => ({ x, i, p: PRACTICEK.test(String(x).trim()) ? 1 : 0 })).sort((a, b) => a.p - b.p || a.i - b.i).map((e) => e.x);
        toolsFirst(coreItems.concat(all.filter(inJd))).forEach(put);
        // The rest kept together by kind: code, cloud, data and ML, tools,
        // then ways of working last.
        const SOFTK = /team|agile|scrum|planning|management|leadership|mentor|communication|stakeholder|strateg/i;
        const DATAK = /spark|tensor|torch|presto|pandas|kafka|airflow|dbt|snowflake|bigquery|hadoop|hive|flink|etl|mlflow|evidently|learning|nlp|power bi|tableau|llm/i;
        const kind = (x) => {
          if (SOFTK.test(x)) return 5;
          if (DATAK.test(x)) return 3;
          const kx = K(); const c = (kx && kx.categoryOf && kx.categoryOf(x)) || '';
          if (/program|language|frontend|backend|web/i.test(c)) return 1;
          if (/cloud|devops|infra/i.test(c)) return 2;
          if (/machine|data|analytic/i.test(c)) return 3;
          if (/soft|domain/i.test(c)) return 5;
          return 4;
        };
        all.map((x, i) => ({ x, i, k: kind(x) })).sort((a, b) => a.k - b.k || a.i - b.i).forEach((e) => put(e.x));
        rows = flat.length ? [{ l: flat.join(', ') }] : [];
        sec.title = 'SKILLS';
        // Spoken languages in their own section, with the level the CV gives.
        const spoken = [...new Set(langs.map((x) => x.replace(/\s+-\s+.*$/, '').replace(/\(([a-z])/, (m, c) => '(' + c.toUpperCase()).replace(/\s+/g, ' ').trim()))].filter((x) => x && !/citizen/i.test(x));
        if (spoken.length) rows.push({ l: 'Languages: ' + spoken.join(', ') });
        rows.push({ l: '' });
        sec.lines = rows.map((r) => r.l);
      } else if (/SUMMARY|PROFILE|OBJECTIVE/.test(t)) {
        // Written whole, as AI Apply writes it: who, how long and the job's
        // own keywords; the strongest proof of the first keyword; then the
        // hands-on tools this job names and how the work is led.
        const txt = sec.lines.join(' ').replace(/\s+/g, ' ').trim();
        // "Software engineer with 9+ years of experience in software
        // engineering": the job's own name is no skill (PTC, 6 Dec 2026).
        // Nor a practice: "experience in infrastructure as code, CI/CD and
        // roadmap" (Dell, 6 Dec 2026).
        const SAYSNOTHING = /^(?:software engineering|software development|engineering|development|programming|coding|roadmaps?|audits?|governance|compliance|strategy|strategic planning|planning|technical debt|discovery|design reviews)$/i;
        const top = mustFirst(backedTerms.filter((k) => !SOFT.has(k) && !SAYSNOTHING.test(String(k).trim()) && !WAYS.test(String(k).trim())), jd).slice(0, 3).map(prose).map((k) => (k === 'API' ? 'APIs' : k));
        const own = /^((?:[A-Z][a-z]+ )?(?:[A-Za-z]+ ){0,2}(?:engineer|developer|architect|manager|analyst|scientist|consultant|designer|specialist|lead|leader|professional|administrator|officer|nurse|accountant|executive))\b/i.exec(txt);
        const fromRole = roles.length ? String(roles[0].title || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() : '';
        // WHO YOU ARE IS THE JOB YOU HOLD NOW. The written summary opened
        // "Data analyst with 9+ years" on a Senior Data Platform Engineer
        // CV whose current role is Software Engineer at Meta (McKesson,
        // 13 Dec 2026): an old role, picked up from the text, undersold
        // the whole CV. The current title leads; words from the text count
        // only when no current title is known and they name a role held.
        const heldTitle = (n) => roles.some((r) => String(r.title || '').toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').includes(String(n).toLowerCase().replace(/^(?:senior|junior|lead|principal|staff)\s+/, '').trim()));
        const nounRaw = fromRole && fromRole.split(' ').length <= 4 ? fromRole : (own && heldTitle(own[1]) ? own[1] : 'Professional');
        const noun = nounRaw.charAt(0).toUpperCase() + nounRaw.slice(1).toLowerCase().replace(/\bai\b/g, 'AI');
        const starts = roles.map((r) => parseInt(String(r.startDate || r.dateRange || '').match(/(?:19|20)\d{2}/) || 0, 10)).filter(Boolean);
        const yrsCv = /(\d+)\+? years/.exec(txt);
        const years = starts.length ? new Date().getFullYear() - Math.min(...starts) : (yrsCv ? +yrsCv[1] : 0);
        const cos = [];
        roles.forEach((r) => { const c = String(r.company || '').trim(); if (c && !cos.includes(c)) cos.push(c); });
        if (!cos.length) { const at = /, at ([^.]+)\./.exec(txt); if (at) at[1].split(/,\s*|\s+and\s+/).forEach((c) => c && cos.push(c.trim())); }
        const s1 = noun + (years >= 2 ? ' with ' + years + '+ years of experience' : '') + (top.length ? ' in ' + joinAnd(top) : '') + (cos.length ? ', at ' + joinAnd(cos.slice(0, 4)) : '') + '.';
        // The proof: the bullet that best proves the first keyword, as one sentence.
        const pool = [].concat(...roles.map((r) => (r.bullets || []).map(cleanBullet))).filter(Boolean);
        if (!pool.length) secs.forEach((x) => x.lines.forEach((l) => { const m = BUL.exec(l); if (m) pool.push(cleanBullet(m[2])); }));
        const lead = mustFirst(backedTerms.filter((k) => !SOFT.has(k) && !SAYSNOTHING.test(String(k).trim())), jd);
        let proof = '';
        for (const k of lead) {
          const b = pool.find((x) => proves(x.split(/,\s|;\s|\.\s/)[0], k));
          if (b) {
            const m = /^([A-Z][a-z]+)(\s+(?:up|out)\b)?\s+(.*)$/.exec(b);
            proof = m && !/^(?:by|and|the|a|an)$/i.test(m[1]) ? 'Track record includes ' + gerund(m[1]) + (m[2] || '') + ' ' + m[3].replace(/\bthe client\b/, 'a client')
              // One tense: "raising X and adding Y", never "raising X and added Y".
              .replace(/\b(and|then) (?!(?:need|feed|seed|speed|shed|bed|red|breed|proceed|exceed|succeed)\b)([a-z]{3,}ed)\b(?=\s+[a-z])/, (all, c, v) => { try { return c + ' ' + gerund(v.charAt(0).toUpperCase() + v.slice(1)).toLowerCase(); } catch (e) { return all; } })
              // "holding X, wrote Y, and led Z" reads "holding X, writing Y,
              // and leading Z" (Workday, 6 Dec 2026).
              .replace(/(,\s+(?:and\s+)?|\s+and\s+)(wrote|rewrote|led|built|rebuilt|ran|held|made|took|drove|brought|taught|kept|grew|won)\b(?=\s+[a-z])/g, (all, j, v) => j + gerund(v))
              .replace(/(,\s+and\s+)(?!(?:need|feed|seed|speed|shed|bed|red|breed|proceed|exceed|succeed|based)\b)([a-z]{3,}ed)\b(?=\s+[a-z])/g, (all, j, v) => j + gerund(v)) : b;
            break;
          }
        }
        proof = proof.split(/(?<=[a-z0-9)])\.\s+(?=[A-Z])/)[0].replace(/\s*\.?\s*$/, '.');
        const jdl = lc(roleText(jd));
        // "Combines hands-on Java, Mentoring and SaaS delivery with mentoring":
        // a soft skill is never hands-on tech (Workday, 6 Dec 2026).
        // Never a term the first sentence already named ("in … AWS …
        // Combines hands-on Python, AWS and Azure", Dell, 6 Dec 2026).
        const tech = skills.filter((x) => x.length > 1 && !top.some((tp) => lc(tp) === lc(x)) && !SOFT.has(x) && ![...SOFT].some((sv) => lc(sv) === lc(x)) && !/^(?:mentoring|mentorship|leadership|communication|collaboration|stakeholder management)$/i.test(x) && new RegExp('(?:^|[^a-z0-9])' + lc(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(jdl)).slice(0, 3);
        const soft = backedTerms.filter((k) => SOFT.has(k) && !top.includes(prose(k))).slice(0, 3).map(prose);
        const closing = tech.length >= 2 && soft.length ? 'Combines hands-on ' + joinAnd(tech) + ' delivery with ' + joinAnd(soft) + '.' : '';
        const out = top.length ? [s1, proof, closing].filter((x) => x && x !== '.') : [txt];
        sec.lines = [out.join(' '), ''];
      }
    });
    // AI Apply's order: Skills after Education, before Certificates.
    const si = secs.findIndex((x) => /^SKILLS$/.test(x.title || ''));
    const ei = secs.findIndex((x) => /EDUCATION/i.test(x.title || ''));
    if (si >= 0 && ei > si) { const [sk] = secs.splice(si, 1); const e2 = secs.findIndex((x) => /EDUCATION/i.test(x.title || '')); const el = secs[e2].lines; if (el.length && el[el.length - 1].trim()) el.push(''); secs.splice(e2 + 1, 0, sk); }
    let text = proper(join(secs)).replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1').replace(/\n{3,}/g, '\n\n');
    const page = lc(text);
    const covered = core.filter((k) => backed(k, proofOf(k), evidence, skills) && (page.includes(lc(k)) || (proofOf(k) && proofOf(k).test(text))));
    const missing = core.filter((k) => !covered.includes(k));
    return { text, keywords: core, covered, missing, score: core.length ? Math.round(covered.length / core.length * 100) : 0 };
  }

  // A woven bullet back in plain first person, for the letter: "Drove CI/CD
  // and developer productivity by raising X and adding Y" -> "raised X and added Y".
  const ING_PAST = { build: 'built', rewrit: 'rewrote', writ: 'wrote', lead: 'led', run: 'ran', cutt: 'cut', sett: 'set', hold: 'held', mak: 'made', tak: 'took', driv: 'drove', bring: 'brought', teach: 'taught' };
  const pastOf = (g) => { const b = g.replace(/ing$/, ''); if (ING_PAST[b]) return ING_PAST[b]; if (/(.)\1$/.test(b) && !/ll$|ss$|dd$/.test(b)) return b.slice(0, -1) + 'ed'; return /e$/.test(b) ? b + 'd' : b + 'ed'; };
  function unweave(bullet) {
    const m = /^(?:Drove|Strengthened|Advanced|Led|Drive|Strengthen|Advance|Lead)\s+[^,.;]{2,80}?\s+by\s+([a-z]+ing)\b(.*)$/.exec(String(bullet || ''));
    if (!m) return bullet;
    const rest = m[2].replace(/\b(and|, and) ([a-z]+ing)\b/, (m0, j, g) => j + ' ' + pastOf(g));
    const out = pastOf(m[1]) + rest;
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  const api = { roleText, basicAsks, mustFirst, WAYS, strapline, keywords, cleanBullet, weave, unweave, saysItAlready, gerund, tailor };
  global.AiApplyEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
