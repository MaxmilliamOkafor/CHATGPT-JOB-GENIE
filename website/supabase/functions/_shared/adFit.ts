// @ts-nocheck
// THE CV IN THE ORDER THE AD READS IT (extension 3.13.120, 27 Dec 2026).
// Copied from cv-polish.js: bullets and projects change places, Skills lose
// what is no skill of this job, a project keeps the ending the ad asks for.
// No word of a job's bullet is edited here.
import { MAX_REAL_WORDS as MAX_WORDS, realWords } from "./underTheRule.ts";
const isHeading = (t) => /^[A-Z][A-Z &/-]{3,}$/.test(t);
const BULLET = /^(\s*(?:[\u2022\u25CF\u25AA\u25E6\u2023\u2219\u00B7]|-|\*)\s+)(.*)$/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const CLOSER = / Aiming to apply this expertise to the [^\n]*\.\s*$/;
  const SUM_DEGREE = / (?:MSc|BSc|Master's|Bachelor's|PhD|MBA)\b[^.]*\.(?=\s*$| (?:Speaks|Aiming) )/;
  function experienceRoles(lines) {
    const roles = [];
    let inExp = false, cur = null, lastWasBullet = false;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; cur = null; continue; }
      if (isHeading(t)) { inExp = false; continue; }
      if (!inExp || !t) continue;
      if (BULLET.test(lines[i])) {
        if (!cur) { cur = { bullets: [] }; roles.push(cur); }
        cur.bullets.push(i); lastWasBullet = true;
      } else {
        if (lastWasBullet || !cur) { cur = { bullets: [] }; roles.push(cur); }
        lastWasBullet = false;
      }
    }
    return roles.filter((r) => r.bullets.length);
  }
  function storiesFirst(cv, letter) {
    const lines = String(cv || '').split('\n');
    const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const l = norm(letter);
    if (!l) return cv;
    // Without the first word: "Build" in one can be "built" in the other.
    const told = (x) => { const w = norm(BULLET.exec(x)[2]).split(' ').slice(1, 7); return w.length === 6 && l.indexOf(' ' + w.join(' ') + ' ') !== -1; };
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 2 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const rows = idx.map((i) => lines[i]);
      rows.filter(told).concat(rows.filter((x) => !told(x))).forEach((x, k) => { lines[idx[k]] = x; });
    }
    return lines.join('\n');
  }
  // ── THE CV IN THE ORDER THIS AD READS IT (27 Dec 2026) ─────────────────
  // Eleven real CVs read as a strict recruiter: a Cloud Security job found the
  // security architecture third under Accenture, a pre-sales job the bids
  // sixth and the MongoDB work fifth, an ML job opened Solim Health on HIPAA.
  // Bullets and projects only change places; every word is your own.
  // [how the ad says it, what in a bullet shows it, how much it counts]
  const FIT_AREAS = [
    [/machine learning|\bML\b|deep learning|\bAI models?\b|\bAI (?:engineer|scientist)/gi, /PyTorch|machine learning|ranking model|natural language|\bNLP\b|speech analysis/i, 1, 10, /\bAI\b|machine learning|\bML\b|\bdata scien/i],
    [/\bLLMs?\b|language models?|natural language|\bNLP\b|generative AI|\bagentic\b|\bAI agents?\b/gi, /natural language|\bNLP\b|speech analysis|language model/i, 1],
    [/data (?:pipelines?|engineer\w*|platforms?|warehous\w+|infrastructure|feeds?)|lakehouse|\bETL\b|\bELT\b|\bSpark\b|\bAirflow\b|streaming (?:pipelines?|infrastructure)/gi, /Spark|Airflow|data feed|data warehouse|data pipeline/i, 1],
    [/data analy\w+|analytics|reporting|dashboards?|Power BI|Tableau|business intelligence|visuali[sz]ation/gi, /Power BI|Tableau|reporting|analysis behind|dashboard/i, 1],
    [/back-?end|\bAPIs?\b|micro-?services|distributed systems?|low latency|high(?:ly)?[- ]availab\w+/gi, /back-?end|micro-?services|billions of requests/i, 1],
    [/front-?end|full[- ]?stack|\bReact\b|\bVue\b|user interfaces?|web (?:experiences?|applications?)/gi, /\bReact\b|front-?end/i, 1],
    [/\bcloud\b|\bAWS\b|\bAzure\b|\bGCP\b|Kubernetes|containeri[sz]ation/gi, /\bEKS\b|\bAWS\b(?! Transcribe| certif)|Terraform|Kubernetes/i, 1, 3],
    [/infrastructure[- ]as[- ]code|Terraform|Bicep|provision\w*|self-service|platform engineer\w*/gi, /Terraform|Helm/i, 1],
    [/CI\/CD|continuous (?:integration|delivery|deployment)|release engineering|rollbacks?|\bcanary\b|progressive delivery|deployment pipelines?/gi, /GitHub Actions|Jenkins|build pipeline checks/i, 1],
    [/monitoring|observability|alerting|\bSLOs?\b|on-?call|incidents?\b|reliability/gi, /Prometheus|Grafana|on-?call|incident response/i, 1],
    [/\bsecurity\b|least[- ]privilege|access (?:control|management)|encryption|ISO 27001|threats?\b/gi, /security architecture|access control|encryption/i, 1, 14],
    [/pre-?sales|\bsales (?:teams?|engineer\w*|cycles?|executives?|organi[sz]ation|partnership|process)|proposals?\b|\bRFPs?\b|\bdemos?\b|customer[- ]facing/gi, /pre-?sales/i, 1, 8, /sales|solutions? (?:architect|engineer|consult)|account/i],
    [/stakeholders?|roadmaps?|product manage\w+|requirements gathering|user stories/gi, /stakeholder|roadmap/i, 0.6],
    [/automated test\w*|test automation|unit test\w*|\btesting\b/gi, /pytest|acceptance testing|automated test/i, 0.8],
    [/\bclinical\b|clinicians?|health ?care|patients?\b/gi, /clinic|patient/i, 0.6],
    [/credit risk|\brisk\b|\bfraud\b|\bAML\b|regulatory|fintech|payments?\b|reconcil\w+/gi, /credit risk|money-laundering|regulatory|IFRS/i, 0.8],
  ];
  const headOf = (lines) => { const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    return lines.slice(1, Math.max(1, si)).map((x) => x.trim()).find((x) => x && !/[@|\u00b7]|\d{4}|https?:|\.com|\+\d/.test(x) && x.length <= 160) || ''; };
  const LEADS_PEOPLE = /\b(?:lead|manager|head|director|principal|staff|chief|vp|president|training|trainer|coach|enablement)\b/i;
  const timesIn = (t, re) => (String(t).match(re) || []).length;
  /** Words an older rewording added after the end of your bullet, on this CV or
   *  in a draft from the website: you never said them (Fin, 27 Dec 2026). */
  const ADDED_ENDING = /(through AWS certification), including machine learning and AI\b|(solutions to client CTOs) in close collaboration with their teams\b/g;
  export function bulletsForThisAd(cv, ad, letter) {
    const lines = String(cv || '').replace(ADDED_ENDING, (m0, a, b) => a || b).split('\n');
    if (!ad || String(ad).length < 200) return storiesFirst(lines.join('\n'), letter);
    const head = headOf(lines), said = notTheJob(ad).yes;
    const areas = FIT_AREAS.map((a) => { const n = timesIn(said, a[0]); return { show: a[1], w: a[2] * (Math.min(8, n) + (n && (a[4] || a[0]).test(head) ? a[3] || 8 : 0)) }; }).filter((a) => a.w >= 1);
    FIT_AREAS.forEach((a) => { a[0].lastIndex = 0; if (a[4]) a[4].lastIndex = 0; });
    const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), l = ' ' + flat(letter) + ' ';
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 2 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const rows = idx.map((i, k) => {
        const t = BULLET.exec(lines[i])[2];
        const w = flat(t).split(' ').slice(1, 7), told = w.length === 6 && l.indexOf(' ' + w.join(' ') + ' ') !== -1;
        const names = Array.from(new Set(t.replace(/^\S+\s/, '').match(/\b[A-Z][A-Za-z]*(?:[.+#][A-Za-z+#]*)*/g) || [])).filter((x) => x.length > 2 || /[+#]/.test(x));
        const tools = names.reduce((n, x) => n + Math.min(3, timesIn(said, new RegExp('(^|[^A-Za-z0-9])' + esc(x) + '(?![A-Za-z0-9+#])', 'g'))), 0);
        const people = /^(?:Mentor(?:ed)?|Coached|Trained|Chaired)\b/.test(t);
        // What a bullet is mostly about counts in full; what it also names,
        // less: five words in passing do not make it the security work.
        const about = areas.filter((a) => a.show.test(t)).map((a) => a.w).sort((x, y) => y - x).slice(0, 3).reduce((n, x, j) => n + x * [1, 0.5, 0.25][j], 0);
        return { x: lines[i], s: about + Math.min(6, tools) + (told ? 5 : 0) + (people ? (LEADS_PEOPLE.test(head) ? Math.min(4, 2 * timesIn(said, /\bmentor\w*|\bcoach\w*/gi)) - 3 : -20) : 0) + (/\d/.test(t) ? 1 : 0), k };
      });
      rows.sort((a, b) => b.s - a.s || a.k - b.k).forEach((z, k) => { lines[idx[k]] = z.x; });
    }
    return lines.join('\n');
  }
  /** What the ad says the job is, without the part headed "What you won't
   *  own" (Zinc: "Procurement" and "Vendor management" stood in Skills). */
  export function notTheJob(ad) {
    const yes = [], no = [];
    let out = false;
    String(ad || '').split('\n').forEach((x) => {
      const t = x.trim();
      if (/^(?:what (?:you|this (?:role|job|position))\W{0,2}\s*(?:won.?t|will not|don.?t|do not|isn.?t|is not|are not)\b|(?:this|the) (?:role|job) (?:is not|isn.?t) (?:about|for)\b|out of scope|not in scope)/i.test(t) && t.length < 80) { out = true; no.push(t); return; }
      if (out && t && t.length < 60 && !/[.;]$/.test(t) && /^[A-Z]/.test(t)) out = false;
      (out ? no : yes).push(x);
    });
    return { yes: yes.join('\n'), no: no.join('\n') };
  }
  /** The company that owns the employer ("Fin, now part of Salesforce") is no
   *  skill of the job, however often its notices name it, unless the ad asks
   *  for the product ("experience with Salesforce", "Salesforce CRM"). */
  const OWNED_BY = /(?:,\s*(?:now\s+|a\s+|proudly\s+)*|\b(?:is|are|now|became|becoming)\s+(?:now\s+|a\s+|proudly\s+)*)(?:part of|acquired by|owned by|(?:subsidiary|division|unit) of)\s+(?:the\s+)?([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,2})/g;
  export function ownerNotSkill(ad, term) {
    const text = String(ad || ''), t = String(term || '').trim().toLowerCase();
    if (t.length < 2) return false;
    const names = Array.from(text.matchAll(OWNED_BY)).map((m) => m[1].replace(/\s+(?:Group|Inc|Ltd|LLC|Company|Corp(?:oration)?)$/, ''));
    const name = names.find((n) => n.toLowerCase() === t);
    if (!name) return false;
    const e = esc(name);
    return !new RegExp('\\b(?:[Ee]xperienced?|[Kk]nowledge|[Pp]roficien\\w*|[Ff]amiliar\\w*|[Ee]xpertise|[Ss]kill(?:s|ed)|[Hh]ands-on|[Uu]sing|[Ii]ntegrat\\w*|[Aa]dminist\\w*|[Cc]onfigur\\w*|[Cc]ertified)\\b[^.\\n]{0,60}(?<!\\b(?:at|join|joining|by|from|of) )\\b' + e + '(?![\\w-])(?! (?:employ|journey|famil|team|cultur|benefit))'
      + '|\\b' + e + ' (?:CRM|Apex|admin\\w*|APIs?|Lightning|Flow|CPQ|SOQL|certif\\w*|integrations?)\\b|[,:(/]\\s*' + e + '\\s*[,/)] ?(?:and |or )?[A-Z]').test(text);
  }
  /** Skills named the way a person lists them: no adjective ("Supportive"),
   *  no half name ("Apache"), no word misread ("embed security" is not
   *  embeddings), nothing this job leaves to others. The ad's two spellings
   *  ("GCP", "Google Cloud") both stay: a keyword scan reads them literally. */
  const TRAIT_ONLY = /^(?:pragmatic|supportive|motivated|passionate|apache|positive|energetic|hands-on|self-starter|organi[sz]ed)$/i;
  const SAY_SKILL = { researching: 'Research', prioritization: 'Prioritisation', microservices: 'Microservices',
    'verbal and written communication skills': 'Communication skills', 'written and verbal communication skills': 'Communication skills', 'pre-sales experience': 'Pre-sales' };
  export function skillsForThisAd(cv, ad, profileText) {
    const lines = String(cv || '').split('\n');
    const st = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS$/.test(x.trim()));
    if (st === -1) return cv;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const J = notTheJob(ad), rest = lines.slice(0, st).concat(lines.slice(end)).join('\n') + '\n' + String(profileText || '');
    const has = (s, t) => new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9+#])', 'i').test(s);
    // "Transforming customer service through AI" is what the employer sells.
    const serves = /\b(?:customer|client|sales|support|success|account|service|solutions?|consultant)\b/i.test(headOf(lines));
    const seen = new Set();
    let left = 0;
    const rows = [];
    for (let n = st + 1; n < end; n++) {
      const m = /^([^:]{3,60}:\s*)?(.+)$/.exec(lines[n]);
      if (!m || !/\S/.test(lines[n])) { rows.push({ n, keep: true }); continue; }
      const items = m[2].split(/\s*,\s*/).map((t) => t.trim()).filter(Boolean)
        .filter((t) => !TRAIT_ONLY.test(t) || has(rest, t) && !/^apache$/i.test(t))
        .filter((t) => !(J.no && has(J.no, t) && !has(J.yes, t) && !has(rest, t)))
        // "Embed security by design" is not embeddings; no KPI is asked for.
        .filter((t) => !(/^(?:embeddings?|KPIs?)$/i.test(t) && !has(rest, t) && !/\b(?:embeddings|KPIs?)\b/i.test(ad)))
        .filter((t) => !(!serves && /^(?:customer (?:service|support|success|experience)|crm)$/i.test(t) && !has(rest, t)))
        // "At Salesforce, we believe in equality": the owner, not a tool.
        .filter((t) => !(ownerNotSkill(ad, t) && !has(rest, t)))
        // "DynamoDB for core persistence" is a database, not a trait.
        .filter((t) => !(/^persistence$/i.test(t) && /\b(?:core|data|for|storage) persistence\b/i.test(ad)))
        .map((t) => SAY_SKILL[t.toLowerCase()] || t)
        .filter((t) => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
      left += items.length;
      rows.push({ n, text: items.length ? (m[1] || '') + items.join(', ') : null });
    }
    if (left < 6) return cv;
    const body = rows.filter((r) => r.keep || r.text !== null).map((r) => (r.keep ? lines[r.n] : r.text));
    return lines.slice(0, st + 1).concat(body, lines.slice(end)).join('\n');
  }
  /** Your saved projects, wherever they stand in the profile text. */
  function ownProjects(profileText) {
    const t = String(profileText || ''), out = [];
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object' && v.name && Array.isArray(v.bullets) && v.bullets.length && (v.techStack || v.liveUrl || v.codeUrl)) out.push(v); };
    for (let i = 0; i < t.length; i++) {
      if (t[i] !== '[') continue;
      let depth = 0, str = false, end = -1;
      for (let j = i; j < t.length; j++) {
        const c = t[j];
        if (str) { if (c === '\\') j++; else if (c === '"') str = false; continue; }
        if (c === '"') str = true; else if (c === '[') depth++; else if (c === ']' && !--depth) { end = j; break; }
      }
      if (end === -1) continue;
      try { walk(JSON.parse(t.slice(i, end + 1))); i = end; } catch (e) { /* not JSON: read on */ }
    }
    return out;
  }
  const PROJECT_WANTS = [
    [/\bLLMs?\b|language models?|generative AI|\bRAG\b|\bagentic\b|\bagents?\b|\bprompts?\b|hallucinat\w*|\bClaude\b|\bOpenAI\b/gi, /\bLLMs?\b|language model/i],
    [/\bMLOps\b|\bdrift\b|retrain\w*|\bcanary\b|progressive delivery|rollbacks?|\bCI\/CD\b|Kubernetes|model (?:monitoring|deployment)|machine learning|deployment strateg\w+/gi, /\bdrift\b|canary/i],
    [/\bcredit\b|\brisk\b|fairness|explainab\w*|fintech|\bpayments?\b|\baudits?\b/gi, /\bcredit risk\b/i],
    [/\bstreaming\b|\bKafka\b|\bPulsar\b|event-driven|real-time/gi, /Kafka/i],
  ];
  const projectText = (p) => [p.name, p.techStack, [].concat(p.bullets).join(' ')].join(' ');
  function projectScore(text, ad) {
    const tools = Array.from(new Set(String(text).match(/\b[A-Z][A-Za-z]*(?:[.+#/][A-Za-z+#]*)*/g) || [])).filter((x) => x.length > 2);
    return PROJECT_WANTS.reduce((n, a) => n + (a[1].test(text) ? Math.min(6, timesIn(ad, a[0])) : 0), 0)
      + Math.min(6, tools.reduce((n, x) => n + Math.min(2, timesIn(ad, new RegExp('(^|[^A-Za-z0-9])' + esc(x) + '(?![A-Za-z0-9+#])', 'g'))), 0));
  }
  function projectBlocks(lines) {
    const st = lines.findIndex((x) => /^(?:SELECTED |KEY |PERSONAL |TECHNICAL )?PROJECTS?$/i.test(x.trim()) && isHeading(x.trim()));
    if (st === -1) return null;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const blocks = [];
    let first = st + 1; while (first < end && !lines[first].trim()) first++;
    for (let n = first; n < end; n++) {
      const t = lines[n].trim(), prev = n > first ? lines[n - 1].trim() : '';
      if (t && !BULLET.test(lines[n]) && !/https?:|,/.test(t) && t.length < 40 && (n === first || !prev || /https?:/.test(prev) || BULLET.test(lines[n - 1]))) blocks.push({ name: t, rows: [] });
      if (blocks.length) blocks[blocks.length - 1].rows.push(lines[n]);
    }
    return blocks.length ? { first, end, blocks } : null;
  }
  /** The two projects this ad would ask about (DOCOsoft wants canary releases
   *  and rollback; the CV showed the credit risk API, not DriftGuard). */
  export function projectsForThisAd(cv, ad, profileText) {
    const lines = String(cv || '').split('\n'), P = projectBlocks(lines);
    if (!P || !ad || P.blocks.length < 2) return cv;
    const said = notTheJob(ad).yes, own = ownProjects(profileText), key = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    const of = (name) => own.find((p) => key(p.name) === key(name));
    if (own.length < 2 || P.blocks.some((b) => !of(b.name) || b.rows.filter((x) => BULLET.test(x)).length !== 1)) return cv;
    const score = (p) => projectScore(projectText(p), said);
    const on = P.blocks.map((b) => ({ b, p: of(b.name) })).map((z) => Object.assign(z, { s: score(z.p) }));
    for (const p of own.filter((q) => !on.some((z) => z.p === q)).map((q) => ({ p: q, s: score(q) })).sort((x, y) => y.s - x.s)) {
      const low = on.slice().sort((x, y) => x.s - y.s)[0];
      if (p.s < low.s + 5 || !p.p.liveUrl || !p.p.codeUrl) continue;
      const rows = low.b.rows.map((x, n) => (n === 0 ? p.p.name : BULLET.test(x) ? BULLET.exec(x)[1] + String(p.p.bullets[0]).replace(/[.\s]+$/, '') + '.'
        : /https?:/.test(x) ? x.replace(/https?:\S+/g, (u) => (/github\.com/.test(u) ? p.p.codeUrl : p.p.liveUrl)) : /,/.test(x) ? String(p.p.techStack || '').replace(/\bGitHub Action\b(?!s)/, 'GitHub Actions') : x));
      on[on.indexOf(low)] = { b: { name: p.p.name, rows }, p: p.p, s: p.s, fresh: true };
    }
    const ends = P.blocks.map((b) => { let n = 0; while (n < b.rows.length && !b.rows[b.rows.length - 1 - n].trim()) n++; return b.rows.slice(b.rows.length - n); });
    const was = on.map((z) => z.p);
    if (on.length === 2 && on[1].s >= on[0].s + 4) on.reverse();
    if (!on.some((z) => z.fresh) && on.every((z, k) => z.p === was[k])) return cv;
    const body = [];
    on.forEach((z, k) => { const r = z.b.rows.slice(); while (r.length && !r[r.length - 1].trim()) r.pop(); body.push(...r, ...ends[k]); });
    return lines.slice(0, P.first).concat(body, lines.slice(P.end)).join('\n');
  }
  /** The end of a project line that answers this ad is not what gives way to
   *  the word limit ("testing itself for hallucination" on an AI agents job). */
  const ENDING_WANTED = [[/hallucinat/i, /\bLLMs?\b|language models?|hallucinat\w*|guardrails?|\bagents?\b|evaluat\w+ (?:systems?|for AI)/gi], [/canary|retrain/i, /\bcanary\b|rollbacks?|progressive delivery|\bMLOps\b|retrain\w*|\bCI\/CD\b/gi]];
  export function endingsThisAdWants(cv, ad, profileText, maxWords = 0) {
    let lines = String(cv || '').split('\n');
    const P = projectBlocks(lines), own = ownProjects(profileText), said = notTheJob(ad).yes;
    if (!P || !own.length || !ad) return cv;
    const key = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    const askedDegree = /\b(?:MSc|Master'?s?|PhD|postgraduate|advanced (?:degree|education))\b/i.test(said);
    for (const b of P.blocks) {
      const p = own.find((q) => key(q.name) === key(b.name)), row = b.rows.find((x) => BULLET.test(x));
      if (!p || !row || p.bullets.length !== 1) continue;
      const full = String(p.bullets[0]).replace(/[.\s]+$/, '').replace(/\bticker level\b/, 'ticker-level') + '.';
      const want = ENDING_WANTED.find((z) => z[0].test(full));
      if (!want || want[0].test(row) || timesIn(said, want[1]) < 3) continue;
      const T = lines.slice(), at = T.indexOf(row);
      if (at === -1) continue;
      T[at] = BULLET.exec(row)[1] + full;
      const raw = (t) => t.split(/\s+/).filter(Boolean).length, cap = maxWords ? Math.max(maxWords, raw(lines.join('\n'))) : Infinity;
      const over = () => { const t = T.join('\n'); return realWords(t) > MAX_WORDS || raw(t) > cap; };
      if (over()) T[at] = T[at].replace(/ without human intervention\.$/, '.');
      const si = T.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
      if (over() && si !== -1) T[si + 1] = T[si + 1].replace(CLOSER, '');
      if (over() && si !== -1 && !askedDegree) T[si + 1] = T[si + 1].replace(SUM_DEGREE, '');
      // Then Skills this ad never names, last first; the tools stay twelve.
      let sec = '';
      const rows = T.map((x, n) => { if (isHeading(x.trim())) { sec = x.trim(); return -1; } return /SKILL/i.test(sec) && x.indexOf(',') !== -1 ? n : -1; }).filter((n) => n !== -1);
      const total = () => rows.reduce((a, n) => a + T[n].split(',').length, 0);
      for (const n of rows.slice().reverse()) {
        const m = /^([^:,]{3,60}:\s*)?(.+)$/.exec(T[n]), its = m[2].split(/\s*,\s*/).filter(Boolean);
        for (let k = its.length - 1; k >= 0 && its.length > 3 && total() > 12 && over(); k--) {
          if (new RegExp('(^|[^A-Za-z0-9])' + esc(its[k]) + '(?![A-Za-z0-9+#])', 'i').test(said + '\n' + (T[si + 1] || ''))) continue;
          its.splice(k, 1); T[n] = (m[1] || '') + its.join(', ');
        }
      }
      // Then the other project's ending, when the ad does not ask for that.
      for (const o of P.blocks) {
        const y = o === b ? null : T.findIndex((x) => o.rows.indexOf(x) !== -1 && BULLET.test(x));
        if (y === null || y === -1 || !over() || ENDING_WANTED.some((z) => z[0].test(T[y]) && timesIn(said, z[1]) >= 3)) continue;
        const m = /^(\s*[-\u2022*]\s+[^,]{45,}?),\s.*$/.exec(T[y]);
        if (m) T[y] = m[1].replace(/[.\s]+$/, '') + '.';
      }
      // Last, the second half of the summary's result: its bullet says it.
      if (over() && si !== -1) T[si + 1] = T[si + 1].replace(/( (?:At|In) [A-Z][^,.]{1,40}, [^.]{70,}?),? and (?:kept|cut|cutting|led|closed|removed|removing|presented|presenting|ended|ending|reduced|reducing)\b[^.]*\.(?=\s|$)/, '$1.');
      if (!over()) lines = T;
    }
    return lines.join('\n');
  }
