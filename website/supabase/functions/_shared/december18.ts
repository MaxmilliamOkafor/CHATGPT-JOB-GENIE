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
import { fitToJobscan, titleWithoutPlace, spellingKey, figuresAsNumerals } from "./jobscanFit.ts";
import { JOBSCAN_VOCAB } from "./jobscanVocab.ts";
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
        const inside = all.some((u) => u !== v && u.length > v.length && spellingKey(u) !== k &&
          new RegExp("(?:^|[^A-Za-z0-9])" + esc(v) + (single ? "" : "(?![A-Za-z0-9])"), "i").test(u));
        if (inside) return false;
        const sk = stemKey(v);
        if (single && [...seen].some((o) => !/\s/.test(o) && o.length >= 6 && stemKey(o) === sk)) return false;
      }
      seen.add(k);
      return true;
    });
    return { label: row.label, items };
  });
}

/** Jobscan's names the ad writes word for word and the CV does not show. */
export function jobscanNamesFor(ad: string, cv: string, company = ""): string[] {
  const text = adWithoutBenefits(ad);
  const firm = String(company || "").trim().toLowerCase();
  const out: string[] = [];
  for (const name of JOBSCAN_VOCAB) {
    if (firm && name.toLowerCase() === firm) continue;
    const caseSensitive = /^[A-Z]{2,}$|^i[A-Z]/.test(name);
    if (!wordRe(name, caseSensitive ? "" : "i").test(text)) continue;
    if (wordRe(name).test(cv)) continue;
    if (name === "Microsoft Azure" && /(?:^|[^A-Za-z0-9])Azure(?![A-Za-z0-9])/.test(cv)) continue;
    out.push(name);
  }
  return out;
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
  const ad = String(ctx.posting || "");
  if (ad.trim().length < 200 || src.length < 400) return { cv: toolCasing(src), notes, words: wordCount(src), added: [] };
  // B1: the headline is the ad's title with no place.
  let lines = src.split("\n");
  let first = 0; while (first < lines.length && !lines[first].trim()) first++;
  const title = titleWithoutPlace(String(ctx.jobTitle || ""));
  if (title && lines[first + 1] !== undefined && !/[|@]|\d{5,}/.test(lines[first + 1]) && lines[first + 1].trim() !== title) {
    lines[first + 1] = title; notes.push("headline");
  }
  const before = lines.join("\n");
  // A CV already fitted (it carries the "Job skills" row and is under the
  // word limit) is only tidied: the summary, bullets and skills it has stay.
  const fittedRange = skillsRange(lines);
  if (fittedRange && readRows(lines, fittedRange).some((r) => r.label.toLowerCase() === JOB_SKILLS_LABEL.toLowerCase()) && wordCount(before) < 1000) {
    const rows = dedupeSkillRows(readRows(lines, fittedRange));
    const out = toolCasing(writeRows(lines, fittedRange, rows).join("\n").replace(/\n{3,}/g, "\n\n"));
    return { cv: out, notes, words: wordCount(out), added: [] };
  }
  const vocab = jobscanNamesFor(ad, before, ctx.company);
  const budget = (ctx.maxWords || 990) - wordCount(vocab.join(" ")) - 2;
  const fit = fitToJobscan(before, { posting: ad, jobTitle: title, company: ctx.company, address: ctx.address, maxWords: budget });
  lines = fit.text.split("\n");
  // The summary quotes a bullet: its figures read as the bullet's do.
  {
    const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
    for (let n = at + 1; at >= 0 && n < lines.length && !isHead(lines[n]); n++) if (lines[n].trim()) lines[n] = figuresAsNumerals(lines[n]);
  }
  const added = fit.changes.filter((c) => c.startsWith("skill:")).map((c) => c.slice(6));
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
    rows = rows.map((row) => JOB_SKILLS_LABEL.toLowerCase() === row.label.toLowerCase() ? row : ({
      label: row.label,
      items: row.items.filter((v) => { if (addedKeys.has(v.toLowerCase())) { moved.push(v); return false; } return true; }),
    }));
    let job = rows.find((r) => r.label.toLowerCase() === JOB_SKILLS_LABEL.toLowerCase());
    if (!job) { job = { label: JOB_SKILLS_LABEL, items: [] }; rows.push(job); }
    for (const v of [...moved, ...vocab]) if (!job.items.some((x) => x.toLowerCase() === v.toLowerCase())) job.items.push(v);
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
  }
  {
    const addressed = fullAddressLine(lines, ctx.address);
    if (addressed.changed) { lines = addressed.lines; notes.push("address"); }
  }
  for (const c of fit.changes) if (!c.startsWith("skill:") && !notes.includes(c)) notes.push(c);
  const out = toolCasing(lines.join("\n").replace(/\n{3,}/g, "\n\n"));
  return { cv: out, notes, words: wordCount(out), added: [...new Set([...added, ...vocab])] };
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
