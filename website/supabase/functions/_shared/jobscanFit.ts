// @ts-nocheck
// deno-lint-ignore-file
// Jobscan fit (18 Dec 2026): the extension's jobscanFit and adTools
// (cv-polish.js 3.13.48) carried to the server so a hosted CV reads the same
// as one the extension tailors. Pure and text-in, text-out: the CV is the
// plain text tailoring already returns (name, headline, contact row,
// SUMMARY, EXPERIENCE with "Company<TAB>Place / Title / dates / - bullets",
// SKILLS rows, PROJECTS). Nothing here invents a fact: bullets are only
// reworded with the ad's word for what they already say, and only the
// Skills section takes ad terms without proof (Max's Jobscan exception).
import { KeywordTaxonomy } from "./jobscanTaxonomy.ts";
import { JOBSCAN_VOCAB, jobscanLabel } from "./jobscanVocab.ts";
import { realWords, underTheRule } from "./underTheRule.ts";
import { jfNoPlace, jfNoAside, jfCleanTitle, JF_TERRITORY } from "./headlineTitle.ts";
// One sweep per ad: the extension asks for the ad's terms five times in a
// fit; the answer is the same list (the first 60 of 80 are the 60).
const sweptMemo = new Map<string, any[]>();
const root: any = { KeywordTaxonomy: {
  categoryOf: (term: string) => KeywordTaxonomy.categoryOf(term),
  // One skill under any of its names (19 Dec 2026): the owner's Excluded term
  // "Hiring" also keeps out Recruitment, as it does in the extension.
  keyOf: (term: string) => KeywordTaxonomy.keyOf(term),
  sweep: (ad: string, limit?: number) => {
    // A few ads at once: the fit reads the whole ad and the ad without its
    // pitch and EEO lines in turn (3.13.59), and one slot made each re-scan.
    let hit = sweptMemo.get(ad);
    if (!hit) { if (sweptMemo.size > 8) sweptMemo.clear(); hit = KeywordTaxonomy.sweep(ad, 80); sweptMemo.set(ad, hit); }
    return hit.slice(0, Math.max(1, Number(limit) || 40));
  },
} };
const SKILLS_HEAD = /^(TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS|TECHNICAL PROFICIENCIES|CORE COMPETENCIES)$/;
  // Named tools an ad asks for ("Databricks, Snowflake, Redshift"), in the
  // keyword table's tool categories, written the way the ad writes them.
  const AD_TOOL_KIND = new Set(['Data Engineering', 'Programming', 'Programming Languages', 'Cloud & DevOps', 'Analytics & Reporting', 'Machine Learning', 'Tools & Platforms', 'Databases', 'Frameworks', 'Tools']);
  // A sentence about the company, not the job: "Intercom, now part of
  // Salesforce", "Together with Salesforce, the #1 AI CRM". A tool named
  // only there is the employer's brand, not a skill the job asks for.
  const ABOUT_US = /\b(?:part of|acquired|together with|future of|backed by|our mission|on a mission|we are|we're|founded|investors?|customers? (?:like|include)|trusted by|equal opportunity|headquartered|when you join|join us|applicants|for employment|pursuant|benefits|perks|limitless)\b/i;
  // Read once per ad: one run asks for the same ad's tools many times (27 Dec).
  const toolsKept = new Map();
  function adTools(ad, company) {
    const id = String(company || '') + '\n' + ad;
    let r = toolsKept.get(id);
    if (!r) { r = readAdTools(ad, company); if (toolsKept.size > 12) toolsKept.clear(); toolsKept.set(id, r); }
    return r.slice();
  }
  function readAdTools(ad, company) {
    const T = root.KeywordTaxonomy;
    const firm = String(company || '').trim().toLowerCase();
    if (!T || typeof T.sweep !== 'function' || typeof T.categoryOf !== 'function') return [];
    let found = [];
    try { found = T.sweep(ad, 80) || []; } catch (e) { return []; }
    const out = [];
    for (const f of found) {
      let label = f && f.label;
      if (!label || label.length < 2) continue;
      let kind = null;
      try { kind = T.categoryOf(label); } catch (e) {}
      if (!AD_TOOL_KIND.has(kind)) continue;
      // The ad's own casing ("ElasticSearch" for Elasticsearch, Stripe
      // Backend Engineer, 17 Dec 2026), when it is written as a name.
      const e0 = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp('(?:^|[^A-Za-z0-9])' + e0 + '(?![A-Za-z0-9+#])').test(ad)) {
        const m = ad.match(new RegExp('(?:^|[^A-Za-z0-9])(' + e0 + ')(?![A-Za-z0-9+#])', 'i'));
        if (m && m[1].length > 3 && /^[A-Z]/.test(m[1]) && /[a-z]/.test(m[1])) label = m[1];
      }
      // Written as a name in the ad, mid-sentence: "What Will Make You"
      // is a heading, not the Make automation tool.
      const e = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const asName = new RegExp('(?:(?:^|\\s)[a-z][a-z-]*\\s+|[,(/:]\\s*)' + e + '(?![A-Za-z0-9+#])', 'm');
      // A tool list written as a bullet ("- Python, Django, Go, React", Klaviyo,
      // 19 Dec 2026) names its first tool at the line's start (3.13.60).
      const inList = new RegExp('^\\s*[-\u2022*\u25cf\u25aa]\\s*' + e + ',\\s*[A-Z]', 'm');
      if (!asName.test(ad) && !inList.test(ad)) continue;
      if (firm && label.toLowerCase() === firm) continue;
      // Every mention in a sentence about the company: not a job skill.
      const sentences = ad.split(/(?<=[.!?])\s+|\n+/).filter((x) => new RegExp('(?:^|[^A-Za-z0-9])' + e + '(?![A-Za-z0-9+#])').test(x));
      if (sentences.length && sentences.every((x) => ABOUT_US.test(x))) continue;
      // Written the way an ad names its employer ("now part of Salesforce",
      // "When you join Salesforce", "Salesforce is an equal opportunity
      // employer"): the employer, never a skill.
      if (new RegExp('(?:part of|join|joining|acquired by) ' + e + '[,.]|(?:^|\\n|\\. )' + e + ' (?:is an equal|will consider|is committed|offers|provides)').test(ad)) continue;
      // Only ever the first word of a longer name ("Apache Pinot",
      // "Google Cloud"): the ad means that product, not this word alone.
      const uses = [...ad.matchAll(new RegExp('(?:^|[^A-Za-z0-9])' + e + '(?![A-Za-z0-9+#])(.{0,20})', 'g'))];
      if (!/^[A-Z0-9/&+#.-]+$/.test(label) && uses.length && uses.every((u) => /^ [A-Z][A-Za-z0-9]+/.test(u[1]) && !/^ (?:and|or|for|with|to|in|on|at|the|a|as)\b/i.test(u[1]))) continue;
      out.push(label);
    }
    // In the ad's own order.
    const pos = (x) => { const i = ad.search(new RegExp('(?:^|[^A-Za-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])')); return i < 0 ? 1e9 : i; };
    return out.sort((a, b) => pos(a) - pos(b));
  }
  // ============ JOBSCAN FIT (Max, 17 Dec 2026) ============
  //
  // Max wants 95-100% on Jobscan for every ad. All the ad's skills are
  // already on the CV (the Jobscan exception), so what was left is how
  // Jobscan reads the rest: (1) the summary opens with the ad's own job
  // title when his past roles back it, else with the closest role he held;
  // (2) the ad's main words appear about as often as in the ad, in the
  // summary and in bullets, only as honest rewordings (machine learning
  // work is AI work); (3) under 1,000 words, by dropping the bullets and
  // projects that say least about this ad. Every role keeps its bullets,
  // the newest keeps the most, nothing is invented.
  const JF_HEAD = /^[A-Z][A-Z0-9 &/,()'-]{2,40}$/;
  const JF_BUL = /^\s*(?:[-•●▪◦*])\s+/;
  // "Data modeling" and "Data Modelling" are one skill in two spellings.
  const jfSpellKey = (t) => String(t || '').toLowerCase().replace(/elling\b/g, 'eling').replace(/elled\b/g, 'eled').replace(/is(ation|e|ed|ing)\b/g, 'iz$1').replace(/our\b/g, 'or').replace(/[\s-]+/g, ' ').trim();
  const jfEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Short all-capital terms (AI, SaaS, GTM) count case-sensitively.
  function jfRe(term, flags) {
    const t = String(term || '').trim();
    const cs = /^[A-Z][A-Za-z]{0,4}$/.test(t) && /[A-Z].*[A-Z]|^[A-Z]{2,}$/.test(t);
    // One long word counts in every form, as Jobscan counts it (collaborate = collaboration).
    const stem = /^[A-Za-z]{7,}$/.test(t) && /(?:ation|ion|ive|ing|ed|e)$/i.test(t) ? t.replace(/(?:ation|ion|ive|ing|ed|e)$/i, '') : '';
    if (stem) return new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(stem) + '[a-z]*(?![A-Za-z0-9+#])', (flags || 'g') + 'i');
    return new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/\\-|\s+/g, '[\\s-]+') + '(?![A-Za-z0-9+#])', (flags || 'g') + (cs ? '' : 'i'));
  }
  const jfCount = (text, term) => (String(text || '').match(jfRe(term)) || []).length;
  const jfWords = (text) => String(text || '').split(/\s+/).filter(Boolean).length;
  // Honest rewordings: each turns words the CV already says into the ad's word.
  const JF_SWAPS = {
    ai: [
      [/\bartificial intelligence and natural language processing\b/i, 'AI and natural language processing (NLP)'],
      [/\bartificial intelligence\b/i, 'AI'],
      [/\b(ranking|recommendation|prediction|predictive|language|speech|scoring) (models?)\b/i, 'AI $1 $2'],
      [/\b(?:an|a) LLM\b/, 'an AI language model (LLM)'],
      [/\bAI and NLP systems\b/, 'AI and NLP systems'],
      [/\bdeployed model\b/i, 'deployed AI model'],
      [/\bmodel training\b/i, 'AI model training'],
      [/\b(dementia detection product)\b/i, 'AI $1'],
      [/\bcredit risk API\b/i, 'AI credit risk API'],
      [/\b(speech analysis pipeline)\b/i, 'AI $1'],
      [/\bTensorFlow\.js avatar\b/, 'TensorFlow.js AI avatar'],
      // Never what those consultants were certified in: you did not say (Fin, 27 Dec 2026).
    ],
    algorithms: [[/\bRedesigned the grouping and scoring of\b/, 'Redesigned the grouping and scoring algorithms for']],
    analytics: [[/\bcredit risk reporting\b/i, 'credit risk reporting and analytics'], [/\bcampaign diagnostics tool\b/i, 'campaign diagnostics and analytics tool'], [/\bbehind impression reporting\b/i, 'behind impression reporting and analytics']],
    consistent: [[/\ball shipped on the dates committed\b/i, 'all shipped with consistent delivery on the dates committed'], [/\band it met every deadline thereafter\b/i, 'and it met every deadline thereafter with consistent delivery']],
    'data analysis': [[/\b(Led|led) the analysis\b/, '$1 the data analysis'], [/\banalysis of (\w+) data\b/i, 'data analysis of $1 data']],
    analytical: [[/\bLed the analysis\b/, 'Led the analytical work']],
    collaboration: [[/\bacross (four|three|two|five) (delivery )?teams\b/i, 'in collaboration with $1 $2teams'], [/\bCollected requirements from (\w+) stakeholder groups\b/, 'Collaborated with $1 stakeholder groups to collect requirements'], [/\bfor cross team changes\b/i, 'for cross team collaboration on changes']],
    'cross-functional': [[/\bcross team\b/i, 'cross-functional']],
    automation: [[/\bAutomated the\b/, 'Built automation for the'], [/\badded build pipeline checks\b/i, 'added build automation checks']],
    'data science': [[/\bmodel enhancements\b/i, 'data science model enhancements']],
    reliability: [[/\bformal reliability targets\b/i, 'formal reliability targets'], [/\bon-call responsibility\b/i, 'on-call reliability responsibility']],
    'machine learning': [[/\bmodel training\b/i, 'machine learning model training']],
    research: [[/\bLed the analysis\b/, 'Led the research and analysis']],
    stakeholders: [[/\bstakeholder groups\b/i, 'stakeholder groups']],
    'customer-facing': [[/\bpresenting proposed solutions to client CTOs\b/i, 'presenting proposed solutions to client CTOs in customer-facing meetings']],
  };
  const JF_SENIOR = /^(?:principal|staff|lead|director|head|vp|vice president|chief|distinguished)\b[\s,:-]*(?:of\s+)?/i;
  // Job families his CV backs: [ad title test, his role that backs it].
  const JF_HELD = [
    [/\b(?:software|backend|back-end|platform|full[- ]?stack|data|machine learning|ml|ai|gen ?ai|generative ai|infrastructure|cloud|devops|site reliability|python)\b.*\bengineer/i, 'Software Engineer'],
    // A Sales Engineer is pre-sales work: his Accenture technical lead on five
    // pre-sales bids backs it (Zscaler, 19 Dec 2026, extension 3.13.57).
    [/\bsolutions?\s+(?:architect|engineer|engineering|consultant)|\barchitect\b|\bpre[- ]?sales\b|\bsales\s+engineer(?:ing)?\b/i, 'Solutions Architect'],
    [/\bproduct manager\b|\bproduct management\b|\bproduct owner\b/i, 'AI Product Manager'],
    [/\b(?:data|business|bi|reporting|risk|credit|insights?|analytics)\b.*\banalyst\b|\banalyst\b/i, 'Data Analyst'],
    [/\b(?:data|machine learning|ml|ai|applied)\s+scientist\b/i, 'Software Engineer'],
  ];
  // Server change (18 Dec follow-up): the job family must be backed by a role
  // this CV holds. `held` is the CV's own role titles; without them (the
  // extension's single-user call) the family list alone decides.
  const jfBacked = (pair, held) => !held || !held.length || held.some((t) => pair[0].test(t) || t.toLowerCase().includes(String(pair[1]).toLowerCase()));
  // How much AI work the job itself asks for. Lines about the employer's own
  // use of AI (hiring process, "AI at <company>") and about using AI tools day
  // to day do not make a backend job an AI job (3.13.45).
  function jfAdWork(ad) {
    return String(ad || '').split('\n').filter((l) => !/\bhiring process\b|\b(?:uses?|using|learning new) AI\b|\bAI tool(?:s|ing)?\b|^\s*AI at \w/i.test(l)).join('\n');
  }
  // The ad as far as its skills go (Terzo, 19 Dec 2026): not the employer's
  // pitch under "About <firm>" ("gives procurement and finance teams real
  // time answers"), not the equal opportunity lines ("We are committed to
  // building a team…" became the skill "Committed"), and not what the job
  // takes away ("without waiting on a human in the loop" became
  // "Human-in-the-loop Review").
  const JF_EEO = /\b(?:equal (?:employment )?opportunit|committed to (?:building|creating|fostering|providing|ensuring|diversity)|evaluate (?:all )?candidates|without regard to|protected (?:veteran|characteristic)|reasonable accommodations?|privacy (?:policy|notice)|e-verify)/i;
  // Both pure and asked for on every pass of the fit: kept once per ad.
  // Notices to applicants, not the job (132 ads from 22 employers, 23 Dec 2026):
  // "Stay alert to recruitment fraud", "export controls and licensing
  // requirements", "written communication be compatible with screen readers" put
  // Recruitment, Licensing and Written communication on the CV. Whole sentence
  // goes; the same word asked for anywhere else still counts.
  const JF_NOTICE = /\brecruitment (?:fraud|scams?|privacy)\b|\bcompatible with screen readers\b|\bcompatible screen reader\b|\bexport controls? and licensing\b|\bcameras? on during\b|\bautomated employment decision tools?\b|\bcandidate (?:information is|privacy (?:policy|notice|statement))\b|\baccommodations? (?:throughout|during|in) (?:the|our) (?:recruit\w*|hiring|interview|application)\b|\b(?:recruitment|recruiting) and hiring process\b/i;
  const JF_SKILL_AD_MEMO = new Map();
  function jfSkillAd(ad, company) {
    const mk = String(company || '') + '\u0000' + String(ad || '');
    if (JF_SKILL_AD_MEMO.has(mk)) return JF_SKILL_AD_MEMO.get(mk);
    if (JF_SKILL_AD_MEMO.size > 50) JF_SKILL_AD_MEMO.clear();
    const res = jfSkillAdOnce(ad, company);
    JF_SKILL_AD_MEMO.set(mk, res);
    return res;
  }
  function jfSkillAdOnce(ad, company) {
    const firm = String(company || '').trim().split(/\s+/)[0] || '';
    const ABOUT = new RegExp('^\\s*(?:about (?:us|the company|the business' + (firm.length > 1 ? '|' + jfEsc(firm) + '(?:\\s+[A-Z][a-z]+)?' : '') + ')|who we are|our (?:company|story))\\s*:?\\s*$', 'i');
    // "ABOUT THE ROLE:" ends the pitch too (Notion, 19 Dec 2026).
    const heading = (l) => { const t = l.trim(); return t.length > 1 && t.length <= 60 && !/[.!?;,]$/.test(t) && !/^[-•*●▪]/.test(t); };
    const out = [];
    let about = false;
    const all = String(ad || '').split('\n');
    all.forEach((l, i) => {
      // Only the pitch at the top: an "About <firm>" at the foot sits over the
      // legal lines Jobscan reads ("Confidentiality", OpenAI 17 Dec 2026).
      if (ABOUT.test(l) && i < all.length * 0.4) { about = true; return; }
      if (about && heading(l)) about = false;
      if (about) return;
      // Jobscan still reads these lines ("Building teams" in Asana's, 18 Dec
      // 2026): only "committed", a pledge and no skill, goes.
      // Nor a trait the employer claims for itself (45 Datadog ads, 22 Dec 2026):
      // "consistent with legal requirements" and "the creativity [our office
      // culture] brings to the table" put Consistent and Creativity on the CV.
      // "Resolve issues" in the same pitch stays: a real scan lists it.
      out.push(l.split(/(?<=[.!?])\s+/).filter((q) => !JF_NOTICE.test(q)).map((q) => (JF_EEO.test(q) ? q.replace(/\bcommitted\b/gi, ' ') : q))
        .map((q) => (/\b(?:office|company|our) culture\b/i.test(q) ? q.replace(/\bcreativity\b/gi, ' ') : q))
        .join(' ')
        .replace(/\b(?:(?:stays?|remains?|kept|keeps?)\s+consistent\b|consistent(?=\s+(?:with|across)\b))/gi, ' ')
        .replace(/\b(?:without|no longer|instead of|rather than|removing|remove|eliminat\w*)\s+(?:\w+\s+){0,3}(?:a\s+|the\s+)?humans?[- ]in[- ]the[- ]loop\b/gi, ' '));
    });
    return out.join('\n');
  }
  // The ad's own spelling of a keyword-table name: "Performance optimization"
  // and "Data modeling" in an American ad, never the table's "Optimisation"
  // or "Modelling" (Terzo, 19 Dec 2026: both forms on one CV).
  const JF_SPELL_MEMO = new Map();
  function jfAdSpelling(label, ad) {
    const mk = String(label) + '\u0000' + String(ad || '');
    if (JF_SPELL_MEMO.has(mk)) return JF_SPELL_MEMO.get(mk);
    if (JF_SPELL_MEMO.size > 2000) JF_SPELL_MEMO.clear();
    const res = jfAdSpellingOnce(label, ad);
    JF_SPELL_MEMO.set(mk, res);
    return res;
  }
  function jfAdSpellingOnce(label, ad) {
    const pat = jfEsc(String(label)).replace(/is(?=ation|e\b|ed\b|ing\b|er\b)/gi, 'i[sz]').replace(/iz(?=ation|e\b|ed\b|ing\b|er\b)/gi, 'i[sz]')
      .replace(/ll(?=ing\b|ed\b|er\b)/gi, 'll?').replace(/(?:\\s|[ -])+/g, '[\\s-]+');
    const m = new RegExp('(?:^|[^A-Za-z0-9])(' + pat + ')(?![A-Za-z0-9])', 'i').exec(String(ad || ''));
    if (!m) return label;
    const got = m[1].replace(/\s+/g, ' ');
    if (got.toLowerCase() === String(label).toLowerCase()) return label;
    const lw = String(label).split(/[\s-]+/), gw = got.split(/([\s-]+)/);
    let k = 0;
    return gw.map((w) => { if (/^[\s-]+$/.test(w)) return w; const L = lw[k++] || ''; return /^[A-Z]{2,}$/.test(L) ? w.toUpperCase() : /^[A-Z]/.test(L) ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join('');
  }
  function jfAiCount(ad) {
    const body = jfAdWork(ad);
    return jfCount(body, 'machine learning') + jfCount(body, 'AI') + jfCount(body, 'ML') + jfCount(body, 'NLP');
  }
// The themes a job ad stresses, each with the words Max's own bullets use
// for that work (proof-sentence ranking, 3.13.50).
const JF_FIGURE = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundreds?|thousands?|millions?|billions?)\b/i;
const JF_THEMES = [
  [/\b(?:deals?|quotes?|quote-to-\w+|CPQ|pricing|contracts?|sales|bids?|proposals?|commercial|pre-?sales|go-to-market|GTM|revenue)\b/gi, /\b(?:pre-sales|bids?|sales|deals?|proposals?|commercial|revenue)\b/i],
  [/\b(?:customers?|clients?|renewals?|retention|adoption|onboarding|executives?|relationships?|accounts?)\b/gi, /\b(?:clients?|customers?|CTOs?|presented|presenting|clinical team|committee)\b/i],
  [/\b(?:financ\w*|forecast\w*|audits?|reporting|revenue recognition|accounting|month[- ]end)\b/gi, /\b(?:financ\w*|reporting|month end|audit|IFRS|credit risk|regulatory)\b/i],
  [/\b(?:architect\w*|integrations?|cloud|migrat\w*|infrastructure|platforms?)\b/gi, /\b(?:architecture|AWS|migration|microservices|cloud|infrastructure|platform)\b/i],
  [/\b(?:process(?:es)?|automat\w*|workflows?|playbooks?|efficien\w*)\b/gi, /\b(?:automated|automation|process|pipeline|cycle)\b/i],
];
  // The ad's own tools that the CV's experience and project bullets show at
  // work, most-mentioned first, at most 3. Skills rows never count: the ad's
  // tools are already added there by then (3.13.45).
  function jfProvenTools(ad, company, lines) {
    let sec = '';
    const isHead = (l) => JF_HEAD.test(String(l || '').trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
    const bul = lines.filter((l) => { if (isHead(l)) sec = l.trim(); return JF_BUL.test(l) && /EXPERIENCE|EMPLOYMENT|WORK HISTORY/i.test(sec); }).join('\n');
    const firm = String(company || '').trim().toLowerCase();
    // 3.13.48: tools, never fields ("working with Data Science, SQL and Python").
    const taxTool = (t) => { try { const T = root.KeywordTaxonomy; return !!(T && T.categoryOf && AD_TOOL_KIND.has(T.categoryOf(t))); } catch (e) { return false; } };
    return adTools(ad, company).filter((t) => t.toLowerCase() !== firm && !/^(?:AI|ML|GenAI|Git|Excel|Office|Make)$/i.test(t) && !JF_NOT_TOOL.test(t) && (/^\S+$/.test(t) || taxTool(t)) && !JF_FIELD.test(t))
      .map((t, n) => ({ t, c: jfCount(ad, t), n })).filter((x) => x.c >= 1 && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(x.t) + '(?![A-Za-z0-9+#])', 'i').test(bul))
      .sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 3).map((x) => x.t);
  }
  // Kinds of work the keyword table files with the tools; never "working with" ones (extension 3.13.57).
  const JF_NOT_TOOL = /^(?:back[- ]?end|front[- ]?end|full[- ]?stack|software engineering|cloud|cloud infrastructure|apis?|automation|observability|reliability|architecture|security|localization|microservices|distributed systems|data pipelines|monitoring|scripting|programming|coding|ci\/cd)$/i;
  const JF_FIELD = /^(?:data science|machine learning|statistics|analytics|data analysis|software engineering|data engineering)$/i;
  const jfAndJoin = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
  // "working with" names only ad tools the bullets prove: 2 or more replace
  // the list; exactly 1 replaces it when the current tools are ones the ad
  // never names (one ad tool beats three the ad never names).
  function jfWorkingWith(sum, ad, company, lines) {
    const tl = jfProvenTools(ad, company, lines);
    // Website only (18 Dec fifth follow-up): the server's own summary step can
    // hand over soft words as tools ("working with AI, Training and
    // Cross-functional"). Only a tool stays: one the ad's tool list or the
    // taxonomy knows, never a bare AI/ML, never a field.
    {
      const now0 = (/, working with ([^.]+)\./.exec(sum) || [])[1] || '';
      if (now0) {
        const adT = new Set(adTools(ad, company).map((t) => String(t).toLowerCase()));
        const taxTool = (t) => { try { const T = root.KeywordTaxonomy; return !!(T && T.categoryOf && AD_TOOL_KIND.has(T.categoryOf(t))); } catch (e) { return false; } };
        const parts = now0.split(/,\s*|\s+and\s+/).map((w) => w.trim()).filter(Boolean);
        // His jobs' bullets only: a project's stack line is no job done with
        // the tool ("working with Kafka" from SignalDesk alone, Terzo 19 Dec 2026).
        let sec2 = '';
        const isHead2 = (l) => JF_HEAD.test(String(l || '').trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
        const bul = lines.filter((l) => { if (isHead2(l)) sec2 = l.trim(); return JF_BUL.test(l) && /EXPERIENCE|EMPLOYMENT|WORK HISTORY/i.test(sec2); }).join('\n');
        const atJob = (w) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(w) + '(?![A-Za-z0-9+#])', 'i').test(bul);
        const kept = parts.filter((w) => !/^(?:AI|ML|GenAI)$/i.test(w) && !JF_FIELD.test(w) && !JF_NOT_TOOL.test(w) && (adT.has(w.toLowerCase()) || taxTool(w)) && atJob(w));
        if (kept.length !== parts.length) sum = kept.length ? sum.replace(/(, working with )([^.]+?)\./, (m0, a) => a + jfAndJoin(kept) + '.') : sum.replace(/, working with [^.]+\./, '.');
      }
    }
    const nowW = (/working with ([^.]+)\./.exec(sum) || [])[1] || '';
    const nowAd = nowW.split(/,\s*|\s+and\s+/).some((w) => w.trim() && jfCount(ad, w.trim()) > 0);
    // An opener built from the roles carries no tools of its own: it names
    // the ad's tools the bullets prove, or none.
    if (!nowW && tl.length) return sum.replace(/^([^.]*?years? of experience at [^.]*?)\./, (m0, a) => a + ', working with ' + jfAndJoin(tl) + '.');
    if (tl.length >= 2 || (tl.length === 1 && !nowAd)
      // Some of the ad's tools at work, beside ones it never names
      // ("working with Python, SQL and Tableau" for a Python-only ad,
      // Terzo 19 Dec 2026): only the ad's stay.
      || (tl.length && nowW.split(/,\s*|\s+and\s+/).some((w) => w.trim() && jfCount(ad, w.trim()) === 0)))
      return sum.replace(/(years? of experience[^.]*?, working with )([^.]+?)\./, (m0, a) => a + jfAndJoin(tl) + '.');
    // 3.13.48: no tool of the ad's at work in the bullets, and the ones named
    // now are none of the ad's ("Python, SQL and Tableau" on a customer success
    // CV): the clause goes rather than claim tools the job never asks for.
    if (!tl.length && nowW && !nowAd) return sum.replace(/, working with [^.]+\./, '.');
    // A field among the tools named now goes; the tools beside it stay.
    if (nowW) {
      const parts = nowW.split(/,\s*|\s+and\s+/).map((w) => w.trim()).filter(Boolean);
      const kept = parts.filter((w) => !JF_FIELD.test(w));
      if (kept.length !== parts.length) return kept.length ? sum.replace(/(, working with )([^.]+?)\./, (m0, a) => a + jfAndJoin(kept) + '.') : sum.replace(/, working with [^.]+\./, '.');
    }
    return sum;
  }
  // The experience bullet the summary's proof sentence (its second sentence)
  // quotes: the one sharing the longest run of opening words, 5 or more.
  function jfProofLine(lines) {
    const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(String(l).trim()));
    if (at < 0) return -1;
    const sum = String(lines[at + 1] || '');
    const proof = (sum.split(/(?<=\.)\s+/)[1] || '').replace(/^At [^,]+,\s+/, '');
    if (!proof || /^Brings /.test(proof)) return -1;
    const key = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
    const want = key(proof); let best = -1, run = 4, sec = '';
    lines.forEach((l, n) => {
      const t = String(l).trim();
      if (JF_HEAD.test(t) && !/\d{4}/.test(t) && t.split(/\s+/).length <= 5) sec = t;
      if (!JF_BUL.test(l) || !/EXPERIENCE|EMPLOYMENT/i.test(sec)) return;
      const got = key(l.replace(JF_BUL, '')); let k = 0;
      while (k < want.length && k < got.length && (want[k] === got[k] || (k < 3 && want[k].slice(0, 4) === got[k].slice(0, 4)))) k++;
      if (k > run) { run = k; best = n; }
    });
    return best;
  }
  const JF_PAST = { own: 'owned', manage: 'managed', maintain: 'maintained', operate: 'operated', support: 'supported', run: 'ran', lead: 'led' };
  // An engineering ad that names no tools ("Staff Software Engineer - Hosting
  // Services", Airbnb, 19 Dec 2026) left the opener at "Software Engineer with
  // 9+ years of experience at Meta, ...": nothing of the job. It names the
  // ad's main kinds of work, most named first, that his jobs' bullets show
  // (3.13.60). Never beside a "working with" list.
  const JF_AREAS = [
    ['backend systems', /\bback[- ]?end\b/gi, /\bback[- ]?end\b/i],
    ['APIs', /\bAPIs?\b/g, /\bAPIs?\b|\bREST\b|GraphQL|\bendpoints?\b/],
    ['distributed systems', /\bdistributed (?:systems?|services|architectures?)\b/gi, /\bdistributed\b|\bmicroservices?\b/i],
    ['data pipelines', /\bdata pipelines?\b/gi, /\b(?:data|etl|elt|spark|pyspark|presto|streaming)\b[^.\n]{0,20}\bpipelines?\b/i],
    ['microservices', /\bmicroservices?\b/gi, /\bmicroservices?\b/i],
    ['cloud infrastructure', /\bcloud infrastructure\b/gi, /\b(?:AWS|Azure|GCP|EKS|Terraform)\b/],
  ];
  function jfOpenerAreas(sum, ad, bul, adTitle) {
    if (!/\b(?:engineer|developer|architect|programmer)\b/i.test(String(adTitle || ''))) return sum;
    if (/, (?:working with|building) [^.]+\./.test(sum.split(/(?<=\.)\s+/)[0] || '')) return sum;
    const hits = JF_AREAS.map(([label, adRe, workRe], n) => ({ label, c: (String(ad).match(adRe) || []).length, n, ok: workRe.test(bul) }))
      .filter((x) => x.c >= 2 && x.ok).sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 3).map((x) => x.label);
    if (!hits.length) return sum;
    const join = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
    return sum.replace(/^([^.]*?years? of experience at [^.]*?)\./, (m0, a) => a + ', building ' + join(hits) + '.');
  }
  // "<current title> with N+ years of experience at A, B and C, working with
  // Python, SQL and Tableau." from the role lines ("Meta<TAB>Dublin" / title /
  // "Jan 2023 - Present", or "Title | Employer 01/2023 – Present").
  function jfSeedOpener(lines, sec) {
    const DATE = /^\s*((?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?(\d{4}))\s*(?:[-–—]|to)\s*(?:Present|Current|Now|(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4})\s*$/i;
    const shortCo = (c) => { const p = /\(([^)]+)\)\s*$/.exec(c); return (p ? p[1] : c).replace(/\s+Platforms\b/, '').replace(/,?\s+(?:Inc\.?|plc|LLC|Ltd\.?|Limited|GmbH|S\.?A\.?)$/i, '').trim(); };
    const roles = []; let firstYear = 9999;
    lines.forEach((l, n) => {
      if (!/EXPERIENCE|EMPLOYMENT/i.test(sec[n] || '')) return;
      let d = DATE.exec(l); let title = '', co = '';
      if (d && n >= 2) { title = String(lines[n - 1] || '').trim(); co = String(lines[n - 2] || '').split('\t')[0].trim(); }
      else {
        const m = /^\s*([^|\t]+?)\s+\|\s+(.+?)\s+((?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4}\s*[-–—]\s*\S.*)$/.exec(l);
        if (!m) return; d = DATE.exec(m[3]); if (!d) return; title = m[1].trim(); co = m[2].trim();
      }
      if (!title || !co || /^[-•●▪◦*]/.test(title) || title.split(/\s+/).length > 7) return;
      firstYear = Math.min(firstYear, +d[2]);
      roles.push({ title, co: shortCo(co) });
    });
    if (!roles.length || firstYear > 3000) return '';
    const years = Math.max(1, new Date().getFullYear() - firstYear);
    const cos = roles.map((r) => r.co).filter((c, k, a) => c && a.indexOf(c) === k);
    const join = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
    return roles[0].title + ' with ' + years + '+ years of experience at ' + join(cos) + '.';
  }
  function jfHeldTitles(lines) {
    const out = []; let sec = '';
    for (let n = 0; n < lines.length; n++) {
      const l = String(lines[n] || '');
      if (JF_HEAD.test(l.trim()) && !/\d{4}/.test(l) && l.trim().split(/\s+/).length <= 5) { sec = l.trim(); continue; }
      if (/EXPERIENCE|EMPLOYMENT/.test(sec) && /\t/.test(l) && !JF_BUL.test(l) && String(lines[n + 1] || '').trim()) out.push(String(lines[n + 1]).trim());
    }
    return out;
  }
  function jfOpener(adTitle, heldTitles) {
    let t = String(adTitle || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    // "Director, Solutions Engineering" -> "Solutions Engineering"; the team after a comma goes.
    let core = t.replace(JF_SENIOR, '').replace(/^,\s*/, '').trim();
    if (/,/.test(core) && JF_SENIOR.test(t)) core = core.split(',').slice(-1)[0].trim();
    else core = core.split(/\s*[,|–—]\s*|\s+-\s+/)[0].trim();
    const held = JF_HELD.find((pair) => pair[0].test(core) && jfBacked(pair, heldTitles));
    if (!held) return '';
    if (/engineering$/i.test(core)) core = core.replace(/engineering$/i, 'Engineer');
    return core.charAt(0).toUpperCase() + core.slice(1);
  }
  // Skill-shaped phrases in the ad ("integration patterns", "business case",
  // "solutions architecture"): a domain word, then a skill noun. Jobscan lists
  // these as hard skills; a fixed word list cannot know every ad's.
  const JF_MINE_HEAD = 'engineering|technologies|patterns|tuning|support|analytics|processing|tools|software|sales|case|cases|architecture|evaluation|evaluations|strategy|security|testing|systems|intelligence|development|management|modeling|modelling|analysis|operations|automation|governance|integration|integrations|pipelines|infrastructure|optimization|optimisation|research|science|learning|quality|migration|migrations|monitoring|reporting|visualization|visualisation|warehousing|compliance|planning|enablement|deployment|frameworks|privacy|consulting|prototyping|experimentation|segmentation|attribution|instrumentation|orchestration|observability|retrieval|onboarding|adoption|implementation|scoping|discovery|forecasting|budgeting|auditing|mapping|requirements|methodology|methodologies|controls|principles|recognition|pricing|licensing|practices|design|models|data|integrity|marketing|generation|programming|techniques|assessment|assessments|database|databases|communication|leadership|interaction|interactions|demonstrations|presentations|services|environment|environments|specs|specifications|trails|applications|manipulation|knowledge|documentation|base';
  const JF_MINE_FIRST = new RegExp('^(?:' + ['data', 'cloud', 'solutions?', 'account', 'business', 'product', 'customer', 'technical', 'software', 'sales', 'security', 'platform', 'analytics', 'integration', 'performance', 'production', 'streaming', 'workflow', 'query', 'metadata', 'dimensional', 'statistical', 'feature', 'model', 'machine', 'deep', 'distributed', 'systems?', 'network', 'backend', 'frontend', 'full-stack', 'web', 'mobile', 'enterprise', 'financial', 'revenue', 'risk', 'market', 'marketing', 'user', 'quality', 'process', 'project', 'program', 'change', 'release', 'incident', 'capacity', 'cost', 'pricing', 'contract', 'vendor', 'supply', 'demand', 'workforce', 'inventory', 'portfolio', 'clinical', 'regulatory', 'information', 'knowledge', 'content', 'search', 'recommendation', 'experimentation', 'survival', 'power', 'a/b', 'time-series', 'sql', 'python', 'ci/cd', 'etl', 'elt', 'gtm', 'go-to-market', 'saas', 'devops', 'mlops', 'llm', 'nlp', 'ai', 'ml', 'automated', 'advanced', 'predictive', 'exploratory', 'real-time', 'batch', 'event', 'operational', 'pre-sales', 'presales', 'post-sales', 'digital', 'application', 'applied', 'cloud-native', 'open-source', 'embedded', 'hardware', 'unit', 'regression', 'load', 'penetration', 'threat', 'identity', 'access', 'developer', 'test', 'code', 'database', 'schema', 'pipeline', 'reliability', 'observability', 'prompt', 'retrieval', 'conversational', 'generative', 'language', 'vision', 'speech', 'fraud', 'payments?', 'billing', 'compliance', 'audit', 'tax', 'treasury', 'investment', 'trading', 'credit', 'expansion', 'renewal', 'commercial', 'solution', 'deployment', 'assurance', 'research', 'usability', 'growth', 'lifecycle', 'stakeholder', 'partner', 'channel', 'ecosystem', 'service', 'it',
    // Finance, analyst and science ads (Datadog, Bosch, Cloudflare, OpenAI, 17 Dec 2026).
    'internal', 'deal', 'accounting', 'emerging', 'computer', 'google', 'semi-structured', 'structured', 'unstructured', 'big', 'order', 'quote', 'sox', 'gaap', 'ifrs', 'agile', 'scrum', 'waterfall', 'requirements', 'system', 'api', 'interface', 'ux', 'ui', 'territory', 'account-based',
    // Lead-in labels and skill phrases of pre-sales, consulting and engineering ads (MongoDB, Airtable, Squarespace, 17 Dec 2026).
    'relational', 'database', 'design', 'effective', 'written', 'verbal', 'client', 'thought', 'lead', 'vector', 'graph', 'needs', 'executive', 'stakeholder', 'growth', 'content',
    // Okta, Databricks, Robinhood, Reddit, Affirm (17 Dec 2026).
    'professional', 'audit', 'domain', 'web', 'large-scale'].join('|') + ')$');
  // A skill noun that only reads as a skill after some words.
  const JF_MINE_ONLY = { intelligence: /^(?:business|threat|competitive|market|artificial|signals|customer|sales|revenue|security|cyber|geospatial|conversation|document)$/, demonstrations: /^(?:product|technical|live|customer)$/, presentations: /^(?:sales|executive|technical|customer|client)$/, services: /^(?:professional|cloud|web|data|managed|financial)$/, environment: /^(?:production|cloud|test|development|regulated)$/, environments: /^(?:production|cloud|test|development|regulated)$/, specs: /^(?:technical|product|design|api)$/, specifications: /^(?:technical|product|design|api|functional)$/, trails: /^(?:audit)$/, applications: /^(?:web|mobile|cloud|enterprise|data|ai|ml|business)$/, manipulation: /^(?:data)$/, documentation: /^(?:technical|product|api|user|system|process|engineering|software)$/, base: /^(?:knowledge)$/, knowledge: /^(?:domain|technical|product|business|industry)$/, marketing: /^(?:account-based|product|content|growth|digital|performance|b2b|field|partner)$/, generation: /^(?:demand|lead|pipeline|code)$/, programming: /^(?:database|systems?|python|sql|java|network|object-oriented|functional)$/, techniques: /^(?:sales|statistical|modell?ing|machine|optimi[sz]ation|design|testing|analytics?)$/, assessment: /^(?:risk|security|needs|technical|impact|vendor|control)$/, assessments: /^(?:risk|security|needs|technical|impact|vendor|control)$/, database: /^(?:relational|sql|vector|graph|cloud|document|distributed)$/, databases: /^(?:relational|sql|vector|graph|cloud|document|distributed)$/, communication: /^(?:effective|written|verbal|customer|technical|executive|stakeholder|business|client)$/, leadership: /^(?:business|technical|thought|product|engineering|executive)$/, interaction: /^(?:client|customer|user)$/, interactions: /^(?:client|customer|user)$/, patterns: /^(?:design|integration|architecture|architectural|data|software|cloud|security|api|usage|access)$/, integrity: /^(?:data|system|financial)$/, data: /^(?:semi-structured|structured|unstructured|big|time-series|geospatial|financial|clinical|transactional|master|reference)$/, practices: /^(?:accounting|engineering|security|devops|agile|coding|development|data)$/, design: /^(?:solution|system|product|data|api|database|schema|interface|ux|ui|experiment|experimental|software)$/, models: /^(?:predictive|statistical|machine|ml|ai|language|data|financial|risk|pricing|forecasting)$/, recognition: /^(?:revenue|speech|image|pattern)$/, pricing: /^(?:deal|product|usage|dynamic)$/, support: /^(?:production|customer|technical|it|sales|decision|user)$/, adoption: /^(?:product|customer|ai|cloud)$/, systems: /^(?:distributed|ai|ml|data|embedded|recommendation|search|payments?|billing|backend|real-time|accounting|financial|erp|crm|computer|information|operating)$/ };
  function jfMine(ad) {
    const cut = String(ad || '').split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
    const re = new RegExp('\\b([A-Za-z][A-Za-z+#/-]{1,24})\\s+(' + JF_MINE_HEAD + ')\\b', 'gi');
    const out = new Map();
    let m;
    while ((m = re.exec(cut))) {
      const w1 = m[1].toLowerCase(), h = m[2].toLowerCase();
      re.lastIndex = m.index + m[1].length + 1;
      if (!JF_MINE_FIRST.test(w1)) continue;
      if (JF_MINE_ONLY[h] && !JF_MINE_ONLY[h].test(w1)) continue;
      let form = m[1] + ' ' + m[2];
      const third = new RegExp('^\\s+(' + JF_MINE_HEAD + ')\\b', 'i').exec(cut.slice(m.index + m[0].length));
      if (third && /^(?:principles|controls|systems|practices|engineering|design|strategy|management|analytics)$/i.test(third[1])) form += ' ' + third[1];
      const k = form.toLowerCase();
      const v = out.get(k) || { form, n: 0 };
      v.n++; out.set(k, v);
    }
    return [...out.values()].sort((a, b) => b.n - a.n).map((v) => ({ t: v.form, n: v.n }));
  }

  const JF_NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  function jfFigures(line) {
    const W = Object.keys(JF_NUM).join('|');
    return String(line)
      .replace(new RegExp('\\b(' + W + ') and a half\\b', 'gi'), (m, w) => JF_NUM[w.toLowerCase()] + '.5')
      // "a two year backlog" -> "a 2-year backlog"; "five month contract" -> "5-month contract"
      .replace(new RegExp('\\b(' + W + ')[ -](year|month|week|day|hour|minute|person|step|stage|phase)\\b(?!s)', 'gi'), (m, w, u) => JF_NUM[w.toLowerCase()] + '-' + u)
      .replace(new RegExp('\\b(' + W + ')\\b(?=\\s+[a-z])', 'g'), (m, w) => String(JF_NUM[w]));
  }
  // The ad's skills Jobscan lists that the CV text does not show yet, best
  // first. Server change: the extension's block, lifted out of jobscanFit
  // unchanged so the final check (keyword_coverage) reads the ad with the
  // very same rules; an empty CV text gives every skill the ad names.
  // fx (website, extension 3.13.55-3.13.56 parity): { lines, first, changes } of
  // the CV being fitted, so a Jobscan name the ad repeats is not taken as
  // covered by the headline alone, and the CV's spelling of a name takes the
  // ad's hyphenation in place. Without fx (the exported helper) it only lists.
  const vocabRe = new Map();
  function jfWanted(ad, company, cvNow, fx) {
      ad = jfSkillAd(ad, company);
      const T = root.KeywordTaxonomy;
      const firm = String(company || '').trim().toLowerCase();
      const parent = (/\bpart of ([A-Z][A-Za-z0-9]+)|\bacquired by ([A-Z][A-Za-z0-9]+)/.exec(ad) || []).slice(1).filter(Boolean).map((x) => x.toLowerCase());
      const has = (t) => !!cvNow && jfRe(t, '').test(cvNow);
      const want = [];
      // Named business tools too (Salesforce, Looker, NetSuite): Jobscan lists them as hard skills.
      const TECH = /^(?:Data Engineering|Machine Learning|Cloud & DevOps|Programming|Databases|Tools & Platforms|Analytics & Reporting)$/;
      // "our largest GTM segments" is not the product Segment: the ad must write
      // the name itself, capital and all (Datadog, 22 Dec 2026).
      const wordNotTool = (name) => /^(?:Segment|Heap)$/.test(name) && !new RegExp('[a-z,(/&]\\s*' + name + '\\b(?!\\s+[A-Z])').test(ad);
      try {
        if (T && typeof T.sweep === 'function') T.sweep(ad, 80).forEach((h) => {
          const cat = typeof T.categoryOf === 'function' ? T.categoryOf(h.label) : null;
          if (!cat || !TECH.test(cat) || h.label.length < 3 || /^(?:Make|R|C|Go|Rust)$/.test(h.label)) return;
          if (h.label.toLowerCase() === firm || parent.includes(h.label.toLowerCase()) || new RegExp('\\b' + jfEsc(h.label) + '\\b', 'i').test(firm)) return;
          if (/\bagents?\b/i.test(h.label)) return;
          if (wordNotTool(h.label)) return;
          const lab = jfAdSpelling(h.label, ad);
          if (!has(h.label) && !has(lab)) want.push({ t: lab, tool: /^[A-Z][A-Za-z0-9.+#]*$/.test(lab) && !/\s/.test(lab) });
        });
      } catch (e) {}
      // Words Jobscan lists as skills that no tool list names; the ad's own form is used.
      [[/\bMLOps\b/i, true], [/\bB2C\b/, false], [/\bB2B\b/, false], [/\bpricing\b/i, false], [/\bforecast(?:s|ing)?\b/i, false, 'Forecasting'],
        [/\bproduct usage\b/i, false], [/\breinforcement learning\b/i, false], [/\bneural networks?\b/i, false], [/\bprogramming skills\b/i, false],
        [/\bmath(?:ematics)?\b/i, false], [/\bcomputer vision\b/i, false], [/\bdata visuali[sz]ation\b/i, false], [/\bdata modell?ing\b/i, false],
        [/\bETL\b/, true], [/\bpragmatic\b/i, false], [/\blarge language models?\b/i, false], [/\bLLMs?\b/, true],
        [/\bgenerative AI\b/i, false], [/\bstatistical analysis\b/i, false], [/\bdata quality\b/i, false], [/\bunit testing\b/i, false],
        [/\bsystem design\b/i, false], [/\bAPIs?\b/, true], [/\bmicroservices\b/i, false], [/\bstakeholder management\b/i, false],
        // Named in the ad's own form, which Jobscan reads literally.
        [/\bC\/C\+\+/, true], [/\bHive\b/, true], [/\bAI\/ML\b/, true], [/\bGCP\b/, true], [/\bK8s\b/, true], [/\bJS\b/, true], [/\bdata warehouse\b/i, false],
        // Strategy, operations and business ads.
        [/\bmanagement consulting\b/i, false], [/\bbusiness analytics\b/i, false], [/\bbusiness strategy\b/i, false], [/\bidentify trends\b/i, false],
        [/\buser research\b/i, false], [/\bfintech\b/i, false], [/\bmarket research\b/i, false], [/\bcompetitive analysis\b/i, false],
        [/\bfinancial model(?:l)?ing\b/i, false], [/\bproduct strategy\b/i, false], [/\bstrategic planning\b/i, false], [/\bbudgeting\b/i, false],
        [/\bdata storytelling\b/i, false], [/\bprocess improvement\b/i, false], [/\broot cause analysis\b/i, false], [/\bproduct roadmaps?\b/i, false],
        [/\bExcel\b/, true], [/\bLooker\b/, true], [/\bdbt\b/, true], [/\bSnowflake\b/, true], [/\bBigQuery\b/, true], [/\bJira\b/, true],
        // Soft skills in the ad's own words (counted literally by Jobscan).
        [/\bexcellent (?:written|verbal|oral)? ?communication\b/i, false], [/\b(?:written|verbal|oral) communication skills\b/i, false],
        [/\bcollaborative\b/i, false], [/\bcreative\b/i, false], [/\bcuriou(?:s|sity)\b/i, false], [/\bdetail[- ]oriented\b/i, false],
        [/\bself[- ]starter\b/i, false], [/\bcritical thinking\b/i, false], [/\binterpersonal skills\b/i, false], [/\bpresentation skills\b/i, false],
        [/\btime management\b/i, false], [/\badaptab(?:le|ility)\b/i, false], [/\bproactive\b/i, false], [/\bresourceful\b/i, false],
        // One-word skills Jobscan lists, in the ad's form (17 Dec 2026).
        [/\bquoting\b/i, false], [/\blicensing\b/i, false], [/\bprocurement\b/i, false], [/\btroubleshooting\b/i, false], [/\btroubleshoot\b/i, false],
        [/\bscripting\b/i, false], [/\bdebugging\b/i, false], [/\binvoicing\b/i, false], [/\bnegotiation\b/i, false], [/\breconciliations?\b/i, false],
        [/\bprototyping\b/i, false], [/\bbilling\b/i, false], [/\bscheduling\b/i, false],
        // Compliance and business acronyms, as the ad writes them.
        [/\bSOC ?2\b/, true], [/\bSOC\b(?! ?2)/, true], [/\bGRC\b/, true], [/\bSOX\b/, true], [/\bGDPR\b/, true], [/\bHIPAA\b/, true], [/\bPCI(?:[- ]DSS)?\b/, true],
        [/\bKPIs?\b/, true], [/\bOKRs?\b/, true], [/\bSLAs?\b/, true], [/\bCRM\b/, true], [/\bERP\b/, true],
        [/\blistening\b/i, false], [/\bcoachable\b/i, false], [/\bwork autonomously\b/i, false], [/\bresilien(?:t|ce)\b/i, false], [/\bempath(?:y|etic)\b/i, false], [/\borgani[sz]ed\b/i, false], [/\b(?:MS|Microsoft) (?:Excel|Office|PowerPoint|Word|Power BI)\b/, true],
        // Soft skills as Jobscan names them.
        [/\b(?:verbal and written|written and verbal) communication skills\b/i, false], [/\bcritical thinking skills\b/i, false], [/\borgani[sz]ational skills\b/i, false],
        [/\bability to work independently\b/i, false], [/\bwork independently\b/i, false], [/\bmanage multiple projects\b/i, false], [/\bcritical thinker\b/i, false],
        [/\bcreative problem[- ]solver\b/i, false], [/\bproblem[- ]solver\b/i, false], [/\bpositive attitude\b/i, false], [/\bwork cross[- ]functionally\b/i, false],
        [/\bresolve issues\b/i, false], [/\bidentifying opportunities\b/i, false], [/\battention to detail\b/i, false], [/\bteam player\b/i, false],
        [/\bself[- ]motivated\b/i, false], [/\bmultitask(?:ing)?\b/i, false], [/\bsound judge?ment\b/i, false], [/\boperational excellence\b/i, false],
        [/\bstrategic thinking\b/i, false], [/\bproblem[- ]solving skills\b/i, false], [/\bhigh agency\b/i, false], [/\bstructured thinking\b/i, false],
        // One-word skills Jobscan lists in business and customer-facing ads.
        [/\bprocurement\b/i, false], [/\btroubleshoot(?:ing)?\b/i, false], [/\bdemonstrations?\b/i, false, 'Demonstrations'], [/\boutreach\b/i, false],
        [/\bconfidentiality\b/i, false], [/\bpre-?sales\b/i, false, 'Pre-sales'], [/\bnegotiation\b/i, false], [/\bprospecting\b/i, false],
        [/\bdocumentation\b/i, false], [/\bmentoring\b/i, false], [/\bdebugging\b/i, false], [/\bscripting\b/i, false], [/\bbenchmarking\b/i, false],
        [/\bability to collaborate\b/i, false], [/\binteracting with customers\b/i, false], [/\b(?:exercise )?sound judg(?:e)?ment\b/i, false],
        // Customer, leadership and engineering phrases Jobscan lists (Datadog, Stripe, Samsara, GitLab, Intercom, 17 Dec 2026).
        [/\bbuild(?:ing)? (?:strong )?relationships\b/i, false, 'Build relationships'], [/\badvocacy\b/i, false], [/\bbusiness reviews\b/i, false],
        [/\brelationship management\b/i, false], [/\bbilingual\b/i, false], [/\bmeticulous\b/i, false], [/\bprovide guidance\b/i, false],
        [/\btechnical experience\b/i, false], [/\bfailure modes\b/i, false], [/\bsolving problems\b/i, false], [/\bmanage a team\b/i, false],
        [/\brecruitment\b/i, false], [/\bcompetitive landscape\b/i, false], [/\boperational support\b/i, false], [/\bRuby on Rails\b/, true],
        [/\bcross-functional teams?\b/i, false],
        [/\bhighly competitive\b/i, false], [/\bconsistent\b/i, false], [/\bprioriti[sz]ing\b/i, false],
        // Five new ads scanned once each (MongoDB, Figma, Squarespace, Airtable, 17 Dec 2026).
        [/\bMCP\b/, true], [/\bmarketing\b[\s\S]*\bmarketing\b/i, false, 'Marketing'], [/\bcustomer[- ]centric\b/i, false], [/\bstoryteller\b/i, false], [/\bstorytelling\b/i, false],
        [/\bbrainstorming\b/i, false], [/\bsupportive\b/i, false], [/\bcommitted\b/i, false], [/\bability to lead\b/i, false], [/\bpersonal connections?\b/i, false],
        [/\bshipping (?:[a-z-]+ )?(?:features|products|software|code)\b/i, false, 'Shipping features'], [/\bobjection handling\b/i, false], [/\bwhiteboarding\b/i, false],
        // Okta, Databricks, Robinhood, Reddit, Affirm (17 Dec 2026): acronyms, the ad's verb phrases and traits Jobscan lists.
        [/\bLDAP\b/, true], [/\bSSL\b/, true], [/\bTLS\b/, true], [/\bSSO\b/, true], [/\bSAML\b/, true], [/\bOAuth\b/, true], [/\bUI\b/, true], [/\bUX\b/, true], [/\bREST\b/, true],
        [/\beducate customers\b/i, false], [/\btroubleshoot issues\b/i, false], [/\bbest practices?\b/i, false], [/\binstrumentation\b/i, false], [/\bmentorship\b/i, false],
        [/\bdecision[- ]making\b/i, false, 'Decision making'], [/\bpersistence\b/i, false], [/\bpatience\b/i, false], [/\bdependable\b/i, false], [/\bsocial impact\b/i, false],
        [/\blarge[- ]scale distributed systems\b/i, false],
        [/\blarge[- ]scale distributed systems\b/i, false],
        // Platform and agent ads (Terzo Agent Platform, 19 Dec 2026): the ad's
        // own terms Max listed as missing.
        [/\bdistributed systems\b/i, false], [/\bcloud[- ]native\b/i, false], [/\bevent[- ]driven (?:systems|architectures?)\b/i, false],
        [/\bworkflow engines?\b/i, false], [/\bstate machines?\b/i, false], [/\bagent orchestration\b/i, false], [/\bknowledge graphs?\b/i, false],
        [/\bdistributed,? (?:cloud[- ]native )?(?:environments|systems)\b/i, false, 'Distributed systems'], [/\brelational (?:and non[- ]?relational )?(?:data ?stores|databases)\b/i, false],
        [/\bAzure Service Bus\b/, true], [/\bdistributed compute frameworks?\b/i, false]].forEach(([re, tool, label]) => {
        const m = re.exec(ad);
        if (!m) return;
        if (new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(m[0]) + '(?![A-Za-z0-9])', 'i').test(cvNow)) return;
        const raw = label || m[0];
        const t = /^[a-z]/.test(raw) ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
        want.push({ t, tool, cur: true });
      });
      // Every skill name Jobscan has listed in a real report (JF_VOCAB, extension
      // 3.13.45) that this ad writes word for word: Jobscan reads the same names
      // in every ad, so one list beats learning them ad by ad.
      {
        const cutAd = ad.split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
        JOBSCAN_VOCAB.forEach((name) => {
          if (firm && name.toLowerCase() === firm) return;
          if (wordNotTool(name)) return;
          let re = vocabRe.get(name);
          if (!re) { re = new RegExp('(?:^|[^A-Za-z0-9])(' + jfEsc(name).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + ')(?![A-Za-z0-9])', 'i'); vocabRe.set(name, re); }
          const m = re.exec(cutAd);
          if (!m) return;
          // A name the ad repeats counts in Skills even when the headline already
          // says it: "Technical support" 3 times in the ConnectWise ad, the CV's
          // only one was "Technical Support Engineer" under the name (3.13.55).
          const fl = fx && Array.isArray(fx.lines) ? fx.lines : null;
          const headOnly = !!fl && jfCount(ad, name) >= 2 && re.test(fl[fx.first + 1] || '');
          const notHead = headOnly ? fl.filter((l, k) => k !== fx.first + 1).join('\n') : cvNow;
          // The ad's own joining: "root-cause analysis" in the ad, "Root cause
          // analysis" on the CV read 0 of 2 on Jobscan (Scale AI, 3.13.56). Only
          // when the ad never writes the CV's way (Affirm writes both).
          if (fl) {
            const cvM = re.exec(notHead);
            const sep = (x) => x.replace(/[^\s-]+/g, '').replace(/\s+/g, ' ');
            const adAlso = cvM && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(cvM[1]) + '(?![A-Za-z0-9])', 'i').test(cutAd);
            if (cvM && !adAlso && cvM[1] !== m[1] && sep(cvM[1]) !== sep(m[1]) && /-/.test(m[1] + cvM[1])) {
              const form = /^[A-Z]/.test(cvM[1]) ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : m[1];
              const exact = new RegExp('(^|[^A-Za-z0-9])' + jfEsc(cvM[1]) + '(?![A-Za-z0-9])', 'g');
              for (let k = 0; k < fl.length; k++) if (k !== fx.first + 1) fl[k] = fl[k].replace(exact, (x, pre) => pre + form);
              if (Array.isArray(fx.changes)) fx.changes.push('spelt "' + cvM[1] + '" as the ad does: "' + form + '"');
              return;
            }
          }
          if (re.test(notHead) || (!headOnly && has(name)) || want.some((w) => w.t.toLowerCase() === name.toLowerCase())) return;
          // "Microsoft Azure" when the CV says "Azure": the tools row is renamed later.
          const bare = name.replace(/^(?:Microsoft|MS|Google)\s+/i, '');
          if (bare !== name && has(bare)) return;
          // Jobscan's own label ("Commercial acumen", not the ad's heading
          // "Commercial Acumen:"), unless the ad spells a product name with
          // inner capitals ("GitHub", "JavaScript").
          want.push({ t: jobscanLabel(name, m[1]), tool: false, vocab: true });
        });
      }
      // Every "... skills" phrase of the ad, whole ("Written and oral communication
      // skills", "leadership skills"): Jobscan lists them literally.
      {
        const cutAd = ad.split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
        const SK_W = /^(?:written|verbal|oral|communication|leadership|interpersonal|presentation|analytical|problem[- ]solving|organi[sz]ational|programming|technical|negotiation|people|management|collaboration|listening|time|critical|thinking|coding|consulting|customer|service|sales|storytelling|writing|research|quantitative|mathematical|relationship|decision[- ]making|and|or|&)$/i;
        const sre = /((?:[A-Za-z&-]+\s+){1,5})skills\b/g;
        let sm;
        while ((sm = sre.exec(cutAd))) {
          const tok = sm[1].trim().split(/\s+/);
          let i = tok.length;
          while (i > 0 && SK_W.test(tok[i - 1])) i--;
          while (i < tok.length && /^(?:and|or|&)$/i.test(tok[i])) i++;
          const ph = tok.slice(i).join(' ') + ' skills';
          if (tok.length - i < 1) continue;
          if (new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(ph) + '(?![A-Za-z0-9])', 'i').test(cvNow)) continue;
          want.push({ t: ph.charAt(0).toUpperCase() + ph.slice(1), tool: false, cur: true });
        }
      }
      // The employer's own product, when the ad is built on it ("Databricks" 12
      // times in a Databricks ad) and it is a named tool: Jobscan lists it.
      // Only when the ad names its products ("Databricks Lakehouse", "GitLab Duo");
      // Notion's ads name the firm only, and Jobscan does not list it.
      try {
        const T2 = root.KeywordTaxonomy;
        const nm = String(company || '').trim();
        if (nm && T2 && typeof T2.categoryOf === 'function' && TECH.test(T2.categoryOf(nm) || '') && jfCount(ad, nm) >= 5 && new RegExp('\\b' + jfEsc(nm) + "(?:'s)?\\s+[A-Z][a-z]").test(ad) && !has(nm)) want.push({ t: nm, tool: true, cur: true });
      } catch (e) {}
      // The ad's own skill phrases (the most repeated first), never the employer's name.
      jfMine(ad).forEach((x) => {
        if (has(x.t) || (firm && x.t.toLowerCase().includes(firm))) return;
        const low = x.t.toLowerCase().replace(/(^|[\s/])(ai|ml|sql|etl|elt|gtm|saas|llm|nlp|ci|cd|a|b|it|api)(?=$|[\s/])/g, (w0, p1, w) => p1 + (w === 'saas' ? 'SaaS' : w.toUpperCase())).replace(/\bdevops\b/g, 'DevOps');
        const t = low.charAt(0).toUpperCase() + low.slice(1);
        // One form: "Technical evaluation" or "Technical evaluations", not both.
        const stem = t.toLowerCase().replace(/s$/, '');
        const same = want.find((w) => w.t.toLowerCase().replace(/s$/, '') === stem);
        // A named skill the ad also writes as its own phrase counts among the ad's phrases.
        if (same) { same.also = true; return; }
        want.push({ t, tool: false, mined: x.n });
      });
      const seen = new Set();
      const rank = (x) => (x.cur ? 0 : x.tool ? 1 : x.mined ? 3 + 1 / (x.mined + 1) : 2);
      const uniq = want.filter((x) => { const k = x.t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => rank(a) - rank(b));
      return uniq;
  }
  // THE OWNER'S EXCLUDED TERMS (Settings > Excluded terms) are never added by
  // this step (3.13.53): the entry's term or any of its covers, compared on
  // lowercase letters and digits only.
  // The ways of working the summary may name, and the bullet words that show
  // each one at a given employer (19 Dec 2026).
  const JF_WAYS_AT = {
    leadership: /\bled\b|\blead(?:s|ing)?\b|\bleadership\b|\bheaded\b/i,
    collaboration: /collaborat|\bpartner(?:ed|ing)\b|cross[- ](?:team|functional)|\bwith (?:product|design|sales|engineering|clinicians|the client)\b/i,
    mentoring: /\bmentor/i, mentorship: /\bmentor/i, coaching: /\bcoach|\bmentor/i,
    communication: /\bpresent(?:ed|ing)\b|communicat|\bauthored\b|\bdocumentation\b/i,
    ownership: /\bown(?:ed|ership)\b|\bprimary on-call\b|\bresponsib/i,
    teamwork: /\bteams?\b/i, 'problem solving': /\bresolv|\bdiagnos|\btroubleshoot/i,
    creativity: /\b(?:re)?design(?:ed)?\b|\binvent/i, 'customer success': /\bcustomer success\b|\b(?:customer|client)[- ]facing\b/i,
  };
  // Each employer of the experience section with the text of its bullets, in
  // CV order ("Meta<TAB>Dublin, Ireland" opens a role block).
  function jfBringsAt(lines, secs) {
    const out = []; let cur = null;
    lines.forEach((l, n) => {
      if (!/EXPERIENCE|EMPLOYMENT/.test(String(secs[n] || '').toUpperCase())) return;
      if (!JF_BUL.test(l) && /\t/.test(l)) {
        const co = l.split('\t')[0].trim();
        cur = out.find((r) => r.co === co) || null;
        if (!cur && co) { cur = { co, text: '' }; out.push(cur); }
        return;
      }
      if (cur && JF_BUL.test(l)) cur.text += ' ' + l.replace(JF_BUL, '').trim();
    });
    return out.filter((r) => r.text.trim());
  }
  function jfExcluded(term, o) {
    const t = String(term || '').trim();
    if (!t) return false;
    try {
      if (o && typeof o.isExcluded === 'function') return !!o.isExcluded(t);
      if (o && Array.isArray(o.excluded) && o.excluded.length) {
        const k = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
        const T = root.KeywordTaxonomy; const id = (x) => { try { return T && T.keyOf ? T.keyOf(x) : k(x); } catch (e) { return k(x); } };
        if (o.excluded.some((e) => { const terms = [].concat(e && e.term ? [e.term] : [], e && Array.isArray(e.covers) ? e.covers : [], typeof e === 'string' ? [e] : []); return terms.some((x) => k(x) === k(t) || id(x) === id(t)); })) return true;
      }
      return false;
    } catch (e) { return false; }
  }
  // THE SAME CV HOWEVER MANY TIMES IT RUNS (3.13.53): run once, then up to 4
  // more times until the output comes back unchanged.
  function jobscanFit(text, opts) {
    let r = jobscanFitOnce(text, opts);
    const all = r.changes.slice();
    // Website only (opts.freshSummary): the summary handed in was written by
    // the tailoring model, not by this step, so its proof earns no bonus on
    // the first run; every further run scores it like its bullet.
    const later = opts && opts.freshSummary ? Object.assign({}, opts, { freshSummary: false }) : opts;
    for (let n = 0; n < 4; n++) {
      const next = jobscanFitOnce(r.text, later);
      if (next.text === r.text) break;
      next.changes.forEach((c) => all.push(c));
      r = next;
    }
    return Object.assign({}, r, { changes: all });
  }
  function jobscanFitOnce(text, opts) {
    const o = opts || {};
    const ad = String(o.posting || o.jobDescription || '');
    // An old "Brings ..." sentence counted its own words as present, so each
    // run named different ones (3.13.53): it goes before anything is counted.
    const src = String(text || '').replace(/\r/g, '').replace(/[ \t]*\bBrings [^\n]*? (?:to the [^\n]*? role|experience from [^\n.]*?)\.(?=[ \t]*(?:\n|$))/g, '');
    const maxWords = o.maxWords || 990;
    const changes = [];
    if (ad.trim().length < 200 || src.length < 400) return { text: src, changes };
    let lines = src.split('\n');
    const isHead = (l) => JF_HEAD.test(String(l || '').trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
    const secOf = () => { const s = []; let cur = ''; lines.forEach((l, n) => { if (isHead(l)) cur = l.trim(); s[n] = cur; }); return s; };
    // One skill, one spelling: "Data modelling" and "Data modeling" both in
    // Skills (Terzo, 19 Dec 2026). The ad's spelling stays, the other goes.
    {
      const sk = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      const key = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ')
        .map((w) => w.replace(/is(?=ation|e$|ed$|ing$|er$)/, 'iz').replace(/ll(?=ing$|ed$|er$)/, 'l')).join(' ');
      const inAd = (t) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i').test(ad);
      const seen = new Map();
      for (let n = sk + 1; sk >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        const c = lines[n].indexOf(':');
        const pre = c >= 0 && c < 45 ? lines[n].slice(0, c + 1) : '';
        const items = (pre ? lines[n].slice(c + 1) : lines[n]).split(/\s*,\s*/).map((v) => v.trim());
        items.forEach((v, i) => { if (!v) return; const k = key(v); const was = seen.get(k); if (!was) { seen.set(k, { n, i, v }); return; }
          if (was.v.toLowerCase() === v.toLowerCase()) return;
          seen.set(k, { n, i, v, other: was }); });
      }
      const drop = [];
      seen.forEach((x) => { if (!x.other) return; const a = x.other, b = x; const lose = inAd(b.v) && !inAd(a.v) ? a : b; drop.push(lose); if (lose === a) changes.push('one spelling: "' + b.v + '" as the ad writes it'); else changes.push('one spelling: "' + a.v + '"'); });
      drop.sort((a, b) => b.n - a.n || b.i - a.i).forEach((d) => {
        const c = lines[d.n].indexOf(':'); const pre = c >= 0 && c < 45 ? lines[d.n].slice(0, c + 1) + ' ' : '';
        const items = (pre ? lines[d.n].slice(c + 1) : lines[d.n]).split(/\s*,\s*/).map((v) => v.trim());
        items.splice(d.i, 1);
        lines[d.n] = pre + items.filter(Boolean).join(', ');
      });
      if (drop.length) lines = lines.filter((l, n) => !(drop.some((d) => d.n === n) && /^[^:,]{1,45}:\s*$/.test(l)));
    }
    // Headline (line 2): the ad's title. Never touched here.
    let first = 0; while (first < lines.length && !lines[first].trim()) first++;
    // "Software Engineer - AI Product (London, United Kingdom)": the place is
    // no part of the title (Figma, 17 Dec 2026).
    if (lines[first + 1]) lines[first + 1] = jfNoPlace(lines[first + 1]);
    const headline = String(lines[first + 1] || '').trim();
    const adTitle = jfNoPlace(String(o.jobTitle || '').trim()) || headline.split(/\s+[|–—]\s+/)[0];
    // 3.13.48: the headline is the ad's title alone. A territory lost upstream
    // comes back ("Customer Success Manager II" for "... II - EMEA"), tools
    // appended upstream go ("Senior Data Scientist – SQL & Python"), and so
    // does any bracketed aside ("Demo Engineer (f/m/d)").
    {
      const core = jfNoAside(adTitle);
      let hNow = jfNoAside(String(lines[first + 1] || ''));
      if (core && JF_TERRITORY.test(core) && hNow && core.toLowerCase() !== hNow.toLowerCase() && core.toLowerCase().startsWith(hNow.toLowerCase())) { hNow = core; changes.push('headline keeps the territory'); }
      // The headline lost the part of the title after a dash upstream
      // ("Global Solutions Architect" for "Global Solutions Architect - Cloud",
      // Rubrik live run 19 Dec 2026, extension 3.13.57): the whole title goes back.
      else if (core && hNow && core.length <= 70 && core.toLowerCase() !== hNow.toLowerCase() && core.toLowerCase().startsWith(hNow.toLowerCase())
        && /^\s+[-\u2013\u2014]\s+[A-Za-z0-9]/.test(core.slice(hNow.length)) && !/speaking\)?$/i.test(core)) { hNow = core; changes.push('headline keeps the whole title'); }
      if (core && hNow.toLowerCase().startsWith(core.toLowerCase()) && /^\s+[-–—|:,]\s*\S/.test(hNow.slice(core.length))) { hNow = core; changes.push('headline is the title alone'); }
      if (lines[first + 1] && hNow && hNow !== lines[first + 1]) lines[first + 1] = hNow;
    }
    // A spoken-language tag in the title ("Customer Success Manager - French
    // Speaking") stays in the headline only when the CV lists that language
    // (3.13.52): the headline never claims what the CV does not show.
    {
      const hNow = String(lines[first + 1] || '').trim();
      const lm = /\s*[-–—,(]\s*((?:[A-Z][a-z]+)(?:\s*(?:\/|and|&|or)\s*[A-Z][a-z]+)*)[- ]speaking\)?$/i.exec(hNow);
      if (lm) {
        const langAt = lines.findIndex((l) => /^LANGUAGES$/i.test(l.trim()));
        const spoken = langAt >= 0 ? lines.slice(langAt + 1, langAt + 4).join(' ') : '';
        const missing = lm[1].split(/\s*(?:\/|and|&|or)\s*/).filter((x) => !new RegExp('\\b' + x + '\\b', 'i').test(spoken));
        if (missing.length) { lines[first + 1] = lines[first + 1].replace(hNow, hNow.slice(0, lm.index).trim()); changes.push('headline drops an unbacked language'); }
      }
    }
    // An excluded term leaves the Skills rows, whichever step put it there (3.13.53).
    {
      const sx = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      if (sx >= 0) for (let n = sx + 1; n < lines.length && !isHead(lines[n]); n++) {
        const at = lines[n].indexOf(':');
        if (at < 0) continue;
        const parts = lines[n].slice(at + 1).split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
        const kept = parts.filter((x) => !jfExcluded(x.replace(/\s*\([^)]*\)\s*/g, ' ').trim(), o));
        if (kept.length !== parts.length) {
          parts.filter((x) => !kept.includes(x)).forEach((x) => changes.push('excluded:' + x));
          lines[n] = lines[n].slice(0, at + 1) + ' ' + kept.join(', ');
        }
      }
    }
    // The ad's words this CV already shows (Skills rows and tools), counted.
    const sk = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    const items = [];
    if (sk >= 0) for (let n = sk + 1; n < lines.length && !isHead(lines[n]); n++) {
      const body = lines[n].includes(':') ? lines[n].slice(lines[n].indexOf(':') + 1) : lines[n];
      body.split(/\s*,\s*/).map((x) => x.replace(/\s*\([^)]*\)\s*/g, ' ').trim()).filter((x) => x.length >= 2 && x.length <= 40).forEach((x) => items.push(x));
    }
    const adLow = ad.toLowerCase();
    const terms = [];
    const addTerm = (t) => { if (t && !jfExcluded(t, o) && !terms.some((x) => x.toLowerCase() === t.toLowerCase())) terms.push(t); };
    items.forEach((t) => { if (jfCount(ad, t) >= 2) addTerm(t); });
    // Ad words Jobscan weighs that the Skills rows may name another way.
    ['AI', 'Algorithms', 'Analytics', 'Collaboration', 'Customer Success', 'Data analysis', 'Data science', 'Analytical', 'Reliability', 'Automation', 'Research', 'Machine learning', 'Cross-functional'].forEach((t) => {
      if (jfCount(ad, t) >= 2 && (jfCount(src, t) >= 1 || (JF_SWAPS[t.toLowerCase()] || []).some(([re]) => re.test(src)))) addTerm(t);
    });
    const need = () => {
      const cvNow = lines.join('\n');
      return terms.map((t) => { const a = jfCount(ad, t), c = jfCount(cvNow, t); return { t, a, c, want: Math.min(a, 12) }; })
        .filter((x) => x.c < x.want).sort((x, y) => (y.want - y.c) - (x.want - x.c));
    };
    // (1) The summary: the ad's title when his roles back it, the ad's words, short.
    const sumAt = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
    if (sumAt >= 0) {
      let end = sumAt + 1; while (end < lines.length && !isHead(lines[end])) end++;
      const para = lines.slice(sumAt + 1, end).join(' ').replace(/\s+/g, ' ').trim();
      // 3.13.47: a summary that comes back without its opening sentence
      // ("Background in software engineering. Rebuilt the PySpark...") is rebuilt
      // from the CV's own roles: current title, years since the first role, employers.
      let ptxt = para;
      if (!/^(.+?)\s+with\s+\d+\+?\s+years?\s+of\s+experience\s+at\b/i.test(para)) {
        const seed = jfSeedOpener(lines, secOf());
        if (seed) ptxt = seed;
      }
      const m = /^(.+?)\s+with\s+(\d+\+?\s+years?\b[^.]*\.)\s*/i.exec(ptxt);
      if (m) {
        const heldTitles = jfHeldTitles(lines);
        const holds = (t) => heldTitles.some((x) => x.toLowerCase().includes(t.toLowerCase()));
        const opener = jfOpener(adTitle, heldTitles);
        const was = m[1].trim();
        let lead = opener || (/\b(?:customer|client|account|success|support|onboarding|implementation|sales)\b/i.test(adTitle) && holds('Solutions Architect') && holds('Software Engineer') ? 'Customer-facing Solutions Architect and Software Engineer' : was);
        // The ad's body may name the role another way ("As a Backend Engineer on
        // the Trust & Safety team"); Jobscan then takes that as the job title.
        // It joins the opener when a role he held backs it.
        {
          const am = /\bAs an?\s+((?:[A-Z][A-Za-z+#/-]*\s+){0,3}(?:Engineer|Developer|Architect|Analyst|Scientist|Consultant|Manager))\b/.exec(ad);
          const alt = am ? am[1].trim() : '';
          const core = (t) => t.toLowerCase().replace(/^(?:(?:senior|junior|intermediate|associate|lead|staff|principal|sr\.?|jr\.?)\s+)+/, '');
          // One role in two spellings is one role: "Fullstack Software Engineer
          // and Fullstack Engineer", "GenAI Engineer and Generative AI Engineer"
          // (Dataiku, 3.13.52).
          // A level is no other role: "Software Engineer II and Fullstack Software
          // Engineer" (Klaviyo, 19 Dec 2026) is one role, the body's fuller name (3.13.60).
          const wordsOf = (t) => t.toLowerCase().replace(/\bgen ?ai\b/g, 'generative ai').replace(/\bfull[- ]stack\b/g, 'fullstack').replace(/\bback[- ]end\b/g, 'backend').replace(/\bfront[- ]end\b/g, 'frontend').split(/[^a-z0-9+#]+/).filter((w) => w && !/^(?:i{1,3}|iv|[1-4])$/.test(w));
          const within = (a, b) => wordsOf(a).every((w) => wordsOf(b).includes(w));
          const same = alt && (within(alt, lead) || within(lead, alt));
          if (alt && !new RegExp('\\b' + jfEsc(alt) + '\\b', 'i').test(lead) && !new RegExp('\\b' + jfEsc(alt) + '\\b', 'i').test(adTitle) && JF_HELD.some((pair) => pair[0].test(alt) && jfBacked(pair, heldTitles))) {
            // Same role: the opener takes the body's spelling, the headline keeps the title's.
            const nested = core(alt).includes(core(lead)) || core(lead).includes(core(alt));
            if (same && !nested) lead = alt;
            else if (!same && !nested && lead.split(/\s+/).length <= 4) lead = lead + ' and ' + alt;
          }
        }
        const rest = ptxt.slice(m[0].length).trim();
        // Keep the first proof sentence only when no bullet already says it.
        const work = lines.filter((l) => JF_BUL.test(l)).join(' ').toLowerCase();
        const sents = rest.split(/(?<=\.)\s+/).filter(Boolean);
        const keep = sents.filter((s) => !/^Brings /.test(s)).filter((s) => { const k = s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(0, 7).join(' '); return k.length > 10 && !work.replace(/[^a-z0-9 ]+/g, ' ').includes(k); }).slice(0, 1);
        // A summary is never the opener alone: when no sentence of its own is
        // left, the placeholder holds the place and the best-fitting bullet's
        // first clause fills it below. It never survives, a whole bullet is
        // never kept, and an old "Brings" sentence never stands in for proof.
        const JF_HOLD = 'Proof to follow.';
        if (!keep.length) keep.push(JF_HOLD);
        let sum = lead + ' with ' + m[2].trim() + (keep.length ? ' ' + keep.join(' ') : '');
        const initials = (t) => t.split(/[\s-]+/).map((w) => w.charAt(0)).join('').toUpperCase();
        // Nouns only: "Brings analytical" does not read (server: nor a hyphenated
        // adjective, "Brings cross-functional").
        // Only what his roles show (3.13.53): a word the experience, roles or
        // projects name, or a way of working; never an excluded term.
        const secs = secOf();
        const body = lines.filter((l, n) => !isHead(l) && secs[n] && !SKILLS_HEAD.test(secs[n].toUpperCase()) && !/^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT|LANGUAGES?|CERTIFICATIONS?)$/i.test(secs[n])).join('\n');
        const WAYS = /^(?:collaboration|ownership|leadership|coaching|mentoring|mentorship|communication|creativity|problem solving|teamwork|customer success)$/i;
        const all = need().filter((x) => (WAYS.test(x.t) || jfCount(body, x.t) >= 1) && !jfExcluded(x.t, o)).filter((x) => !jfRe(x.t, '').test(sum) && !/^[A-Za-z-]+(?:al|ous|ive|ible|able|ic|ed|ful)$/i.test(x.t) && !/^[a-z]+-[a-z]+ing$/i.test(x.t) && !/^[a-z]+-(?:driven|oriented|focused|based|minded|facing|centric|first|led|level|scale)$/i.test(x.t)
          // The keyword step may hand it back unhyphenated ("cross Functional",
          // live GoCardless run, 3.13.52): the last word decides.
          && !/^[a-z]+\s+(?:[a-z]+(?:al|ous|ive|ic|ful)|driven|oriented|focused|based|minded|facing|centric)$/i.test(x.t)).map((x) => x.t);
        // One form of a word: "go-to-market" or "GTM", never both.
        // No tools and no traits in the sentence (Atom, 17 Dec 2026: "Brings
        // collaboration, analytics, dagster, growth mindset..." read as an
        // unbacked list). Tools stay on the Skills rows; a tool is a word the
        // ad capitalises mid-sentence ("with Dagster").
        const isTool = (t) => !/\s/.test(t) && /^[a-z]/i.test(t) && !/^[A-Z]{2,}$/.test(t) && new RegExp('[a-z,;(]\\s+' + jfEsc(t.charAt(0).toUpperCase() + t.slice(1)) + '\\b').test(ad) && !new RegExp('[a-z]\\s+' + jfEsc(t.toLowerCase()) + '\\b').test(ad);
        const trait = /\b(?:mindset|attitude|passion|passionate|curiosity|self-starter|hungry|grit|humble|growth)\b/i;
        const taxTool = (t) => { try { const T = root.KeywordTaxonomy; return !!(T && T.categoryOf && AD_TOOL_KIND.has(T.categoryOf(t))); } catch (e) { return false; } };
        const left = all.filter((t, k) => !(/^[A-Z]{2,5}$/.test(t) && all.some((u, j) => j !== k && /\s|-/.test(u) && initials(u) === t)))
          .filter((t) => !isTool(t) && !taxTool(t) && !trait.test(t))
          // Nouns, not tasks: "Brings ... solve complex problems".
          .filter((t) => !/^(?:solve|build|drive|manage|lead|deliver|work|create|develop|evaluate|identify|ensure|support|help|own|partner|collaborate|communicate|influence|prioriti[sz]e|troubleshoot|educate|resolve|negotiate)\b/i.test(t))
          // A bare acronym or modifier is not a noun: "Brings GTM" reads as
          // "Brings go-to-market (GTM) experience" (3.13.52).
          .filter((t, k, a) => !(/^GTM$/i.test(t) && a.some((u) => /^go[- ]to[- ]market$/i.test(u))))
          .map((t) => (/^(?:GTM|go[- ]to[- ]market)$/i.test(t) ? 'go-to-market (GTM) experience' : t)).slice(0, 4);
        // The role, not its team or language tag (3.13.52).
        const shortTitle = adTitle.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+[-–—]\s+.*$/, '').replace(/\s+/g, ' ').replace(/\s+([,;])/g, '$1').trim();
        const andJoin = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
        const low = (t) => (/^[A-Z]{2,}|^[A-Z][a-z]*[A-Z]/.test(t) || /^(?:Customer Success)$/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
        // A word the Skills rows already spell keeps that spelling ("Snowflake", never "snowflake").
        const skForm = (t) => items.find((v) => v.toLowerCase() === t.toLowerCase()) || t;
        // 3.13.48: the sentence is written fresh from the cleaned list every
        // time; an old "Brings ..." sentence is never kept.
        // Where he did it, or not at all (Max, 19 Dec 2026: "Brings research
        // to the Lead Data Analyst role" and "Brings pre-sales to the ...
        // role" read as generic). Each word names the employers whose bullets
        // show it; a word no role shows goes, and with none left the sentence
        // goes too.
        const atWork = jfBringsAt(lines, secs);
        let named = left;
        let from = '';
        if (atWork.length) {
          const cos = [];
          const reOf = (t) => JF_WAYS_AT[t.toLowerCase()] || jfRe(t.replace(/ experience$/i, ''), '');
          named = left.filter((t) => {
            const hit = atWork.filter((r) => reOf(t).test(r.text)).map((r) => r.co);
            hit.forEach((c) => { if (!cos.includes(c)) cos.push(c); });
            return hit.length > 0;
          }).slice(0, 3);
          // The roles that show every word named come first ("research and
          // collaboration ... from Meta", not "from Meta and Accenture" when
          // Accenture shows only one of them).
          const all = atWork.filter((r) => named.every((t) => reOf(t).test(r.text))).map((r) => r.co);
          const order = (all.length ? all : atWork.map((r) => r.co).filter((c) => cos.includes(c))).slice(0, 2);
          from = order.length ? ' experience from ' + andJoin(order) : '';
          if (!from) named = [];
        }
        const nameOf = (t) => (from ? t.replace(/ experience$/i, '') : t);
        // "to the <title> role" only when the opener names another title
        // (Airbnb: "Software Engineer with ..." for a Staff Software Engineer
        // ad); otherwise it repeats the opener, and its words cost a bullet
        // under the 990-word cap (Rubrik, 19 Dec 2026).
        const toRole = !from || !sum.toLowerCase().startsWith(shortTitle.toLowerCase() + ' with ') ? ' to the ' + shortTitle + ' role' : '';
        if (named.length && shortTitle) sum += ' Brings ' + andJoin(named.map(low).map((t) => nameOf(/^[a-z]/.test(t) && /^[A-Z]/.test(skForm(t)) && isTool(skForm(t)) ? skForm(t) : t))) + from + toRole + '.';
        // "working with Python, SQL and Tableau" on every CV whatever the job
        // (17 Dec 2026): the tools are the ad's, most named first, and only
        // ones his bullets show at work.
        sum = jfWorkingWith(sum, ad, o.company, lines);
        {
          let secA = '';
          const isHeadA = (l) => JF_HEAD.test(String(l || '').trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
          const bulA = lines.filter((l) => { if (isHeadA(l)) secA = l.trim(); return JF_BUL.test(l) && /EXPERIENCE|EMPLOYMENT|WORK HISTORY/i.test(secA); }).join('\n');
          sum = jfOpenerAreas(sum, ad, bulA, adTitle);
        }
        // The proof sentence is the work closest to this ad: the dementia
        // product led a Customer Success Manager CV (Stripe, 17 Dec 2026).
        {
          const titleW = shortTitle.split(/[\s,/&-]+/).filter((w) => w.length > 3 && !/^(?:senior|junior|lead|staff|principal|associate|with|team)$/i.test(w));
          const pool = terms.concat(adTools(ad, o.company)).concat(titleW);
          try { const T = root.KeywordTaxonomy; if (T && typeof T.sweep === 'function') T.sweep(ad, 60).forEach((h) => pool.push(h.label)); } catch (e) {}
          if (/\bcustomer|\bclient/i.test(shortTitle)) pool.push('client', 'customer', 'stakeholder', 'presented');
          // Weighted by how often the ad says it: the ad's main themes decide,
          // not a word its company blurb names once.
          const tw = new Set(titleW.map((w) => w.toLowerCase()));
          const adWork = jfAdWork(ad);
          // The work the ad keeps coming back to, in the candidate's words as
          // well as the ad's: "five pre-sales bids ... to client CTOs" is the
          // proof for a deal desk, a customer success or a solutions architect
          // job though no ad says "bids" (3.13.50).
          const themeW = JF_THEMES.map(([a, c]) => [Math.min((adWork.match(a) || []).length, 20) / 2, c]).filter((x) => x[0] >= 1.5);
          const fitOf = (t) => { const seen = new Set(); let n = 0; pool.forEach((w) => { const k = String(w).toLowerCase(); if (!seen.has(k) && jfRe(w, '').test(t)) { seen.add(k); n += tw.has(k) ? 5 : Math.min(jfCount(adWork, w), 5); } }); themeW.forEach(([w, c]) => { if (c.test(t)) n += w; }); return n; };
          const sents = sum.split(/(?<=\.)\s+/);
          const pi = sents.findIndex((x, n) => n > 0 && !/^Brings /.test(x));
          if (pi > 0) {
            let co = ''; const cand = [];
            const sec = secOf();
            lines.forEach((l, n) => {
              if (!/EXPERIENCE|EMPLOYMENT/.test(sec[n] || '')) return;
              if (!JF_BUL.test(l) && /\t/.test(l)) co = l.split('\t')[0].trim();
              // Teaching and mentoring are no proof of the job itself.
              if (JF_BUL.test(l) && !/^(?:mentor|train|coach|taught|chaired)/i.test(l.replace(JF_BUL, '').trim())) cand.push({ b: l.replace(JF_BUL, '').trim().replace(/(?:\s*\([^()]*\))+\s*\.?\s*$/, '.'), co });
            });
            // The words the summary will keep: the first clause, or two when
            // the figure is in the second.
            const clauseOf = (b) => { const parts = String(b).split(/(?<=[A-Za-z0-9)])\.\s+(?=[A-Z])/)[0].replace(/\.$/, '').split(/,\s+(?=[a-z])/); let cl = parts[0]; if (!JF_FIGURE.test(cl) && parts[1] && JF_FIGURE.test(parts[1]) && (cl + ', ' + parts[1]).split(/\s+/).length <= 34) cl += ', ' + parts[1];
              // A short clause keeps the "-ing" clause that says for whom
              // ("five pre-sales bids, ... presenting proposed solutions to client CTOs").
              else if (cl === parts[0] && parts[1] && cl.split(/\s+/).length < 12 && /^[a-z]+ing\b/.test(parts[1]) && (cl + ', ' + parts[1]).split(/\s+/).length <= 26) cl += ', ' + parts[1];
              return cl; };
            // The best bullet whose clause reads as a sentence (7+ words).
            const ranked = cand.map((x, k) => ({ x, k, f: fitOf(clauseOf(x.b)) + (JF_FIGURE.test(clauseOf(x.b)) ? 3 : 0) })).sort((a, b) => b.f - a.f || a.k - b.k);
            const best = ranked.find((r) => clauseOf(r.x.b).split(/\s+/).length >= 7) || ranked[0];
            const held = sents[pi] === JF_HOLD;
            // An AI or machine learning ad keeps the AI proof he already leads with.
            // When AI is only the product a customer or commercial job sells,
            // the job's own theme decides (3.13.50).
            const aiN = jfAiCount(ad);
            const aiJob = aiN >= 6 && (/\b(?:AI|ML|machine learning|data|engineer\w*|scientist|research\w*|developer)\b/i.test(shortTitle) || JF_THEMES.every(([a]) => (adWork.match(a) || []).length <= aiN));
            const aiAd = aiJob && /\b(?:AI|NLP|machine learning)\b/.test(sents[pi]);
            // An AI or machine learning ad whose summary does not lead with the
            // AI work: the AI and NLP achievement is the proof (18 Dec, B4).
            const aiHeavy = aiJob;
            const AI_WORK = /\b(?:AI|NLP|artificial intelligence|natural language processing|machine learning)\b/;
            // No achievement is named here: of the bullets whose kept words say AI
            // work, the one closest to this ad (a figure counts), earliest on a tie.
            const aiBest = aiHeavy && !aiAd ? (cand.map((x, k) => ({ x, k, f: fitOf(clauseOf(x.b)) + (JF_FIGURE.test(clauseOf(x.b)) ? 3 : 0) })).filter((y) => AI_WORK.test(clauseOf(y.x.b))).sort((a, b) => b.f - a.f || a.k - b.k)[0] || {}).x || null : null;
            // The proof already in the summary is scored like the bullet it
            // came from (3.13.53): read bare, it lost the figure bonus.
            const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
            const proofKey = (t) => String(t || '').replace(/^At [^,]+,\s*/, '').toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g, (w) => String(NUMW[w])).replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(1, 9).join(' ');
            const curKey = proofKey(sents[pi]);
            const inc = !held && !o.freshSummary && curKey.split(' ').length >= 6 ? ranked.find((r) => proofKey(clauseOf(r.x.b)) === curKey) : null;
            const curF = inc ? Math.max(inc.f, fitOf(sents[pi])) : fitOf(sents[pi]);
            if (aiBest) {
              const cl = clauseOf(aiBest.b).replace(/\bartificial intelligence and natural language processing\b/i, 'AI and natural language processing (NLP)');
              sents[pi] = (aiBest.co ? 'At ' + aiBest.co + ', ' + cl.charAt(0).toLowerCase() + cl.slice(1) : cl) + '.';
              sum = sents.join(' ');
            } else
            if (best && !aiAd && (held || best.f > curF * 1.25 + 2)) {
              const cl = clauseOf(best.x.b);
              if (held || cl.split(/\s+/).length >= 7) {
                // A present-tense bullet of the current role reads in the past
                // after "At Meta," like every other proof (3.13.52).
                const PRES = Object.assign({ build: 'built', design: 'designed', develop: 'developed', deliver: 'delivered', drive: 'drove', create: 'created', write: 'wrote', ship: 'shipped', mentor: 'mentored' }, JF_PAST);
                const verb = (cl.charAt(0).toLowerCase() + cl.slice(1))
                  .replace(/^(build|design|develop|deliver|drive|create|write|ship|mentor|own|manage|maintain|operate|support|run|lead)(?: and (build|design|develop|deliver|drive|create|write|ship|mentor|own|manage|maintain|operate|support|run|lead))?\b/, (m0, a, b) => PRES[a] + (b ? ' and ' + PRES[b] : ''))
                  .replace(/^(\w+ed|built|led|wrote|ran) and (own|manage|maintain|operate|support|run|lead)\b/, (m0, a, v) => a + ' and ' + (JF_PAST[v] || v));
                sents[pi] = (best.x.co ? 'At ' + best.x.co + ', ' + verb : cl) + '.';
                sum = sents.join(' ');
              }
            }
          }
        }
        sum = sum.replace(/\s*Proof to follow\./, '').replace(/\s+/g, ' ').trim();
        if (sum !== para) {
          lines.splice(sumAt + 1, end - sumAt - 1, sum, '');
          changes.push('summary');
        }
      }
    }
    // (2) The ad's words as often as the ad says them: honest rewordings in bullets.
    for (const x of need()) {
      const swaps = JF_SWAPS[x.t.toLowerCase()];
      if (!swaps) continue;
      let c = x.c;
      for (const [re, to] of swaps) {
        if (c >= x.want) break;
        for (let n = 0; n < lines.length && c < x.want; n++) {
          if (!JF_BUL.test(lines[n])) continue;
          if (!re.test(lines[n])) continue;
          // Once per bullet: never add a word to a bullet that already says it.
          if (jfCount(lines[n], x.t) > 0) continue;
          const next = lines[n].replace(re, to);
          if (next === lines[n] || jfCount(next, x.t) <= jfCount(lines[n], x.t)) continue;
          c += jfCount(next, x.t) - jfCount(lines[n], x.t);
          lines[n] = next; changes.push('reworded:' + x.t);
        }
      }
    }
    // The ad's hard skills Jobscan lists that no row names yet (Max, 17 Dec
    // 2026: the ad's hard skills go on Skills, no proof needed). Named tools
    // join the tools row, methods the methods row; never the employer.
    {
      const cvNow = lines.join('\n');
      const uniq = jfWanted(ad, o.company, cvNow, { lines, first, changes });
      // Up to 14 named skills as before, and up to 16 of the ad's own phrases beside them.
      // A named skill the ad also writes as its own phrase always goes in.
      const named = uniq.filter((x) => !x.mined && !x.vocab);
      // Jobscan's own skill names come on top of the caps: they never push out a skill already chosen.
      const add = [...named.filter((x, k) => k < 20 || x.also), ...uniq.filter((x) => x.vocab), ...uniq.filter((x) => x.mined).slice(0, 22)].filter((x) => !jfExcluded(x.t, o));
      // Never a skill the rows already hold, however it is spelt; a word in
      // its singular and plural is one skill (3.13.53).
      {
        // UK and US spellings are one skill too: "Data modelling" held and
        // "Data modeling" added made two (Terzo, 19 Dec 2026); the ad's
        // spelling is the one kept.
        const nk = (v) => String(v || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ').map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
          .map((w) => w.replace(/is(?=ation|e$|ed$|ing$|er$)/, 'iz').replace(/ll(?=ing$|ed$|er$)/, 'l')).join(' ');
        const held = new Map();
        const s0 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
        for (let n = s0 + 1; s0 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
          const body = lines[n].includes(':') ? lines[n].slice(lines[n].indexOf(':') + 1) : lines[n];
          body.split(/\s*,\s*/).forEach((v) => { if (v.trim()) held.set(nk(v), { v: v.trim(), n }); });
        }
        const adSk59 = jfSkillAd(ad, o.company);
        const inAd = (t) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i').test(adSk59);
        for (let k = add.length - 1; k >= 0; k--) {
          const key = nk(add[k].t);
          const h = held.get(key);
          if (h) {
            if (h.n != null && h.v.toLowerCase() !== add[k].t.toLowerCase() && inAd(add[k].t) && !inAd(h.v)) {
              const form = /^[A-Z]/.test(h.v) ? add[k].t.charAt(0).toUpperCase() + add[k].t.slice(1) : add[k].t;
              lines[h.n] = lines[h.n].replace(new RegExp('(^|[,:]\\s*)' + jfEsc(h.v) + '(?=\\s*(?:,|$))'), (x, pre) => pre + form);
              changes.push('spelt "' + h.v + '" as the ad does: "' + form + '"');
              held.set(key, { v: form, n: h.n });
            }
            add.splice(k, 1);
          } else held.set(key, { v: add[k].t, n: null });
        }
      }
      if (add.length) {
        const sk3 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
        let toolRow = -1, methRow = -1;
        for (let n = sk3 + 1; sk3 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
          if (/^\s*Tools/i.test(lines[n])) toolRow = n;
          if (/^\s*Methods/i.test(lines[n])) methRow = n;
        }
        if (methRow < 0) methRow = toolRow;
        if (toolRow < 0) toolRow = methRow;
        // One Skills line and no Tools/Methods rows: the ad's skills join that line.
        if (toolRow < 0 && sk3 >= 0) {
          let best = -1;
          for (let n = sk3 + 1; n < lines.length && !isHead(lines[n]); n++) {
            const l = lines[n].trim();
            if (!l || /^(?:languages?|certifications?|interests|awards)\b/i.test(l)) continue;
            if (best < 0 || l.length > lines[best].trim().length) best = n;
          }
          toolRow = methRow = best;
        }
        if (toolRow >= 0) {
          add.forEach((x) => { const n = x.tool ? toolRow : methRow; lines[n] = lines[n].replace(/\s*$/, '') + ', ' + x.t; changes.push('skill:' + x.t); });
        }
      }
    }
    // The Skills row names AI beside the machine learning it lists.
    if (jfCount(ad, 'AI') >= 3) {
      const sk2 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      for (let n = sk2 + 1; sk2 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        if (/\bAI\b/.test(lines[n]) || !/\bMachine Learning\b/i.test(lines[n])) continue;
        lines[n] = lines[n].replace(/\bMachine Learning\b/i, (m) => 'AI & ' + m); changes.push('skills:AI'); break;
      }
    }
    // Jobscan names Microsoft's cloud "Microsoft Azure" and does not count a bare "Azure" for it.
    {
      const sk4 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      for (let n = sk4 + 1; sk4 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        if (/\bMicrosoft Azure\b/.test(lines.join('\n'))) break;
        if (/(?:^|[,:]\s*)Azure(?=\s*(?:,|$))/.test(lines[n])) { lines[n] = lines[n].replace(/((?:^|[,:]\s*))Azure(?=\s*(?:,|$))/, '$1Microsoft Azure'); changes.push('skills:Microsoft Azure'); break; }
      }
    }
    // A full address line: "Town, Co. County, Ireland" (Jobscan reads "City, Country" as incomplete).
    // The town from the profile's street address ("21 Mount Andrew Crescent, Lucan" gives Lucan).
    const fromAddr = String(o.address || '').split(',').map((x) => x.trim())
      .filter((x) => x && !/\d/.test(x) && !/\b(?:street|st|road|rd|avenue|ave|lane|drive|crescent|court|close|park|way|place|square|grove|terrace|apartment|apt|unit|suite|co\.?)\b/i.test(x)).pop() || '';
    const town = String(o.town || fromAddr).trim();
    if (town && /^[A-Za-z .'-]{2,30}$/.test(town)) {
      const c = lines.findIndex((l, n) => n <= first + 4 && /@|\+\d/.test(l));
      if (c >= 0) {
        const seg = lines[c].split(/\s*\|\s*/)[0].trim();
        const m2 = /^([A-Za-z .'-]+),\s*([A-Za-z .'-]+)$/.exec(seg);
        if (m2 && !new RegExp('\\b' + jfEsc(town) + '\\b', 'i').test(seg) && town.toLowerCase() !== m2[1].trim().toLowerCase()) {
          const IE = /^(?:carlow|cavan|clare|cork|donegal|dublin|galway|kerry|kildare|kilkenny|laois|leitrim|limerick|longford|louth|mayo|meath|monaghan|offaly|roscommon|sligo|tipperary|waterford|westmeath|wexford|wicklow)$/i;
          const mid = /^ireland$/i.test(m2[2].trim()) && IE.test(m2[1].trim()) ? 'Co. ' + m2[1].trim() : m2[1].trim();
          lines[c] = lines[c].replace(seg, town + ', ' + mid + ', ' + m2[2].trim()); changes.push('address');
        }
      }
    }
    // (3) Under maxWords: projects first (the two that fit the ad stay), then bullets.
    const adTerms = (() => {
      const T = root.KeywordTaxonomy;
      const out = terms.slice();
      try { if (T && typeof T.sweep === 'function') T.sweep(ad, 60).forEach((h) => out.push(h.label)); } catch (e) {}
      return out;
    })();
    const fit = (s) => adTerms.reduce((n, t) => n + (jfRe(t, '').test(s) ? 1 : 0), 0);
    const count = o.keepBullets ? realWords : jfWords;
    const words = () => count(lines.join('\n'));
    if (words() > maxWords) {
      const sec = secOf();
      const pAt = lines.findIndex((l, n) => /^PROJECTS?$|^(?:TECHNICAL|KEY|SELECTED|PERSONAL) PROJECTS$/.test(l.trim()));
      if (pAt >= 0) {
        let end = pAt + 1; while (end < lines.length && !isHead(lines[end])) end++;
        const groups = []; let g = null;
        for (let n = pAt + 1; n < end; n++) {
          if (!lines[n].trim()) { g = null; continue; }
          if (!g) { g = { from: n, to: n, text: '' }; groups.push(g); }
          g.to = n; g.text += ' ' + lines[n];
        }
        if (groups.length > 2) {
          const ranked = groups.map((x, k) => ({ x, k, f: fit(x.text) })).sort((a, b) => b.f - a.f || a.k - b.k);
          const drop = ranked.slice(2).map((r) => r.x).sort((a, b) => b.from - a.from);
          for (const d of drop) {
            if (words() <= maxWords) break;
            let to = d.to + 1; while (to < end && !lines[to].trim()) to++;
            lines.splice(d.from, to - d.from); end -= to - d.from;
            changes.push('dropped project');
          }
        }
      }
      void sec;
    }
    // Skills said twice give way before any job's bullet (3.13.112).
    if (o.keepBullets && words() > maxWords) {
      const roomier = underTheRule(lines.join('\n'), ad, maxWords, true, count).split('\n');
      if (roomier.join('\n') !== lines.join('\n')) { lines = roomier; changes.push('room from repeated skills'); }
    }
    if (words() > maxWords) {
      // Roles in order; each keeps at least 3 bullets (2 for a role of 3 or fewer).
      const sec = secOf();
      const roles = []; let role = null;
      for (let n = 0; n < lines.length; n++) {
        if (!/EXPERIENCE|EMPLOYMENT/.test(sec[n] || '')) { role = null; continue; }
        const t = lines[n].trim();
        if (!JF_BUL.test(lines[n]) && /(?:19|20)\d{2}/.test(t) && t.length < 60) { role = { idx: [] }; roles.push(role); continue; }
        if (JF_BUL.test(lines[n]) && role) role.idx.push(n);
      }
      const cand = [];
      // Website only (18 Dec fifth follow-up): the bullet the summary's proof
      // sentence quotes is never trimmed, so the summary claims nothing the
      // CV no longer shows.
      const proofN = jfProofLine(lines);
      roles.forEach((r, k) => {
        const floor = r.idx.length <= 3 ? 2 : (k === 0 ? 4 : 3);
        const ranked = r.idx.filter((n) => n !== proofN).map((n, p) => ({ n, p, f: fit(lines[n]) + (/\d/.test(lines[n]) ? 1 : 0) + (p === 0 ? 100 : 0) })).sort((a, b) => a.f - b.f || b.p - a.p);
        ranked.slice(0, Math.max(0, r.idx.length - floor)).forEach((x) => cand.push({ n: x.n, f: x.f, k }));
      });
      // Least about the ad first; the oldest role gives first on a tie.
      cand.sort((a, b) => a.f - b.f || b.k - a.k);
      const gone = new Set();
      // 18 Dec: the newest role keeps the most bullets, so one of its bullets
      // goes only while it still has at least as many as every other role.
      const left = roles.map((r) => r.idx.length);
      const over = () => count(lines.filter((l, n) => !gone.has(n)).join('\n')) > maxWords;
      const others = () => Math.max(0, ...left.slice(1));
      // A bullet holding the CV's only mention of one of the ad's terms is
      // cut last, after every other candidate (3.13.52); the length limit wins.
      const adRes = adTerms.filter(Boolean).map((t) => jfRe(t, ''));
      const sole = (n) => adRes.some((re) => re.test(lines[n]) && !lines.some((l, j) => j !== n && !gone.has(j) && re.test(l)));
      for (const spare of [true, false]) {
        let moved = true;
        while (moved && over()) {
          moved = false;
          for (const c of cand) {
            if (!over()) break;
            if (gone.has(c.n)) continue;
            if (c.k === 0 && roles.length > 1 && left[0] - 1 < others()) continue;
            if (spare && sole(c.n)) continue;
            gone.add(c.n); left[c.k]--; moved = true;
          }
        }
      }
      if (gone.size) { lines = lines.filter((l, n) => !gone.has(n)); changes.push('dropped ' + gone.size + ' bullets'); }
    }
    // One phrase once on the professional-skills row: "Verbal Communication"
    // beside "Written and verbal communication skills", "Troubleshoot" beside
    // "Troubleshooting" (17 Dec 2026). The longer form keeps the ad's words.
    lines = lines.map((l) => {
      const m = /^(\s*(?:methods|professional skills|soft skills)[^:]{0,40}:\s*)(.*)$/i.exec(l);
      if (!m) return l;
      const its = m[2].split(/\s*,\s*/).filter(Boolean);
      const keep = its.filter((v, k) => !its.some((u, j) => j !== k && u.length > v.length && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(v) + (/^[A-Za-z]{6,}$/.test(v) ? '' : '(?![A-Za-z0-9])'), 'i').test(u))
        && its.findIndex((u) => jfSpellKey(u) === jfSpellKey(v)) === k);
      return keep.length === its.length ? l : m[1] + keep.join(', ');
    });
    // Figures as numerals in bullets: "Mentored two junior engineers" ->
    // "Mentored 2 junior engineers". Same facts; ATS checks count digits
    // (Atom, 17 Dec 2026: "25% of bullets contain a figure; aim for 40%+").
    // One tense per bullet: "Built and own" reads "Built and owned".
    lines = lines.map((l) => (JF_BUL.test(l) ? jfFigures(l).replace(/^(\s*(?:[-•●▪◦*])\s+(?:[A-Z][a-z]+ed|Built|Led|Wrote|Ran)) and (own|manage|maintain|operate|support|run|lead)\b/, (m0, a, v) => a + ' and ' + (JF_PAST[v] || v)) : l));
    // A rewording can put a vowel sound after "a" ("a AI product"): fix the article.
    const out = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      .replace(/\b([Aa]) (?=(?:AI|ML|NLP|API|SQL|AWS|ETL|LLM|MLOps|SaaS|[AEIOae]\w|i[mn]\w|o[bfnprtuv]\w)\b)/g, (m0, a1) => a1 + 'n ');
    return { text: out, changes, words: count(out) };
  }

export interface JobscanFitOptions { posting: string; jobTitle?: string; company?: string; address?: string; town?: string; maxWords?: number; /** Skills said twice give way before a job's bullet. */ keepBullets?: boolean; excluded?: unknown[]; /** Website only: the summary came from the tailoring model, so its proof is scored bare on the first run. */ freshSummary?: boolean }
export interface JobscanFitResult { text: string; changes: string[]; words?: number }
export const fitToJobscan = (text: string, opts: JobscanFitOptions): JobscanFitResult => {
  const summary = /((?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)\n)([^\n]+Aiming to apply this expertise to the[^\n]+)(?=\n|$)/.exec(text);
  const out = jobscanFit(text, opts) as JobscanFitResult;
  if (summary) out.text = out.text.replace(/((?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)\n)[^\n]+/, (_, head) => head + summary[2]);
  return out;
};
/** True when the owner's Excluded terms list (term or any cover) names this term. */
export const isExcludedTerm: (term: string, excluded?: unknown[]) => boolean = ((term: string, excluded?: unknown[]) => jfExcluded(term, { excluded: Array.isArray(excluded) ? excluded : [] })) as any;
export const adToolsOf: (ad: string, company?: string) => string[] = adTools as any;
export const titleWithoutPlace: (title: string) => string = jfNoPlace as any;
/** The job title as the headline writes it: no place, no bracketed aside, the territory kept. */
export const cleanJobTitle: (title: string) => string = jfCleanTitle as any;
export const summaryOpenerFor: (adTitle: string) => string = jfOpener as any;
export const countInText: (text: string, term: string) => number = jfCount as any;
export const spellingKey: (term: string) => string = jfSpellKey as any;
export const figuresAsNumerals: (line: string) => string = jfFigures as any;
/** Every skill the ad names by the fit's own rules, best first (no CV, so nothing is filtered out). */
export const adSkillsWanted: (ad: string, company?: string, cv?: string) => Array<{ t: string; tool?: boolean; cur?: boolean; mined?: number; vocab?: boolean }> = ((ad: string, company = "", cv = "") => jfWanted(String(ad || ""), company, cv)) as any;
export const adSkillPhrases: (ad: string) => Array<{ t: string; n: number }> = jfMine as any;
/** The ad's tools the CV's experience and project bullets prove, most-mentioned first (at most 3). */
export const provenAdTools: (ad: string, company: string, cvLines: string[]) => string[] = jfProvenTools as any;
/** Rule 2 on a summary paragraph: "working with" names only ad tools the bullets prove. */
export const workingWithProven: (summary: string, ad: string, company: string, cvLines: string[]) => string = jfWorkingWith as any;
/** The ad without lines about the employer's own use of AI or AI tools. */
export const adOwnWork: (ad: string) => string = jfAdWork as any;

/** The experience bullet a CV's summary proof sentence quotes, or "". */
export function proofBulletOf(cv: string): string {
  const lines = String(cv || '').replace(/\r/g, '').split('\n');
  const n = (jfProofLine as any)(lines);
  return n >= 0 ? lines[n] : '';
}
