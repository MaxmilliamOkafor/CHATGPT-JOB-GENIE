// 11 DECEMBER 2026 RULES (extension 3.13.0 parity, aiapply-format.js).
//
// Pure and idempotent, so the server returns the CV the extension would
// otherwise have to repair:
//  1. every saved role, under its own title and dates, never relabelled,
//     merged or dropped;
//  2. years sit at the employers, never in a tool;
//  3. UK English, one tense per bullet, a/an, no doubled words;
//  4. one name per skill, no soft words in Skills;
//  5. certificates, spoken languages and projects word for word from the
//     saved profile;
//  6. a response is complete only when both PDFs exist.
import { applyProjectsSection, buildProjectsSection } from "./coverage.ts";

const HEAD = /^[A-Z][A-Z &/-]{3,}$/;
const BULLET = /^\s*(?:[•●▪◦‣∙·]|-|\*)\s+(.*)$/;
const EXPERIENCE_HEAD = /^(?:PROFESSIONAL\s+|WORK\s+)?EXPERIENCE$|^EMPLOYMENT(?:\s+HISTORY)?$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ------------------------------------------------------------------ dates */

/** Year and month (1 to 12) of a stored date: "2023-01", "01-2023", "January 2023". */
export function yearMonth(raw: unknown): { y: number; m: number } | null {
  const t = String(raw || "").trim();
  let x = /((?:19|20)\d{2})[-\/](\d{1,2})/.exec(t);
  if (x) return { y: +x[1], m: +x[2] };
  x = /(\d{1,2})[-\/]((?:19|20)\d{2})/.exec(t);
  if (x) return { y: +x[2], m: +x[1] };
  x = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+((?:19|20)\d{2})/i.exec(t);
  if (x) return { y: +x[2], m: MONTHS.findIndex((n) => n.toLowerCase() === x![1].toLowerCase()) + 1 };
  x = /((?:19|20)\d{2})/.exec(t);
  return x ? { y: +x[1], m: 0 } : null;
}

const shortDate = (raw: unknown): string => {
  if (/present|current|now/i.test(String(raw || ""))) return "Present";
  const d = yearMonth(raw);
  return d ? (d.m ? `${MONTHS[d.m - 1]} ${d.y}` : String(d.y)) : "";
};

/** Dates as LinkedIn writes them: "Jan 2023 – Present". `dash` is a plain hyphen in CV text. */
export function linkedInDates(start: unknown, end: unknown, dash = "\u2013"): string {
  const s = shortDate(start), e = shortDate(end) || (s ? "Present" : "");
  return [s, e].filter(Boolean).join(` ${dash} `);
}

/** A written range ("January 2023 - Present", "01/2023 to Present") in LinkedIn's form. */
export function linkedInRange(range: string, dash = "\u2013"): string {
  const parts = String(range || "").replace(/[\u2012-\u2015\u2212]/g, "-").split(/\s+(?:to|-)\s+/i).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return "";
  return parts.length === 1 ? shortDate(parts[0]) : linkedInDates(parts[0], parts.slice(1).join(" "), dash);
}

/* ------------------------------------------------------------------ roles */

export interface SavedRole {
  title?: string; company?: string; location?: string; bullets?: unknown; description?: unknown;
  startDate?: string; start_date?: string; endDate?: string; end_date?: string; dates?: string; dateRange?: string;
}

const roleStart = (r: SavedRole) => yearMonth(r.startDate || r.start_date || String(r.dates || r.dateRange || "").split(/\s+(?:to|-|\u2013)\s+/i)[0]);
const roleEnd = (r: SavedRole) => r.endDate || r.end_date || String(r.dates || r.dateRange || "").split(/\s+(?:to|-|\u2013)\s+/i)[1] || "Present";
const roleBullets = (r: SavedRole): string[] =>
  (Array.isArray(r.bullets) && r.bullets.length ? r.bullets : typeof r.description === "string" ? r.description.split("\n") : [])
    .map((b: unknown) => String(b || "").replace(/^[\s\u2022*-]+/, "").trim()).filter(Boolean);
const key = (d: { y: number; m: number } | null) => (d ? `${d.y}-${d.m}` : "");
const low = (s: unknown) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const DATE_LINE = /(?:19|20)\d{2}\s*(?:-|\u2013|\u2014|to)\s*(?:present|current|now|(?:[A-Za-z]{3,9}\.?\s+)?(?:\d{1,2}[\/-])?(?:19|20)\d{2})/i;

interface Block { head: string[]; bullets: string[] }

/**
 * Every saved role appears once, in the saved order, under its own title and
 * dates. A title the draft relabelled ("Data Analyst (Internship)") goes back
 * to the saved title, and a role the draft dropped returns with its saved bullets.
 */
export function keepEveryRole(cv: string, saved: SavedRole[]): { cv: string; restored: string[]; relabelled: string[] } {
  const roles = (saved || []).filter((r) => r && (r.title || r.company));
  const lines = String(cv || "").split("\n");
  const s = lines.findIndex((l) => EXPERIENCE_HEAD.test(l.trim()));
  if (s < 0 || !roles.length) return { cv: String(cv || ""), restored: [], relabelled: [] };
  let e = lines.findIndex((l, i) => i > s && HEAD.test(l.trim()) && !/\t/.test(l));
  if (e < 0) e = lines.length;

  const blocks: Block[] = [];
  let cur: Block | null = null;
  for (let i = s + 1; i < e; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    const b = BULLET.exec(l);
    if (b) { if (cur) cur.bullets.push(b[1].trim()); continue; }
    if (!cur || cur.bullets.length) { cur = { head: [], bullets: [] }; blocks.push(cur); }
    cur.head.push(l);
  }

  const used = new Set<number>();
  const pick = (ok: (b: Block) => boolean) => blocks.findIndex((b, i) => !used.has(i) && ok(b));
  const restored: string[] = [], relabelled: string[] = [];
  const out: string[] = [];
  for (const r of roles) {
    const title = String(r.title || "").trim(), company = String(r.company || "").trim();
    const start = key(roleStart(r));
    const headText = (b: Block) => low(b.head.join(" | "));
    const startOf = (b: Block) => key(yearMonth((b.head.find((h) => DATE_LINE.test(h)) || "").replace(/^.*?(?=(?:[A-Za-z]{3,9}\.?\s+|\d{1,2}[\/-])?(?:19|20)\d{2})/, "")));
    let at = pick((b) => !!start && startOf(b) === start && headText(b).includes(low(company)));
    if (at < 0) at = pick((b) => headText(b).includes(low(company)) && headText(b).includes(low(title)));
    if (at < 0) at = pick((b) => !!start && startOf(b) === start);
    const label = `${title} at ${company}`;
    let bullets: string[];
    if (at >= 0) {
      used.add(at);
      bullets = blocks[at].bullets;
      const written = blocks[at].head.join(" | ");
      if (/\((?:internship|intern|contract|contractor|freelance|temporary|part[- ]time)\)/i.test(written) && !/\(/.test(title)) relabelled.push(label);
    } else {
      bullets = roleBullets(r);
      restored.push(label);
    }
    if (!bullets.length) bullets = roleBullets(r);
    const location = String(r.location || "").trim();
    out.push(location ? `${company}\t${location}` : company, title, linkedInDates(roleStart(r) ? `${roleStart(r)!.y}-${roleStart(r)!.m || 1}` : "", roleEnd(r), "-"), ...bullets.map((b) => `- ${b}`), "");
  }
  // A block that pairs with no saved role is left exactly as written.
  blocks.forEach((b, i) => { if (!used.has(i)) out.push(...b.head, ...b.bullets.map((x) => `- ${x}`), ""); });
  const next = [...lines.slice(0, s + 1), ...out, ...lines.slice(e)].join("\n").replace(/\n{3,}/g, "\n\n");
  return { cv: next, restored, relabelled };
}

/* ------------------------------------------------------------------ years */

/** "9+ years of experience in Kubernetes and APIs, at Meta and Citi." puts the years at the employers. */
export function yearsAtEmployers(text: string): string {
  return String(text || "").replace(/(\d+\+? years of experience) (?:in|with|across) ([^.,]+(?:,\s*[^.,]+)*?),? at ([^.]+?)\./, (m, years, tools, employers) =>
    /\b(?:years?|roles?)\b/i.test(tools) ? m : `${years} at ${employers}, working with ${tools}.`);
}

/** True when a sentence claims years in or with a tool or area rather than at the employers. */
export const YEARS_IN_TOOL = /\b\d+\+?\s+years(?:'|\u2019)?(?: of)?(?: experience)?\s+(?:in|with)\s+\S/i;

/* --------------------------------------------------------------- spelling */

const UK_KEEP = /^(?:size[sd]?|sizing|resize[sd]?|resizing|downsize[sd]?|downsizing|rightsize[sd]?|rightsizing|prize[sd]?|seize[sd]?|seizing|capsize[sd]?|kustomize|optimizely|localize(?:js)?|sequelize|materialize)$/i;
const UK_WORDS: Record<string, string> = {
  color: "colour", colors: "colours", colored: "coloured", coloring: "colouring", colorful: "colourful",
  behavior: "behaviour", behaviors: "behaviours", behavioral: "behavioural",
  favor: "favour", favors: "favours", favored: "favoured", favorable: "favourable", favorite: "favourite", favorites: "favourites",
  honor: "honour", honors: "honours", honored: "honoured", labor: "labour", neighbor: "neighbour", flavor: "flavour", humor: "humour", rigor: "rigour", endeavor: "endeavour",
  center: "centre", centers: "centres", centered: "centred", centering: "centring", fiber: "fibre", theater: "theatre", meter: "metre", liter: "litre",
  modeling: "modelling", modeled: "modelled", labeled: "labelled", labeling: "labelling", traveled: "travelled", traveling: "travelling", traveler: "traveller",
  canceled: "cancelled", canceling: "cancelling", leveled: "levelled", leveling: "levelling", signaled: "signalled", signaling: "signalling", fueled: "fuelled",
  channeled: "channelled", totaled: "totalled", counseling: "counselling", enrollment: "enrolment", enroll: "enrol",
  fulfill: "fulfil", fulfills: "fulfils", fulfillment: "fulfilment", installment: "instalment", skillful: "skilful",
  defense: "defence", offense: "offence", pretense: "pretence", gray: "grey", aging: "ageing", artifact: "artefact", artifacts: "artefacts",
  catalog: "catalogue", catalogs: "catalogues", judgment: "judgement", cozy: "cosy", mold: "mould", plow: "plough", skeptical: "sceptical", maneuver: "manoeuvre",
};

/** UK English for prose. URLs, email addresses, product names and words in capitals stay as written. */
export function ukSpelling(text: string): string {
  const fix = (w: string): string => {
    if (/^[A-Z][a-z]+[A-Z]/.test(w) || /^[a-z]+[A-Z]/.test(w) || /^[A-Z]{2,}$/.test(w) || UK_KEEP.test(w)) return w;
    const lw = w.toLowerCase();
    let u = UK_WORDS[lw];
    if (!u) {
      const m = /^(\w{2,}?)(i)z(e|es|ed|ing|ation|ations|ational|er|ers)$/.exec(lw) || /^(\w{2,}?)(y)z(e|es|ed|ing|er|ers)$/.exec(lw);
      if (m) u = m[1] + m[2] + "s" + m[3];
    }
    if (!u || u === lw) return w;
    return /^[A-Z]/.test(w) ? u[0].toUpperCase() + u.slice(1) : u;
  };
  const capital = (t: string | undefined) => !!t && /^[("'\[]?[A-Z][a-z]/.test(t);
  return String(text || "")
    .split("\n")
    .map((line) => {
      const toks = line.split(/(\s+)/);
      return toks.map((tok, i) => {
        if (!tok.trim() || /[@\/\\_]|\.(?:com|io|co|org|net|ie|uk|dev|app|ai|js|ts|py)\b|https?:/i.test(tok)) return tok;
        const prev = toks[i - 2], next = toks[i + 2];
        const sentenceStart = !prev || /[.!?:]$/.test(prev) || /^[-•*]$/.test(prev);
        // Part of a capitalised name ("Salesforce Optimization Cloud") stays as written.
        if (capital(tok) && !sentenceStart && (capital(prev) || capital(next))) return tok;
        return tok.replace(/[A-Za-z]+/g, fix);
      }).join("");
    })
    .join("\n")
    // "licence" is the noun; "to license" stays a verb.
    .replace(/\b((?:a|the|this|that|valid|full|clean|driving|software|commercial|open[- ]source|professional)\s+)license(s?)\b/gi, "$1licence$2");
}

/* ---------------------------------------------------------------- grammar */

const SILENT_H = /^(?:hour|honest|honou?r|heir)/i;
const YOU_SOUND = /^(?:uni(?!n|m)|use|usu|uti|ubi|uk\b|us\b|usa\b|eu\b|euro|one\b|once\b|u-|url|uuid|ui\b|ux\b)/i;
const LETTER_VOWEL = /^[AEFHILMNORSX]/;
const isInitialism = (w: string) => /^[A-Z]{2,}[a-z]?s?$|^[A-Z][A-Z0-9]+$/.test(w);
const vowelSound = (w: string) => (isInitialism(w) ? LETTER_VOWEL.test(w) && !/^(?:UK|US|USA|UI|UX|URL|UUID|SQL(?=x))$/.test(w) : SILENT_H.test(w) || (/^[aeiou]/i.test(w) && !YOU_SOUND.test(w)));

/** "an large language models that extracts" and "a API", doubled words. */
export function grammarFixes(text: string): string {
  return String(text || "")
    .replace(/\b([Aa])n (large language model)s\b(?=\s+that\s+\w+s\b)/g, "$1 $2")
    .replace(/\b([Aa])(n?) (?=([A-Za-z][A-Za-z0-9-]*))/g, (m, a, n, word) => {
      if (/^(?:and|or|of|to|in|is|as|at|b|c)$/i.test(word)) return m;
      const want = vowelSound(word);
      return n && !want ? `${a} ` : !n && want && /^[A-Za-z]{2,}/.test(word) ? `${a}n ` : m;
    })
    .replace(/\b([A-Za-z]{2,})(\s+)\1\b/g, (m, w) => (/^(?:had|that|very|so|no|bye|go|ha)$/i.test(w) || w !== w.toLowerCase() && m.split(/\s+/)[1] !== w ? m : w));
}

/* ----------------------------------------------------------------- skills */

export const SOFT_SKILL = /^(?:communication(?: skills)?|leadership|collaboration|teamwork|team ?work|team building|problem[- ]solving|decision[- ]making|innovation|delivery|delivering|ownership|accountability|attention to detail|execution|prioriti[sz](?:ation|ing)|trade-offs|accuracy|international|recruit(?:ing|ment)|hiring|mentoring|stakeholder (?:management|engagement)|cross[- ]functional(?: collaboration)?|time management|adaptability|creativity|critical thinking|presentation(?: skills)?|interpersonal(?: skills)?|documentation|policy|strategic planning|technical leadership|performance management|continuous improvement|operational efficiency|self[- ]starter|work ethic|empathy|negotiation|influencing)$/i;
export const SPOKEN = /^(?:english|irish|gaelic|french|spanish|german|italian|portuguese|dutch|polish|romanian|russian|ukrainian|arabic|hindi|urdu|bengali|punjabi|mandarin|chinese|cantonese|japanese|korean|turkish|greek|swedish|norwegian|danish|finnish|hungarian|czech|slovak|bulgarian|croatian|serbian|hebrew|persian|farsi|swahili|yoruba|igbo|hausa|tagalog|vietnamese|thai|malay|indonesian|catalan|welsh)\b/i;

/** The Skills row that carries the job ad's own skill names (18 Dec Jobscan exception). */
export const JOB_SKILLS_ROW = /^job skills$/i;

/** "Google Cloud" and "Google Cloud Platform", "LLMs" and "large language models" are one skill. */
export const skillKey = (v: string) =>
  String(v || "").toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").replace(/\bgcp\b/, "google cloud").replace(/\bllms?\b|large language models?/, "llm")
    .replace(/\s+platform$/, "").replace(/\bapis\b/, "api").replace(/\bk8s\b/, "kubernetes").replace(/[\s-]+/g, " ").trim();

const splitItems = (s: string): string[] => {
  const out: string[] = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";" || ch === "\u00B7" || ch === "|") && !depth) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim()).filter(Boolean);
};

/**
 * The Skills section as lines: every skill once under one name, no soft
 * words, and spoken languages apart. A "Languages: Python, SQL" line is code
 * and stays in Skills. `preferred` are the saved profile's own skill names.
 */
export function cleanSkillLines(lines: string[], preferred: string[] = [], posting = ""): { lines: string[]; skills: string[]; spoken: string[]; dropped: string[] } {
  const own = new Map(preferred.map((p) => [skillKey(p), p.trim()] as const));
  const seen = new Map<string, { line: number; at: number }>();
  const out: Array<{ label: string; items: string[] }> = [];
  const spoken: string[] = [], dropped: string[] = [];
  // 18 Dec fourth follow-up: a section that carries the "Job skills" row has
  // been fitted to its job ad; the ad's names the fit put on the other rows
  // ("API" with the tools, a soft word with the methods) stay as written.
  const fitted = lines.some((raw) => /^[\s•●▪◦‣∙·*-]*job skills\s*:/i.test(raw));
  // The ad the CV is for (extension 3.13.54): a soft word the ad names stays,
  // and so does the ad's own spelling beside the profile's ("GCP" and "Google
  // Cloud Platform"). GoCardless asked for leadership, mentoring and Google
  // Cloud Platform; the PDF had dropped them (Jobscan 83 -> 79).
  const adText = String(posting || "").toLowerCase();
  const adSays = (v: string) => {
    if (!adText || !v) return false;
    const w = v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[- ]+/g, "[- ]?");
    return new RegExp("(?:^|[^a-z0-9])" + w + "(?:$|[^a-z0-9])").test(adText);
  };
  for (const raw of lines) {
    const clean = raw.replace(/^[\s•●▪◦‣∙·*-]+/, "").trim();
    if (!clean) continue;
    const m = /^([A-Za-z][\w &/+().-]{1,40}):\s*(.+)$/.exec(clean);
    const items = splitItems(m ? m[2] : clean);
    const spokenLine = !!m && /^(?:spoken\s+)?languages?\b|citizenship/i.test(m[1]) && items.every((x) => SPOKEN.test(x) || /citizen/i.test(x));
    if (spokenLine) {
      for (const v of items) { const lang = v.replace(/\s+-\s+.*$/, ""); if (SPOKEN.test(lang) && !spoken.includes(lang)) spoken.push(lang); }
      out.push({ label: m![1].trim(), items });
      continue;
    }
    const group = { label: m ? m[1].trim() : "", items: [] as string[] };
    out.push(group);
    // 18 Dec: the "Job skills" row holds the job ad's own skill names; they
    // stay as the ad writes them, soft words included.
    const adRow = JOB_SKILLS_ROW.test(group.label);
    for (let v of items) {
      v = v.replace(/[.;]+$/, "").trim();
      // The ad's own form stays beside the profile's ("GCP" with "Google Cloud
      // Platform"): Jobscan reads the ad's spelling literally.
      const k = adRow && skillKey(v) ? `ad:${v.toLowerCase()}` : skillKey(v);
      if (!k) continue;
      const said = adSays(v);
      if (!adRow && !fitted && !said && (SOFT_SKILL.test(v) || /^(?:front[- ]?end|back[- ]?end|apis?)$/i.test(v))) { dropped.push(v); continue; }
      const first = seen.get(k);
      // Both spellings stay when the ad uses this one.
      if (first && said && !out.some((g) => g.items.some((x) => x.toLowerCase() === v.toLowerCase()))) { group.items.push(v); continue; }
      if (first) {
        // The saved profile's own name wins over a second spelling.
        if (own.get(k) === v && out[first.line].items[first.at] !== v) out[first.line].items[first.at] = v;
        dropped.push(v);
        continue;
      }
      seen.set(k, { line: out.length - 1, at: group.items.length });
      group.items.push(own.get(k) && own.get(k)!.toLowerCase() === v.toLowerCase() ? own.get(k)! : v);
    }
  }
  const isSpoken = (g: { label: string; items: string[] }) => /^(?:spoken\s+)?languages?\b|citizenship/i.test(g.label) && g.items.every((x) => SPOKEN.test(x) || /citizen/i.test(x));
  const groups = out.filter((g) => g.items.length);
  return {
    lines: groups.map((g) => (g.label ? `${g.label}: ${g.items.join(", ")}` : g.items.join(", "))),
    skills: groups.filter((g) => !isSpoken(g)).flatMap((g) => g.items),
    spoken, dropped,
  };
}

const SKILLS_HEAD = /^(?:TECHNICAL\s+|CORE\s+|KEY\s+)?SKILLS(?:\s+(?:&|AND)\s+[A-Z]+)?$/;

function sectionRange(lines: string[], head: RegExp): [number, number] | null {
  const s = lines.findIndex((l) => head.test(l.trim()));
  if (s < 0) return null;
  let e = lines.findIndex((l, i) => i > s && HEAD.test(l.trim()) && !/[:,]/.test(l));
  if (e < 0) e = lines.length;
  return [s, e];
}

/** One name per skill and no soft words in the CV's Skills section. */
export function cleanSkillsSection(cv: string, preferred: string[] = []): { cv: string; dropped: string[] } {
  const lines = String(cv || "").split("\n");
  const range = sectionRange(lines, SKILLS_HEAD);
  if (!range) return { cv: String(cv || ""), dropped: [] };
  const cleaned = cleanSkillLines(lines.slice(range[0] + 1, range[1]), preferred);
  const tail = range[1] < lines.length ? [""] : [];
  return { cv: [...lines.slice(0, range[0] + 1), ...cleaned.lines, ...tail, ...lines.slice(range[1])].join("\n"), dropped: cleaned.dropped };
}

/* ------------------------------------------------------------------ tense */

const PAST_IRREG: Record<string, string> = { build: "built", hold: "held", lead: "led", write: "wrote", run: "ran", drive: "drove", set: "set", cut: "cut", grow: "grew", make: "made", take: "took", give: "gave", teach: "taught", bring: "brought", keep: "kept", win: "won", spend: "spent", send: "sent", speak: "spoke", begin: "began", meet: "met", oversee: "oversaw", ship: "shipped", plan: "planned", put: "put", sit: "sat", lend: "lent", find: "found", stand: "stood", understand: "understood", sell: "sold", tell: "told", think: "thought", buy: "bought", fight: "fought", seek: "sought", show: "showed", rebuild: "rebuilt", rewrite: "rewrote", debug: "debugged", scope: "scoped", refactor: "refactored" };
const BULLET_VERBS = new Set(("author build own deliver hold lead write run design develop manage maintain drive partner support create mentor coordinate collaborate work implement define architect analyse analyze automate operate oversee review ship plan test deploy monitor migrate optimise optimize improve reduce increase present prepare produce provide train teach research prototype translate contribute engineer establish facilitate guide handle launch model scale serve set use advise assess audit coach configure consult conduct curate debug document evaluate execute extend forecast gather integrate investigate liaise negotiate onboard organise organize pilot prioritise prioritize publish recruit refactor report resolve scope secure simplify standardise standardize streamline supervise sustain tune upgrade validate win champion craft cut grow make keep bring rebuild rewrite chair act raise replace").split(" "));
const PAST_WORDS = new Set([...Object.values(PAST_IRREG), "led", "wrote", "built", "ran", "drove", "held", "grew", "won", "took", "made", "gave", "taught", "brought", "kept", "oversaw", "sold", "found"]);
const ONGOING = new Set(["own", "hold", "maintain", "manage", "oversee", "run", "serve"]);
const PRESENT_IRREG: Record<string, string> = Object.fromEntries(Object.entries(PAST_IRREG).map(([k, v]) => [v, k]));
PRESENT_IRREG.set = "set"; PRESENT_IRREG.cut = "cut"; PRESENT_IRREG.put = "put"; PRESENT_IRREG.found = "find";

const capLike = (p: string, like: string) => (/^[A-Z]/.test(like) ? p.charAt(0).toUpperCase() + p.slice(1) : p);
function pastOf(v: string): string {
  const lw = v.toLowerCase();
  const p = PAST_IRREG[lw] || (/e$/.test(lw) ? `${lw}d` : /[^aeiou]y$/.test(lw) ? `${lw.slice(0, -1)}ied` : `${lw}ed`);
  return capLike(p, v);
}
const presentVerb = (w: string): string => {
  const lw = String(w || "").toLowerCase();
  if (BULLET_VERBS.has(lw)) return lw;
  if (/s$/.test(lw) && BULLET_VERBS.has(lw.replace(/e?s$/, ""))) return lw.replace(/e?s$/, "");
  return /s$/.test(lw) && BULLET_VERBS.has(lw.slice(0, -1)) ? lw.slice(0, -1) : "";
};
const pastVerb = (w: string): boolean => {
  const lw = String(w || "").toLowerCase();
  return PAST_WORDS.has(lw) || (/ed$/.test(lw) && lw.length > 4);
};
/** "Mentored two engineers, and author the design documents" becomes "and authored". */
function laterPast(b: string): string {
  return b.replace(/(,\s*and\s+)([a-z]+)(?=\s+(?:the|a|an|all|its|their|our|every|two|three|four|five|six|\d))/g, (m, pre, w) => (BULLET_VERBS.has(w) && !PAST_WORDS.has(w) ? pre + pastOf(w) : m));
}
function toPast(b: string): string {
  const two = /^([A-Za-z]+)(\s+(?:and|&)\s+)([A-Za-z]+)\b/.exec(b);
  if (two && presentVerb(two[1]) && presentVerb(two[3]) && !pastVerb(two[1])) return laterPast(capLike(pastOf(presentVerb(two[1])), two[1]) + two[2] + pastOf(presentVerb(two[3])) + b.slice(two[0].length));
  const one = /^([A-Za-z]+)\b/.exec(b);
  if (one && presentVerb(one[1]) && !PAST_WORDS.has(one[1].toLowerCase())) return laterPast(capLike(pastOf(presentVerb(one[1])), one[1]) + b.slice(one[0].length));
  return laterPast(b);
}
function presentOf(w: string): string {
  const lw = String(w).toLowerCase();
  let p = PRESENT_IRREG[lw] || (BULLET_VERBS.has(lw) ? lw : "");
  if (!p && /ied$/.test(lw)) p = `${lw.slice(0, -3)}y`;
  if (!p && /ed$/.test(lw)) {
    const a = lw.slice(0, -2), b = lw.slice(0, -1);
    p = BULLET_VERBS.has(b) ? b : BULLET_VERBS.has(a) ? a : BULLET_VERBS.has(a.slice(0, -1)) && /(.)\1$/.test(a) ? a.slice(0, -1) : "";
  }
  return p ? capLike(p, w) : "";
}
/** An ongoing duty of the current role reads in the present unless the bullet goes on to a finished act. */
function ongoingPresent(b: string): string {
  const two = /^([A-Za-z]+)(\s+(?:and|&)\s+)([A-Za-z]+)\b/.exec(b);
  const one = /^([A-Za-z]+)\b/.exec(b);
  const pair = !!two && !!presentOf(two[1]) && !!presentOf(two[3]);
  const firsts = pair ? [two![1], two![3]] : one ? [one[1]] : [];
  if (!firsts.length || !firsts.some((w) => ONGOING.has(presentOf(w).toLowerCase()))) return b;
  const rest = b.slice((pair ? two![0] : one![0]).length);
  const later = (rest.match(/[,.]\s*(?:and\s+)?([A-Za-z]+)\b/g) || []).map((z) => z.replace(/^[,.]\s*(?:and\s+)?/, ""));
  if (later.some((w) => pastVerb(w) && presentOf(w) && presentOf(w).toLowerCase() !== w.toLowerCase())) return b;
  return pair ? presentOf(two![1]) + two![2] + presentOf(two![3]).toLowerCase() + rest : presentOf(one![1]) + rest;
}

/**
 * One tense per bullet. Earlier roles read in the past; the current role keeps
 * its ongoing duties in the present ("Build and own") and finished work in the past.
 */
export function oneTensePerBullet(cv: string): string {
  const lines = String(cv || "").split("\n");
  let inExperience = false, current = false;
  const roles: Array<{ current: boolean; idx: number[] }> = [];
  let role: { current: boolean; idx: number[] } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (HEAD.test(t) && !/\t/.test(lines[i])) { inExperience = EXPERIENCE_HEAD.test(t); role = null; continue; }
    if (!inExperience) continue;
    if (!BULLET.test(lines[i]) && DATE_LINE.test(t) && t.length < 90) { current = /present|current|now/i.test(t); role = { current, idx: [] }; roles.push(role); continue; }
    if (BULLET.test(lines[i]) && role) role.idx.push(i);
  }
  const rewrite = (i: number, fn: (b: string) => string) => {
    const m = BULLET.exec(lines[i])!;
    const lead = lines[i].slice(0, lines[i].length - m[1].length);
    lines[i] = lead + fn(m[1]);
  };
  for (const r of roles) {
    r.idx.forEach((i) => rewrite(i, toPast));
    if (r.current) r.idx.forEach((i) => rewrite(i, ongoingPresent));
  }
  return lines.join("\n");
}

/* --------------------------------------------------------------- sections */

export interface BaseSections {
  projects?: unknown;
  certifications?: unknown;
  languages?: unknown;
}

const languageText = (l: unknown): string => {
  if (typeof l === "string") return l.trim();
  const o = l as { name?: string; language?: string; proficiency?: string; level?: string } | null;
  const name = String(o?.name || o?.language || "").trim();
  const level = String(o?.proficiency || o?.level || "").trim();
  return name ? (level ? `${name} (${level})` : name) : "";
};
const certificateText = (c: unknown): string => {
  if (typeof c === "string") return c.trim();
  const o = c as { name?: string; title?: string; issuer?: string } | null;
  const name = String(o?.name || o?.title || "").trim();
  return name ? (o?.issuer ? `${name} | ${String(o.issuer).trim()}` : name) : "";
};

function replaceSection(cv: string, head: RegExp, heading: string, body: string[]): string {
  const lines = cv.split("\n");
  const range = sectionRange(lines, head);
  if (range) return [...lines.slice(0, range[0]), heading, ...body, "", ...lines.slice(range[1])].join("\n").replace(/\n{3,}/g, "\n\n");
  return `${cv.replace(/\s+$/, "")}\n\n${heading}\n${body.join("\n")}\n`;
}

/**
 * Certificates, spoken languages and projects exactly as the saved profile
 * writes them, on every tailored CV. Nothing is invented: an empty saved list
 * adds nothing.
 */
export function keepBaseSections(cv: string, base: BaseSections): { cv: string; restored: string[] } {
  let out = String(cv || "");
  const restored: string[] = [];
  const had = (re: RegExp) => out.split("\n").some((l) => re.test(l.trim()));
  const certificates = (Array.isArray(base.certifications) ? base.certifications : []).map(certificateText).filter(Boolean);
  if (certificates.length) {
    if (!had(/^CERTIFICAT(?:ION|E)S$/)) restored.push("Certificates");
    out = replaceSection(out, /^CERTIFICAT(?:ION|E)S$|^LICEN[CS]ES?\b/, "CERTIFICATIONS", certificates);
  }
  const languages = (Array.isArray(base.languages) ? base.languages : []).map(languageText).filter(Boolean);
  const spokenInSkills = /^\s*(?:spoken\s+)?languages?(?:\s*&\s*citizenship)?\s*:\s*(.+)$/im.exec(out);
  const skillsCarrySpoken = !!spokenInSkills && splitItems(spokenInSkills[1]).some((x) => SPOKEN.test(x));
  if (languages.length && !skillsCarrySpoken && !had(/^(?:SPOKEN\s+)?LANGUAGES$/)) {
    restored.push("Languages");
    out = replaceSection(out, /^(?:SPOKEN\s+)?LANGUAGES$/, "LANGUAGES", [languages.join(", ")]);
  }
  const projects = buildProjectsSection(base.projects);
  if (projects) {
    const names = (Array.isArray(base.projects) ? base.projects : []).map((p: any) => String(p?.name || "").trim()).filter(Boolean);
    if (names.some((n) => !out.includes(n))) restored.push("Technical Projects");
    out = applyProjectsSection(out, projects);
  }
  return { cv: out.replace(/\n{3,}/g, "\n\n"), restored };
}

/* ------------------------------------------------------------- final pass */

export interface December11Context {
  roles: SavedRole[];
  base: BaseSections;
  skills?: string[];
}

/** Applies spelling, grammar and tense to prose lines only; headers, contacts and projects are untouched. */
function proseOnly(cv: string, fn: (line: string) => string): string {
  const lines = cv.split("\n");
  let section = "";
  const first = lines.findIndex((l) => HEAD.test(l.trim()) && !/\t/.test(l));
  return lines.map((line, i) => {
    const t = line.trim();
    if (HEAD.test(t) && !/\t/.test(line)) { section = t; return line; }
    if (i < first || !t) return line;
    if (/PROJECT|CERTIFICAT|LICEN|EDUCATION|LANGUAGES/.test(section)) return line;
    if (EXPERIENCE_HEAD.test(section) && !BULLET.test(line)) return line;
    return fn(line);
  }).join("\n");
}

/** The whole 11 December pass on a tailored CV. Run it last, before monetary exclusion. */
export function december11Cv(cv: string, ctx: December11Context): { cv: string; notes: string[] } {
  const notes: string[] = [];
  const kept = keepEveryRole(cv, ctx.roles);
  if (kept.restored.length) notes.push(`roles restored: ${kept.restored.join(", ")}`);
  if (kept.relabelled.length) notes.push(`titles reset: ${kept.relabelled.join(", ")}`);
  let out = oneTensePerBullet(kept.cv);
  out = proseOnly(out, (line) => grammarFixes(ukSpelling(yearsAtEmployers(line))));
  const skills = cleanSkillsSection(out, ctx.skills || []);
  if (skills.dropped.length) notes.push(`skills left out: ${skills.dropped.join(", ")}`);
  const sections = keepBaseSections(skills.cv, ctx.base);
  if (sections.restored.length) notes.push(`sections restored: ${sections.restored.join(", ")}`);
  return { cv: sections.cv, notes };
}

/** UK spelling, a/an and doubled words for a letter or a written answer. */
export const december11Prose = (text: string): string => grammarFixes(ukSpelling(String(text || "")));

/* --------------------------------------------------------------- complete */

const isPdf = (v: unknown) => typeof v === "string" && v.startsWith("JVBER") && v.length > 1000;

/** A tailoring response is complete only when the tailored CV, the letter and both PDFs exist. */
export function tailoringComplete(r: {
  tailoredResume?: unknown; tailoredCoverLetter?: unknown; resumePdf?: unknown; coverLetterPdf?: unknown;
  resumeGenerationStatus?: unknown; coverLetterGenerationStatus?: unknown; baseCv?: unknown;
} | null | undefined): { complete: boolean; reason: string } {
  const fail = (reason: string) => ({ complete: false, reason });
  if (!r) return fail("No tailoring result was returned.");
  const cv = String(r.tailoredResume || "").trim(), letter = String(r.tailoredCoverLetter || "").trim();
  if (cv.length < 200 || r.resumeGenerationStatus === "failed") return fail("The tailored CV was not generated.");
  if (r.baseCv && low(cv) === low(r.baseCv)) return fail("The CV came back untailored.");
  if (letter.split(/\s+/).filter(Boolean).length < 100 || r.coverLetterGenerationStatus === "failed") return fail("The cover letter was not generated.");
  if (!isPdf(r.resumePdf)) return fail("The CV PDF was not created.");
  if (!isPdf(r.coverLetterPdf)) return fail("The cover letter PDF was not created.");
  return { complete: true, reason: "" };
}

export interface ApplyOutcome { title: string; company: string; complete: boolean; reason?: string; stored?: boolean; matchScore?: number }

/** Only complete, stored jobs count as submitted; the rest are listed apart as not sent. */
export function applySummaryEmail(outcomes: ApplyOutcome[]): { subject: string; body: string; submitted: ApplyOutcome[]; needsYou: ApplyOutcome[] } {
  const submitted = outcomes.filter((o) => o.complete && o.stored);
  const needsYou = outcomes.filter((o) => !(o.complete && o.stored));
  const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  const body = [
    "<h2>AutoApply AI - Application Summary</h2>",
    `<h3>Submitted (${submitted.length})</h3>`,
    submitted.length ? `<ul>${submitted.map((o) => `<li><strong>${esc(o.title)}</strong> at ${esc(o.company)}${o.matchScore != null ? ` - Match Score: ${esc(o.matchScore)}%` : ""}</li>`).join("")}</ul>` : "<p>None.</p>",
    needsYou.length ? `<h3>Not sent - needs you (${needsYou.length})</h3><ul>${needsYou.map((o) => `<li><strong>${esc(o.title)}</strong> at ${esc(o.company)} - ${esc(o.reason || "Tailoring did not finish.")}</li>`).join("")}</ul>` : "",
    "<p>Log in to AutoApply AI to view your tailored CVs and cover letters.</p>",
  ].filter(Boolean).join("\n");
  return { subject: `AutoApply AI: ${submitted.length} Applications Submitted`, body, submitted, needsYou };
}
