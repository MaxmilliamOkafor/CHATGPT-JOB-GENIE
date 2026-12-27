/**
 * Job Genie - What your jobs prove, and the true lines you add.
 *
 * Fifteen live ads (25 Dec 2026): tailoring barely moved the match,
 * because a skill that is only listed convinces nobody and no wording
 * can prove work a CV never mentions. Two things do move it: choosing
 * jobs your bullets already prove, and writing down real work you left out.
 *
 *   read(ad, profile, job)  what the ad asks for, split into proved in a
 *                           job, and not shown in any job, plus what no CV
 *                           gets past (years, where you live, certificates).
 *   parse / addTo / ensure  your own lines, "Meta: Used Copilot to ...",
 *                           kept under that job when the ad asks for it.
 *
 * Nothing is ever written for you. globalThis.RealWork
 */
(function (root) {
  'use strict';
  // [name, what an ad or a bullet writes, group whose members can stand in]
  const SKILLS = [
    ['AI coding tools', /\b(?:GitHub Copilot|Copilot|Claude Code|Cursor\b(?! position)|AI[- ](?:coding|development) (?:tools?|assistants?|agents?)|coding (?:assistants?|agents?)|AI[- ]assisted (?:development|coding|engineering))/, ''],
    ['AI agents', /\bagentic\b|\bAI agents?\b|multi-agent/i, ''], ['LLMs', /\bLLMs?\b|large language models?|generative AI|\bGenAI\b/i, ''], ['RAG', /\bRAG\b|retrieval[- ]augmented/i, ''],
    ['machine learning', /machine learning|\bML\b|PyTorch|TensorFlow|ranking model/i, ''], ['NLP', /\bNLP\b|natural language processing/i, ''],
    ['Python', /\bPython\b/, 'lang'], ['Java', /\bJava\b/, 'lang'], ['Kotlin', /\bKotlin\b/, 'lang'], ['Scala', /\bScala\b/, 'lang'], ['Go', /\bGolang\b|\bGo\b(?=\s*(?:[,/)]|and\b|or\b|services?\b|developer|programming)|-based)|(?:,|\/|or|and|in) Go\b(?=[\s,./)])(?! to\b| live\b| beyond\b)/, 'lang'],
    ['Rust', /\bRust\b/, 'lang'], ['C++', /C\+\+/, 'lang'], ['C# or .NET', /C#|\.NET\b/, 'lang'], ['Ruby', /\bRuby\b/, 'lang'], ['TypeScript', /TypeScript/, 'lang'], ['Node.js', /\bNode\.?js\b/i, 'lang'],
    ['React', /\bReact\b/, 'web'], ['Angular or Vue', /\bAngular\b|\bVue\b/, 'web'], ['GraphQL', /GraphQL/, ''],
    ['SQL', /\bSQL\b/, 'db'], ['PostgreSQL', /Postgres/i, 'db'], ['MongoDB or NoSQL', /\bMongoDB\b|\bNoSQL\b/, 'db'],
    ['Spark', /\bSpark\b|PySpark/, ''], ['Airflow', /Airflow/, ''], ['Kafka or streaming', /\bKafka\b|\bFlink\b|\bKinesis\b/, ''], ['Snowflake', /\bSnowflake\b/, 'wh'], ['Databricks', /\bDatabricks\b/, 'wh'], ['BigQuery or Redshift', /\bBigQuery\b|\bRedshift\b/, 'wh'], ['dbt', /\bdbt\b/, ''],
    ['AWS', /\bAWS\b|Amazon Web Services/, 'cloud'], ['Google Cloud', /\bGCP\b|Google Cloud/, 'cloud'], ['Azure', /\bAzure\b/, 'cloud'],
    ['Kubernetes', /Kubernetes|\bEKS\b|\bk8s\b/i, ''], ['Terraform', /Terraform|infrastructure[- ]as[- ]code/i, ''], ['CI/CD', /CI\s?\/\s?CD|GitHub Actions|ArgoCD|Jenkins|continuous (?:integration|delivery|deployment)/i, ''],
    ['monitoring', /Prometheus|Grafana|Datadog|observability|monitoring and alerting/i, ''], ['on-call', /\bon-call\b|incident (?:response|management)/i, ''], ['automated testing', /automated test|\bpytest\b|unit test|test automation|test coverage/i, ''],
    ['microservices', /micro-?services/i, ''], ['security', /ISO 27001|access control|security architecture|\bSOC 2\b/i, ''], ['architecture', /system design|architecture|design documents/i, ''],
    ['payments or billing', /\bpayments?\b|\bbilling\b/i, ''], ['fraud or AML', /\bfraud\b|anti-money|\bAML\b|financial crime/i, ''], ['credit risk', /credit risk|\bIFRS\b/i, ''], ['advertising', /\bad[- ]?tech\b|\badvertis|\bads (?:platform|delivery|ranking)/i, ''], ['healthcare', /\bHIPAA\b|clinical|healthcare/i, ''],
    ['dashboards', /Tableau|Power BI|\bLooker\b/, 'bi'], ['A/B testing', /A\/B test|experimentation|live test/i, ''], ['pre-sales', /\bpre-?sales\b/i, ''], ['Salesforce', /\bSalesforce\b/, ''], ['mentoring', /\bmentor/i, ''],
  ];
  const str = (v) => String(v == null ? '' : v);
  const fold = (v) => str(v).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
  const roles = (p) => { const q = p || {}; return [].concat(q.professional_experience || q.professionalExperience || q.work_experience || []).filter((e) => e && typeof e === 'object'); };
  const bulletsOf = (e) => { const b = e.bullets || e.achievements || e.responsibilities || e.description || []; return (Array.isArray(b) ? b : str(b).split(/\n+/)).map((x) => (x && typeof x === 'object' ? str(x.text || x.description) : str(x))).filter((x) => x.trim()); };
  const sentences = (t) => str(t).split(/\n+|(?<=[.!?;])\s+/).map((s) => s.trim()).filter(Boolean);
  const skillsIn = (t) => SKILLS.filter((s) => s[1].test(str(t))).map((s) => s[0]);

  // "Meta: Used GitHub Copilot to ..." One line each; anything else is ignored.
  function parse(raw) {
    const out = [];
    for (const line of str(raw).split(/\r?\n/)) {
      const m = /^\s*([^:]{2,80}?)\s*:\s*(\S.{19,400}?)\s*$/.exec(line);
      if (!m) continue;
      let text = m[2].replace(/^[-•*]\s*/, '').replace(/^I (?=[a-z])/, '');
      text = text.charAt(0).toUpperCase() + text.slice(1).replace(/([^.!?])$/, '$1.');
      out.push({ company: m[1].trim(), text });
    }
    return out;
  }
  // The lines this ad has a use for. One naming no skill known here always counts.
  function wanted(lines, ad) {
    return (lines || []).filter((l) => { const k = skillsIn(l.text); return !k.length || !ad || k.some((n) => SKILLS.find((s) => s[0] === n)[1].test(ad)); });
  }
  const sameCo = (a, b) => { const x = fold(a), y = fold(b); return !!x && !!y && (x === y || (x + ' ').indexOf(y + ' ') === 0 || (y + ' ').indexOf(x + ' ') === 0); };
  const near = (a, b) => { const x = new Set(fold(a).split(' ').filter((w) => w.length > 2)), y = fold(b).split(' ').filter((w) => w.length > 2); return y.length > 0 && y.filter((w) => x.has(w)).length / y.length >= 0.7; };

  /** The profile with your own lines under their jobs. The profile given is not changed. */
  function addTo(profile, raw, ad) {
    const lines = wanted(parse(raw), ad);
    const list = roles(profile);
    if (!lines.length || !list.length) return profile;
    const key = ['professional_experience', 'professionalExperience', 'work_experience'].find((k) => Array.isArray(profile[k]));
    if (!key) return profile;
    const used = new Set();
    const next = profile[key].map((e) => {
      if (!e || typeof e !== 'object') return e;
      const have = bulletsOf(e);
      const add = lines.filter((l, i) => !used.has(i) && sameCo(l.company, e.company || e.companyName || e.employer) && (used.add(i), true) && !have.some((b) => near(b, l.text))).map((l) => l.text);
      if (!add.length) return e;
      const field = ['bullets', 'achievements', 'responsibilities', 'description'].find((k) => e[k] && e[k].length) || 'bullets';
      return Object.assign({}, e, { [field]: Array.isArray(e[field]) || !e[field] ? have.concat(add) : str(e[field]) + '\n' + add.join('\n') });
    });
    return Object.assign({}, profile, { [key]: next });
  }

  /** Puts a line back under its job when the tailored CV lost it. */
  function ensure(cv, raw, ad) {
    const lines = str(cv).split('\n');
    const start = lines.findIndex((x) => /^\s*(?:PROFESSIONAL |WORK )?EXPERIENCE\s*$/i.test(x));
    if (start < 0) return str(cv);
    for (const l of wanted(parse(raw), ad)) {
      let end = lines.findIndex((x, i) => i > start && /^[A-Z][A-Z &/]{5,}$/.test(x.trim()));
      if (end < 0) end = lines.length;
      if (lines.slice(start, end).some((x) => /^\s*[-•]/.test(x) && near(x, l.text))) continue;
      const at = lines.findIndex((x, i) => i > start && i < end && !/^\s*[-•]/.test(x) && x.split(/\t|\s+[|·]\s+/).some((c) => c.trim() && c.trim().length < 80 && sameCo(l.company, c)));
      if (at < 0) continue;
      const first = lines.findIndex((x, i) => i > at && i < end && /^\s*[-•]/.test(x));
      if (first < 0 || first - at > 5) continue;
      lines.splice(first + 1, 0, (/^\s*[-•]\s*/.exec(lines[first]) || ['- '])[0] + l.text);
    }
    return lines.join('\n');
  }

  const yearOf = (v) => { const m = /(19|20)\d\d/.exec(str(v)); return m ? Number(m[0]) + (Number((/^(?:19|20)\d\d-(\d\d)/.exec(str(v)) || [])[1] || 1) - 1) / 12 : 0; };
  const startOf = (e) => yearOf(e.start_date || e.startDate || e.start || e.dates);
  const endOf = (e, now) => { const v = str(e.end_date || e.endDate || e.end); return !v || /present|current|now/i.test(v) ? now : yearOf(v) || now; };
  const SOFT_ASK = /\b(?:a plus|nice to have|preferred|bonus|desirable|ideally|advantage|beneficial|not required|optional)\b/i;
  const AREA = [['customer-facing architect or sales', /solutions? architect|solutions? engineer|sales engineer|customer[- ]facing|pre-?sales/i, /architect|solutions|sales/i], ['support', /technical support|support engineer/i, /engineer|support/i],
    ['product management', /product manage(?:r|ment)/i, /product/i], ['data analysis', /data analy(?:st|sis|tics)/i, /analyst|data/i]];

  /** What no wording gets past. Each is said plainly and never stops you. */
  function blockers(ad, profile, job, now, notes) {
    const out = [], p = profile || {}, list = roles(p), t = now || new Date().getFullYear() + new Date().getMonth() / 12;
    const starts = list.map(startOf).filter(Boolean);
    const total = starts.length ? Math.floor(t - Math.min.apply(null, starts)) : 0;
    let worst = null;
    for (const s of sentences(ad)) {
      if (SOFT_ASK.test(s) || s.length > 500) continue;
      const m = /\b(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:or more )?years?\b/i.exec(s);
      if (!m || !/experience|working|track record|background/i.test(s) || /\b(?:founded|history|years ago|for over|company)\b/i.test(s)) continue;
      const need = Number(m[1]); if (need < 3 || need > 20) continue;
      const area = AREA.find((a) => a[1].test(s) && !/\bor\b[^.]{0,60}(?:engineering|similar)/i.test(s));
      const have = area ? Math.floor(list.filter((e) => area[2].test(str(e.title || e.position || e.role))).reduce((a, e) => a + Math.max(0, endOf(e, t) - startOf(e)), 0)) : total;
      if (starts.length && have < need && (!worst || need - have > worst.need - worst.have)) worst = { need, have, area: area && area[0] };
    }
    if (worst) out.push('asks for ' + worst.need + '+ years' + (worst.area ? ' in ' + worst.area + ' work' : '') + '; your jobs show ' + (worst.have || 'under 1'));
    const where = str(job && (job.rawLocation || job.location));
    const PG = root.PostingGates;
    if (PG && PG.countriesOf && /\bremote\b/i.test(where + ' ' + str(job && job.workplace))) {
      const at = PG.countriesOf(where), home = PG.countriesOf(str(p.country))[0];
      if (home && at.length && at.indexOf(home) < 0 && !/europe|emea|\bEU\b|worldwide|anywhere/i.test(where)) (notes || out).push('is remote for people living in ' + where.replace(/\bremote\b/gi, '').replace(/[()\-–|]+/g, ' ').replace(/\s*[;,]\s*(?=[;,]|$)/g, '').replace(/^[\s,;]+|[\s,;]+$/g, '').replace(/\s*;\s*,?\s*/g, ' or '));
    }
    const certs = fold(JSON.stringify(p.certifications || []));
    for (const s of sentences(ad)) {
      if (SOFT_ASK.test(s) || s.length > 400 || !/\bcertifi(?:ed|cations?|cates?)\b/i.test(s)) continue;
      const m = /\b(Salesforce|ServiceNow|SAP|Oracle|Workday|Cisco|CISSP|CISM|CISA|CFA|ACA|ACCA|PMP|CPA|NetSuite|Microsoft|Azure|AWS|Google Cloud|Databricks|Snowflake|Kubernetes)\b/.exec(s);
      if (!m || !/\b(?:must|required|requires?|need|hold|holding|active)\b|^(?:[-•*]\s*)?[A-Z][\w ]{0,40}certif/i.test(s) || certs.indexOf(fold(m[1])) >= 0) continue;
      out.push('asks for a ' + m[1] + ' certificate your profile does not list'); break;
    }
    return out;
  }

  /** The ad against your jobs. proved, missing: names; share: 0 to 100; level. */
  function read(ad, profile, job, raw) {
    const text = str(ad), p = raw ? addTo(profile || {}, raw, text) : (profile || {});
    const mine = roles(p).map((e) => str(e.title) + '\n' + bulletsOf(e).join('\n')).join('\n');
    if (text.length < 400 || mine.length < 200) return null;
    const lines = sentences(text), company = fold(job && job.company);
    const has = {}; SKILLS.forEach((s) => { has[s[0]] = s[1].test(mine); });
    const proved = [], missing = []; let got = 0, all = 0;
    for (const [name, re, group] of SKILLS) {
      if (company && fold(name).split(' ').indexOf(company.split(' ')[0]) >= 0) continue;
      const at = lines.filter((l) => re.test(l));
      if (!at.length) continue;
      // Fin's ad, "now part of Salesforce": its owner, not a skill it relies on.
      if (root.CvPolish && root.CvPolish.ownerNotSkill && root.CvPolish.ownerNotSkill(text, name)) continue;
      const w = Math.min(3, at.length);
      // "Python, Java, Go or similar": one you have shown answers for the rest.
      const covered = !has[name] && group && at.every((l) => (/^(?:cloud|wh|bi)$/.test(group) || /\bor\b|\/|e\.g\.|such as|similar|\blike\b|including/i.test(l)) && SKILLS.some((s) => s[2] === group && has[s[0]] && s[1].test(l)));
      if (covered) continue;
      all += w;
      if (has[name]) { got += w; proved.push(name); } else missing.push({ name, w });
    }
    missing.sort((a, b) => b.w - a.w);
    const notes = [], stops = blockers(text, p, job, undefined, notes);
    const share = all ? Math.round(100 * got / all) : 0, asked = proved.length + missing.length;
    const level = stops.length ? 'long shot' : asked < 4 ? 'unclear' : share >= 85 ? 'strong' : share >= 60 ? 'fair' : 'weak';
    return { proved, missing: missing.map((x) => x.name), share, asked, stops, notes, level };
  }
  const api = { read, parse, addTo, ensure, blockers, skillsIn };
  root.RealWork = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
