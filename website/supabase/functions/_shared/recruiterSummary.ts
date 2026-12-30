// @ts-nocheck
// Recruiter composition copied from cv-polish.js at 507a5fa. No CV bullet is edited.
const isHeading = (t) => /^[A-Z][A-Z &/-]{3,}$/.test(t);
const BULLET = /^\s*[-•●▪◦*]\s+/;
  const TITLE_NOUN = '(?:engineer|developer|programmer|analyst|manager|architect|consultant|scientist|designer|administrator|specialist|executive|representative|associate|coordinator|director|officer|adviser|advisor|technician|accountant|recruiter|researcher|tester|owner|strategist|assistant|writer|editor|auditor|planner|buyer|trader|lawyer|solicitor|teacher|nurse|partner|supervisor|agent|clerk)';
  const TITLE_AREA = /^(?:senior|junior|lead|graduate|associate|assistant|software|backend|back-end|frontend|front-end|full|stack|full-stack|web|mobile|ios|android|java|python|data|machine|learning|ml|ai|artificial|intelligence|nlp|deep|cloud|platform|infrastructure|devops|devsecops|site|reliability|security|cyber|cybersecurity|network|systems?|embedded|qa|quality|assurance|test|automation|integration|solutions?|technical|support|customer|success|service|sales|pre-sales|presales|account|key|business|development|product|project|program|programme|delivery|operations|marketing|digital|content|growth|brand|finance|financial|risk|credit|compliance|fraud|investment|research|quantitative|analytics|bi|reporting|database|sql|etl|implementation|onboarding|human|resources|hr|people|talent|acquisition|office|executive|legal|supply|chain|logistics|procurement|ux|ui|graphic|it|information|technology|applications?|release|scrum|and|&|of|commercial|enterprise|regional|general|clinical|healthcare|design)$/i;
  function knownTitle(t) {
    const w = String(t || '').trim().split(/[\s/]+/).filter(Boolean);
    return w.length > 0 && w.length <= 6 && new RegExp('^' + TITLE_NOUN + '$', 'i').test(w[w.length - 1]) && w.slice(0, -1).every((x) => TITLE_AREA.test(x));
  }
  // The years an ad asks for, highest first ("7+ years of software experience").
  function yearsAsked(ad) {
    let top = 0;
    const re = /\b(\d{1,2})\s*(?:\+|plus|or more)?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?\s*)?years?\b([^.\n]{0,80})/gi;
    let m;
    while ((m = re.exec(String(ad || '')))) {
      const near = String(ad).slice(Math.max(0, m.index - 40), m.index) + m[3];
      if (+m[1] <= 15 && /experience|background|track record|working (?:in|with|as)|expertise|hands.on/i.test(near)) top = Math.max(top, +m[1]);
    }
    return top;
  }
  function cvRoles(lines) {
    const roles = []; let on = false, head = [], cur = null;
    const dated = /\s*\b(?:(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4})\s*(?:[-–—]|to)\s*(?:present|current|now|(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4}).*$/i;
    for (const x of lines) {
      const t = x.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|WORK EXPERIENCE|EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { on = true; head = []; cur = null; continue; }
      if (!on || !t) continue;
      if (isHeading(t)) break;
      if (!BULLET.test(x)) {
        // A sentence is never an employer or a title.
        if (t.length > 90 && /[.a-z]$/.test(t) && !/\s\|\s|\t/.test(x) && !dated.test(t)) continue;
        if (cur) { head = []; cur = null; } head.push(x); continue; }
      if (!cur) {
        const hs = head.map((h) => h.replace(dated, '')).filter((h) => h.trim());
        const bar = hs.find((h) => /\s\|\s/.test(h));
        const title = bar ? bar.split('|')[0] : hs[1] || '', co = bar ? bar.split('|')[1] : (hs[0] || '').split('\t')[0];
        const p = /\(([^)]+)\)\s*$/.exec(co.trim());
        cur = { title: title.replace(/\s*\([^)]*\)\s*$/, '').trim(), co: (p ? p[1] : co).replace(/\s+Platforms\b/, '').replace(/,?\s+(?:Inc\.?|plc|LLC|Ltd\.?|Limited|GmbH|S\.?A\.?)\s*$/i, '').trim(), bullets: [], months: 0 };
        // How long, from the dates on its own lines.
        const D = [], now = new Date();
        for (const m of head.join('  ').matchAll(/(?:(\d{1,2})\/|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?\b((?:19|20)\d{2})\b|\b(Present|Current|Now)\b/gi)) {
          D.push(m[4] ? now.getFullYear() * 12 + now.getMonth() + 1 : +m[3] * 12 + (m[1] ? +m[1] : m[2] ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1 : 1));
        }
        if (D.length > 1) cur.months = Math.max(0, D[1] - D[0]);
        roles.push(cur);
      }
      cur.bullets.push(x.replace(/^\s*[-•●▪◦*]\s+/, '').trim());
    }
    return roles;
  }
  const _rrWords = (s) => (String(s || '').toLowerCase().match(/[a-z0-9+#]{3,}/g) || []);
  // How much of one sentence is the other, word for word (0 to 1).
  function copied(a, b) {
    const x = _rrWords(a), y = new Set(_rrWords(b));
    return x.length < 8 ? 0 : x.filter((w) => y.has(w)).length / x.length;
  }
  // "..., delivering 47 services in 11 months and cutting annual cost through
  // right-sizing." → the first result only. The CV keeps the whole of it.
  function firstResult(s) {
    const m = /^(.*,\s+[a-z]+ing\b.*?)(?:,\s+and\s+(?:cut|reduced|improved|increased|saved|ended|raised)|,?\s+and\s+(?:cutting|reducing|saving|improving|increasing|removing|ending|raising))\b([^.]*)\.$/.exec(String(s).trim());
    return m && m[1].split(/\s+/).length >= 12 && !/\d|[A-Z]/.test(m[2]) ? m[1] + '.' : s;
  }
  // One point, said once: the aside in the middle goes, the work and what
  // came of it stay, in your words. The bullet itself keeps all of it.
  const ASIDE = '(?:wrote|introduced|authored|added|built|created|documented|developed)';
  function onePoint(s) {
    const t = String(s)
      .replace(/^([^,]{25,}), including [^,]+, (?=which |and )/, '$1, ')
      .replace(new RegExp('^([^,]{25,}?) and ' + ASIDE + ' [^,]+, (?=(?:taking|cutting|reducing|moving|bringing|saving)\\b)'), '$1, ')
      .replace(new RegExp('^([^,]{25,}), ' + ASIDE + ' [^,]+, and (?=(?:led|cut|closed|reduced)\\b)'), '$1 and ');
    return t.split(/\s+/).length >= 12 ? t : s;
  }
  // Your bullet that fits this ad best, its first result only.
  function bestProof(roles, ad, said, longest, about, head) {
    // A software job is shown by building work, not by an analyst's report.
    const builds = /\b(?:engineer|developer|programmer|architect|SMTS|MTS)\b/i.test(head || '') && !/\b(?:data|analytics|BI|sales|customer|client|reporting)\b/i.test(head || '');
    // What the ad says more than once is what it is about.
    const adw = new Map();
    const one = (w) => (w.length > 4 ? w.replace(/(?<!s)s$/, '') : w);      // services, service
    _rrWords(ad).map(one).forEach((w) => adw.set(w, (adw.get(w) || 0) + 1));
    const PLAIN = /^(?:including|include|which|when|where|what|have|has|had|was|were|are|our|you|your|they|across|through|within|while|both|more|most|other|than|then|test|tests|live|held|delivered|derived|produced|improvements?|use|used|uses|day|days|weeks?|months?|not|can|will|help|ability|every|single|set|using|with|from|the|and|for|their|that|this|into|work|team|teams|years|before|after|over|under|all|its|per|new|one|time|data|role)$/;
    const sells = sellingJob(head);
    const withClients = (t) => sells && /\bpre-?sales\b|\bbids?\b|\bproposals?\b|\bpresent(?:ed|ing)\b[^,]*\b(?:clients?|customers?|CTOs?|executives?)\b/i.test(t);
    let best = null;
    const aiJob = /\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head || '');
    const directAi = /artificial intelligence|machine learning|natural language|\bmodels?\b|speech analysis/i;
    const hasDirectAi = aiJob && roles.some((r) => r.bullets.some((b) => directAi.test(b)));
    const finance = /treasury|finance|financial|credit risk|accounting/i.test(head || '');
    const financeWork = /credit risk|regulatory|IFRS|financial|treasury|accounting/i;
    const hasFinanceWork = finance && roles.some((r) => r.bullets.some((b) => financeWork.test(b)));
    roles.forEach((r, ri) => r.bullets.forEach((b, bi) => {
      if (hasDirectAi && !directAi.test(b)) return;
      if (hasFinanceWork && !financeWork.test(b)) return;
      if (!r.co || said.some((s) => /^At /.test(s) && copied(b, s) > 0.6) || /\.\s+[A-Z]/.test(b)) return;
      if (!/^(?:[A-Z][a-z]+ed|Built|Rebuilt|Led|Cut|Rewrote|Held|Set|Ran|Wrote|Won|Grew)\b/.test(b)) return;
      const first1 = firstResult(b.replace(/[.;\s]+$/, '').replace(sells ? /\s*\([^)]*\)$/ : /\s*\([^)]*[,\/][^)]*\)$/, '') + '.');
    const short = about ? onePoint(first1) : first1;
      if (short.split(/\s+/).length > longest) return;
      const hit = Array.from(new Set(_rrWords(short).filter((w) => !PLAIN.test(w)).map(one))).filter((w) => adw.has(w) && !PLAIN.test(w)).reduce((n, w) => n + Math.min(3, adw.get(w)), 0);
      const score = hit + (/\d/.test(short) ? 3 : 0) - (/^(?:Mentored|Trained|Chaired|Presented|Attended)\b/.test(short) ? 15 : 0) - (/pre-?sales/i.test(short) && !sells && !/pre-?sales|\bsales\b|\bbids?\b|proposals?\b/i.test((head || '') + ' ' + ad) ? 10 : 0) - ri * 0.5 - (about && short.split(/\s+/).length > 32 ? 6 : 0)
        // A number that measures something: "47 services in 11 months", "to 3".
        + (about && /\b(?:from|to|in|by|every|under)\s+(?:a release every\s+)?\d|\d+\s*%|\d[\d,.]*[kmb]?\s+(?:services|users|requests|hours|days|weeks|months)/i.test(short) ? 3 : 0)
        // It shows one of the skill areas the summary has just named.
        + (about || []).reduce((n, re, k) => n + (re.test(short) ? ([8, 4, 2, 1, 1][k] || 0) : 0), 0)
        // An AI job wants AI work, a security job security work.
        + ((/\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head || '') && /\bAI\b|artificial intelligence|natural language|PyTorch|TensorFlow(?!\.js)|machine learning/i.test(short.split(',')[0]))
          || (/front-?end|full[- ]?stack|\bUI\b/i.test(head || '') && /\bReact\b/.test(short.split(',')[0])) || (/\bsecurity\b/i.test(head || '') && /security|access control/i.test(short)) ? (/\bmodels?\b|PyTorch/.test(short.split(',')[0]) ? 18 : 12) : 0)
        // An account, sales or customer success job is shown by work done with clients,
        // not by Terraform modules a client runs (Customer Success Manager, 30 Dec 2026).
        + (withClients(short) ? 25 : 0)
        - (builds && /\banalyst\b/i.test(r.title) ? 10 : 0);
      if ((hit > 0 || withClients(short)) && (!best || score > best.score)) best = { score, text: 'At ' + r.co + ', ' + (/^[A-Z][a-z]/.test(short) ? short.charAt(0).toLowerCase() : short.charAt(0)) + short.slice(1) };
    }));
    return best;
  }

  // ── THE SUMMARY AS A RECRUITER SCANS IT (25 Dec 2026) ──────────────────
  // "Developer might be better as it can work for all roles ... not to start
  // with the job title tailoring to, but you can end with the job title":
  // who you are, what you can do, the tools and languages, one result, and
  // the job. Every word of it is on the CV or the profile already.
  // [what it is called, how an ad says it, what on your side shows it]
  const SELLING = /\b(?:sales|pre-?sales|account|business development|customer success|client (?:partner|director|manager|executive|success|relationship)|partnerships?)\b/i;
  const sellingJob = (head) => SELLING.test(head || '') && !/\b(?:developer|programmer|software|back-?end|front-?end|full[- ]?stack|data (?:engineer|scientist|analyst)|machine learning)\b/i.test(head || '');
  const SUM_AREAS = [
    ['backend services', /\bback-?end\b|server-side/gi, /\bback-?end\b/i],
    ['REST APIs', /\bREST(?:ful)?\b|\bAPIs?\b/g, /\bREST\b|\bAPIs?\b|FastAPI|GraphQL/],
    ['microservices', /micro-?services?/gi, /micro-?services?/i],
    ['distributed systems', /distributed (?:systems?|computing)|large-scale|high-scale|at scale/gi, /distributed systems?|micro-?services|billions of requests/i],
    ['cloud infrastructure', /\bcloud\b|\bAWS\b|\bAzure\b|\bGCP\b|infrastructure/gi, /\bAWS\b|\bAzure\b|Terraform/],
    ['CI/CD', /CI\/CD|continuous (?:integration|delivery|deployment)|deployment pipelines?/gi, /CI\/CD|GitHub Actions|Jenkins/],
    ['incident response', /on-?call|incident|production support|tier-?0/gi, /on-?call|incident response/i],
    ['production monitoring', /monitoring|observability|reliability|\bSLOs?\b/gi, /Prometheus|Grafana|Datadog|monitoring/i],
    ['machine learning', /machine learning|\bML\b|\bAI models?\b|deep learning/gi, /PyTorch|TensorFlow|machine learning|AI model/i],
    ['large language models', /\bLLMs?\b|language models?|generative AI|\bRAG\b/gi, /\bLLMs?\b|language model/i],
    ['natural language processing', /\bNLP\b|natural language/gi, /\bNLP\b|natural language processing/i],
    ['data pipelines', /data pipelines?|\bETL\b|\bELT\b|data engineering|data warehous|data lakehouse|streaming (?:pipelines?|infrastructure)|Apache Spark/gi, /PySpark|Airflow|\bETL\b|data pipelines?/i],
    ['data analysis', /data analy|analytics|analy[sz]e data|analytical/gi, /\banalys[ie]s\b|\banalyst\b/i],
    ['reporting dashboards', /dashboards?|reporting|business intelligence|data visuali[sz]ation/gi, /Power BI|Tableau|dashboard|reporting/i],
    ['credit risk analysis', /credit risk|\brisk (?:analysis|management|model)/gi, /credit risk/i],
    ['regulatory reporting', /regulat(?:ory|ion)/gi, /regulatory/i],
    ['security architecture', /security architect|information security|cyber ?security|access control|ISO 27001/gi, /security architecture|access control/i],
    ['solution architecture', /solutions? (?:architect|design)|architecture/gi, /solutions? architect|architecture/i],
    ['technical pre-sales', /\bpre-?sales\b|\bsales\b|\bproposals?\b|\bRFPs?\b|\bdemos?\b/gi, /pre-?sales/i],
    ['stakeholder management', /\bclients?\b|customer-facing|stakeholders?/gi, /\bclients?\b|\bstakeholders?\b/i],
    ['web front ends', /front-?end|full[- ]?stack|user interfaces?|web (?:applications?|experiences?)/gi, /\bReact\b|front-?end/i],
    ['product management', /product (?:management|roadmap|owner|strategy)|roadmaps?/gi, /product manager|product owner/i],
    ['automated testing', /test automation|automated test\w*|unit test\w*/gi, /pytest|automated test/i],
    ['Agile delivery', /\bagile\b|\bscrum\b/gi, /\bagile\b|\bscrum\b/i],
    ['mentoring engineers', /mentor\w*|coaching/gi, /mentored \d* ?(?:junior )?engineers?/i],
  ];
  // "Go" is the language only where the ad writes it as one: "Go-to-market",
  // "go above and beyond" and "press go" are not it.
  const GO_NAMED = /\b[Gg][Oo][Ll][Aa][Nn][Gg]\b|(?:[,/(&+•|:]|^\s*-|\b(?:and|or|in|with|using|like|as|of|both|preferably))\s*\bG[oO]\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)|\bG[oO]\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)(?=\s*[,/)&+;|]|-based\b|\s+(?:and|or)\s+[A-Z]|\s+(?:services?|micro-?services?|developers?|engineers?|programming|language|experience|code(?:base)?|back-?end|modules?|\d))|[,/(]\s*go\s*[,/)]|\bin go\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)|^\s*G[oO]\s*$/m;
  const SUM_LANG = /^(?:Python|Java|Go|Golang|SQL|C|C\+\+|C#|TypeScript|JavaScript|Scala|Kotlin|Ruby|Rust|PHP|Swift|R|Bash|Perl|MATLAB|Dart|Elixir)$/;
  const SUM_NOT_TOOL = /^(?:pre-?sales|customer-facing|agile.*|scrum|saas|paas|iaas|rest(?:ful)?(?: apis?)?|apis?|etl|elt|nlp|ci\/cd|micro-?services|cloud.*|public cloud|ai\b.*|ml|machine learning|deep learning|llms?.*|crm|html|css|.*\b(?:skills?|systems?|infrastructure|structures|patterns|algorithms|management|communication|development|security|analysis|analytics|design|testing|automation|orchestration|success|services?|networking|engineering|monitoring|modell?ing|visuali[sz]ation|warehousing|delivery|reporting))$/i;
  const listAnd = (x) => (x.length > 1 && x.some((t) => / and /.test(t)) ? x.slice(0, -1).join(', ') + ', and ' + x[x.length - 1] : x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0] || '');
  function degreeWords(lines) {
    const st = lines.findIndex((x) => /^EDUCATION\b/i.test(x.trim()));
    if (st === -1) return '';
    const E = [];
    for (let n = st + 1; n < lines.length && !isHeading(lines[n].trim()); n++) if (lines[n].trim()) E.push(lines[n].trim());
    const KIND = [[/\b(?:PhD|Ph\.D\.?|Doctor(?:ate)?)\b/i, 'a PhD'], [/\bMBA\b/, 'an MBA'], [/\b(?:Master(?:'?s)?|MSc|M\.Sc\.?|MEng|MPhil)\b/i, 'a Master\'s'], [/\b(?:Bachelor(?:'?s)?|BSc|B\.Sc\.?|BEng)\b/i, 'a Bachelor\'s']];
    const SCHOOL = /\b(?:University|College|Institute|School|Polytechnic)\b/;
    const clean = (t) => t.replace(/\t.*$/, '').replace(/[,|]?\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}.*$/, '').replace(/[\s|,·]+$/, '').trim();
    for (const [re, word] of KIND) {
      const n = E.findIndex((x) => re.test(x));
      if (n === -1) continue;
      const parts = E[n].split(/\s*\|\s*|\t+/).map(clean).filter(Boolean);
      const deg = parts.find((x) => re.test(x)) || '';
      const f = /\bin\s+([A-Z][^|(]{2,70})/.exec(deg) || /\b(?:MSc|BSc|MEng|BEng|PhD)\)?,?\s+([A-Z][^|(]{2,70})/.exec(deg);
      const school = parts.find((x) => x !== deg && SCHOOL.test(x))
        || [E[n - 1], E[n + 1]].filter((x) => x && SCHOOL.test(x) && !KIND.some((k) => k[0].test(x))).map((x) => clean(x.split(/\t|\s\|\s/)[0]))[0] || '';
      return word + (f && word !== 'an MBA' ? ' in ' + clean(f[1]) : '') + (school ? ' from ' + school : '');
    }
    return '';
  }
  function composeSummary(lines, roles, ad, o) {
    if (!ad || !roles.length) return '';
    const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    const yr = /\b(\d{1,2})\+ years/.exec(lines[si + 1] || '');
    if (!yr) return '';
    const bul = roles.reduce((x, r) => x.concat(r.bullets), []).join('\n');
    // The job, as the headline prints it: what it names comes first.
    const head = lines.slice(1, Math.max(1, si)).map((x) => x.trim()).find((x) => x && !/[@|]|\d{4}|https?:|\.com|\+\d/.test(x) && x.length <= 160) || '';
    // Your skills as the CV lists them (spoken languages are another section).
    const items = []; let sec = '';
    lines.forEach((x) => {
      if (isHeading(x.trim())) { sec = x.trim(); return; }
      const m = /SKILLS/i.test(sec) && /^[^:]{3,60}:\s*(.+)$/.exec(x);
      if (m) m[1].split(/\s*,\s*/).forEach((t) => { if (t.trim() && items.indexOf(t.trim()) === -1) items.push(t.trim()); });
    });
    const at = (s, w) => { const m = new RegExp('(^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])', /^(?:Go|R|C|Rust|Swift|Dart)$/.test(w) ? '' : 'i').exec(s); return m ? m.index : -1; };
    const mine = items.filter((t) => !o.profileText || at(bul, t) !== -1 || at(o.profileText, t) !== -1);
    // Go is one piece of deployment tooling on this CV: named here only when
    // the ad asks for it, never to fill the row (Toast, DOCOsoft and Zinc,
    // 27 Dec 2026).
    const isGo = (t) => /^go(?:lang)?$/i.test(t);
    // C++ fills the row only where the ad wants a typed, object-oriented
    // language ("Python, C++, Terraform" for an Azure platform job).
    const noFill = (t) => t === 'C++' && !/object[- ]oriented|strongly[- ]typed|statically[- ]typed|systems programming|low[- ]latency/i.test(ad);
    const inAd = (t) => (isGo(t) ? ad.search(GO_NAMED) : at(ad, t));
    const order = (x) => x.map((t) => [t, inAd(t)]).filter((p) => p[1] !== -1).sort((p, q) => p[1] - q[1]).map((p) => p[0]);
    // "Skilled in" is for what your bullets show: the ad's own first, then
    // your others, so it is never one word long. What only your profile
    // names stays in Skills.
    // Your projects count as well as your jobs; EKS is Kubernetes.
    let part = '';
    const work = lines.filter((x) => { if (isHeading(x.trim())) { part = x.trim(); return false; } return /EXPERIENCE|EMPLOYMENT|PROJECTS?/i.test(part); }).join('\n');
    const shown = (t) => at(work, t) !== -1 || (/^Kubernetes$/i.test(t) && /\b(?:EKS|AKS|GKE)\b/.test(work));
    const pick = (x, min, max) => { const y = order(x.filter(shown)).slice(0, max); for (const t of x) if (y.length < min && y.indexOf(t) === -1 && !isGo(t) && !noFill(t) && shown(t)) y.push(t); return y; };
    const isTool = (t) => !SUM_LANG.test(t) && /^[A-Za-z]/.test(t) && /[A-Z]/.test(t) && t.split(' ').length <= 3 && !SUM_NOT_TOOL.test(t);
    const codeAd = mine.some((t) => SUM_LANG.test(t) && inAd(t) !== -1) || /\b(?:software|developer|programming|coding|back-?end|front-?end)\b/i.test(ad);
    const langs = pick(mine.filter((t) => SUM_LANG.test(t)), !codeAd ? 0 : /\b(?:data|analyst|analytics|BI|reporting)\b/i.test(head) ? 2 : 3, 5);
    // What fills the row when the ad names fewer than three: tools of this
    // kind of job first, web tools last ("React, GraphQL and FastAPI" for a
    // pre-sales architect and a data engineer, 25 Dec 2026).
    const near = /\b(?:data|analyst|analytics|BI|reporting)\b/i.test(head) ? /^(?:Apache )?(?:Airflow|Spark|PySpark|Presto|Snowflake|Power BI|Tableau|SQL Server|dbt|BigQuery|Redshift)$/i
      : /\b(?:AI|machine learning|ML|NLP|LLM)\b/i.test(head) ? /^(?:PyTorch|TensorFlow|NLTK|MLflow|LangChain|AWS|Kubernetes|Docker)$/i : /^(?:AWS|Microsoft Azure|Azure|GCP|Kubernetes|Docker|Terraform|Helm)$/i;
    const web = /front-?end|full[- ]?stack|\bUI\b|\bweb\b/i.test(head) ? 0 : 2;
    const rank = (t) => (near.test(t) ? 0 : /^(?:React|GraphQL|Next\.js|Node\.js|Angular|Vue(?:\.js)?|FastAPI|Express)$/i.test(t) ? web : 1);
    const toolList = mine.filter(isTool).map((t, n) => ({ t, n })).sort((a, b) => rank(a.t) - rank(b.t) || a.n - b.n).map((z) => z.t);
    const tools = pick(toolList, 3, 6);
    // Up to six tools, never a minimum that hides a valid evidence summary.
    const own = [bul, items.join('\n'), roles.map((r) => r.title).join('\n')].join('\n');
    // The job title decides first (Figma "AI Engineer", Ramp "Software
    // Engineer, Security, Cloud", 25 Dec 2026): an AI job is about machine
    // learning whatever else its ad mentions, and "work with product
    // managers" does not make an engineer one.
    const titleArea = (t) => (/\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head) && t === 'machine learning')
      || (/\bsecurity\b/i.test(head) && t === 'security architecture') ? 12 : 0;
    const offTitle = (t) => t === 'product management' && !/\bproduct\b/i.test(head);
    const top = SUM_AREAS.map((x, n) => ({ t: x[0], n, hit: x[2].test(own) && !offTitle(x[0]) ? titleArea(x[0]) + (ad.match(x[1]) || []).length + 4 * (head.match(x[1]) || []).length
        + (x[0] === 'technical pre-sales' && /\b(?:sales|account|pre-?sales)\b/i.test(head) ? 8 : 0) : 0 }))
      .filter((x) => x.hit).sort((p, q) => q.hit - p.hit || p.n - q.n).slice(0, 5);
    const about = top.map((x) => SUM_AREAS[x.n][2]);
    const code = roles.some((r) => /\b(?:engineer|developer|programmer|architect)\b/i.test(r.title));
    const known = roles.find((r) => knownTitle(r.title));
    // An architect job reads the architect title held, not "Developer" (GE Vernova, 29 Dec 2026).
    const arch = /\barchitect\b/i.test(head) ? roles.find((r) => /^(?:(?:Senior|Lead|Principal) )?(?:Solutions?|Cloud|Data|Software|Enterprise|Technical|Security|Integration) Architect$/i.test(String(r.title || '').trim())) : undefined;
    // An account or sales job reads the title that met clients and wrote bids, and
    // leads with that work (Major Account Manager, 30 Dec 2026).
    const selling = sellingJob(head);
    const client = selling ? roles.find((r) => /^(?:(?:Senior|Lead|Principal) )?(?:(?:Solutions?|Enterprise|Technical|Pre-?sales) (?:Architect|Consultant|Engineer)|(?:Sales|Account|Customer Success|Client)\b.*)$/i.test(String(r.title || '').trim())) : undefined;
    const who = arch ? String(arch.title).trim() : client ? String(client.title).trim() : code ? 'Developer' : known ? known.title : '';
    if (!who) return '';
    // "Best X: data, cloud and AI" (25 Dec 2026): what "Developer" alone
    // leaves out. Each only when a job held, or the degree, shows it; the
    // job's own field comes first.
    const eduAt = lines.findIndex((x) => /^EDUCATION\b/i.test(x.trim()));
    const edu = eduAt === -1 ? '' : lines.slice(eduAt, eduAt + 8).join('\n');
    const titled = (re) => roles.some((r) => re.test(r.title));
    const FIELD = {
      data: titled(/\b(?:analyst|data|analytics)\b/i) || /PySpark|Airflow|data pipelines?|Power BI|Tableau/.test(bul),
      cloud: /\b(?:AWS|Azure|GCP|Google Cloud|Terraform|EKS)\b/.test(bul),
      AI: /\bAI\b|machine learning|PyTorch|TensorFlow|\bNLP\b/i.test(bul) || /artificial intelligence|machine learning/i.test(edu),
      'client consulting': /\bclients?\b/i.test(bul) && (titled(/architect|consultant|pre-?sales/i) || /pre-?sales/i.test(bul)),
    };
    const first3 = client ? ['client consulting', 'cloud', 'data', 'AI'] : /\b(?:sales|account|customer|client|consultant|consulting|solutions? engineer|pre-?sales|success)\b/i.test(head) ? ['cloud', 'data', 'client consulting', 'AI']
      : /\b(?:AI|artificial intelligence|machine learning|ML|NLP|LLM|deep learning|data scientist)\b/i.test(head) ? ['AI', 'data', 'cloud']
      : /\b(?:data|analyst|analytics|BI|business intelligence|reporting|database|SQL|ETL)\b/i.test(head) ? ['data', 'cloud', 'AI'] : ['cloud', 'data', 'AI'];
    const fields = first3.filter((f) => FIELD[f]).slice(0, 3);
    // The employers you were at longest, in the CV's own order.
    const cos = [];
    roles.forEach((r) => { const c0 = cos.find((c) => c.co === r.co); if (c0) c0.n += r.months; else if (r.co) cos.push({ co: r.co, n: r.months, k: cos.length }); });
    const at3 = cos.slice().sort((p, q) => q.n - p.n || p.k - q.k).slice(0, 3).sort((p, q) => p.k - q.k).map((c) => c.co);
    const span = yr[1] + '+ years ' + (at3.length ? 'at ' + listAnd(at3) : 'of experience');
    const out = [who + ' with ' + (fields.length > 1 ? 'a strong background in ' + listAnd(fields) + ', and ' + span : span) + '.'];
    // The ad's two main skills your work shows, in the words recruiters search
    // for, and the tools. ("Cloud" is said already.)
    const two = top.map((x) => x.t).filter((t) => !(t === 'cloud infrastructure' && fields.indexOf('cloud') !== -1)).slice(0, 2);
    const kit = listAnd(langs.slice(0, 3).concat(tools).slice(0, 6));
    if (two.length) out.push('Skilled in ' + listAnd(two) + (kit ? ', with ' + kit : '') + '.');
    else if (kit) out.push('Works with ' + kit + '.');
    const p = bestProof(roles, ad, out, o.proof || 36, about, head);
    if (p) out.push(p.text);
    // The credential, and a spoken language when the ad asks for one you have.
    // Written short: "MSc in AI and Machine Learning, Imperial College London".
    const deg = degreeWords(lines).replace(/^an? /, '').replace(/^Master's(?= in )/, () => (/\bMSc\b/.test(edu) ? 'MSc' : 'Master\'s')).replace(/^Bachelor's(?= in )/, () => (/\bBSc\b/.test(edu) ? 'BSc' : 'Bachelor\'s'))
      .replace(/\bArtificial Intelligence\b/, 'AI').replace(/ from (?=[A-Z])/, ', ');
    if (deg) out.push(deg + '.');
    let ls = '';
    const spoken = [];
    lines.forEach((x) => {
      if (isHeading(x.trim())) { ls = x.trim(); return; }
      if (/^LANGUAGES$/i.test(ls)) for (const m of x.matchAll(/\b([A-Z][a-z]{3,11})\s*\((Native|Fluent|Advanced|Professional|Bilingual)[^)]*\)/g)) if (m[1] !== 'English' && new RegExp('\\b' + m[1] + '\\b').test(ad)) spoken.push(m[1] + ' (' + m[2].toLowerCase() + ')');
    });
    if (spoken.length) out.push('Speaks ' + listAnd(spoken) + '.');
    // The job, last.
    if (head) out.push('Aiming to apply this expertise to the ' + head.replace(/\s+(?:role|position)$/i, '') + ' role' + (o.company ? ' at ' + String(o.company).trim().replace(/\.$/, '') : '') + '.');
    return out.join(' ');
  }


export function composeRecruiterSummary(cv: string, ad: string, company = "", profileText = "", supportedYears = 7): string {
  const lines = String(cv).split("\n");
  const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
  if (si < 0) return "";
  const asked = yearsAsked(ad);
  const years = Math.min(supportedYears, Math.max(7, asked));
  lines[si + 1] = `${Math.max(0, years)}+ years`;
  const summary = composeSummary(lines, cvRoles(lines), ad, { company, profileText, proof: 36 });
  return supportedYears ? summary : summary.replace(/0\+ years of experience/, "experience").replace(/0\+ years /, "experience ");
}
export function recruiterSummaryFaults(summary: string): string[] {
  if (!summary.trim()) return ["empty"];
  const faults: string[] = [];
  if (!/^.+ with (?:a strong background in .+, and )?(?:\d+\+ years|experience) (?:at [^.]+\.|of experience\.)/.test(summary)) faults.push("no recruiter opener");
  if (!/ (?:Skilled in|Works with) /.test(summary)) faults.push("no evidenced skills");
  if (!/ At [^,]+, /.test(summary)) faults.push("no proof sentence");
  if (!/ Aiming to apply this expertise to the .+ role(?: at .+)?\.$/.test(summary)) faults.push("no target closing");
  return faults;
}
