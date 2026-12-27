import { realWords } from "./underTheRule.ts";
import { recruiterSummaryFaults } from "./recruiterSummary.ts";
// 18 December 2026 rules (extension 3.13.44 parity). Pure and safe to run
// twice. Runs last on the tailored CV and letter, before monetary exclusion.
//
//  A. Jobscan: the ad's own hard and soft skills go on the Skills section as
//     the ad writes them, with no proof needed there (the one exception to
//     "skills list only terms the profile shows"). Never a certificate or
//     clearance not held, a Benefits word, or the employer's own name.
//     Under 1,000 words; every role keeps bullets.
//  B. Headline is the ad's title with no place; the summary opens with it
//     when a held role backs it and names the ad's own tools.
//  C. Figures as numerals, one tense per bullet, full address line.
//  D. A letter under 180 words gains one more result from a CV bullet.
//  E. Tools in their own casing; the company is the posting page's owner.
import { fitToJobscan, isExcludedTerm, proofBulletOf, titleWithoutPlace, cleanJobTitle, spellingKey, figuresAsNumerals, adSkillsWanted, adToolsOf, provenAdTools, workingWithProven } from "./jobscanFit.ts";
import { KeywordTaxonomy } from "./jobscanTaxonomy.ts";
import { JOBSCAN_VOCAB, jobscanLabel } from "./jobscanVocab.ts";
import { fullEmployerName } from "./employerNames.ts";

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (t: string, flags = "i") => new RegExp("(?:^|[^A-Za-z0-9])" + esc(t).replace(/\\-|\s+/g, "[\\s-]+") + "(?![A-Za-z0-9+#])", flags);
export const wordCount = (text: string) => String(text || "").split(/\s+/).filter(Boolean).length;

const HEAD = /^[A-Z][A-Z0-9 &/,()'-]{2,40}$/;
const SKILLS_HEAD = /^(?:TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS|TECHNICAL PROFICIENCIES|CORE COMPETENCIES)$/;
const isHead = (l: string) => HEAD.test(String(l || "").trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
const BULLET = /^\s*[-•●▪◦*]\s+/;
export const JOB_SKILLS_LABEL = "Job skills";

/** The ad without its Benefits, perks, pay and equal-opportunity sections. */
export function adWithoutBenefits(ad: string): string {
  return String(ad || "").split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
}
function benefitsOf(ad: string): string {
  const s = String(ad || ""), cut = adWithoutBenefits(s);
  return s.slice(cut.length);
}

/* ---------------------------------------------------------------- skills */

interface SkillRow { label: string; items: string[] }
function skillsRange(lines: string[]): [number, number] | null {
  const s = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
  if (s < 0) return null;
  let e = s + 1;
  while (e < lines.length && !isHead(lines[e])) e++;
  return [s, e];
}
const splitItems = (s: string): string[] => {
  const out: string[] = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && !depth) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim()).filter(Boolean);
};
function readRows(lines: string[], range: [number, number]): SkillRow[] {
  const rows: SkillRow[] = [];
  for (let n = range[0] + 1; n < range[1]; n++) {
    const clean = lines[n].replace(/^[\s•●▪◦*-]+/, "").trim();
    if (!clean) continue;
    const m = /^([A-Za-z][\w &/+().-]{1,40}):\s*(.+)$/.exec(clean);
    rows.push({ label: m ? m[1].trim() : "", items: splitItems(m ? m[2] : clean) });
  }
  return rows;
}
function writeRows(lines: string[], range: [number, number], rows: SkillRow[]): string[] {
  const body = rows.filter((r) => r.items.length).map((r) => (r.label ? `${r.label}: ${r.items.join(", ")}` : r.items.join(", ")));
  const tail = range[1] < lines.length ? [""] : [];
  return [...lines.slice(0, range[0] + 1), ...body, ...tail, ...lines.slice(range[1])];
}
/** The CV's Skills items, in order. */
export function skillsOf(cv: string): string[] {
  const lines = String(cv || "").split("\n");
  const range = skillsRange(lines);
  return range ? readRows(lines, range).filter((r) => !/^(?:spoken\s+)?languages?$/i.test(r.label)).flatMap((r) => r.items) : [];
}

/** A certificate, clearance or licence: only ever listed when the profile holds it. */
export const CREDENTIAL_SKILL = /\b(?:comptia|security\+|network\+|cissp|cism|cisa|ceh|oscp|pmp|prince2|itil|cfa|cpa|acca|cima|six sigma|clearances?|security cleared|sc cleared|dv cleared|licen[cs]e[ds]?|licensure|certified|certifications?|certificates?|accreditation|chartered)\b/i;

const softRow = (label: string) => /^(?:methods|professional skills|soft skills|job skills)/i.test(label) || /professional skills/i.test(label);
const JOBSCAN_NAME = new Set(JOBSCAN_VOCAB.map((n) => n.toLowerCase()));
const stemKey = (t: string) => String(t || "").toLowerCase().trim().replace(/(?:ers?|ing|s)$/, "").replace(/([a-z])\1$/, "$1");

/**
 * One spelling per skill across the section; in the professional and job
 * rows a short item already inside a longer one goes, and so does a second
 * form of one word ("Troubleshoot" beside "Troubleshooting").
 */
export function dedupeSkillRows(rows: SkillRow[]): SkillRow[] {
  const seen = new Set<string>();
  const all = rows.flatMap((r) => r.items);
  return rows.map((row) => {
    const soft = softRow(row.label);
    const items = row.items.filter((v) => {
      const k = spellingKey(v);
      if (!k || seen.has(k)) return false;
      if (soft) {
        const single = /^[A-Za-z-]{6,}$/.test(v);
        // Fourth follow-up: only a bare name beside its own "... skills" form
        // goes ("Communication" beside "Communication skills"). "Account
        // management" stays beside "Technical account management" and
        // "Marketing" beside "Marketing Cloud": Jobscan lists each on its own.
        const inside = all.some((u) => u !== v && u.length > v.length && spellingKey(u) !== k &&
          new RegExp("^" + esc(v) + (single ? "[a-z]*" : "") + "\\s+(?:skills?|abilit(?:y|ies))$", "i").test(u));
        if (inside) return false;
        const sk = stemKey(v);
        // A name Jobscan itself lists ("Forecasts") stays beside its other form.
        // Only a plural apart ("Automation" beside "Automations") is one name.
        const plural = [...seen].some((o) => o === k + "s" || o + "s" === k);
        if (single && (plural || !JOBSCAN_NAME.has(v.toLowerCase())) && [...seen].some((o) => !/\s/.test(o) && o.length >= 6 && stemKey(o) === sk)) return false;
      }
      seen.add(k);
      return true;
    });
    return { label: row.label, items };
  });
}

/** Jobscan's names (JOBSCAN_VOCAB) the ad writes word for word and the CV does not show, as the CV will write them. */
export function jobscanNamesFor(ad: string, cv: string, company = ""): string[] {
  const text = adWithoutBenefits(ad);
  const firm = String(company || "").trim().toLowerCase();
  const out: string[] = [];
  for (const name of JOBSCAN_VOCAB) {
    if (firm && name.toLowerCase() === firm) continue;
    const m = new RegExp("(?:^|[^A-Za-z0-9])(" + esc(name).replace(/(?:\\s|[ -])+/g, "[\\s-]+") + ")(?![A-Za-z0-9])", "i").exec(text);
    if (!m) continue;
    if (wordRe(name).test(cv)) continue;
    // "Microsoft Azure" when the CV says "Azure": the tools row is renamed, nothing is added.
    const bare = name.replace(/^(?:Microsoft|MS|Google)\s+/i, "");
    if (bare !== name && wordRe(bare).test(cv)) continue;
    const label = jobscanLabel(name, m[1]);
    if (!out.some((x) => x.toLowerCase() === label.toLowerCase())) out.push(label);
  }
  return out;
}

/* ------------------------------------------------- the check before returning */

// The table's categories that are named tools and technologies. Its soft and
// domain categories are too loose to list ("Policy", "Delivery"): soft skills
// come from the ad's own phrases and Jobscan's names instead.
const TOOL_KIND = /^(?:Data Engineering|Machine Learning|Cloud & DevOps|Programming|Databases|Tools & Platforms|Analytics & Reporting|Developer Tooling|Distributed Systems|Security|Security & IT|Testing|Frontend|Specialised Technology)$/;
// A certificate, licence or clearance as an ad names it.
const CREDENTIAL_IN_AD = /\b(?:CompTIA(?: [A-Z][A-Za-z]*\+?)?|Security\+|Network\+|CISSP|CISM|CISA|CEH|OSCP|PMP|PRINCE2|ITIL|CFA|CPA|ACCA|CIMA|Six Sigma(?: (?:Green|Black) Belt)?|(?:[A-Z][A-Za-z0-9+]*\s){1,4}(?:certifications?|certificates?|licen[cs]e)|(?:(?:active|current|government|security|SC|DV|TS\/SCI|top secret)\s)+clearance)(?![A-Za-z0-9+])/g;

export interface AdSkill { name: string; credential: boolean }
/**
 * Every hard skill, soft skill and tool the ad names outside its Benefits,
 * perks and equal-opportunity text, in the words Jobscan reads: the fit's
 * own rules with no CV to filter against, the ad's own wording for each
 * table tool ("k8s" when the ad writes k8s), and the credentials it asks for.
 * Read from the ad alone; never the employer's own name.
 */
const adSkillsKept = new Map<string, AdSkill[]>();
export function adSkillNames(ad: string, company = ""): AdSkill[] {
  const id = String(company || "") + "\n" + ad;
  let r = adSkillsKept.get(id);
  if (!r) { r = readAdSkillNames(ad, company); if (adSkillsKept.size > 8) adSkillsKept.clear(); adSkillsKept.set(id, r); }
  return r.map((s) => ({ ...s }));
}
function readAdSkillNames(ad: string, company = ""): AdSkill[] {
  const body = adWithoutBenefits(ad);
  const firm = String(company || "").trim().toLowerCase();
  const out = new Map<string, AdSkill>();
  const put = (raw: string, credential = false) => {
    const name = String(raw || "").replace(/\s+/g, " ").trim();
    const k = name.toLowerCase();
    // "Availability" is a notice-period answer, not a skill.
    if (name.length < 2 || name.length > 60 || (firm && k === firm) || out.has(k) || k === "availability") return;
    out.set(k, { name, credential: credential || CREDENTIAL_SKILL.test(name) });
  };
  if (body.trim().length < 200) return [];
  for (const w of adSkillsWanted(body, company, "")) put(w.t);
  for (const tool of adToolsOf(body, company)) put(tool);
  try {
    for (const hit of KeywordTaxonomy.sweep(body, 80) as Array<{ label: string }>) {
      if (!TOOL_KIND.test(String(KeywordTaxonomy.categoryOf(hit.label) || "")) || !out.has(hit.label.toLowerCase())) continue;
      for (const variant of (KeywordTaxonomy.variantsOf(hit.label) || []) as string[]) {
        if (variant.length < 3 || variant.toLowerCase() === hit.label.toLowerCase()) continue;
        const m = new RegExp("(?:^|[^A-Za-z0-9])(" + esc(variant) + ")(?![A-Za-z0-9+#])", "i").exec(body);
        if (m) put(m[1]);
      }
    }
  } catch { /* the table is optional */ }
  for (const m of body.matchAll(CREDENTIAL_IN_AD)) put(m[0], true);
  return [...out.values()];
}

export interface KeywordCoverage {
  total: number;
  on_cv: number;
  missing_and_why: Array<{ name: string; why: string }>;
  headline_is_job_title: boolean;
  summary_tools: string[];
}
const WHY_CREDENTIAL = "certification, licence or clearance not on the profile";
const summaryLine = (lines: string[]) => {
  const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
  if (at < 0) return "";
  let end = at + 1; while (end < lines.length && !isHead(lines[end])) end++;
  return lines.slice(at + 1, end).join(" ").replace(/\s+/g, " ").trim();
};
/** Why a name the ad writes is not on the CV word for word. */
function whyMissing(skill: AdSkill, cv: string, profile: string): string {
  if (skill.credential && !wordRe(skill.name).test(profile)) return WHY_CREDENTIAL;
  const key = spellingKey(skill.name), stem = stemKey(skill.name);
  const twin = skillsOf(cv).find((v) => spellingKey(v) === key) || (!/\s/.test(skill.name) && skill.name.length >= 6 ? skillsOf(cv).find((v) => !/\s/.test(v) && v.length >= 6 && stemKey(v) === stem) : undefined);
  if (twin) return `already listed as "${twin}" (one spelling per skill)`;
  return "not placed";
}
/**
 * The check before returning (18 Dec follow-up, item 4): every skill the ad
 * names against the final CV text, word for word, with the headline and the
 * summary's tools. Reads the ad and the CV only.
 */
export function keywordCoverage(ad: string, cv: string, ctx: { company?: string; jobTitle?: string; profileText?: string; excluded?: unknown[] } = {}): KeywordCoverage {
  const text = String(cv || "");
  // A term the owner excluded is never asked for, so it is not counted as missing.
  const names = adSkillNames(ad, ctx.company).filter((n) => !isExcludedTerm(n.name, ctx.excluded));
  const missing = names.filter((n) => !wordRe(n.name).test(text));
  const lines = text.split("\n");
  let first = 0; while (first < lines.length && !lines[first].trim()) first++;
  // The cleaned title: no place and no bracketed aside, the territory kept.
  const title = cleanJobTitle(String(ctx.jobTitle || ""));
  const body = adWithoutBenefits(ad);
  const named = /(?:Skilled in .*?, with |Works with |working with )(.+?)\.(?= (?:At |MSc |BSc |Speaks |Aiming |Brings )|$)/.exec(summaryLine(lines))?.[1] || "";
  return {
    total: names.length,
    on_cv: names.length - missing.length,
    missing_and_why: missing.map((n) => ({ name: n.name, why: whyMissing(n, text, String(ctx.profileText || "")) })),
    headline_is_job_title: !!title && String(lines[first + 1] || "").trim() === title,
    summary_tools: named.split(/,\s*|\s+and\s+/).map((v) => v.trim()).filter((v) => v && wordRe(v).test(body)),
  };
}

/**
 * The check acts (18 Dec second follow-up, rule 3): when the summary's
 * "working with" names no tool the ad names while an experience or project
 * bullet shows one, the summary names the proven ad tools instead (2 or more,
 * up to 3, most-mentioned first; or the single one alone). Skills rows never
 * count as proof. Reads the ad and the CV only; a second run changes nothing.
 */
export function summaryToolsCheck(cv: string, ad: string, company = ""): { cv: string; changed: boolean } {
  const text = String(cv || "");
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
  if (at < 0) return { cv: text, changed: false };
  if (/\bAiming to apply this expertise to the\b/.test(summaryLine(lines))) return { cv: text, changed: false };
  const body = adWithoutBenefits(ad);
  const namesAdTool = (line: string) => (/working with ([^.]+)\./.exec(line)?.[1] || "").split(/,\s*|\s+and\s+/).some((v) => v.trim() && wordRe(v.trim()).test(body));
  if (namesAdTool(summaryLine(lines)) || !provenAdTools(ad, company, lines).length) return { cv: text, changed: false };
  let changed = false;
  for (let n = at + 1; n < lines.length && !isHead(lines[n]); n++) {
    if (!/working with /.test(lines[n])) continue;
    const next = workingWithProven(lines[n], ad, company, lines);
    if (next !== lines[n]) { lines[n] = next; changed = true; }
    break;
  }
  return { cv: changed ? lines.join("\n") : text, changed };
}

/* ---------------------------------------------------------- tool casing */

const TOOL_CASING: Array<[RegExp, string]> = [
  [/\bpower ?bi\b/gi, "Power BI"], [/\bpytorch\b/gi, "PyTorch"], [/\bgithub actions\b/gi, "GitHub Actions"], [/\bgithub\b/gi, "GitHub"],
  [/\bgitlab\b/gi, "GitLab"], [/\btensorflow\b/gi, "TensorFlow"], [/\bjavascript\b/gi, "JavaScript"], [/\btypescript\b/gi, "TypeScript"],
  [/\bpostgresql\b/gi, "PostgreSQL"], [/\bmongodb\b/gi, "MongoDB"], [/\bmysql\b/gi, "MySQL"], [/\bgraphql\b/gi, "GraphQL"],
  [/\bbigquery\b/gi, "BigQuery"], [/\bpyspark\b/gi, "PySpark"], [/\bfastapi\b/gi, "FastAPI"], [/\bmlflow\b/gi, "MLflow"],
  [/\bargocd\b/gi, "ArgoCD"], [/\bnode\.js\b/gi, "Node.js"], [/\bsql server\b/gi, "SQL Server"], [/\bnetsuite\b/gi, "NetSuite"],
  [/\bsalesforce\b/gi, "Salesforce"], [/\btableau\b/gi, "Tableau"], [/\bkubernetes\b/gi, "Kubernetes"], [/\bterraform\b/gi, "Terraform"],
  [/\bsnowflake\b(?= (?:and|or|,)|[,.;)]|$)/gim, "Snowflake"], [/\bdatabricks\b/gi, "Databricks"], [/\blangchain\b/gi, "LangChain"],
  [/\bopenai\b/gi, "OpenAI"], [/\bhubspot\b/gi, "HubSpot"], [/\bipaas\b/gi, "iPaaS"], [/\bmlops\b/gi, "MLOps"], [/\bdevops\b/gi, "DevOps"],
];
/** Tools in their own casing ("Power BI", never "power bi"). URLs and emails are left alone. */
export function toolCasing(text: string): string {
  return String(text || "").split("\n").map((line) =>
    line.split(/(\S*(?:@|:\/\/|\.(?:com|io|app|dev|org|net)\b)\S*)/).map((part, i) =>
      i % 2 ? part : TOOL_CASING.reduce((acc, [re, to]) => acc.replace(re, to), part)).join("")).join("\n");
}

/* --------------------------------------------------------------- the CV */

const IRISH_COUNTY = /^(?:carlow|cavan|clare|cork|donegal|dublin|galway|kerry|kildare|kilkenny|laois|leitrim|limerick|longford|louth|mayo|meath|monaghan|offaly|roscommon|sligo|tipperary|waterford|westmeath|wexford|wicklow)$/i;
/** The town of a saved street address: "21 Mount Andrew Crescent, Lucan" gives "Lucan". */
export function townOf(address: unknown): string {
  const town = String(address || "").split(",").map((x) => x.trim())
    .filter((x) => x && !/\d/.test(x) && !/\b(?:street|st|road|rd|avenue|ave|lane|drive|crescent|court|close|park|way|place|square|grove|terrace|apartment|apt|unit|suite|co\.?|county|ireland|dublin)\b/i.test(x)).pop() || "";
  return /^[A-Za-z .'-]{2,30}$/.test(town) ? town : "";
}
/**
 * C4: the CV's place reads "Town, Co. County, Ireland" ("Lucan, Co. Dublin,
 * Ireland"), which passes Jobscan's address check where "Dublin, Ireland"
 * sometimes fails. Only the header's own "City, Country" changes; anything
 * after it on the line (relocation, right to work, contacts) stays.
 */
export function fullAddressLine(lines: string[], address: unknown): { lines: string[]; changed: boolean } {
  const town = townOf(address);
  if (!town) return { lines, changed: false };
  let first = 0; while (first < lines.length && !lines[first].trim()) first++;
  // The line under the name is the headline ("AI Engineer, Customer Success"), never the place.
  for (let n = first + 2; n <= first + 4 && n < lines.length; n++) {
    if (isHead(lines[n])) break;
    const m = /^(\s*)([A-Za-z .'-]+),\s*([A-Za-z .'-]+?)(?=\s*(?:[\u00B7|]|$))/.exec(lines[n]);
    if (!m) continue;
    const city = m[2].trim(), country = m[3].trim();
    if (new RegExp("\\b" + esc(town) + "\\b", "i").test(lines[n]) || town.toLowerCase() === city.toLowerCase()) return { lines, changed: false };
    const mid = /^ireland$/i.test(country) && IRISH_COUNTY.test(city) ? `Co. ${city}` : city;
    const out = lines.slice();
    out[n] = `${m[1]}${town}, ${mid}, ${country}${lines[n].slice(m[0].length)}`;
    return { lines: out, changed: true };
  }
  return { lines, changed: false };
}

export interface December18Context {
  posting: string;
  jobTitle?: string;
  company?: string;
  /** The saved street address ("21 Mount Andrew Crescent, Lucan"): gives the town. */
  address?: string;
  /** Saved profile text (certificates included): a credential it names may stay. */
  profileText?: string;
  maxWords?: number;
  /** Skills said twice give way before any job's bullet (extension 3.13.112). */
  keepBullets?: boolean;
  /** The profile's excluded_keywords ({ term, covers[] }): never added, removed from Skills if present. */
  excluded?: unknown[];
}

export interface CvRole { company: string; title: string; bullets: string[] }
/** Roles of a tailored CV text: "Company<TAB>Place", title, dates, bullets. */
export function rolesOf(cv: string): CvRole[] {
  const lines = String(cv || "").split("\n");
  const roles: CvRole[] = []; let section = "", role: CvRole | null = null;
  for (let n = 0; n < lines.length; n++) {
    const l = lines[n];
    if (isHead(l)) { section = l.trim(); role = null; continue; }
    if (!/EXPERIENCE|EMPLOYMENT/.test(section)) continue;
    if (!l.trim()) continue;
    if (BULLET.test(l)) { if (role) role.bullets.push(l.replace(BULLET, "").trim()); continue; }
    if (/\t/.test(l)) { role = { company: l.split("\t")[0].trim(), title: String(lines[n + 1] || "").trim(), bullets: [] }; roles.push(role); }
  }
  return roles;
}

export function december18Cv(cv: string, ctx: December18Context): { cv: string; notes: string[]; words: number; added: string[] } {
  const notes: string[] = [];
  const src = String(cv || "");
  const count = ctx.keepBullets ? realWords : wordCount;
  const ad = String(ctx.posting || "");
  if (ad.trim().length < 200 || src.length < 400) return { cv: toolCasing(src), notes, words: count(src), added: [] };
  // B1: the headline is the ad's title with no place.
  let lines = src.split("\n");
  let first = 0; while (first < lines.length && !lines[first].trim()) first++;
  const title = cleanJobTitle(String(ctx.jobTitle || ""));
  if (title && lines[first + 1] !== undefined && !/[|@]|\d{5,}/.test(lines[first + 1]) && lines[first + 1].trim() !== title) {
    lines[first + 1] = title; notes.push("headline");
  }
  const before = lines.join("\n");
  // A CV already fitted (it carries the "Job skills" row and is under the
  // word limit) is only tidied: the summary, bullets and skills it has stay.
  const fittedRange = skillsRange(lines);
  // Third follow-up: only a finished CV is left as it is. One whose summary has
  // no "<title> with N+ years of experience at" opener or no proof sentence,
  // whose bullets mix tenses, or that misses a skill the ad names, is fitted again.
  // Fourth follow-up: the "Job skills" row is no longer the sign of a fitted
  // CV (the fit may add every name to the tools and methods rows); a finished
  // CV is one the checks below find nothing to change in.
  if (fittedRange && count(before) < 1000 && cvIsFinished(before, ad, ctx)) {
    const rows = dedupeSkillRows(readRows(lines, fittedRange));
    const tidy = toolCasing(writeRows(lines, fittedRange, rows).join("\n").replace(/\n{3,}/g, "\n\n"));
    const acted = summaryToolsCheck(tidy, ad, ctx.company);
    if (acted.changed) notes.push("summary tools");
    return { cv: acted.cv, notes, words: count(acted.cv), added: [] };
  }
  // Under the word limit whatever the ad's skills add: the skills stay and
  // the fit is run again with less room, so the bullets that say least about
  // the ad go (oldest role first).
  const limit = ctx.maxWords || (ctx.keepBullets ? 995 : 990);
  let budget = limit, built = build(budget);
  for (let round = 0; round < 4 && built.words > limit; round++) {
    budget -= built.words - limit + 2;
    built = build(budget);
  }
  return { cv: built.cv, notes: [...notes, ...built.notes], words: built.words, added: built.added };

  function build(maxWords: number): { cv: string; notes: string[]; words: number; added: string[] } {
    const notes: string[] = [];
    const fit = fitToJobscan(before, { posting: ad, jobTitle: title, company: ctx.company, address: ctx.address, maxWords, keepBullets: ctx.keepBullets, excluded: ctx.excluded, freshSummary: true });
    let lines = fit.text.split("\n");
    // The summary quotes a bullet: its figures read as the bullet's do.
    {
      const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
      for (let n = at + 1; at >= 0 && n < lines.length && !isHead(lines[n]); n++) if (lines[n].trim()) lines[n] = figuresAsNumerals(lines[n]);
    }
    const added = fit.changes.filter((c) => c.startsWith("skill:")).map((c) => c.slice(6));
    const checked: string[] = [];
    // The ad's skills sit on their own "Job skills" row, so no later tidy-up
    // reads them as unproven profile skills.
    const range = skillsRange(lines);
    if (range) {
      let rows = readRows(lines, range);
      const benefits = benefitsOf(ad), body = adWithoutBenefits(ad);
      const profile = String(ctx.profileText || "");
      const firm = String(ctx.company || "").trim().toLowerCase();
      const addedKeys = new Set(added.map((a) => a.toLowerCase()));
      const moved: string[] = [];
      // Fourth follow-up: a CV that already carries the "Job skills" row keeps
      // the names the fit adds on the rows the fit put them on (tools with the
      // tools, the rest with the methods), as the extension writes them; the
      // row is only built from them when the CV has none yet.
      const hadJobRow = rows.some((r) => JOB_SKILLS_LABEL.toLowerCase() === r.label.toLowerCase());
      if (!hadJobRow) rows = rows.map((row) => JOB_SKILLS_LABEL.toLowerCase() === row.label.toLowerCase() ? row : ({
        label: row.label,
        items: row.items.filter((v) => { if (addedKeys.has(v.toLowerCase())) { moved.push(v); return false; } return true; }),
      }));
      let job = rows.find((r) => r.label.toLowerCase() === JOB_SKILLS_LABEL.toLowerCase());
      if (!job) { job = { label: JOB_SKILLS_LABEL, items: [] }; rows.push(job); }
      for (const v of moved) if (!job.items.some((x) => x.toLowerCase() === v.toLowerCase())) job.items.push(v);
      // The check before returning: every skill the ad names, word for word
      // against the CV as it now reads. One still missing joins Job skills in
      // the ad's own words (never a credential not held or a second spelling).
      {
        const cvNow = writeRows(lines, range, rows).join("\n");
        const listed = rows.flatMap((r) => r.items);
        for (const skill of adSkillNames(ad, ctx.company)) {
          if (wordRe(skill.name).test(cvNow)) continue;
          if (isExcludedTerm(skill.name, ctx.excluded)) continue;
          if (skill.credential && !wordRe(skill.name).test(profile)) continue;
          const key = spellingKey(skill.name);
          if (listed.some((v) => spellingKey(v) === key)) continue;
          const shown = /^[a-z][a-z-]*(?: [a-z-]+)*$/.test(skill.name) ? skill.name.charAt(0).toUpperCase() + skill.name.slice(1) : skill.name;
          job.items.push(shown); listed.push(shown); checked.push(shown);
        }
      }
      // A2: never a credential not held, a Benefits word, or the employer's name.
      const dropped: string[] = [];
      job.items = job.items.filter((v) => {
        const held = wordRe(v).test(profile);
        if (CREDENTIAL_SKILL.test(v) && !held) { dropped.push(v); return false; }
        if (benefits && wordRe(v).test(benefits) && !wordRe(v).test(body) && !held) { dropped.push(v); return false; }
        if (firm && v.toLowerCase() === firm && !(fit.changes.includes("skill:" + v))) { dropped.push(v); return false; }
        return true;
      });
      rows = rows.map((row) => row === job ? row : ({ label: row.label, items: row.items.filter((v) => { if (CREDENTIAL_SKILL.test(v) && !wordRe(v).test(profile) && profile) { dropped.push(v); return false; } return true; }) }));
      if (dropped.length) notes.push(`skills left out: ${dropped.join(", ")}`);
      rows = dedupeSkillRows(rows);
      lines = writeRows(lines, range, rows);
      const jobRow = rows.find((r) => r.label === JOB_SKILLS_LABEL);
      if (jobRow?.items.length) notes.push(`job skills: ${jobRow.items.length}`);
      if (checked.length) notes.push(`added by the final check: ${checked.length}`);
    }
    {
      const addressed = fullAddressLine(lines, ctx.address);
      if (addressed.changed) { lines = addressed.lines; notes.push("address"); }
    }
    for (const c of fit.changes) if (!c.startsWith("skill:") && !notes.includes(c)) notes.push(c);
    const acted = summaryToolsCheck(toolCasing(lines.join("\n").replace(/\n{3,}/g, "\n\n")), ad, ctx.company);
    if (acted.changed) notes.push("summary tools");
    const out = acted.cv;
    return { cv: out, notes, words: count(out), added: [...new Set([...added, ...checked])] };
  }
}

/** The summary paragraph of a CV text. */
export function summaryParagraph(cv: string): string {
  const lines = String(cv || "").split("\n");
  const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
  if (at < 0) return "";
  const out: string[] = [];
  for (let n = at + 1; n < lines.length && !isHead(lines[n]); n++) if (lines[n].trim()) out.push(lines[n].trim());
  return out.join(" ").replace(/\s+/g, " ").trim();
}

const SUMMARY_FIELD = /^(?:data science|machine learning|statistics|analytics|data analysis|software engineering|data engineering)$/i;
const SUMMARY_OPENER = /^\S.*?\s+with\s+\d+\+?\s+years?\s+of\s+experience\s+at\s+\S/i;
const TWO_TENSES = /^\s*[-•●▪◦*]\s+(?:[A-Z][a-z]+ed|Built|Led|Wrote|Ran) and (?:own|manage|maintain|operate|support|run|lead)\b/m;

/**
 * What the summary still lacks: the "<title> with N+ years of experience at
 * <employers>" opener, or a proof sentence after it (a "Brings ..." sentence
 * is no proof). Empty when the summary is in shape, or the CV has none.
 */
export function summaryFaults(cv: string): string[] {
  const s = summaryParagraph(cv);
  if (!s) return [];
  if (/\bAiming to apply this expertise to the\b/.test(s)) return recruiterSummaryFaults(s);
  const faults: string[] = [];
  if (!SUMMARY_OPENER.test(s)) faults.push("no opener");
  const rest = s.split(/(?<=\.)\s+/).slice(1).filter((x) => !/^Brings /.test(x));
  if (!rest.length) faults.push("no proof sentence");
  return faults;
}

function cvIsFinished(cv: string, ad: string, ctx: December18Context): boolean {
  // Seventh follow-up: a Skills row holding a term the owner excluded is not finished.
  if (Array.isArray(ctx.excluded) && ctx.excluded.length && skillsOf(cv).some((v) => isExcludedTerm(v.replace(/\s*\([^)]*\)\s*/g, " ").trim(), ctx.excluded))) return false;
  if (summaryFaults(cv).length || TWO_TENSES.test(cv)) return false;
  // Fourth follow-up: a summary that names a tool the ad never names, or a
  // field as a tool, or carries a hyphenated adjective in "Brings", is not finished.
  {
    const s = summaryParagraph(cv), body = adWithoutBenefits(ad);
    const named = (/working with ([^.]+)\./.exec(s)?.[1] || "").split(/,\s*|\s+and\s+/).map((v) => v.trim()).filter(Boolean);
    if (named.length && !named.some((v) => wordRe(v).test(body))) return false;
    if (named.some((v) => SUMMARY_FIELD.test(v))) return false;
    // Fifth follow-up: a bare AI or ML is no tool to be "working with".
    if (named.some((v) => /^(?:AI|ML|GenAI)$/i.test(v))) return false;
    if (/Brings [^.]*\b[a-z]+-(?:driven|oriented|focused|based|minded|facing|centric|first|led|level|scale)\b/i.test(s)) return false;
  }
  try {
    return !keywordCoverage(ad, cv, { company: ctx.company, jobTitle: ctx.jobTitle, profileText: ctx.profileText, excluded: ctx.excluded }).missing_and_why.some((m: any) => /not placed/.test(JSON.stringify(m)));
  } catch { return true; }
}

/* ----------------------------------------------------------- the letter */

/**
 * The saved roles with the bullets the final CV prints, so a letter result
 * reads word for word as its CV bullet does (same figures, same tense). A
 * role the CV text does not show keeps its saved bullets.
 */
export function letterRolesFromCv<T extends { company?: unknown; title?: unknown }>(saved: T[], cv: string): T[] {
  const printed = rolesOf(cv);
  const key = (v: unknown) => String(v || "").trim().toLowerCase();
  return (saved || []).map((role) => {
    const match = printed.find((r) => key(r.company) === key(role.company) && key(r.title) === key(role.title)) ||
      (printed.filter((r) => key(r.company) === key(role.company)).length === 1 ? printed.find((r) => key(r.company) === key(role.company)) : undefined);
    return match && match.bullets.length ? { ...role, bullets: match.bullets, description: match.bullets.join("\n") } : role;
  });
}


const SIGN_OFF = /^(?:yours\s+(?:sincerely|faithfully)|sincerely|kind regards|best regards|regards|warm regards|best wishes|thank you)\b/i;
/** A CV bullet as a first-person letter sentence: "At Citi, I automated ...". */
export function bulletAsLetterSentence(company: string, bullet: string): string {
  const b = String(bullet || "").trim().replace(/[.;]+$/, "");
  const first = b.split(/\s+/)[0] || "";
  const lower = /^[A-Z][a-z]+$/.test(first) ? b.charAt(0).toLowerCase() + b.slice(1) : b;
  return `At ${company}, I ${lower}.`;
}

/**
 * D1: a letter under `minWords` gains one more grounded result from a CV
 * bullet of a role it has not used yet, in the bullet's own words and
 * figures. Never past `maxWords`; the paragraph count does not change.
 */
export function letterFloor18(letter: string, cv: string, posting = "", minWords = 180, maxWords = 280): { letter: string; added: string[] } {
  const text = String(letter || "");
  const added: string[] = [];
  const paras = text.split(/\n{2,}/);
  const bodyIdx = paras.map((p, i) => ({ p: p.trim(), i })).filter(({ p }) => p.length > 60 && !/^dear\b/i.test(p) && !SIGN_OFF.test(p)).map(({ i }) => i);
  if (!bodyIdx.length) return { letter: text, added };
  const bodyWords = () => bodyIdx.reduce((n, i) => n + wordCount(paras[i]), 0);
  // The paragraph before the closing one carries the evidence.
  const target = bodyIdx.length >= 2 ? bodyIdx[bodyIdx.length - 2] : bodyIdx[0];
  const roles = rolesOf(cv);
  const adLow = String(posting || "").toLowerCase();
  const fitOf = (b: string) => [...new Set(b.toLowerCase().match(/[a-z][a-z+#.-]{3,}/g) || [])].filter((w) => adLow.includes(w)).length + (/\d/.test(b) ? 2 : 0);
  const usedCompanies = new Set<string>();
  for (let round = 0; round < 3 && bodyWords() < minWords; round++) {
    const now = paras.join("\n\n");
    const cand = roles
      .filter((r) => r.company && !usedCompanies.has(r.company) && !new RegExp("\\bAt " + esc(r.company) + "\\b").test(now))
      .flatMap((r) => r.bullets.filter((b) => !/^(?:mentor|train|coach|taught|chaired)/i.test(b) && wordCount(b) >= 8 && !now.toLowerCase().includes(b.toLowerCase().replace(/[.;]+$/, "").slice(0, 40)))
        .map((b) => ({ r, b, f: fitOf(b) })))
      .filter((x) => bodyWords() + wordCount(x.b) + 3 <= maxWords)
      .sort((a, b) => b.f - a.f);
    if (!cand.length) break;
    const pick = cand[0];
    const sentence = bulletAsLetterSentence(pick.r.company, pick.b);
    paras[target] = paras[target].trim().replace(/\s*$/, "") + " " + sentence;
    usedCompanies.add(pick.r.company);
    added.push(sentence);
  }
  return { letter: paras.join("\n\n"), added };
}

/** Every "At <employer>, I ..." sentence of a letter, with whether a CV bullet says it. */
export function letterEmployerSentences(letter: string, cv: string): Array<{ sentence: string; quoted: boolean }> {
  // A letter drops a bullet's bracketed aside ("(NLP)"); the words are the same.
  const plain = (v: string) => v.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/[.;]+$/, "").replace(/\s+/g, " ").trim();
  const bullets = rolesOf(cv).flatMap((r) => r.bullets.map(plain));
  const out: Array<{ sentence: string; quoted: boolean }> = [];
  const re = /\bAt ([A-Z][A-Za-z0-9&.' -]{1,40}), I ([^\n]*?[a-z0-9)%]\.)(?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(String(letter || "")))) {
    const said = plain(m[2]);
    out.push({ sentence: m[0], quoted: bullets.some((b) => b === said || b.startsWith(said) || said.startsWith(b)) });
  }
  return out;
}

/* -------------------------------------------------------- role lines (C1) */

export { fullEmployerName } from "./employerNames.ts";
/** The role lines a CV PDF prints ("Software Engineer | Meta Platforms, Inc."). */
export function pdfRoleLines(cv: string): string[] {
  return rolesOf(cv).map((r) => [r.title, fullEmployerName(r.company)].filter(Boolean).join(" | "));
}

/* ------------------------------------------------------ the company (E3) */

const slugKey = (v: string) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const BOARD_SLUG: RegExp[] = [
  /(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/embed\/job_app\?[^#]*\bfor=([A-Za-z0-9_-]+)/i,
  /(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
  /jobs\.(?:eu\.)?lever\.co\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
  /jobs\.ashbyhq\.com\/([A-Za-z0-9_.-]+)(?:\/|$|\?)/i,
  /apply\.workable\.com\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
  /jobs\.smartrecruiters\.com\/([A-Za-z0-9_-]+)(?:\/|$|\?)/i,
  /\/\/([a-z0-9-]+)\.(?:wd\d+\.)?myworkdayjobs\.com/i,
  /\/\/([a-z0-9-]+)\.(?:teamtailor|bamboohr|recruitee|breezy|pinpointhq|personio)\.(?:com|hr|de)/i,
];
/** The board slug of a posting link: the page's owner. */
export function postingPageOwner(url: unknown): string {
  const s = String(url || "");
  for (const re of BOARD_SLUG) { const m = re.exec(s); if (m && !/^(?:embed|jobs|careers|www|job_app|apply)$/i.test(m[1])) return m[1]; }
  return "";
}
/**
 * E3: the company is the one the posting page belongs to. When the name
 * supplied is a different firm (a recruiter or parent named in the ad) and
 * the ad itself writes the page owner's name, the page owner wins, in the
 * ad's own casing. A slug the ad never writes changes nothing.
 */
export function companyOfPosting(company: unknown, url: unknown, posting: unknown): string {
  const given = String(company || "").trim();
  const slug = postingPageOwner(url);
  if (!slug) return given;
  const sk = slugKey(slug), gk = slugKey(given);
  if (!sk || sk.length < 3 || (gk && (gk.includes(sk) || sk.includes(gk)))) return given;
  const ad = String(posting || "");
  const names = ad.match(/\b[A-Z][A-Za-z0-9&.']*(?:[ -][A-Z][A-Za-z0-9&.']*){0,2}\b/g) || [];
  const counts = new Map<string, number>();
  for (const n of names) if (slugKey(n) === sk) counts.set(n, (counts.get(n) || 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best) return given;
  const givenCount = given ? (ad.match(new RegExp("\\b" + esc(given) + "\\b", "g")) || []).length : 0;
  return !given || best[1] >= givenCount ? best[0] : given;
}

/**
 * 18 Dec fifth follow-up: the bullet this ad's summary proof will quote, read
 * before any bullet is cut, so the per-role cap can keep it. Runs the same
 * fit on the uncut CV and returns that bullet as the CV writes it, or "".
 */
export function proofBulletFor(cv: string, ctx: December18Context): string {
  try {
    const ad = String(ctx.posting || "");
    const fit = fitToJobscan(String(cv || ""), { posting: ad, jobTitle: cleanJobTitle(String(ctx.jobTitle || "")), company: ctx.company, address: ctx.address, maxWords: 100000, excluded: ctx.excluded, freshSummary: true } as any);
    const quoted = proofBulletOf(fit.text);
    if (!quoted) return "";
    // The fit may reword a bullet: return the uncut CV's own line.
    const key = (t: string) => String(figuresAsNumerals(t.replace(/^\s*[-•*]\s+/, ""))).toLowerCase().split(/\s+/).slice(0, 6).join(" ");
    return String(cv || "").split("\n").find((l) => /^\s*[-•*]\s+/.test(l) && key(l) === key(quoted)) || "";
  } catch { return ""; }
}
