// THE LAST READ OF A FULL CV (extension 3.13.116-117, 26 Dec 2026). Six real
// CVs read as a recruiter reads them: a project ended "..., then retrains.", a
// degree lost its name, a tool the ad asks for and the profile lists was
// missing, and mentoring stood before the engineering. Every word put back is
// the saved profile's own; no job's bullet is ever cut here.
import { bulletsForThisAd, endingsThisAdWants, projectsForThisAd, skillsForThisAd } from "./adFit.ts";
import { figuresAsNumerals } from "./jobscanFit.ts";
import { withoutTags } from "./extensionParity.ts";
import { alsoSaid, MAX_REAL_WORDS, realWords, withoutDegree } from "./underTheRule.ts";

const HEAD = /^[A-Z][A-Z &/-]{3,}:?$/;
const BULLET = /^(\s*[-•*]\s+)(.+)$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const named = (text: string, source: string, flags = "") => new RegExp(`(^|[^A-Za-z0-9])(?:${source})(?![A-Za-z0-9+#])`, flags).test(text);
const stringsIn = (value: unknown): string[] => typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(stringsIn)
  : value && typeof value === "object" ? Object.values(value as Record<string, unknown>).flatMap(stringsIn) : [];

export interface FinishContext {
  posting: string;
  jobTitle?: string;
  /** relevant_projects as saved. */
  projects?: unknown;
  /** skills as saved: names, or { name, category }. */
  skills?: unknown[];
  excluded?: (term: string) => boolean;
  /** The CV as it stood before the word limit: a bullet it lost comes back when repeats can make the room. */
  before?: string;
}

/** Bullets of each job, in order, as line numbers. */
function jobBullets(lines: string[]): number[][] {
  const out: number[][] = [];
  let sec = "", run: number[] | null = null;
  lines.forEach((x, n) => {
    if (HEAD.test(x.trim())) { sec = x.trim(); run = null; return; }
    if (!/EXPERIENCE|EMPLOYMENT/.test(sec)) return;
    if (BULLET.test(x)) { if (!run) { run = []; out.push(run); } run.push(n); } else run = null;
  });
  return out;
}
const tokens = (x: string) => new Set(figuresAsNumerals(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 3));
const alike = (a: string, b: string) => { const A = tokens(a), B = tokens(b); let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n / Math.max(1, Math.min(A.size, B.size)); };
const stem = (t: string) => t.toLowerCase().replace(/^apache\s+/, "").replace(/[^a-z0-9+#]+/g, "").replace(/ies$/, "y").replace(/s$/, "");

const summaryLine = (lines: string[]) => { const at = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE):?$/i.test(x.trim())); return at >= 0 && lines[at + 1] ? at + 1 : -1; };

/** Compound modifiers take their hyphen ("a multi-week request"), as in the extension. */
export function compoundWords(text: string): string {
  return [/\bmulti week\b/g, /\bcross team\b/g, /\brole based\b/g, /\bfour week\b/g, /\bfive month\b/g, /\bGo based\b/g, /\bright sizing\b/g, /\bmonth end\b/g, /\btwo year\b/g,
    /\b\d+ tab\b/g, /\banti money laundering\b/g, /\bticker level\b/g, /\bend to end\b/g, /\breal time\b(?= [a-z])/g].reduce((t, re) => t.replace(re, (m) => m.replace(/ /g, "-")), String(text || "")).replace(/\bGitHub Action\b(?!s)/g, "GitHub Actions");
}
/** No keyword tag on a job's bullet. */
export const cleanJobBullets = (cv: string): string => {
  const lines = cv.split("\n");
  jobBullets(lines).flat().forEach((n) => { const m = BULLET.exec(lines[n])!; lines[n] = m[1] + withoutTags(m[2]); });
  return lines.join("\n");
};

/** Every job bullet back. The room comes from what is said twice: a skill in
 *  two forms ("SLO, SLOs"), the summary's closing line, then a skill whose
 *  words a longer one on the row holds, then the tail of a project line. */
export function everyBullet(cv: string, before: string, own = ""): string {
  const src = before.split("\n"), was = jobBullets(src);
  let lines = cv.split("\n");
  const now = jobBullets(lines);
  if (was.length !== now.length) return cv;
  const lost: Array<{ role: number; at: number; text: string }> = [];
  was.forEach((b, r) => b.forEach((n, k) => { if (now[r].length < was[r].length && !now[r].some((i) => alike(lines[i], src[n]) >= 0.6)) lost.push({ role: r, at: k, text: figuresAsNumerals(src[n]) }); }));
  for (const l of lost) { const at = jobBullets(lines)[l.role], k = Math.min(l.at, at.length); lines.splice(k < at.length ? at[k] : at[at.length - 1] + 1, 0, l.text); }
  const over = () => realWords(lines.join("\n")) > MAX_REAL_WORDS;
  const rowsOf = () => { let sec = ""; return lines.map((x, n) => { if (HEAD.test(x.trim())) { sec = x.trim(); return -1; } return /SKILL/i.test(sec) && x.includes(",") ? n : -1; }).filter((n) => n >= 0); };
  const thin = (goes: (t: string, all: string[]) => boolean) => {
    for (const n of rowsOf().reverse()) {
      const m = /^([^:,]{3,60}:\s*)?(.+)$/.exec(lines[n]); if (!m) continue;
      const its = m[2].split(/\s*,\s*/).filter(Boolean);
      for (let k = its.length - 1; k >= 0 && its.length > 3 && over(); k--) {
        const all = rowsOf().flatMap((r) => r === n ? its.filter((_x, j) => j !== k) : lines[r].replace(/^[^:,]{3,60}:\s*/, "").split(/\s*,\s*/));
        if (goes(its[k], all)) its.splice(k, 1);
      }
      lines[n] = (m[1] || "") + its.join(", ");
    }
  };
  if (over()) thin((t, all) => all.some((u) => stem(u) === stem(t)));
  if (over()) lines = lines.map((x) => over() ? alsoSaid(x) : x);
  if (over()) { const at = summaryLine(lines); if (at > 0) lines[at] = withoutDegree(lines[at]); }
  if (over()) thin((t, all) => all.some((u) => u.length > t.length && named(u, esc(t), "i")));
  for (let n = lines.length - 1, sec = lines.map((x, k) => { for (let i = k; i >= 0; i--) if (HEAD.test(lines[i].trim())) return lines[i].trim(); return x; }); n >= 0 && over(); n--) {
    const m = /PROJECTS?:?$/i.test(sec[n]) ? /^(\s*[-•*]\s+[^,]{45,}?),\s.*$/.exec(lines[n]) : null;
    if (m) lines[n] = `${m[1].replace(/[.\s]+$/, "")}.`;
  }
  // The summary quotes a bullet: its second half is on that bullet already.
  if (over()) {
    const at = summaryLine(lines);
    if (at > 0) lines[at] = lines[at].replace(/( (?:At|In) [A-Z][^,.]{1,40}, [^.]{70,}?),? and (?:kept|cut|cutting|led|closed|removed|removing|presented|presenting|ended|ending|reduced|reducing|taking)\b[^.]*\.\s*$/, "$1.");
  }
  // A skill a job's bullet names word for word.
  if (over()) { const work = jobBullets(lines).flat().map((n) => lines[n]).join("\n"); thin((t) => named(work, esc(t), "i")); }
  // A word anyone can claim ("Positive attitude") gives way to work you did.
  if (over()) thin((t) => WORDS_ONLY.test(t));
  // Then a plain phrase of the ad ("Engineering practices"), never a named tool.
  if (over()) thin((t) => /^[A-Z][a-z-]+(?: [a-z-]+){1,3}$/.test(t));
  // A name the ad uses and neither the profile nor the CV shows ("C#", "Vector
  // Databases" for MongoDB, 27 Dec 2026) never costs work you did.
  if (over() && own) { const all = lines.filter((_x, n) => !rowsOf().includes(n)).join("\n") + "\n" + own; thin((t) => !named(all, esc(t), "i")); }
  // The least about this job stays out when all of that is not enough.
  while (over() && lost.length) { const l = lost.pop()!; const i = lines.indexOf(l.text); if (i >= 0) lines.splice(i, 1); }
  // Bullets stand in order of the job, so the longest role gives its last.
  while (over()) { const long = jobBullets(lines).sort((a, b) => b.length - a.length)[0]; if (!long || long.length < 4) break; lines.splice(long[long.length - 1], 1); }
  return lines.join("\n");
}

/** The profile hides its certificates: their section is not printed (the extension never prints it either). */
export function withoutCertifications(cv: string): string {
  const lines = cv.split("\n");
  const from = lines.findIndex((x) => /^(?:CERTIFICATIONS?|CERTIFICATES|LICEN[CS]ES(?: [&A-Z ]+)?):?$/.test(x.trim()));
  if (from < 0) return cv;
  let to = from + 1;
  while (to < lines.length && !HEAD.test(lines[to].trim())) to++;
  lines.splice(from, to - from);
  return lines.join("\n");
}

/** A project line cut short gets your own ending back when there is room, else stops at the clause before. */
export function projectLinesWhole(cv: string, projects: unknown): string {
  const lines = cv.split("\n"), own = stringsIn(projects).join("\n");
  let sec = "", words = realWords(cv);
  lines.forEach((x, n) => {
    if (HEAD.test(x.trim())) { sec = x.trim(); return; }
    const m = /^(\s*[-•*]\s+)(.+?)\.?\s*$/.exec(x);
    if (!m || !/PROJECTS?:?$/i.test(sec)) return;
    const cut = /^(.{40,}?),\s+(?:and\s+)?then\s+[a-z]+$/.exec(m[2]);
    const tail = m[2].split(/[\s-]+/).slice(-4).map(esc).join("[\\s-]+");
    const hit = m[2].split(/\s+/).length < 8 ? null : new RegExp(`${tail}(,[^."\\n]*)`, "i").exec(own);
    const rest = hit ? hit[1].trimEnd() : "", more = rest ? realWords(rest) : 0;
    if (rest && words + more <= MAX_REAL_WORDS) { lines[n] = `${m[1]}${m[2]}${rest}.`; words += more; }
    else if (cut) lines[n] = `${m[1]}${cut[1]}.`;
  });
  return lines.join("\n");
}

/** A degree keeps the name the university gave it. */
export function degreeNamesWhole(cv: string): string {
  let sec = "";
  return cv.split("\n").map((x) => {
    if (HEAD.test(x.trim())) { sec = x.trim(); return x; }
    if (!/^EDUCATION\b/i.test(sec) || !/\b(?:MSc|BSc|MEng|BEng|PhD|Master|Bachelor|Degree)\b/i.test(x)) return x;
    return x.replace(/\bMachine Learning \(ML\)|\bML\b/g, "Machine Learning").replace(/\bArtificial Intelligence \(AI\)|\bAI\b/g, "Artificial Intelligence");
  }).join("\n");
}

/** In a role, mentoring follows the work, unless the job leads people. */
export function workBeforeMentoring(cv: string, jobTitle = ""): string {
  if (/\b(?:lead|manager|head|director|principal|staff|chief|vp|president|training|trainer|coach|enablement)\b/i.test(jobTitle)) return cv;
  const lines = cv.split("\n");
  let sec = "", run: number[] = [];
  const settle = () => {
    if (run.length > 2) {
      const rows = run.map((i) => lines[i]), people = (x: string) => /^\s*[-•*]\s+(?:Mentor(?:ed)?|Coached|Trained)\b/.test(x);
      [...rows.filter((x) => !people(x)), ...rows.filter(people)].forEach((x, k) => { lines[run[k]] = x; });
    }
    run = [];
  };
  for (let n = 0; n < lines.length; n++) {
    if (HEAD.test(lines[n].trim())) { settle(); sec = lines[n].trim(); continue; }
    if (/EXPERIENCE|EMPLOYMENT/.test(sec) && BULLET.test(lines[n])) run.push(n); else settle();
  }
  settle();
  return lines.join("\n");
}

const ALSO: Array<[RegExp, string]> = [
  [/^(?:google cloud(?: platform)?|gcp)$/i, "Google Cloud(?: Platform)?|GCP"], [/^(?:microsoft )?azure$/i, "Azure"], [/^aws$/i, "AWS|Amazon Web Services"],
  [/^(?:apache )?spark$/i, "(?:Apache |Py)?Spark"], [/^(?:apache )?kafka$/i, "(?:Apache )?Kafka"], [/^nlp$/i, "NLP|[Nn]atural [Ll]anguage [Pp]rocessing"], [/^node\.js$/i, "Node(?:\\.js|JS)"],
  [/^kubernetes$/i, "Kubernetes|K8s"], [/^machine learning$/i, "[Mm]achine [Ll]earning"], [/^deep learning$/i, "[Dd]eep [Ll]earning"], [/^frontend$/i, "[Ff]ront-?end"],
];
const WORDS_ONLY = /^(?:.*\b(?:skills|attitude|communication|communicator|detail)|patience|articulate|proactive|recruitment|marketing|motivated|flexib\w+|enthusias\w+|passion\w*|adaptab\w+|data-driven|positive|curio\w+)$/i;
const SOFT = /^(?:team building|mentoring|strategic planning|(?:technical )?leadership|communication|collaboration|teamwork|problem[- ]solving)$/i;

/** A tool the ad names and the profile lists is in Skills (Azure on DOCOsoft's "Platform Engineer (Azure SaaS)"). */
export function toolsBothName(cv: string, ctx: FinishContext): string {
  const lines = cv.split("\n");
  const start = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS:?$/.test(x.trim()));
  if (start < 0 || !ctx.posting) return cv;
  const row = lines.findIndex((x, n) => n > start && x.trim() !== "");
  if (row < 0 || !lines[row].includes(",") || HEAD.test(lines[row].trim())) return cv;
  const add: Array<{ t: string; n: number }> = [];
  for (const s of ctx.skills || []) {
    const o = s as { name?: string; category?: string };
    const t = String(typeof s === "string" ? s : o?.name || "").trim();
    if (t.length < 2 || t.length > 40 || SOFT.test(t) || (typeof s !== "string" && /soft/i.test(o?.category || "")) || ctx.excluded?.(t)) continue;
    const source = ALSO.find((z) => z[0].test(t))?.[1] || esc(t);
    const n = (ctx.posting.match(new RegExp(`(^|[^A-Za-z0-9])(?:${source})(?![A-Za-z0-9+#])`, "g")) || []).length;
    if (n && !named(cv, source)) add.push({ t, n });
  }
  if (!add.length) return cv;
  add.sort((a, b) => b.n - a.n);
  let words = realWords(cv);
  const fits = add.filter((x) => (words += realWords(x.t)) <= MAX_REAL_WORDS);
  if (fits.length) lines[row] = `${lines[row].trimEnd()}, ${fits.map((x) => x.t).join(", ")}`;
  return lines.join("\n");
}

export function finishCv(cv: string, ctx: FinishContext): { cv: string; notes: string[] } {
  const notes: string[] = [];
  let out = String(cv || "");
  const step = (name: string, next: string) => { if (next !== out) { out = next; notes.push(name); } };
  // Hyphens first: "a multi-week request" is a word shorter, so the count is the final one.
  step("compound words", compoundWords(out));
  // What the profile holds, as the extension passes it: skills, then projects.
  const own = JSON.stringify(ctx.skills || []) + " " + JSON.stringify(ctx.projects || []);
  step("the projects this ad asks about", projectsForThisAd(out, ctx.posting, own));
  step("skills of this job only", skillsForThisAd(out, ctx.posting, own));
  if (ctx.before) step("every job bullet", everyBullet(out, compoundWords(ctx.before), own));
  step("degree in full", degreeNamesWhole(out));
  step("tools the ad names and the profile lists", toolsBothName(out, ctx));
  step("work before mentoring", workBeforeMentoring(out, ctx.jobTitle));
  if (String(ctx.posting || "").length >= 200) step("the work this ad asks about leads each role", bulletsForThisAd(out, ctx.posting, ""));
  step("the project ending this ad asks for", endingsThisAdWants(out, ctx.posting, own));
  step("project lines whole", projectLinesWhole(out, ctx.projects));
  return { cv: out, notes };
}

/** A job about language models is told about the candidate's own project with one, in the profile's words. */
export function modelWorkInLetter(letter: string, posting: string, projects: unknown): string {
  const l = String(letter || ""), LM = /\bLLMs?\b|language models?/i;
  if (!/^\s*dear\b/im.test(l) || LM.test(l)) return l;
  const n = (posting.match(/\bLLMs?\b|language models?|\bagentic\b|\bAI agents?\b|generative AI|\bRAG\b|prompt engineering|\bClaude\b|\bOpenAI\b/gi) || []).length;
  if (n + (n ? (posting.match(/\bagents?\b/gi) || []).length : 0) < 3) return l;
  let said = "";
  for (const p of (Array.isArray(projects) ? projects : []) as Array<{ name?: string; bullets?: unknown }>) {
    const line = stringsIn(p?.bullets).find((b) => LM.test(b) && /^[A-Z][a-z]+s\b/.test(b));
    if (p?.name && line) { said = `My own project ${p.name} ${line.charAt(0).toLowerCase()}${line.slice(1).replace(/[.\s]+$/, "")}.`; break; }
  }
  if (!said) return l;
  const P = l.split(/\n\s*\n/);
  const end = P.findIndex((x) => /I would welcome a conversation|right to work|can start on|notice/i.test(x));
  if (end < 3) return l;
  // Only a second or third story gives way; each employer keeps its first.
  const S = P[end - 1].split(/(?<=\.)\s+(?=[A-Z])/);
  if (S.length === 1 && /^At [^,]{2,40}, I also\b/.test(S[0])) P[end - 1] = said;
  else if (S.length > 1 && /^I\b/.test(S[S.length - 1])) { S.pop(); P[end - 1] = S.join(" "); P.splice(end, 0, said); }
  else return l;
  return P.join("\n\n");
}
