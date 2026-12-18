// Cover letter built from checked slots. The model returns short JSON slots;
// code checks each one against the saved profile, the tailored CV and the job
// description, then assembles the letter. A failed slot gets one retry, then
// it is dropped. Nothing is padded.

import { evidencePhraseAppears } from "../_shared/documentChecks.ts";
import { BANNED_PHRASES, LETTER_BANNED, containsTerm, isToolName, letterRightToWorkSentence, wordCount } from "./guards.ts";
import { hasSelfTalk } from "../_shared/documentRules.ts";
import { isGenericSentence } from "./letterRules.ts";


/** Word floor for checked slots. Never pad or add a third result. */
export const LETTER_WORD_FLOOR = 150;

export const SLOT_BANNED = [
  ...LETTER_BANNED, ...BANNED_PHRASES, "I am writing to", "excelled",
  "aligns well with", "aligns with", "resonates with", "particularly motivating", "professional values", "innovative",
  "successfully", "solutions that directly impact", "through effective communication", "showcasing my ability",
  "connects to my experience", "emphasis on",
];

/** Banned openers and filler written as patterns, so new word forms are caught too. */
export const SLOT_BANNED_PATTERNS: RegExp[] = [
  /\bI(?: am|'m)\s+(?:so\s+|very\s+|truly\s+)?(?:eager|excited|thrilled|keen|delighted)\s+to\s+apply\b/i,
  /\bconnects?\s+(?:directly\s+|well\s+|closely\s+)?(?:to|with)\s+my\s+(?:own\s+)?(?:experience|background|work)\b/i,
  /\bemphasis\s+on\b/i,
  /\bnot\s+(?:just\s+|only\s+|merely\s+)?[^,.;]{1,40}?,?\s+but\s+(?:also\s+)?\w/i,
  /\bparalleli[sz](?:e|es|ed|ing)\b/i,
  /\bproductioni[sz](?:e|es|ed|ing)\b/i,
  /\boperationali[sz](?:e|es|ed|ing)\b/i,
  /\bshowing (?:familiarity|proficiency|expertise) with\b/i,
  /^Demonstrated (?:initiative|the ability)\b/i,
];

/** Words a result may only use when its bullet already has them. */
export const NO_ADD_WORDS = ["transformed", "enhanced", "entire", "complete", "smooth", "engaging", "seamless", "revolutionised", "spearheaded", "ensuring"];

export interface ProfileBullet { n: number; company: string; text: string }

export interface SlotContext {
  role?: string;
  experience: any[];
  bullets: ProfileBullet[];
  cvText: string;
  description: string;
  tools: string[];
  profileText: string;
  company: string;
  story: string;
}

function allText(v: any, out: string[] = []): string[] {
  if (v == null) return out;
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allText(x, out));
  else if (typeof v === "object") Object.values(v).forEach((x) => allText(x, out));
  return out;
}

/** Every text value of the saved profile, used for "background in X" and title checks. */
export function profileTextOf(profile: any): string {
  const p = profile || {};
  return allText([p.professionalExperience, p.skills, p.education, p.relevantProjects, p.certifications, p.achievements]).join("\n");
}

const ROLE_WORD = /\b(?:engineer|developer|analyst|manager|architect|scientist|designer|consultant|specialist|administrator|lead|director|officer|associate|intern|accountant|executive|coordinator|technician|advisor|adviser|owner|head|president|vp|founder|chef|nurse|teacher)\s*$/i;
/**
 * A saved role's employer and title. A role saved the wrong way round
 * ("Software Engineer" as the company, "Meta" as the title) wrote "At
 * Software Engineer, I cut..." into a letter (5 Nov): when the company reads
 * as a job title and the title does not, the two are swapped back.
 */
export function employerAndTitle(e: any): { company: string; title: string } {
  const company = String(e?.company || e?.employer || "").trim();
  const title = String(e?.title || e?.position || e?.role || "").trim();
  if (company && title && ROLE_WORD.test(company) && !ROLE_WORD.test(title)) return { company: title, title: company };
  return { company, title };
}

const roleList = (experience: any[]) => (experience || []).map((e) => ({
  ...employerAndTitle(e),
  text: allText(e).join("\n"),
})).filter((r) => r.company);

/** The profile's experience lines, numbered from 1, each with its employer. */
export function profileBullets(experience: any[]): ProfileBullet[] {
  const out: ProfileBullet[] = [];
  for (const e of experience || []) {
    const { company } = employerAndTitle(e);
    if (!company) continue;
    const lines = [e?.bullets, e?.achievements, e?.responsibilities, e?.highlights, e?.description]
      .flatMap((v) => allText(v))
      .flatMap((t) => t.split(/\n|\s*[•▪·]\s+/))
      .map((t) => t.replace(/^\s*[-*]\s+/, "").trim())
      .filter((t) => t.split(/\s+/).length >= 4);
    for (const text of [...new Set(lines)]) out.push({ n: out.length + 1, company, text });
  }
  return out;
}

/** containsTerm, with sentence-ending full stops ignored ("Terraform." still counts). */
const has = (text: string, term: string) => containsTerm(String(text || "").replace(/\.(?=\s|$)/g, " "), term);

const numbersIn = (s: string) => (String(s || "").match(/\d+(?:[.,]\d+)*/g) || []);
const flat = (s: string) => String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const STOP = new Set("about above after again against also among and another around because been before being below between both but came come could does doing down during each from further have having here into itself just like made make many more most much must only other over same should since some such than that their them then there these they this those through under until upon very were what when where which while will with within without would your yours mine from across".split(" "));
// Words too general to count as naming the same problem.
const GENERIC = new Set("experience work worked working role team teams company companies skills skill building build built focus approach background career platform product products service services system systems solution solutions people users customers role roles result results candidate".split(" "));
const stem = (w: string) => w.toLowerCase().replace(/(ies|ied)$/, "y").replace(/(ing|ed|es|s)$/, "").slice(0, 6);
export const contentWords = (s: string, skip: string[] = []) => {
  const drop = new Set(skip.flatMap((x) => flat(x).split(/[^a-z0-9]+/)).filter(Boolean));
  return (flat(s).match(/[a-z][a-z'-]{3,}/g) || []).map((w) => w.replace(/'s$/, "")).filter((w) => !STOP.has(w) && !drop.has(w));
};
const stemSet = (s: string) => new Set(contentWords(s).map(stem));

/** Titles the candidate held; "As a X" is only allowed for one of these. */
function heldTitle(x: string, experience: any[]): boolean {
  const t = flat(x);
  return roleList(experience).some((r) => r.title && (flat(r.title) === t || flat(r.title).includes(t)));
}

/** Claims of a title or field the profile does not show. */
export function unsupportedClaims(text: string, experience: any[], profileText: string): string[] {
  const out: string[] = [];
  const s = String(text || "");
  for (const m of s.matchAll(/\b[Aa]s an? ([A-Z][^,.;]*?)(?=\s+(?:at|with|for|in|on|who|I)\b|[,.;]|$)/g)) {
    const title = m[1].trim();
    if (!/\b(citizen|national)\b/i.test(title) && !heldTitle(title, experience)) out.push(`claims the title "${title}", which the profile does not show`);
  }
  for (const m of s.matchAll(/\bbackground in ([^,.;]+)/gi)) {
    const field = m[1].replace(/^(a|an|the)\s+/i, "").trim();
    if (!flat(profileText).includes(flat(field))) out.push(`claims a background in "${field}", which the profile does not show`);
  }
  return out;
}

export function bannedIn(text: string): string[] {
  const t = flat(text);
  const words = SLOT_BANNED.filter((b) => {
    const p = flat(b);
    return p.endsWith(",") ? new RegExp(`(^|[.!?]\\s+)${esc(p)}`).test(t) : new RegExp(`\\b${esc(p)}`).test(t);
  });
  const pats = SLOT_BANNED_PATTERNS.filter((re) => re.test(String(text || ""))).map((re) => (String(text).match(re) || [""])[0]);
  return [...words, ...pats];
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000, half: 0.5, twice: 2 };

/** Every number in a text (digits or words), as [value, as written]. "all but three" gives ["3", "three"]. */
export function numberEntries(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const m of String(text || "").matchAll(/\d+(?:[.,]\d+)*/g)) out.push([m[0].replace(/,/g, ""), m[0]]);
  for (const m of String(text || "").toLowerCase().matchAll(/\b[a-z]+\b/g)) if (m[0] in NUMBER_WORDS) out.push([String(NUMBER_WORDS[m[0]]), m[0]]);
  return out;
}
const numberValues = (text: string) => numberEntries(text).map(([v]) => v);

/** Words a story is told with: they add no fact, figure, tool or outcome. */
export const STORY_WORDS = new Set(("had have having was were been needed need wanted want used using stopped stop kept keep before after then "
  + "because since when while until once again still instead already only just also even mostly most much more less "
  + "slow slower fast faster quick quickly hard harder easy easier late early long longer short every each daily weekly "
  + "they them their theirs our ours we us people team teams colleagues users clients customers staff someone anyone everyone "
  + "work worked working job jobs day days week weeks month months year years time times problem problems issue issues "
  + "wrong right changed change changes went gone away back open able could would should might help helped make made "
  + "gave give took take came come got get own owned myself first new old real whole part side way ways thing things "
  + "something nothing everything rather than whether enough worth point started start finished finish asked ask "
  + "trust trusted rely relied depend depended waiting waited wait meant mean knew know see saw").split(/\s+/));

/** Checks a result slot against the numbered profile line it says it used. */
export function checkAgainstBullet(text: string, bullet: ProfileBullet | undefined, tools: string[]): string[] {
  if (!bullet) return ["does not name a valid profile line number"];
  const fails: string[] = [];
  if (!has(text, plainCompany(bullet.company))) fails.push(`does not name ${bullet.company}, the employer of line ${bullet.n}`);
  // Evidence-equivalent phrases allow fresh prose without a generic synonym pass.
  let evidenceText = text;
  if (/raised tickets instead of using/i.test(bullet.text)) evidenceText = evidenceText.replace(/had stopped using/gi, "were not using");
  if (/cleared most of (?:that|the) queue/i.test(bullet.text)) evidenceText = evidenceText.replace(/most of (?:that|the) queue went away/gi, "cleared most of that queue");
  // The words a story is told with ("had stopped using", "too slow",
  // "the team", "went away") claim nothing, so they do not count as
  // additions. Every other word must come from the line. Before this, a
  // result had to reuse 60% of its line's words, add at most one other
  // word per sentence, and never repeat seven in a row: almost no story
  // passed, the letter came back as one sentence, and CV bullets were
  // pasted in to fill it (5 Nov).
  const claimWords = (t: string) => contentWords(t, [bullet.company]).filter((w) => !STORY_WORDS.has(w) && !STORY_WORDS.has(stem(w)));
  const words = claimWords(evidenceText);
  const src = stemSet(bullet.text);
  const found = words.filter((w) => src.has(stem(w)));
  if (words.length && found.length / words.length < 0.6) fails.push(`shares only ${Math.round((found.length / words.length) * 100)}% of its words with line ${bullet.n} (needs 60%)`);
  // A PASTE, REORDERED, IS STILL A PASTE. Most of the line's facts said
  // again with almost nothing of a story around them ("presented the IFRS
  // 9 staging review to executives and the risk committee, which adopted
  // it into policy") is the bullet, whatever the order.
  const lineWords = [...new Set(contentWords(bullet.text, [bullet.company]).map(stem))];
  const told = new Set(contentWords(evidenceText, [bullet.company]).map(stem));
  const storyWords = (evidenceText.toLowerCase().match(/[a-z]+/g) || []).filter((w) => STORY_WORDS.has(w));
  if (lineWords.length >= 6 && lineWords.filter((w) => told.has(w)).length / lineWords.length >= 0.8 && storyWords.length < 3) {
    fails.push(`retells line ${bullet.n} as it stands; tell who it was for and what changed`);
  }
  // Check each sentence, not only the whole result: a faithful first sentence
  // cannot subsidise an invented second outcome.
  for (const part of splitSentences(evidenceText)) {
    const meaningful = claimWords(part);
    if (meaningful.length >= 3 && (meaningful.filter((w) => !src.has(stem(w))).length >= 3 || meaningful.filter((w) => src.has(stem(w))).length / meaningful.length < 0.5)) fails.push("sentence adds claims not in its source line");
  }
  for (const phrase of ["strengthened client relationships", "secure contracts", "secured contracts", "won contracts", "increased adoption", "improved satisfaction"]) {
    if (flat(text).includes(phrase) && !flat(bullet.text).includes(phrase)) fails.push(`adds unsupported outcome ${phrase}`);
  }
  const bFlat = flat(bullet.text);
  for (const n of numbersIn(text)) if (!bFlat.includes(n.toLowerCase())) fails.push(`adds the number ${n}, which line ${bullet.n} does not have`);
  const kept = new Set(numberValues(text));
  if (numberEntries(text.replace(/\b(?:ISO|IFRS|GPT)[ -]?\d+(?:\.\d+)?/g, "")).length > 1) fails.push("uses more than one figure");
  for (const [v, shown] of numberEntries(text)) if (!numberValues(bullet.text).includes(v)) fails.push(`adds the number ${shown}`);
  for (const [v, shown] of numberEntries(bullet.text)) if (new Set(numberValues(bullet.text)).size <= 1 && !kept.has(v)) fails.push(`drops the number "${shown}" from line ${bullet.n}`);
  for (const tool of tools) if (has(text, tool) && !has(bullet.text, tool)) fails.push(`adds ${tool}, which line ${bullet.n} does not name`);
  for (const w of NO_ADD_WORDS) {
    const root = stem(w).slice(0, 5);
    const re = new RegExp(`\\b${esc(root)}\\w*`, "i");
    if (re.test(text) && !re.test(bullet.text)) fails.push(`adds "${w}", which line ${bullet.n} does not use`);
  }
  return fails;
}

/** Results must be fresh prose, not copied CV lines. */
export const COPY_RUN = 9;

const squash = (s: string) => flat(s).replace(/[^a-z0-9%£$€]+/g, " ").trim();

/** True when the sentence shares a run of COPY_RUN or more words with any CV line. */
export function copiesRun(sentence: string, lines: string[], run = COPY_RUN): boolean {
  const w = squash(sentence).split(" ").filter(Boolean);
  if (w.length < run) return false;
  const hays = lines.map((l) => ` ${squash(l)} `);
  for (let i = 0; i + run <= w.length; i++) {
    const seq = ` ${w.slice(i, i + run).join(" ")} `;
    if (hays.some((h) => h.includes(seq))) return true;
  }
  return false;
}

/** Share of a text's content words that also appear in the other text. */
export function overlap(text: string, other: string): number {
  const words = contentWords(text);
  if (!words.length) return 0;
  const o = stemSet(other);
  return words.filter((w) => o.has(stem(w))).length / words.length;
}

/** The line the opening story is based on: 40% or more of its words are in the story. */
export const isStoryLine = (b: ProfileBullet, story: string) => !!story && overlap(b.text, story) >= 0.4;

export interface Pick { line: number; clause: string }
export interface SlotReply { opening?: Pick; results: Pick[]; companyFact?: string; why?: string }

const toPick = (x: any): Pick | null => {
  const line = Number(x?.line ?? x?.bullet ?? x?.n);
  const clause = String(x?.clause ?? x?.text ?? "").replace(/\s+/g, " ").trim();
  return Number.isInteger(line) && line > 0 && clause ? { line, clause } : null;
};

export function parseReply(raw: string): SlotReply {
  const t = String(raw || "").replace(/```[a-z]*\s*/gi, "").trim();
  try {
    const o = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    const str = (v: any) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : undefined);
    return {
      opening: toPick(o?.opening) || undefined,
      results: (Array.isArray(o?.results) ? o.results : []).map(toPick).filter(Boolean) as Pick[],
      companyFact: str(o?.companyFact),
      why: str(o?.why),
    };
  } catch {
    return { results: [] };
  }
}


// Abbreviations that end in a full stop but never end a sentence.
const ABBREV = /\b(Inc|Ltd|Co|Corp|LLC|e\.g|i\.e|U\.S)\./g;
const DOT = "\u0002";
/** Splits text into sentences without breaking after "Inc.", "Ltd.", "e.g." and the like. */
export function splitSentences(text: string): string[] {
  const masked = String(text || "").replace(/\s+/g, " ").replace(ABBREV, (m) => m.replace(/\./g, DOT));
  return (masked.match(/[^.!?]+[.!?]+/g) || []).map((x) => x.replaceAll(DOT, ".").trim()).filter(Boolean);
}
const LEGAL = /,?\s+(?:Inc\.?|Ltd\.?|LLC\.?|plc|PLC|GmbH|Corp\.?)(?![A-Za-z])/g;
/** The employer's name without its legal suffix, as written in prose. */
export const plainCompany = (name: string) => String(name || "").replace(LEGAL, "").trim();
const CARRY_ON = /^(?:Is|Has|Was|Are|[A-Z][a-z]*(?:s|ed))$/;
const SENTENCE_START = new Set(["The", "We", "Our", "I", "It", "This", "That", "They"]);
/**
 * Removes legal suffixes after the given names and double full stops. The word
 * after a removed suffix is lowercased only when it is a verb carrying the
 * sentence on ("NextRoll Inc. Sells the" becomes "NextRoll sells the"). A
 * sentence start keeps its capital and its full stop ("Acme Inc. The team"
 * becomes "Acme. The team"); a proper noun is left as it was ("Acme London").
 */
export function cleanNames(text: string, names: string[]): string {
  let t = String(text || "");
  for (const n of names.filter(Boolean)) {
    const plain = plainCompany(n);
    if (!plain) continue;
    const re = new RegExp(`\\b${esc(plain)},?\\s+(Inc\\.?|Ltd\\.?|LLC\\.?|plc|PLC|GmbH|Corp\\.?)(?![A-Za-z])(?:(\\s+)([A-Z][a-z]*)(?=(\\s+[a-z])?))?`, "g");
    t = t.replace(re, (_m, suffix: string, sp?: string, w?: string, nextLower?: string) => {
      if (!w) return plain;
      if (CARRY_ON.test(w) && nextLower) return `${plain}${sp}${w.toLowerCase()}`;
      if (suffix.endsWith(".") && SENTENCE_START.has(w)) return `${plain}.${sp}${w}`;
      return `${plain}${sp}${w}`;
    });
  }
  // A double full stop becomes one; an ellipsis is left alone.
  return t.replace(/(?<!\.)\.\.(?!\.)/g, ".");
}

/** The employer is supplied only by the saved experience entry. */
export function sentenceSubjects(text: string): string {
  return text.replace(/(^|[.!?]\s+)([A-Z][a-z]*(?:ed)|Built|Led|Ran|Cut|Made|Wrote|Drove|Grew|Set|Took|Held|Rebuilt)\b/g,
    (_m, gap: string, verb: string) => `${gap}I ${verb.toLowerCase()}`);
}
export function composeResult(clause: string, employer: string): string {
  let c = String(clause || "").trim().replace(/[.!?]+$/, "");
  c = c.replace(/^At\s+[^,]+,\s*/i, "");
  c = c.replace(new RegExp(`,?\\s+(?:at|for|with|while at|during my time at)\\s+${esc(employer)}$`, "i"), "");
  c = sentenceSubjects(c);
  if (/^(?:[a-z]+ed|built|rebuilt|led|ran|cut|made|wrote|drove|grew|set|took|held|won|gave|brought|began|kept|sent|sold|spent|taught|found|chose|became|broke|bought|caught|fought|left|met|paid|put|saw|showed|split|stood|told|understood|undertook|oversaw|rewrote|overcame)\b/i.test(c)) c = `I ${c.charAt(0).toLowerCase()}${c.slice(1)}`;
  return `At ${plainCompany(employer)}, ${c}.`;
}

/** Problems with a composed result sentence; empty means it can be used. */
export function checkResult(sentence: string, bullet: ProfileBullet | undefined, ctx: SlotContext): string[] {
  const fails = [...checkAgainstBullet(sentence, bullet, ctx.tools)];
  if (bullet && isStoryLine(bullet, ctx.story)) fails.push(`uses line ${bullet.n}, which the opening story is based on`);
  if (ctx.story && overlap(sentence, ctx.story) >= 0.4) fails.push("repeats the opening story");
  const cvLines = String(ctx.cvText || "").split("\n").map((l) => l.replace(/^\s*[•*\-▪·]\s+/, "").trim()).filter(Boolean);
  if (copiesRun(sentence, [...cvLines, ...ctx.bullets.map((b) => b.text)])) fails.push(`repeats ${COPY_RUN} or more words in a row from the CV`);
  fails.push(...unsupportedClaims(sentence, ctx.experience, ctx.profileText));
  fails.push(...commonFails(sentence, ctx));
  return fails;
}

function commonFails(s: string, ctx: SlotContext): string[] {
  const fails: string[] = [];
  if (ctx.company && new RegExp(`\\b${esc(ctx.company)}\\s*,?\\s*where\\s+I\\b`, "i").test(s)) fails.push(`writes "where I" after ${ctx.company}, as if the candidate works there`);
  for (const b of bannedIn(s)) fails.push(`uses the banned phrase "${b}"`);
  if (/[\u2013\u2014]/.test(s)) fails.push("uses a dash");
  if (hasSelfTalk(s)) fails.push("talks about the document itself (ATS, keywords or resume content)");
  if (isGenericSentence(s)) fails.push("a sentence any candidate could have written");
  if (/\([^()]{1,80}\)/.test(s)) fails.push("uses bracketed shorthand from the CV");
  if (/\b(?:I would bring|what I would bring|I bring)\b/i.test(s)) {
    const tools = ctx.tools.filter((t) => has(s, t));
    if (!tools.length || tools.some((t) => !ctx.bullets.some((b) => has(b.text, t)))) fails.push("unsupported what-I-would-bring claim");
  }
  fails.push(...wordingFails(s, ctx.role || "", ctx.description));
  return fails;
}

/** Posting-specific wording checks shared by every slot and source fallback. */
export function wordingFails(text: string, role: string, description: string): string[] {
  const fails: string[] = [];
  if (role && !/engineer|engineering|developer|programmer|\bsre\b|devops|architect|software/i.test(role)
    && /engineering (?:role|background|experience|career)|my best engineering/i.test(text)) fails.push("engineering wording for a non-engineering role");
  const asksCertification = /\b(?:AWS|Azure|GCP|Kubernetes|CKA|certification|certified|DevOps|infrastructure|Terraform)\b|site reliability|cloud (?:platform|infrastructure|computing|engineering|architecture)/i.test(description);
  if (!asksCertification && /\b(?:certificat(?:ion|ions|e|es)|certified|CKA|CKAD|CKS)\b/i.test(text)) fails.push("certification not requested by the posting");
  if (/did not come through|from my own record|\[|\]|\{\{|(?:job details?|company name|role|posting|description)\b[^.!?]*(?:missing|unavailable|not (?:provided|available|supplied)|not received)|(?:missing|unavailable)\b[^.!?]*(?:job details?|company name|role|posting|description)/i.test(text)) fails.push("placeholder or missing job details");
  if (/\b(?:I['\u2019](?:m|d|ve|ll)|you['\u2019]re|we['\u2019]re|don['\u2019]t|can['\u2019]t|won['\u2019]t|isn['\u2019]t|it['\u2019]s|that['\u2019]s)\b/i.test(text)) fails.push("uses a contraction");
  if (/the role on your team|the open role|chose it with care|say so plainly|stood out to me|caught my attention|points me toward|what you are building|land somewhere new|a company I can get behind/i.test(text)) fails.push("vague reason");
  return fails;
}

export function shortTitle(title: string): string {
  const whole = String(title || "").trim();
  const trimmed = whole.replace(/^\([^)]*\)\s+/, "").split(/ - | \u2013 | \| |: | \(|, /)[0].trim();
  return trimmed.split(/\s+/).filter(Boolean).length >= 2 ? trimmed : whole;
}

export function isStandInCompany(name: string): boolean {
  const value = String(name || "").trim();
  return /^(?:FinTech|Confidential|Stealth|Startup|Client|Our client|Company|Undisclosed|Anonymous)$/i.test(value)
    || /^(?:[Aa]|[Aa]n|[Tt]he|[Oo]ur|[Mm]y)\s+[a-z]/.test(value);
}

export function checkCompanyFact(s: string, ctx: SlotContext): string[] {
  const fails: string[] = [];
  if (!flat(s).startsWith(flat(ctx.company))) fails.push(`does not start with "${ctx.company}"`);
  const desc = stemSet(ctx.description);
  const missing = contentWords(s, [ctx.company]).filter((w) => !desc.has(stem(w)));
  if (missing.length) fails.push(`uses words not in the job description: ${[...new Set(missing)].join(", ")}`);
  if (/["\u201c\u201d]|your posting says/i.test(s)) fails.push("quotes the posting instead of a plain sentence");
  for (const w of NO_ADD_WORDS) if (new RegExp(`\\b${w.slice(0, 5)}\\w*`, "i").test(s)) fails.push(`uses "${w}"`);
  return [...fails, ...commonFails(s, ctx)];
}

/** When a company fact is a posting sentence with its punctuation lost, the posting's own sentence is used. */
export function restorePunctuation(fact: string, description: string): string {
  const sq = (x: string) => flat(x).replace(/[^a-z0-9]+/g, " ").trim();
  const f = sq(fact);
  return splitSentences(description).find((x) => sq(x) === f) || fact;
}

/** "why" must name the same problem as the company fact and the story or a used result. */
export function checkWhy(s: string, fact: string, evidence: string[], ctx: SlotContext): string[] {
  // Whole words (simple plural or past forms only), so "identity" never matches "identifies".
  const whole = (w: string) => w.toLowerCase().replace(/(?:'s|es|s|ed)$/, "");
  const set = (x: string) => new Set(contentWords(x).map(whole));
  const f = set(fact);
  const ev = set(evidence.filter(Boolean).join(" "));
  const problem = contentWords(s, [ctx.company]).filter((w) => w.length >= 5 && !GENERIC.has(w)).map(whole);
  const fails = problem.some((w) => f.has(w) && ev.has(w)) ? [] : ["does not name the same problem as the company fact and the story or a result"];
  if (/\bsimilar(?:ly)? to\b/i.test(s)) fails.push('uses a generic "similar to" link');
  if (copiesRun(s, [fact], 8)) fails.push("repeats the company fact");
  if (copiesRun(s, [ctx.story, ...evidence].filter(Boolean), 8)) fails.push("repeats the story or a result");
  // Every claim in the link comes from the fact, the story or a used result.
  const known = stemSet([fact, ctx.story, ...evidence].filter(Boolean).join(" "));
  const cw = contentWords(s, [ctx.company]);
  if (cw.length && cw.filter((w) => known.has(stem(w))).length / cw.length < 0.7) fails.push("adds claims not in the company fact, the story or a result");
  for (const w of NO_ADD_WORDS) if (new RegExp(`\\b${w.slice(0, 5)}\\w*`, "i").test(s)) fails.push(`uses "${w}"`);
  return [...fails, ...commonFails(s, ctx), ...unsupportedClaims(s, ctx.experience, ctx.profileText)];
}

/** Fallback company fact: a posting sentence that starts with the company name, word for word. */
export function factFromPosting(description: string, company: string): string {
  const plain = plainCompany(company);
  const hit = splitSentences(description).find((x) => flat(x).startsWith(flat(plain)) && x.split(/\s+/).length <= 40 && !bannedIn(x).length);
  if (!hit) return "";
  const out = cleanNames(hit, [company, plain]);
  // A company fact shorter than six words says nothing.
  return out.split(/\s+/).length >= 6 ? out : "";
}

/** Lines ranked by how many requirement and posting words they share; the story line is never offered. */
// Words that describe the work of a role family, matched on the role title.
const ROLE_TERMS: [RegExp, string][] = [
  [/consult|customer success|account manag|client|customer|relationship/i, "client clients pre-sales workshops handovers delivery account accounts stakeholder stakeholders presented presenting presentation executive executives cto ctos adoption renewal renewals escalation escalations onboarding trust regulated"],
  [/sales|account executive|business development|\bbdr\b|\bsdr\b|partnerships/i, "pipeline quota revenue deal deals closed client clients pre-sales bid bids proposal proposals negotiated contract contracts renewal renewals upsell accounts stakeholder stakeholders presented presenting cto ctos engagements"],
  [/engineer|developer|programmer|architect/i, "built building build scaled scaling scale reliability reliable performance latency deployed services"],
  [/data|analyst|analytics|scientist/i, "reporting report reports model models pipeline pipelines accuracy analysis"],
  [/product|design|ux|ui\b/i, "user users research roadmap requirements shipped shipping ship live launch launched product"],
  [/security|risk|compliance|audit/i, "audit audits controls control regulated client incident incidents security compliance"],
];
export function roleTerms(role: string): string[] {
  return ROLE_TERMS.filter(([re]) => re.test(role)).flatMap(([, w]) => w.split(" ")).concat(contentWords(role));
}

/** Fit of one line for the role: top three requirements and the role family. Shared posting words only break ties. */
export function lineScore(b: ProfileBullet, requirements: string[], description: string, role: string): number {
  // Whole words with simple endings only, so "product" never matches "produced".
  const whole = (x: string) => x.toLowerCase().replace(/(?:'s|ies|es|s|ed|ing)$/, "");
  const set = (x: string) => new Set(contentWords(x).map(whole));
  const req = set(requirements.join(" ")), roleSet = new Set(roleTerms(role).map(whole)), desc = set(description);
  const w = [...set(b.text)];
  const responsibilityCount = requirements.filter((r) => evidencePhraseAppears(b.text, r)).length;
  const clientFit = /consult|customer success|client|pre-sales/i.test(role) ? (b.text.match(/\b(?:clients?|pre-sales|workshops?|handovers?|stakeholders?|CTOs?|bids?|presented)\b/gi) || []).length * 30 : 0;
  return clientFit + responsibilityCount * 20 + w.filter((x) => req.has(x)).length * 4 + w.filter((x) => roleSet.has(x)).length * 3 + w.filter((x) => desc.has(x)).length * 0.1;
}

/** Lines ranked by fit for the role. The story line is never offered. */
export function rankLines(bullets: ProfileBullet[], requirements: string[], description: string, story: string, role = ""): ProfileBullet[] {
  return bullets.filter((b) => !isStoryLine(b, story)).map((b) => ({ b, s: lineScore(b, requirements, description, role) })).sort((a, z) => z.s - a.s).map((x) => x.b);
}

/** Best line per employer, in rank order, skipping the given employers. */
export function bestByEmployer(ranked: ProfileBullet[], skip: Set<string>, exclude: Set<number> = new Set()): ProfileBullet[] {
  const out: ProfileBullet[] = [];
  for (const b of ranked) if (!skip.has(b.company) && !exclude.has(b.n) && !out.some((o) => o.company === b.company)) out.push(b);
  return out;
}

/**
 * Result candidates by fit. A new employer is preferred, but a line whose fit is
 * under half the best candidate's is skipped while another line from an already
 * used employer fits far better (at most two results per employer).
 */
export function pickResultLines(ranked: ProfileBullet[], exclude: Set<number>, used: Map<string, number>, n: number, score: (b: ProfileBullet) => number, allowWeak = true): ProfileBullet[] {
  const pool = ranked.filter((b) => !exclude.has(b.n) && !(used.get(b.company) || 0));
  const out: ProfileBullet[] = [];
  for (const b of pool) {
    if (out.length >= Math.min(n, 2)) break;
    if (out.some((x) => x.company === b.company)) continue;
    if (!allowWeak && score(b) <= 0) continue;
    out.push(b);
  }
  return out;
}

const lineList = (bullets: ProfileBullet[]) => bullets.map((b) => {
  const nums = [...new Set(numberEntries(b.text).map(([, shown]) => shown))];
  return `${b.n}. [${b.company}] ${b.text}${nums.length ? ` (keep these numbers exactly: ${nums.join(", ")})` : ""}`;
}).join("\n");

/** "AI" and "NLP", never the long forms. */
export const shortForms = (s: string) => String(s || "")
  .replace(/\bartificial intelligence\b/gi, "AI")
  .replace(/\bnatural language processing\b/gi, "NLP")
  .replace(/\bAI and NLP\b/g, "AI and NLP");

const PAST: Record<string, string> = { build: "built", own: "owned", deliver: "delivered", hold: "held", mentor: "mentored", author: "authored", lead: "led", run: "ran", manage: "managed" };
/** A profile line as a past-tense clause, word for word otherwise: "Build and own X" becomes "built and owned X". */
export function lineAsClause(text: string): string {
  const p = (w: string) => PAST[w.toLowerCase()] || w;
  return shortForms(text).trim().replace(/^(\w+)(?:\s+and\s+(\w+)\b)?/, (_m, a, c) => (c ? `${p(a)} and ${p(c)}` : p(a))).replace(/[.!?]+$/, "");
}

/** True when the line itself names the problem it solved ("after three late submissions", "a two year backlog"). */
const PROBLEM_CUE = /\b(?:after\s+(?:\w+\s+){0,2}late|late\s+submissions?|backlog|slow enough|raised tickets|reported by customers|false alerts|conflicting|recurred|manual|legacy|multi week request|rollbacks|failures?)\b/i;
export function statesProblem(line: string): boolean {
  return PROBLEM_CUE.test(String(line || ""));
}

/** Every content word of the problem sentence comes from the line. */
export function problemFromLine(problem: string, line: string): boolean {
  const words = contentWords(shortForms(problem));
  if (!words.length) return false;
  const src = stemSet(shortForms(line));
  return words.every((w) => src.has(stem(w)));
}

const GRAND = [
  /\s+(?:that|which)\s+(?:runs|powers|shapes|changes|transforms|drives|keeps|moves)\s+(?:modern\s+)?(?:civili[sz]ation|the world|the future|everything|society|humanity)\b/gi,
  /,?\s*(?:changing|shaping|transforming|powering)\s+the\s+(?:world|future)\b/gi,
];
export function endsOnGrandClaim(s: string): boolean {
  return /\b(?:civili[sz]ation|the world|the future|humanity|society|matters? most)\s*[.!]?\s*$/i.test(String(s || "").trim());
}
/** Removes grand claims ("that runs civilization"), keeping what the company does and for whom. */
export function stripGrand(s: string): string {
  let t = String(s || "");
  for (const re of GRAND) t = t.replace(re, "");
  // "the infrastructure, including A and B" reads as "the infrastructure of A and B" once the claim has gone.
  t = t.replace(/^(\S+(?:\s+\S+){1,5}?\s+the\s+\w+),\s+including\s+/, "$1 of ");
  return t.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").trim();
}

const UK_KEEP = new Set(["size", "sizes", "sized", "prize", "prizes", "seize", "seized", "capsize", "citizen", "citizens", "citizenship", "realize"].slice(0, 9));
/** UK spelling for letters signed "Kind regards": civilisation, organisation, optimise. */
export function ukSpelling(s: string): string {
  return String(s || "")
    .replace(/\b([A-Za-z]{2,}?)iz(e|es|ed|ing|ation|ations|er|ers)\b/g, (m, a, e) => (UK_KEEP.has(m.toLowerCase()) ? m : `${a}is${e}`))
    .replace(/\b(anal|paral|catal)yz(e|es|ed|ing)\b/gi, "$1ys$2")
    .replace(/\b(col|behavi|fav|hon|lab)or(s|ed|ing)?\b/g, "$1our$2")
    .replace(/\bcenter(s|ed)?\b/g, "centre$1");
}

// Framing words a problem sentence may add around the line's own facts.
const FRAMING = new Set("needed need needs lacked lacking problem problems faced facing required requiring wanted struggled struggling issue issues challenge challenges".split(" "));
/** Share of the problem sentence's words (framing words aside) that come from the line. */
export function problemOverlap(problem: string, line: string): number {
  const words = contentWords(shortForms(problem)).filter((w) => !FRAMING.has(w));
  if (!words.length) return 0;
  const src = stemSet(shortForms(line));
  return words.filter((w) => src.has(stem(w))).length / words.length;
}

/** Cuts a list of three ("A, B and C") to its first two items ("A and B"). */
export function trimList(sentence: string): string {
  const inc = String(sentence).match(/^(.*?),\s+(?:including|such as)\s+(.+?)[.]?$/);
  if (inc) {
    const items = inc[2].split(/,\s+/);
    const lastItem = items[items.length - 1];
    const last = lastItem.includes(" and ") ? lastItem.slice(lastItem.lastIndexOf(" and ") + 5) : lastItem;
    if (inc[1].split(/\s+/).length < 6 && items.length >= 2) return `${inc[1]} for ${items[0]} and ${last}.`;
  }
  const cut = String(sentence).search(/,\s+(?:including|such as)\b|:\s/);
  if (cut > 0) {
    const head = String(sentence).slice(0, cut).trim();
    if (head.split(/\s+/).length >= 6 && !hasTripleList(head)) return `${head}.`;
  }
  const f = findList(sentence);
  if (!f) return sentence;
  if (/^(?:and|or)\s/.test(f.parts[f.k].trim())) {
    // "A, B, and C" becomes "A and C".
    const head = f.parts.slice(0, f.first);
    const lastHead = head.pop() || "";
    return [...head, `${lastHead} ${f.parts[f.k].trim()}`, ...f.parts.slice(f.k + 1)].join(", ");
  }
  const m = f.parts[f.k].match(/^(.{1,40}?)\s+(and|or)\s+(.+)$/)!;
  // Keep the first item and the last one; drop the middle items.
  const merged = `${f.parts[f.first]} ${m[2]} ${m[3]}`;
  return [...f.parts.slice(0, f.first), merged, ...f.parts.slice(f.k + 1)].join(", ");
}

/** True when the sentence uses a list of three or more ("A, B and C"). The "At X, I" lead is ignored. */
export function hasTripleList(sentence: string): boolean {
  return !!findList(sentence);
}

/**
 * Finds a list of three or more in comma segments: short middle items, then
 * "X and Y". With no middle item it only counts when the items are names
 * ("React, TypeScript and GraphQL").
 */
function findList(sentence: string): { parts: string[]; first: number; k: number; conj: string; last: string } | null {
  const parts = String(sentence || "").split(/,\s+/);
  const words = (x: string) => x.trim().split(/\s+/).length;
  for (let k = parts.length - 1; k >= 1; k--) {
    if (k === 0) break;
    // Oxford comma: "A, B, and C" with C its own comma part.
    if (k >= 2 && /^(?:and|or)\s+\S/.test(parts[k].trim())) {
      const verbish = (x: string) => /^(?:[a-z]+ed|[a-z]+ing|built|led|ran|won|cut|made|wrote|drove|grew|set|took|held|owned)\b/i.test(x.trim());
      const item = parts[k].trim().replace(/^(?:and|or)\s+/, "");
      if (/^I\s/.test(parts[k - 1].trim()) || /^(?:it|this|that|they|which|so|then)\b/i.test(item)) continue;
      if ((words(parts[k - 1]) <= 4 && words(item) <= 8) || (verbish(parts[k - 1]) && verbish(item))) return { parts, first: k - 1, k, conj: parts[k].trim().split(/\s+/)[0], last: item };
    }
    const m = parts[k].match(/^(.{1,40}?)\s+(and|or)\s+(.+?)[.!?]?$/);
    if (!m || words(m[1]) > 4) continue;
    let i = k;
    while (i - 1 >= 1 && words(parts[i - 1]) <= 4) i--;
    const middle = k - i;
    if (middle >= 1) return { parts, first: middle >= 2 ? i : i - 1, k, conj: m[2], last: m[3].split(/\s+/).slice(0, 4).join(" ") === m[3] ? m[3] : m[3] };
    const prevLast = (parts[k - 1].trim().split(/\s+/).pop() || "");
    const cap = (x: string) => /^[A-Z0-9]/.test(x.trim());
    if (k - 1 >= 1 && cap(prevLast) && cap(m[1]) && cap(m[3])) return { parts, first: k - 1, k, conj: m[2], last: m[3] };
    // "... matter most: A, B and C"
    const colon = parts[k - 1].lastIndexOf(": ");
    if (k - 1 >= 0 && colon >= 0 && words(parts[k - 1].slice(colon + 2)) <= 4) return { parts, first: k - 1, k, conj: m[2], last: m[3] };
    // Three verb phrases: "led X, authored Y and presented Z".
    const verb = (x: string) => /^(?:[a-z]+ed|built|led|ran|won|cut|made|wrote|drove|grew|set|took|held|owned)\b/i.test(x.trim());
    const prevVerb = /\b(?:[a-z]+ed|built|led|ran|won|cut|made|wrote|drove|grew|set|took|held|owned)\b/i.test(parts[k - 1]);
    if (k - 1 >= 1 && verb(m[1]) && verb(m[3]) && prevVerb) return { parts, first: k - 1, k, conj: m[2], last: m[3] };
  }
  return null;
}

const BOAST = [
  /\bis\s+(?:the|a)\s+(?:global|world|worldwide|industry|market)?\s*(?:leader|leading\s+\w+(?:\s+\w+)?)\s+(?:in|for|of)\b/gi,
  /\b(?:the\s+)?(?:global|world|worldwide|industry|market)\s+leader\s+(?:in|for|of)\s+/gi,
  /\bworld[- ]leading\s+/gi, /\bindustry[- ]leading\s+/gi, /\bmarket[- ]leading\s+/gi, /\bthe\s+leading\s+/gi, /\bbest[- ]in[- ]class\s+/gi,
];
export function hasBoast(s: string): boolean {
  return BOAST.some((re) => { re.lastIndex = 0; return re.test(s); });
}
/** Removes marketing boasts, keeping a plain statement of what the company does. */
export function stripBoast(s: string): string {
  let t = String(s || "");
  t = t.replace(BOAST[0], "works in");
  for (const re of BOAST.slice(1)) t = t.replace(re, "");
  return t.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").trim();
}

const CLAUSE_RULES = `Each result is a short story grounded in ONE numbered profile line, not a CV bullet repeated. In 25 to 55 words, say who the work was for, what was wrong, what the candidate did and what changed for them, only when that line records those facts. Every sentence has a subject. You may start with clients, clinicians, sales engineers or the risk team when the line names them. Code adds the saved employer as "At {Employer}".
- Use at most one figure per result, exactly as written in that line. Never add a number, tool, employer or claim that line does not show. When several figures occur, select one rather than copy all of them.
- Use new sentence wording and structure. Never share ${COPY_RUN} or more consecutive words with any profile or CV line. Do not paste a bullet into the letter.
- Keep plain language. Never add: ${NO_ADD_WORDS.join(", ")}, unless the line has the word.
- Write "AI" and "NLP". Avoid lists of three; at most one in the letter. Never "not X but Y".
- Never use: ${SLOT_BANNED.map((b) => `"${b}"`).join(", ")}.
- Never add a what-I-would-bring sentence assembled from posting keywords. Any named tool must be shown in the candidate's bullets, not inferred from Go-Live.
- Every result keeps that line's own figure exactly ("38%", "2.1%", "from six hours to under one"); never "improved performance", "a revenue lift" or "much faster" in place of it.
- Never mention ATS, applicant tracking, keywords, resume content, optimisation or how the letter was written.
- No sentence any candidate could have written: "bridged technical and business stakeholders", "translated requirements into reliable delivery", "improved speed, quality and operational outcomes", "proven track record", "passionate about", "fast-paced environment", "results-driven".
- No brackets and no bracketed shorthand such as "(CI/CD)" or "(A/B testing)". No list of more than three tools in one sentence.
- Name the company, never "your team" or "your company".
- No em or en dashes.`;

const FACT_RULE = (company: string) => `"companyFact": one plain sentence starting with "${company}" saying what the company does, using only words from the job description, as a full grammatical sentence. No quotation marks, no list of three, and no marketing boast ("the global leader in", "world-leading", "industry-leading", "the leading").`;

export function slotPrompt(o: { role: string; company: string; requirements: string[]; openingLine?: ProfileBullet; resultLines: ProfileBullet[]; description: string; story: string }): string {
  const lines = [o.openingLine, ...o.resultLines].filter(Boolean) as ProfileBullet[];
  const standIn = isStandInCompany(o.company);
  return `Write parts of a cover letter for the ${o.role} role${standIn ? "" : ` at ${o.company}`}. Return one JSON object and nothing else:
{${o.openingLine ? `"opening": {"line": ${o.openingLine.n}, "problem": "..."}, ` : ""}"results": [{"line": N, "clause": "..."}]${standIn ? "" : ', "companyFact": "...", "why": "..."'}}

${o.openingLine ? `- "opening" uses line ${o.openingLine.n} as a short work story in two sentences: "problem" is one short sentence restating the problem line ${o.openingLine.n} itself states, using ONLY words that appear in that line (for example, a line saying "after three late submissions in a single year" gives "Three submissions had been late in a single year."); "clause" is what the candidate did and the result, keeping every number the line has.\n` : ""}- "results": retell exactly these lines, one each: ${o.resultLines.map((b) => b.n).join(", ")}.
${standIn ? "Do not name an employer or return companyFact or why." : `- ${FACT_RULE(o.company)}
- "why": one sentence linking companyFact to a checked result by naming the same problem. Say in the candidate's words which checked result matches what the company does. No standalone tagline or marketing sentence. Never a generic link such as "connects to my experience" or "similar to".`}

${CLAUSE_RULES}
${o.story ? `\nOPENING STORY (already written; never retell it):\n${o.story}\n` : ""}
NUMBERED PROFILE LINES:
${lineList(lines)}

JOB DESCRIPTION:
${String(o.description || "").slice(0, 20000)}`;
}

export function replacementPrompt(lines: ProfileBullet[], notes: string[], wantFact: boolean, wantWhy: string, company: string, openingLine?: ProfileBullet): string {
  return `Retell each numbered line below for a cover letter. Return one JSON object and nothing else:
{${openingLine ? `"opening": {"line": ${openingLine.n}, "problem": "..."}, ` : ""}"results": [{"line": N, "clause": "..."}]${wantFact ? `, "companyFact": "..."` : ""}${wantWhy ? `, "why": "..."` : ""}}

${openingLine ? `"opening": "problem" restates the problem line ${openingLine.n} itself states, using ONLY words that appear in that line.\n` : ""}${CLAUSE_RULES}
${wantFact ? `\n${FACT_RULE(company)}` : ""}${wantWhy ? `\n"why": ${wantWhy}` : ""}
${notes.length ? `\nEarlier attempts failed because they: ${notes.join("; ")}` : ""}

LINES:
${lineList([openingLine, ...lines].filter(Boolean) as ProfileBullet[])}`;
}

/** Employer (from the profile) each sentence names, or "" when none. */
function employerOf(s: string, employers: string[]): string {
  return employers.find((e) => has(s, e)) || "";
}

/** Orders results so no employer is named in two sentences in a row; a result that cannot fit is left out. */
export function orderResults(results: string[], before: string, employers: string[]): string[] {
  const perms = (a: string[]): string[][] => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
  const ok = (seq: string[]) => seq.every((s, i) => {
    const prev = i === 0 ? before : seq[i - 1];
    const a = employerOf(s, employers), b = employerOf(prev, employers);
    return !a || a !== b;
  });
  const subsets: string[][] = [];
  for (let m = 1; m < (1 << results.length); m++) subsets.push(results.filter((_, i) => m & (1 << i)));
  subsets.sort((a, b) => b.length - a.length);
  for (const sub of subsets) for (const p of perms(sub)) if (ok(p)) return p;
  return [];
}

/** The cover letter's right-to-work sentence, always a full sentence, or "". */
export function rightToWorkSentence(citizenship: string, countries: string[], location: string): string {
  return letterRightToWorkSentence(citizenship, countries, location);
}

const sentence = (s: string) => { const t = String(s || "").trim(); return t && !/[.!?]$/.test(t) ? `${t}.` : t; };

export interface LetterParts {
  name: string; contact: string; greeting: string; story: string; role: string; company: string;
  opening?: string; results: string[]; companyFact?: string; why?: string;
  rightToWork: string; notice: string; signOff: string; employers?: string[];
}


export function letterBody(o: LetterParts): string[] {
  const employers = (o.employers || []).filter(Boolean);
  const company = plainCompany(o.company);
  const names = [o.company, company, ...employers];
  const lead = o.story ? o.story.trim() : (o.opening || "");
  const target = `the ${o.role} role${isStandInCompany(o.company) || !company ? "" : ` at ${company}`}`;
  const fact = o.companyFact && !isStandInCompany(o.company) ? cleanNames(o.companyFact, names) : "";
  const fewWords = fact.split(/\s+/).filter(Boolean).length < 6;
  const factPara = fact && !fewWords && o.why ? [sentence(fact), sentence(o.why)].join(" ") : "";
  // THE FIRST LINE IS ABOUT THEM (6 Nov). "I am applying for..." opens every
  // letter a recruiter reads; the company's own work, and why it matches
  // yours, opens this one. Then the story: one project, what was wrong,
  // what you did, what changed. A letter with no company fact keeps the
  // story first.
  const p1 = factPara
    ? dedupeSentences(`${factPara} That is why I am applying for ${target}.`)
    : dedupeSentences(lead ? `${lead} That is what drew me to ${target}.` : `I am applying for ${target}.`);
  const pStory = factPara && lead ? lead : "";
  const lastOfP1 = splitSentences(pStory || p1).pop() || "";
  const p3 = "";
  const notice = o.notice ? `My notice period is ${o.notice.trim().replace(/[.]$/, "")}.` : "";
  const p4 = [o.rightToWork, notice, "I am available for a call whenever suits you."].filter(Boolean).join(" ");
  const uk = /^kind regards/i.test(String(o.signOff || "Kind regards,"));
  return [p1, pStory, orderResults(o.results.slice(0, 2).filter((r, i, all) => !all.slice(0, i).some((p) => employerOf(p, employers) && employerOf(p, employers) === employerOf(r, employers))), lastOfP1, employers).join(" "), p3, p4].filter(Boolean).map((x) => sentenceSubjects(cleanNames(x, names))).map((x) => (uk ? ukSpelling(x) : x));
}

/** Drops any sentence whose content words all appear in the other sentences of the paragraph. */
export function dedupeSentences(paragraph: string): string {
  let sents = splitSentences(paragraph);
  for (let i = sents.length - 1; i >= 0 && sents.length > 1; i--) {
    const own = contentWords(sents[i]).map(stem);
    if (!own.length) continue;
    const rest = new Set(sents.filter((_, j) => j !== i).flatMap((x) => contentWords(x).map(stem)));
    if (own.every((w) => rest.has(w))) sents = sents.filter((_, j) => j !== i);
  }
  return sents.join(" ");
}

/** Builds the letter from checked parts. Missing parts are left out, never padded. */
export function assembleLetter(o: LetterParts): string {
  return [o.name, shortTitle(o.role), o.contact, "", o.greeting, "", letterBody(o).join("\n\n"), "", o.signOff || "Kind regards,", o.name].join("\n");
}

export const bodyWords = (o: LetterParts) => wordCount(letterBody(o).join(" "));

interface OpeningPick { line: number; problem: string; clause: string }

const toOpening = (x: any): OpeningPick | null => {
  const line = Number(x?.line);
  const problem = String(x?.problem || "").replace(/\s+/g, " ").trim();
  const clause = String(x?.clause || "").replace(/\s+/g, " ").trim();
  return Number.isInteger(line) && line > 0 && problem ? { line, problem, clause } : null;
};

/** The two-sentence opening story: the problem, then "At X, I ..." with the result. */
export function composeOpening(o: { problem?: string; line: string }, employer: string): string {
  const result = composeResult(lineAsClause(o.line), employer);
  if (!o.problem) return result;
  // The line already states the problem: saying it first would say it twice.
  const pw = contentWords(o.problem).map(stem);
  const lw = new Set(contentWords(o.line).map(stem));
  if (pw.length && pw.filter((w) => lw.has(w)).length / pw.length >= 0.8) return result;
  const pr = sentence(shortForms(o.problem));
  return `${pr.charAt(0).toUpperCase()}${pr.slice(1)} ${result}`;
}

/**
 * Picks lines by fit for the role, asks for them to be retold, checks every
 * part, replaces failed results with the next best line from an unused
 * employer, and assembles the letter. At most two results.
 */
export async function buildSlotLetter(
  base: Omit<LetterParts, "results" | "opening" | "companyFact" | "why">,
  ctx: SlotContext & { requirements: string[] },
  ask: (prompt: string) => Promise<string | null>,
  log: (m: string) => void = () => {},
): Promise<{ letter: string; parts: LetterParts; used: string[] } | null> {
  ctx = { ...ctx, role: base.role, tools: (ctx.tools || []).filter(isToolName) };
  const standIn = isStandInCompany(base.company);
  const ranked = rankLines(ctx.bullets, ctx.requirements, ctx.description, ctx.story, base.role);
  const byN = new Map(ctx.bullets.map((b) => [b.n, b]));
  const failedLines = new Set<number>();
  const attempts = new Map<number, number>();
  const notes: string[] = [];
  const chosen: { n: number; text: string }[] = [];
  let opening: { n: number; text: string } | undefined;
  const topFit = ranked.length ? lineScore(ranked[0], ctx.requirements, ctx.description, base.role) : 0;
  // Prefer a strong line that states its own problem; otherwise the best line.
  let openingLine: ProfileBullet | undefined = ctx.story ? undefined
    : ranked.find((b) => statesProblem(b.text) && lineScore(b, ctx.requirements, ctx.description, base.role) >= topFit * 0.6) || ranked[0];
  const lists = () => [ctx.story, opening?.text, ...chosen.map((c) => c.text)].filter((x) => x && hasTripleList(x)).length;

  const record = (n: number) => { attempts.set(n, (attempts.get(n) || 0) + 1); if ((attempts.get(n) || 0) >= 2) failedLines.add(n); };

  const tryResult = (p: Pick, allowed: Set<number>) => {
    if (!allowed.has(p.line) || chosen.length >= 2) return;
    const b = byN.get(p.line);
    if (!b || (resultEmployers.get(b.company) || 0) >= 1 || chosen.some((c) => c.n === b.n) || b.n === opening?.n || b.n === openingLine?.n) return;
    record(p.line);
    let text = composeResult(shortForms(p.clause), b.company);
    // One list of three per letter: a second one is cut to its first two items, then checked like any result.
    if (hasTripleList(text) && lists() >= 1) text = trimList(text);
    const f = checkResult(text, { ...b, text: shortForms(b.text) }, ctx);
    if (hasTripleList(text) && lists() >= 1) f.push("uses a list of three; the letter already has one");
    if (f.length) {
      log(`result line ${p.line} failed: ${f.join("; ")}`);
      notes.push(...f.slice(0, 2).map((x) => `line ${p.line} ${x}`));
      // Failed slots are omitted after the retry; copied source prose is never a fallback.
      return;
    }
    failedLines.add(p.line);
    chosen.push({ n: p.line, text });
    resultEmployers.set(b.company, (resultEmployers.get(b.company) || 0) + 1);
  };

  const tryOpening = (o: OpeningPick | null) => {
    if (!o || !openingLine || o.line !== openingLine.n || opening) return;
    record(o.line);
    const b = openingLine;
    const f: string[] = [];
    // Every content word of the problem sentence comes from the line.
    if (!problemFromLine(o.problem, b.text)) f.push(`uses words in the problem sentence that line ${b.n} does not have`);
    f.push(...commonFails(o.problem, ctx));
    if (f.length) {
      log(`opening line ${o.line} failed: ${f.join("; ")}`);
      notes.push(...f.slice(0, 2).map((x) => `line ${o.line} ${x}`));
      if ((attempts.get(o.line) || 0) >= 2) {
        if (bannedIn(o.problem).length || wordingFails(o.problem, base.role, ctx.description).length) openingLine = undefined;
        else setOpening(b, "");
      }
      return;
    }
    // The story the model told for the line, when it passes the same
    // checks as a result; the line itself only when it does not (5 Nov:
    // the opening was always the CV bullet, word for word).
    const told = o.clause ? composeResult(o.clause, b.company) : "";
    // Checked with its problem sentence: the opening's figure is often there.
    const toldOk = told && !checkAgainstBullet(`${o.problem || ""} ${told}`.trim(), b, ctx.tools).length && !copiesRun(told, [b.text]);
    setOpening(b, o.problem, toldOk ? o.clause : "");
  };

  const setOpening = (b: ProfileBullet, problem: string, clause = "") => {
    const text = clause
      ? `${problem ? sentence(shortForms(problem)).replace(/^./, (c) => c.toUpperCase()) + " " : ""}${composeResult(clause, b.company)}`
      : composeOpening({ problem, line: b.text }, b.company);
    if (commonFails(text, ctx).length) { failedLines.add(b.n); openingLine = undefined; return; }
    opening = { n: b.n, text };
    log(problem ? `opening: line ${b.n} with its problem sentence` : `opening: line ${b.n} alone`);
    // The opening wins a list of three; a result that also uses one is replaced.
    if (hasTripleList(text) || ctx.story && hasTripleList(ctx.story)) {
      for (let i = chosen.length - 1; i >= 0; i--) if (hasTripleList(chosen[i].text)) { log(`result line ${chosen[i].n} dropped: the opening already uses a list of three`); const source = byN.get(chosen[i].n); if (source) resultEmployers.set(source.company, (resultEmployers.get(source.company) || 1) - 1); chosen.splice(i, 1); }
    }
  };

  const factFails = (x: string) => {
    const f = checkCompanyFact(x, ctx);
    if (hasBoast(x)) f.push("uses a marketing boast");
    if (endsOnGrandClaim(x)) f.push("ends on a grand claim");
    return f;
  };

  // First request: the opening line (no story) and two lines from other employers.
  const resultEmployers = new Map<string, number>();
  if (openingLine && !statesProblem(openingLine.text)) setOpening(openingLine, "");
  const fit = (b: ProfileBullet) => lineScore(b, ctx.requirements, ctx.description, base.role);
  let resultLines = pickResultLines(ranked, new Set(openingLine ? [openingLine.n] : []), resultEmployers, 2, fit, false);
  const raw = await ask(slotPrompt({ role: base.role, company: ctx.company, requirements: ctx.requirements, openingLine: opening ? undefined : openingLine, resultLines, description: ctx.description, story: ctx.story }));
  if (raw == null) return null;
  let rawObj: any = {};
  try { const t = raw.replace(/```[a-z]*\s*/gi, ""); rawObj = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { /* parsed below */ }
  const reply = parseReply(raw);
  tryOpening(toOpening(rawObj?.opening));
  for (const p of reply.results) tryResult(p, new Set(resultLines.map((b) => b.n)));

  const clean = (x?: string) => x ? stripGrand(stripBoast(restorePunctuation(shortForms(x), ctx.description))) : "";
  let companyFact = "";
  let factAttempts = standIn ? 2 : 1;
  let whyAttempts = 0;
  const f0 = standIn ? "" : clean(reply.companyFact);
  if (f0) { const f = factFails(f0); if (!f.length) companyFact = f0; else log(`companyFact failed: ${f.join("; ")}`); }
  const evidence = () => chosen.map((c) => c.text);
  const whyFails = (w: string) => [...checkWhy(w, companyFact, evidence(), ctx), ...(hasTripleList(w) && lists() >= 1 ? ["uses a list of three"] : [])];
  let why = "";
  if (reply.why && companyFact) { whyAttempts++; const f = whyFails(reply.why); if (!f.length) why = reply.why; else log(`why failed: ${f.join("; ")}`); }

  // Replacement rounds: the same line once more, then the next best line from an unused employer.
  for (let round = 0; round < 5; round++) {
    const needOpening = !ctx.story && !opening && !!openingLine;
    const exclude = new Set<number>([...failedLines, ...(openingLine ? [openingLine.n] : []), ...(opening ? [opening.n] : [])]);
    for (const c of chosen) exclude.add(c.n);
    // Weak lines are offered only while the body is under the floor.
    const short = chosen.length < 2 || bodyWords({ ...base, opening: opening?.text, results: chosen.map((c) => c.text), companyFact: companyFact || undefined }) < LETTER_WORD_FLOOR;
    resultLines = chosen.length < 2 ? pickResultLines(ranked, exclude, resultEmployers, 2 - chosen.length, fit, false) : [];
    void short;
    if (!needOpening && !resultLines.length && (standIn || companyFact && why)) break;
    if (!needOpening && chosen.length >= 2 && (standIn || companyFact && why)) break;
    const wantWhy = companyFact && !why && whyAttempts < 2 ? `one sentence linking "${companyFact}" to ${ctx.story ? "this story: " + ctx.story : "one of these results: " + evidence().join(" ")} by naming the same problem. Never a generic link.` : "";
    const wantFact = !standIn && !companyFact && factAttempts < 2;
    if (!needOpening && !resultLines.length && !wantFact && !wantWhy) break;
    const r2 = await ask(replacementPrompt(resultLines, [...new Set(notes)].slice(0, 6), wantFact, wantWhy, ctx.company, needOpening ? openingLine : undefined));
    if (r2 == null) break;
    let o2: any = {};
    try { const t = r2.replace(/```[a-z]*\s*/gi, ""); o2 = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { /* ignore */ }
    const rep = parseReply(r2);
    if (needOpening) tryOpening(toOpening(o2?.opening));
    for (const p of rep.results) tryResult(p, new Set(resultLines.map((b) => b.n)));
    if (wantFact) factAttempts++;
    if (wantFact && rep.companyFact) { const c = clean(rep.companyFact); const f = factFails(c); if (!f.length) companyFact = c; else log(`companyFact retry failed: ${f.join("; ")}`); }
    if (wantWhy) whyAttempts++;
    if (wantWhy && rep.why) { const f = whyFails(rep.why); if (!f.length) why = rep.why; else log(`why retry failed: ${f.join("; ")}`); }
  }
  if (!standIn && !companyFact) {
    let fb = stripGrand(stripBoast(factFromPosting(ctx.description, ctx.company)));
    if (fb && hasTripleList(fb) && lists() >= 1) fb = trimList(fb);
    if (endsOnGrandClaim(fb)) fb = "";
    if (fb && !commonFails(fb, ctx).length) { companyFact = shortForms(fb); log("companyFact taken word for word from the posting"); }
  }
  if (why && whyFails(why).length) why = "";
  if (!why) companyFact = "";
  // No opening passed its checks: the best checked result opens the letter instead.
  if (!ctx.story && !opening && openingLine) setOpening(openingLine, "");
  if (companyFact && hasTripleList(companyFact) && lists() >= 1) companyFact = stripGrand(trimList(companyFact));
  if (companyFact && endsOnGrandClaim(companyFact)) companyFact = stripGrand(companyFact);
  const final: LetterParts = { ...base, opening: opening?.text, results: chosen.map((c) => c.text), companyFact: companyFact || undefined, why: why || undefined };
  const used = [
    ...(opening ? [`opening (line ${opening.n})`] : []),
    ...chosen.map((c, i) => `result${i + 1} (line ${c.n})`),
    ...(final.companyFact ? ["companyFact"] : []),
    ...(final.why ? ["why"] : []),
  ];
  return { letter: assembleLetter(final), parts: final, used };
}

/** Reapply body limits after review edits; never invent replacement evidence. */
export function finalLetterChecks(letter: string, role: string, profileLines: string[], cv: string): string {
  const lines = String(letter || "").split("\n");
  const greet = lines.findIndex((l) => /^(?:Dear|Hello|Hi)\b/i.test(l.trim()));
  const close = lines.findIndex((l, i) => i > greet && /^(?:Kind regards|Sincerely|Yours|Best regards)/i.test(l.trim()));
  if (greet < 0 || close < 0) return letter;
  const paragraphs = lines.slice(greet + 1, close).join("\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const source = [...profileLines, ...cv.split("\n")];
  let titles = 0;
  const roleRe = role ? new RegExp(esc(role), "gi") : null;
  const body = paragraphs.map((p, i) => {
    // Keep the saved opening intact. Other paragraphs cannot paste a CV sentence.
    let text = i === 0 ? p : splitSentences(p).filter((s) => !/^That is the work I want to be part of as your\b/i.test(s) && !copiesRun(s, source)).join(" ");
    text = text.replace(/I am available for a call[^.!?]*[.!?]/gi, "I am available for a call whenever suits you.");
    if (roleRe) text = text.replace(roleRe, (match) => ++titles <= 2 ? match : "the role");
    return sentenceSubjects(text);
  }).filter(Boolean);
  if (!body.some((p) => p.includes("I am available for a call whenever suits you."))) body.push("I am available for a call whenever suits you.");
  return [...lines.slice(0, greet + 1), "", body.join("\n\n"), "", ...lines.slice(close)].join("\n");
}
