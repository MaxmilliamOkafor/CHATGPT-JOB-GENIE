import { isExcludedTerm } from "./jobscanFit.ts";
import { composeRecruiterSummary, recruiterSummaryFaults } from "./recruiterSummary.ts";
import { evidencePhraseAppears } from "./documentChecks.ts";
import { canonicalToolNames } from "./cvFinalQuality.ts";
import { handsOnTerm, jobProofFor } from './decemberRules.ts';
import { coreRequirements } from './postingText.ts';
/**
 * THE SUMMARY IS THE LINE THAT DECIDES WHETHER THE REST IS READ.
 *
 * A live run opened a CV with "Manager of Payroll Operations with a strong
 * background in ... operational excellence" above an employment block reading
 * Software Engineer, AI Product Manager, Solutions Architect, Data Analyst.
 * Two faults: a title never held (a parser reads the opener as a claim about
 * the person) and nothing checkable (no scope, no figure, no outcome).
 *
 * This module holds one shape and enforces it:
 *
 *   Background in <the candidate's actual field, in that field's own words>,
 *   with strengths in <two capabilities the EXPERIENCE section evidences>.
 *   <strongest outcome with its figure>; <second outcome with its figure>.
 *
 * It does NOT open with a held job title. On an application to another field a
 * held title announces the wrong profession in the first line a screener reads,
 * and on a pivot it is the least relevant true thing on the page. Naming the
 * field and the strengths says what transfers without claiming a job never held.
 *
 * It decides nothing about facts: the field comes from the employment history,
 * strength terms from the posting's own wording where an experience bullet
 * evidences them, figures verbatim from the bullets. Never a job title, never an
 * employer, place name, total years, self-describing adjective, self-rating,
 * first person, or a comma-separated run of tools.
 *
 * No closing sentence names the target role: the extension's recruiter audit
 * appends one, and two of them read as a draft nobody finished.
 */

export interface SummaryContext {
  /** Website tailoring uses one target-field achievement from the finished CV. */
  jobAppliedFor?: boolean;
  targetCompany?: string;
  educationText?: string[];
  projectText?: string[];
  languageText?: string[];
  excludedTerms?: unknown[];
  /** Titles the employment history actually contains, most relevant first is not required. */
  heldTitles: string[];
  /** Current role title, used when the posting shares no distinctive title words. */
  currentTitle?: string;
  /** The candidate's field in its own words, when the profile states it. */
  field?: string;
  /** The posting's title - never emitted, and never allowed in the summary. */
  targetTitle: string;
  /** Requirement phrases in the posting's own wording. */
  requirements: string[];
  /** Mandatory core block terms rank ahead of frequency elsewhere in the posting. */
  coreRequirementTerms?: string[];
  /** Bullet lines from PROFESSIONAL EXPERIENCE (leading "- " optional). */
  experienceBullets: string[];
  /** Original profile bullets, preferred for outcome prose and verbatim figures. */
  outcomeBullets?: string[];
  outcomeRoles?: { title: string; company?: string; bullets: string[] }[];
  /** Projects and education can support an area; the Skills line is deliberately absent. */
  supportingEvidence?: string[];
  /** Role text used only to recognise relevant work areas, never as candidate evidence. */
  posting?: string;
  /** Employment dates used only to calculate the summary's evidenced year span. */
  roleDates?: Array<{ startDate?: string; endDate?: string; start_date?: string; end_date?: string; dates?: string; title?: string; employmentType?: string }>;
  /** Optional deterministic date for tests and document regeneration. */
  asOf?: string;
  /** Employer names, so they can never appear. */
  employers?: string[];
  /** Place names (city, country, role locations), so they can never appear. */
  places?: string[];
  /**
   * The one track the candidate wants next (extension Settings > Career focus),
   * such as "Machine Learning Engineer". When set, the first sentence presents
   * the candidate on that track; it is printed as a title only when held.
   */
  careerFocus?: string;
}

export const MIN_LEN = 150;
export const MAX_LEN = 220;

/** Adjectives describing the person, self-ratings and stock filler. */
const BANNED_PHRASES = [
  "accomplished",
  "seasoned",
  "passionate",
  "dynamic",
  "results-driven",
  "results driven",
  "highly motivated",
  "proven track record",
  "track record",
  "strong background",
  "solid background",
  "extensive background",
  "operational excellence",
  "detail-oriented",
  "detail oriented",
  "self-starter",
  "team player",
  "hard-working",
  "hardworking",
  "meticulous",
  "expert",
  "world-class",
  "world class",
  "exceptional",
  "best-in-class",
  "highly skilled",
  "strong communicator",
  "strong experience",
  "excellent",
  "seeking",
  "looking for",
  "open to opportunities",
  "harnessed",
  "harnessing",
  "garnered",
  "bolstered",
  "multifaceted",
  "holistic",
  "realm",
  "embarked",
  "cornerstone",
  "tapestry",
  "testament to",
  "underscores",
  "delve",
  "showcasing",
  "fostering",
  "notably",
  "subsequently",
  "thereby",
  "well-versed in",
  "adept at",
  "demonstrated ability to",
  "strong foundation in",
  "uniquely positioned",
  "it is worth noting",
  "this experience has taught me",
  "at the intersection of",
  "in an era of",
  "at the forefront of",
  "commitment to excellence",
  "renowned",
  "industry-leading",
  "nestled",
  "in the heart of",
  "vibrant",
];

const FIRST_PERSON = /\b(i|i'm|i've|my|me|mine|we|our|us)\b/i;
const YEARS_OF_EXPERIENCE =
  /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\+?\s*(\+)?\s*years?\b(?![^.]*\bfrom\b)/i;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A trailing full stop ends a word ("in Dublin."), but a dot inside a token
// does not (".NET", "node.js"), so sentence-final punctuation is allowed while
// dotted technology names stay intact.
const hasWord = (haystack: string, needle: string) =>
  new RegExp(
    `(^|[^a-z0-9+#./])${escapeRe(needle.toLowerCase())}(?=\\.(?![a-z0-9])|[^a-z0-9+#./]|$)`,
    "i",
  ).test(haystack.toLowerCase());


const stripBullet = (line: string) => line.replace(/^\s*[-•*]\s*/, "").trim();

/**
 * An area named in the summary must be shown by experience, projects or
 * education. A few capabilities are shown under another name: Kubernetes
 * through EKS, CI/CD through the pipeline tools.
 */
const AREA_ALIASES: Record<string, RegExp> = {
  kubernetes: /\b(?:kubernetes|eks|aks|gke|k8s|helm)\b/i,
  "ci/cd": /\b(?:ci\/cd|github actions|jenkins|argocd|build pipeline)\b/i,
  apis: /\b(?:apis?|rest|graphql)\b/i,
  api: /\b(?:apis?|rest|graphql)\b/i,
  "regulatory reporting": /\bregulatory (?:data|reporting|submissions?|feeds?)\b/i,
  "credit risk reporting": /\bcredit risk reporting\b/i,
  "platform engineering": /\b(?:terraform|helm|kubernetes|eks|platform)\b/i,
  "developer productivity": /\b(?:developer productivity|deployment|diagnostics|build pipeline)\b/i,
};
export function areaEvidenced(evidence: string, area: string): boolean {
  const term = String(area || "").trim().replace(/[.]+$/, "");
  if (!term) return true;
  const alias = AREA_ALIASES[term.toLowerCase()];
  if (alias && alias.test(evidence)) return true;
  return hasWord(evidence, term) || evidencePhraseAppears(evidence, term);
}

/** Areas a summary's opening names: "in X", "across X", "with X", "Combines hands-on X with Y". */
export function namedAreas(summary: string): string[] {
  const text = String(summary || "");
  const out: string[] = [];
  const split = (raw: string) => raw.split(/\s*,\s*|\s+and\s+/).map((t) => t.replace(/^(?:hands-on|strong|deep|proven)\s+/i, "").replace(/\s+(?:delivery|work|experience)$/i, "").trim()).filter((t) => t && t.split(/\s+/).length <= 4);
  const first = text.split(/(?<!\d)\.(?!\d)/)[0] || "";
  const opening = /,\s+(?:working (?:with|across|on)|across)\s+(.+)$/i.exec(first) || /\byears of experience\s+(?:in|across|with)\s+(.+?)(?:,\s+at\s+|\s+at\s+|$)/i.exec(first) || /\bexperience\s+(?:in|across)\s+(.+?)(?:,\s+at\s+|\s+at\s+|$)/i.exec(first);
  if (opening) out.push(...split(opening[1]));
  for (const m of text.matchAll(/\bCombines\s+(?:hands-on\s+)?(.+?)\s+with\s+([^.]+)\./gi)) out.push(...split(m[1]), ...split(m[2]));
  for (const m of text.matchAll(/\bHands-on experience (?:in|with)\s+([^.]+)\./gi)) out.push(...split(m[1]));
  for (const m of text.matchAll(/\bwith strengths in\s+([^.]+)\./gi)) out.push(...split(m[1]));
  return [...new Set(out)];
}

/** Vague endings that replace a bullet's concrete result. */
export const VAGUE_ENDING = /\b(?:for improved accuracy|improving (?:operational )?efficiency|ensuring compliance|ensuring timely submissions|for better (?:results|outcomes)|significantly improving|improving (?:performance|user satisfaction)|user satisfaction|driving (?:business )?value|enhancing (?:overall )?performance)\b/i;

const NUMBER_WORD = /\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|single|billions?|millions?|daily|every)\b/gi;
/** Every figure and concrete result of the source bullet survives in the reworded sentence. */
export function keepsFigures(sentence: string, source: string): boolean {
  const have = new Set((String(sentence).match(NUMBER_WORD) || []).map((w) => w.toLowerCase()));
  return (String(source).replace(/\s*\([^)]*\)\s*\.?$/, "").match(NUMBER_WORD) || []).every((w) => have.has(w.toLowerCase()));
}

/**
 * Only a role whose title itself says intern or internship is an internship.
 * An employment type guessed by the CV parser ("internship" beside a
 * "Junior Analyst" title) is not enough: that is a regular job.
 */
export function isInternshipRole(role: { title?: string; employmentType?: string } | undefined): boolean {
  return /\bintern(?:ship)?\b/i.test(String(role?.title || ""));
}

/* ------------------------------------------------------------------ *
 * Held title selection
 * ------------------------------------------------------------------ */

const RANK_WORDS = new Set([
  "manager", "senior", "sr", "lead", "principal", "director", "officer",
  "analyst", "engineer", "coordinator", "junior", "jr", "staff", "head", "chief",
]);

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !["and", "the", "for", "of", "with"].includes(t) && !RANK_WORDS.has(t));

/** The held title closest to the posting's title. Never the posting's own title. */
export function pickHeldTitle(heldTitles: string[], targetTitle: string, currentTitle?: string): string {
  const held = heldTitles.map((t) => (t || "").trim()).filter(Boolean);
  if (!held.length) return "";
  const current = (currentTitle || "").trim();
  const target = new Set(tokens(targetTitle || ""));
  let best = current && held.some((title) => title.toLowerCase() === current.toLowerCase()) ? current : held[0];
  let bestScore = 0;
  for (const title of held) {
    const overlap = tokens(title).filter((t) => target.has(t)).length;
    // Ties resolve to the earliest listed title (most recent role first in profile).
    if (overlap > bestScore) {
      bestScore = overlap;
      best = title;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * The field, in the field's own words
 * ------------------------------------------------------------------ */

/**
 * A rank word is not a field, but it does tell you what the work is called:
 * an engineer works in engineering, an analyst in analysis. The held title is
 * used only to name the field; it is never printed as a title claim.
 */
const RANK_TO_FIELD: Record<string, string> = {
  engineer: "engineering",
  engineering: "engineering",
  developer: "development",
  architect: "architecture",
  analyst: "analysis",
  analytics: "analytics",
  scientist: "science",
  manager: "management",
  management: "management",
  lead: "leadership",
  leader: "leadership",
  director: "leadership",
  head: "leadership",
  principal: "practice",
  officer: "operations",
  coordinator: "coordination",
  administrator: "administration",
  consultant: "consulting",
  designer: "design",
  specialist: "practice",
  technician: "technical operations",
  operator: "operations",
  associate: "practice",
};

const FIELD_STOPWORDS = new Set(["senior", "sr", "junior", "jr", "staff", "chief", "of", "the", "and", "a", "an", "at"]);

/**
 * The candidate's field, in that field's own words: "Data Analyst" becomes
 * "data analysis", "Software Engineer" becomes "software engineering",
 * "AI Product Manager" becomes "AI product management". A profile that states
 * its own field wins outright.
 */
export function deriveField(heldTitles: string[], targetTitle = "", currentTitle?: string, stated?: string): string {
  const explicit = (stated || "").trim();
  if (explicit) return explicit;
  const source = pickHeldTitle(heldTitles, targetTitle, currentTitle) || (currentTitle || "").trim();
  if (!source) return "";
  const words = source
    .replace(/[,/|()]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .filter((w) => !FIELD_STOPWORDS.has(w.toLowerCase()));
  if (!words.length) return "";
  const rendered: string[] = [];
  for (const word of words) {
    const noun = RANK_TO_FIELD[word.toLowerCase()];
    // Acronyms keep their case; everything else reads as prose.
    const plain = word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase();
    rendered.push(noun ?? plain);
  }
  return rendered.join(" ").replace(/\s+/g, " ").trim();
}



/* ------------------------------------------------------------------ *
 * Career focus: one track, never a second identity (12 Nov)
 * ------------------------------------------------------------------ */

/** The focus as supplied, tidied; empty when absent or not a title-like phrase. */
export function cleanCareerFocus(raw: unknown): string {
  const text = String(raw ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/[^A-Za-z0-9 &/+#.()'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return /[A-Za-z]{2}/.test(text) ? text : "";
}

/** The held title the focus names, when the work history contains it. */
export function heldFocusTitle(focus: string, heldTitles: string[]): string {
  const f = cleanCareerFocus(focus).toLowerCase();
  if (!f) return "";
  return heldTitles.map((t) => (t || "").trim()).find((t) => t.toLowerCase() === f) || "";
}

/**
 * The opening words for a focused summary: the held title when the work
 * history contains it, otherwise "Focused on <the track in its own words>",
 * which presents the track without claiming a title never held.
 */
export function focusOpener(focus: string, heldTitles: string[]): string {
  const f = cleanCareerFocus(focus);
  if (!f) return "";
  const held = heldFocusTitle(f, heldTitles);
  if (held) return held;
  const field = deriveField([f.replace(/\([^)]*\)/g, " ")], f);
  return field ? `Focused on ${field}` : "";
}

/** Fields of the other held roles, most related to the focus first, as support. */
function supportFields(focus: string, heldTitles: string[]): string[] {
  const want = new Set(tokens(focus));
  const held = [...new Set(heldTitles.map((t) => (t || "").trim()).filter(Boolean))];
  const ranked = held
    .map((t, i) => ({ t, i, fit: tokens(t).filter((w) => want.has(w)).length }))
    .sort((a, b) => b.fit - a.fit || a.i - b.i);
  const fieldOf = (t: string) => deriveField([t], t);
  const focusField = fieldOf(focus).toLowerCase();
  const out: string[] = [];
  for (const { t } of ranked) {
    const f = fieldOf(t);
    if (!f || f.toLowerCase() === focusField || out.some((o) => o.toLowerCase() === f.toLowerCase())) continue;
    out.push(f);
    if (out.length === 2) break;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Scope clause
 * ------------------------------------------------------------------ */

/**
 * Requirements the EXPERIENCE bullets evidence, in the posting's wording.
 * A term that lives only in the skills section is a word on a page, so only
 * bullet text counts here.
 */
// A trait or a quality is not a strength to lead with: "Background in
// software engineering, with strengths in ISO 27001 and accuracy"
// (AlphaSense, 2 Nov). The posting's soft skills stay in the bullets
// that show them.
const NOT_A_STRENGTH = /^(?:accuracy|accurate|quality|efficiency|reliability|consistency|speed|detail|attention to detail|detail[- ]oriented|accountability|ownership|integrity|excellence|impact|results?|results[- ]oriented|performance|success|growth|initiative|proactive|self[- ]starter|independent|adaptability|flexibility|creativity|innovation|empathy|communication|communication skills|collaboration|teamwork|problem[- ]solving|critical thinking|time management|prioriti[sz]ation|multitasking|policy|policies|standards|process|processes)$/i;

export function evidencedRequirements(requirements: string[], experienceBullets: string[], limit = 3): string[] {
  const body = experienceBullets.map(stripBullet).join("\n").toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of requirements) {
    const term = (raw || "").trim();
    // Under three letters a "term" is a verb or abbreviation (go, do), not a scope.
    if (!term || term.length < 3 || term.length > 40) continue;
    if (NOT_A_STRENGTH.test(term)) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    if (!hasWord(body, term) && !evidencePhraseAppears(body, term)) continue;
    seen.add(key);
    out.push(term.length > 3 && term === term.toUpperCase() ? term : term.toLowerCase());
    if (out.length >= limit) break;
  }
  return out;
}

const joinScope = (terms: string[]) =>
  terms.length <= 1 ? terms.join("") : `${terms.slice(0, -1).join(", ")} and ${terms[terms.length - 1]}`;

/* ------------------------------------------------------------------ *
 * Outcomes
 * ------------------------------------------------------------------ */

const BEFORE_AFTER = /\bfrom\s+[^,;.]*?\d[^,;.]*?\bto\b[^,;.]*/i;
const BEFORE_AFTER_WORDS =
  /\bfrom\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty)\b[^,;.]*?\bto\b[^,;.]*/i;
const ANY_BEFORE_AFTER = /\bfrom\b[^.]*\bto\b/i;
const MAGNITUDE = /(?:[$£€]\s?\d|\b(?:GBP|EUR|USD)\s?\d|\d+(?:\.\d+)?\s?(?:bn|billion|m\b|million|k\b|thousand|tb|pb))/i;
const PERCENT = /\d+(?:\.\d+)?\s?%|\bper\s?cent\b/i;
const COUNT = /\b(?:\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty)\b/i;

export type OutcomeRank = 0 | 1 | 2 | 3 | 4;

/** 4 = before/after, 3 = magnitude, 2 = percentage, 1 = plain count, 0 = no figure. */
export function rankOutcome(line: string): OutcomeRank {
  const s = stripBullet(line);
  if (BEFORE_AFTER.test(s) || BEFORE_AFTER_WORDS.test(s)) return 4;
  if (MAGNITUDE.test(s)) return 3;
  if (PERCENT.test(s)) return 2;
  if (COUNT.test(s)) return 1;
  return 0;
}

/** Shortest clause of the bullet that still carries its figure, words unchanged. */
export function outcomeClause(line: string): string {
  const s = stripBullet(line).replace(/[.;]+\s*$/, "");
  const figure = (t: string) => rankOutcome(t) > 0;
  // Prefer the sentence/segment holding the figure, never splitting a decimal.
  const segments = s.split(/(?<!\d)[.;](?!\d)\s+/).map((seg) => seg.trim()).filter(Boolean);
  const withFigure = ANY_BEFORE_AFTER.test(s) ? s : (segments.find(figure) || s);
  let clause = withFigure;
  if (clause.length > 110 && !ANY_BEFORE_AFTER.test(clause)) {
    const commaParts = clause.split(/,\s+/);
    for (let i = commaParts.length; i > 0; i--) {
      const candidate = commaParts.slice(0, i).join(", ");
      if (figure(candidate) && candidate.length <= 110) {
        clause = candidate;
        break;
      }
    }
  }
  return clause.trim();
}

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const upperFirst = (s: string) => (/^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s);

const ACTION_OPENING = /^(?:served|authored|gave|brought|ended|enabled|achieved|automated|built|created|cut|delivered|designed|developed|directed|drove|enabled|established|generated|implemented|improved|increased|launched|led|managed|migrated|optimised|reduced|replaced|resolved|scaled|streamlined|transformed|saved|supported|owned|rebuilt|re-engineered|processed|maintained|deployed|introduced|trained|coached|mentored|presented|negotiated|standardised|consolidated|conducted|analysed|analyzed|grew|expanded|recovered|halved|doubled|tripled)\b/i;
const FRAGMENT_OPENING = /^[^,.;]{2,50},\s+(?:cutting|reducing|increasing|improving|replacing|saving|delivering|supporting|processing)\b/i;
const FINITE_PARTICIPLE: Record<string, string> = {
  cutting: "Cut",
  reducing: "Reduced",
  increasing: "Increased",
  improving: "Improved",
  replacing: "Replaced",
  saving: "Saved",
  delivering: "Delivered",
  supporting: "Supported",
  processing: "Processed",
};

const finiteOpening = (clause: string) => clause.replace(
  /^(cutting|reducing|increasing|improving|replacing|saving|delivering|supporting|processing)\b/i,
  (word) => FINITE_PARTICIPLE[word.toLowerCase()] || word,
);

/** Outcome prose must open with a finite action verb, never a noun-plus-participle fragment. */
export function isGrammaticalOutcome(clause: string): boolean {
  const text = stripBullet(clause);
  return ACTION_OPENING.test(text);
}

/**
 * A shortened clause ends where the sentence breaks naturally: at its end,
 * a comma or semicolon, or before "by", "so", "which", "rather than" and
 * the like. "by rebuilding the PySpark" taken from "by rebuilding the
 * PySpark and Presto pipeline" (5 Nov) ended inside a list of names.
 */
const NATURAL_NEXT = /^(?:\s*$|\s*[,;.:)]|\s+(?:by|so|which|rather|in order|allowing|enabling|meaning|making|while|before|after|across|for|with|using|through|from|to|at|on|in)\b)/i;
export function endsAtNaturalBreak(original: string, cut: string): boolean {
  const o = String(original || "").trim(), c = String(cut || "").trim().replace(/[,;.]+$/, "");
  const at = o.indexOf(c);
  if (at === -1 || !c) return true;
  return NATURAL_NEXT.test(o.slice(at + c.length));
}

/** Trims a clause at its own comma boundaries, never dropping the figure, never mid-list. */
export function shortenClause(clause: string, maxLen: number): string {
  const out = shortenClauseAtBoundaries(clause, maxLen);
  if (endsAtNaturalBreak(clause, out) && (!ANY_BEFORE_AFTER.test(clause) || ANY_BEFORE_AFTER.test(out))) return out;
  // Back to the last natural break before the cut that keeps the figure,
  // else the whole clause: a longer line beats a broken one.
  const text = clause.trim().replace(/\s*\([^)]*\)\s*$/, "");
  const words = text.trim().split(/\s+/);
  for (let n = words.length - 1; n >= 4; n--) {
    const candidate = words.slice(0, n).join(" ").replace(/[,;]+$/, "");
    if (text.startsWith(candidate) && endsAtNaturalBreak(text, candidate) && rankOutcome(candidate) > 0 && (!ANY_BEFORE_AFTER.test(clause) || ANY_BEFORE_AFTER.test(candidate))) return candidate;
  }
  return text;
}

function shortenClauseAtBoundaries(clause: string, maxLen: number): string {
  let text = clause.trim().replace(/\s*\([^)]*\)\s*$/, "");
  if (!rankOutcome(text) && text.length > maxLen) {
    const prefix = text.split(/,\s+/)[0];
    if (isGrammaticalOutcome(prefix)) return prefix;
  }
  if (text.length <= maxLen) return text;
  // An explanatory tail states why the change mattered; the figure states what
  // changed. When the clause is over budget the tail goes first, and only if the
  // figure survives without it.
  const tail = text.search(/\s+(so that|so the|so it|rather than|which meant|in order to|allowing|enabling|meaning)\s+/i);
  if (tail > 20) {
    const trimmed = text.slice(0, tail).replace(/[,;:\-]+$/, "").trim();
    if (rankOutcome(trimmed) > 0) text = trimmed;
  }
  if (text.length <= maxLen) return text;
  // Keep a finite opening verb while compressing a comma-participle outcome:
  // "Rebuilt the pipeline, reducing the run..." becomes
  // "Rebuilt the pipeline and reduced the run..." rather than the fragment
  // "Impression reporting, reducing...".
  const coordinated = text.replace(
    /,\s+(cutting|reducing|increasing|improving|replacing|saving|delivering|supporting|processing)\b/i,
    (_match, word: string) => ` and ${(FINITE_PARTICIPLE[word.toLowerCase()] || word).toLowerCase()}`,
  );
  if (coordinated !== text && rankOutcome(coordinated) > 0) {
    let grammatical = coordinated;
    const coordinatedParts = grammatical.split(/,\s+/);
    while (coordinatedParts.length > 1 && grammatical.length > maxLen + 40) {
      coordinatedParts.pop();
      const candidate = coordinatedParts.join(", ").trim();
      if (rankOutcome(candidate) > 0) grammatical = candidate;
    }
    if (grammatical.length <= maxLen) return grammatical;
  }
  const transitions = [...text.matchAll(/\b(?:cutting|reducing|increasing|improving|replacing|saving|delivering|supporting|processing)\s+[^,;]*\bfrom\b[^,;]*\bto\b[^,;]*/gi)];
  const transition = transitions.at(-1);
  if (transition) {
    const candidate = finiteOpening(transition[0].replace(/[,;:\-]+$/, ""));
    if (candidate.length <= maxLen && isGrammaticalOutcome(candidate)) return candidate;
  }
  const parts = text.split(/,\s+/);
  // Prefer the longest leading run that keeps the figure.
  for (let i = parts.length - 1; i > 0; i--) {
    const candidate = parts.slice(0, i).join(", ");
    if (rankOutcome(candidate) > 0 && candidate.length <= maxLen) return candidate;
  }
  // The figure may sit after a long lead-in ("Rebuilt the ... pipeline ...,
  // reducing the run from six hours to under one"), so no prefix fits. Fall
  // back to the longest comma-window, at any position, that carries it.
  for (let len = parts.length; len > 0; len--) {
    for (let start = 0; start + len <= parts.length; start++) {
      const candidate = parts.slice(start, start + len).join(", ");
      if (rankOutcome(candidate) > 0 && candidate.length <= maxLen) {
        // Budget left over and the window starts mid-clause: reclaim the tail
        // of the lead-in, word by word, so context is not needlessly dropped.
        let best = candidate;
        if (start > 0) {
          const leadWords = parts[start - 1].split(/\s+/);
          for (let k = 1; k <= leadWords.length; k++) {
            const wider = `${leadWords.slice(-k).join(" ")}, ${candidate}`;
            if (wider.length <= maxLen) best = wider;
            else break;
          }
          // A fragment opening on a conjunction or preposition reads as an editing error.
          best = best.replace(/^(and|the|a|an|of|to|for|behind|across|through|with|over|under|before|after|into|on|in|at|by)\s+/i, "");
        }
        const cleanCandidate = finiteOpening(candidate);
        if (isGrammaticalOutcome(cleanCandidate)) return cleanCandidate;
        const cleanBest = finiteOpening(best);
        if (isGrammaticalOutcome(cleanBest)) return cleanBest;
      }
    }
  }
  // No comma boundary fits. Trim trailing words AFTER the figure, so every
  // figure survives verbatim and only the explanatory tail goes. A trim that
  // would leave a dangling conjunction or preposition ("Power BI and") is
  // rejected rather than shipped.
  const DANGLING = /\s+(and|or|with|to|the|a|an|of|for|in|on|at|by|from|so|that|than|into|as|before|after|using|across|through)$/i;
  const words = text.split(/\s+/);
  for (let end = words.length - 1; end > 3; end--) {
    let candidate = words.slice(0, end).join(" ").replace(/[,;:\-]+$/, "");
    while (DANGLING.test(candidate)) candidate = candidate.replace(DANGLING, "");
    if (candidate.length > maxLen) continue;
    if (rankOutcome(candidate) > 0 && candidate.length > 12) return candidate;
  }

  // The figure sits behind a long lead-in with no comma to cut at. Start the
  // clause at the verb that carries the change ("cutting the overnight run from
  // six hours to under one") - readable, and every figure intact.
  // Nearest participle to the figure first: an earlier one is usually a noun
  // ("impression reporting reducing...") and reads as an editing error.
  for (let start = words.length - 3; start >= 1; start--) {
    const first = words[start].toLowerCase().replace(/[^a-z]/g, "");
    if (!/(ing|ed)$/.test(first) || first.length < 4) continue;
    for (let end = words.length; end > start + 2; end--) {
      let candidate = words.slice(start, end).join(" ").replace(/[,;:\-]+$/, "");
      while (DANGLING.test(candidate)) candidate = candidate.replace(DANGLING, "");
      if (candidate.length > maxLen) continue;
      candidate = finiteOpening(candidate);
      if (rankOutcome(candidate) > 0 && (!ANY_BEFORE_AFTER.test(clause) || ANY_BEFORE_AFTER.test(candidate)) && candidate.length > 12 && isGrammaticalOutcome(candidate)) return candidate;
    }
  }

  // Nothing legible fits: keep the figure and the full clause. A figure is never
  // dropped or cut to make a sentence shorter.
  return text;
}


/**
 * The two strongest quantified bullets, no repeats.
 *
 * Ranked by a before-and-after, then a magnitude, then a percentage, then a
 * count - but an outcome the posting cares about is chosen over the biggest
 * number on the CV: a coaching posting is better served by "trained 24 analysts
 * across two offices" than by a batch job going from six hours to one.
 */
/** Posting responsibilities for summary ranking only, not the ATS denominator. */
export function summaryRequirements(requirements: string[], posting: string): string[] {
  const responsibilities = ["client", "pre-sales", "workshop", "handover", "stakeholder", "delivery", "presentation", "consulting"];
  const core = coreRequirements(posting);
  return [...new Set([...requirements, ...responsibilities.filter((term) => evidencePhraseAppears(posting, term))])].filter(handsOnTerm)
    .sort((a, b) => Number(evidencePhraseAppears(core, b)) - Number(evidencePhraseAppears(core, a)));
}

export function pickOutcomes(experienceBullets: string[], requirements: string[] = [], roles: { title: string; bullets: string[] }[] = [], targetTitle = ""): string[] {
  const wanted = requirements.map((r) => (r || "").trim()).filter((r) => r.length > 2);
  const relevance = (line: string) => wanted.filter((r) => hasWord(line, r) || evidencePhraseAppears(line, r)).length;
  const roleRank = (line: string) => {
    const index = roles.findIndex((r) => r.bullets.some((b) => stripBullet(b) === stripBullet(line)));
    if (index < 0) return { fit: 0, recent: roles.length };
    const words = new Set(tokens(targetTitle));
    return { fit: tokens(roles[index].title).filter((w) => words.has(w) || (/consult|architect/.test(w) && [...words].some((x) => /consult|solution|architect/.test(x)))).length, recent: index };
  };
  const scored = experienceBullets
    .map((line, index) => ({
      clause: outcomeClause(line.replace(/\s*\([^)]*\)\s*$/, "")),
      rank: rankOutcome(line),
      relevant: relevance(line),
      index,
      role: roleRank(line),
    }))
    .filter((c) => (c.rank > 0 || c.relevant > 0 || c.role.fit > 0) && c.clause.length > 12 && isGrammaticalOutcome(c.clause))
    .sort((a, b) => (b.relevant - a.relevant) || (b.role.fit - a.role.fit) || (a.role.recent - b.role.recent) || (b.rank - a.rank) || (a.index - b.index));
  const out: string[] = [];
  for (const candidate of scored) {
    if (out.some((o) => o.toLowerCase() === candidate.clause.toLowerCase())) continue;
    out.push(candidate.clause);
    if (out.length === 2) break;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

export function findViolations(summary: string, ctx: SummaryContext): string[] {
  const text = (summary || "").trim();
  const problems: string[] = [];
  if (!text) return ["empty"];
  if (ctx.jobAppliedFor) return recruiterSummaryFaults(text);

  if (!ctx.jobAppliedFor && text.length > MAX_LEN) problems.push(`over ${MAX_LEN} characters`);
  if (!ctx.jobAppliedFor && text.length < MIN_LEN) problems.push(`under ${MIN_LEN} characters`);
  if (FIRST_PERSON.test(text)) problems.push("first person");
  // Years belong at the employers, never in or with a tool or area.
  if (/\b\d+\+?\s+years(?: of)?(?: experience)?\s+(?:in|with)\s+\S/i.test(text)) problems.push("years claimed in a tool or area");
  if (!ctx.jobAppliedFor && YEARS_OF_EXPERIENCE.test(text)) problems.push("total years of experience");

  for (const phrase of BANNED_PHRASES) {
    if (hasWord(text, phrase)) problems.push(`banned phrase: ${phrase}`);
  }
  if (!ctx.jobAppliedFor) for (const employer of ctx.employers || []) {
    if (employer && employer.length > 2 && hasWord(text, employer)) problems.push(`employer name: ${employer}`);
  }
  for (const place of ctx.places || []) {
    if (place && place.length > 2 && hasWord(text, place)) problems.push(`place name: ${place}`);
  }

  // The summary describes the person by field, never by a job title. A title in
  // the first line a screener reads is a claim about the profession, and on an
  // application to another field it is the wrong one.
  const sentencesAll = text.split(/(?<!\d)\.(?!\d)/).map((s) => s.trim()).filter(Boolean);
  const firstSentence = sentencesAll[0] || "";
  const focus = ctx.jobAppliedFor ? "" : cleanCareerFocus(ctx.careerFocus);
  const focusHeld = focus ? heldFocusTitle(focus, ctx.heldTitles) : "";
  if (ctx.jobAppliedFor) {
    // The application summary may name a held role, evidenced years and the
    // candidate's own employers. Its exact deterministic shape is checked below.
  } else if (focus) {
    // With a career focus the first sentence presents that track; "Background
    // in ..." describes a second identity and is never the opener.
    if (/^background in\b/i.test(text)) problems.push("opens with \"Background in\" despite a career focus");
    const opener = focusOpener(focus, ctx.heldTitles);
    if (opener && !text.toLowerCase().startsWith(opener.toLowerCase())) problems.push("does not open with the career focus");
  } else if (!/^background in\s+\S/i.test(text)) problems.push("does not open with the field");
  const held = ctx.heldTitles.filter(Boolean);
  if (!ctx.jobAppliedFor) for (const title of held) {
    if (focusHeld && title.toLowerCase() === focusHeld.toLowerCase()) continue;
    if (title.length > 2 && hasWord(firstSentence, title)) problems.push(`job title claimed: ${title}`);
  }
  // A focus title never held is never printed as a title.
  if (focus && !focusHeld && hasWord(text, focus)) problems.push(`career focus claimed as a title: ${focus}`);
  const targetIsHeldFocus = !!focusHeld && focusHeld.toLowerCase() === (ctx.targetTitle || "").trim().toLowerCase();
  if (!ctx.jobAppliedFor && !targetIsHeldFocus && ctx.targetTitle && ctx.targetTitle.trim().length > 2 && hasWord(text, ctx.targetTitle)) {
    problems.push("states the posting's title");
  }
  // A comma-separated run of short noun phrases is a skills list, not a summary.
  if (!ctx.jobAppliedFor && /(?:[A-Za-z0-9+#.\-]+(?:\s+[A-Za-z0-9+#.\-]+)?,\s+){2,}/.test(firstSentence)) {
    problems.push("comma-separated skill run");
  }


  // Two outcomes joined with a semicolon, both carrying a figure.
  const sentences = text.split(/(?<!\d)\.(?!\d)/).map((s) => s.trim()).filter(Boolean);
  const outcomeSentence = sentences[sentences.length - 1] || "";
  if (ctx.jobAppliedFor) {
    const normal = (s: string) => canonicalToolNames(stripBullet(s)).replace(/[.]+$/, "").trim();
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words < 60) problems.push(words < 55 ? "under 55 words" : "under 60 words");
    if (words > 90) problems.push("over 90 words");
    if (sentences.length < 3 || sentences.length > 4) problems.push("not 3 to 4 sentences");
    const built = buildJobSummary(ctx);
    if (text !== built) problems.push("does not use the closest evidenced field and CV achievements");
    const evidence = [...ctx.experienceBullets, ...(ctx.outcomeBullets || []), ...(ctx.supportingEvidence || [])].join("\n");
    const sourceEvidence = [...(ctx.outcomeBullets?.length ? ctx.outcomeBullets : ctx.experienceBullets), ...(ctx.supportingEvidence || [])].join("\n");
    for (const area of namedAreas(text)) {
      if (!areaEvidenced(sourceEvidence, area)) problems.push(`area not evidenced outside Skills: ${area}`);
    }
    void evidence;
    if (VAGUE_ENDING.test(text)) problems.push("vague ending replaces a concrete result");
    const sources = (ctx.outcomeBullets?.length ? ctx.outcomeBullets : ctx.experienceBullets).map(stripBullet);
    for (const sentence of sentences.slice(1)) {
      const words = new Set(tokens(sentence));
      const best = sources.map((b) => ({ b, overlap: tokens(b).filter((w) => words.has(w)).length / Math.max(1, tokens(sentence).length) }))
        .sort((a, b) => b.overlap - a.overlap)[0];
      if (best && best.overlap >= 0.5 && !keepsFigures(sentence, best.b)) { problems.push("achievement lost a figure from its bullet"); break; }
    }
    const openings = sentences.map((sentence) => sentence.split(/\s+/).slice(0, 3).join(" ").toLowerCase());
    if (new Set(openings).size !== openings.length) problems.push("repeated sentence opening");
    return problems;
  }
  if (!outcomeSentence.includes(";")) problems.push("outcomes not joined with a semicolon");
  const halves = outcomeSentence.split(";").map((h) => h.trim()).filter(Boolean);
  if (halves.length < 2 || halves.some((h) => rankOutcome(h) === 0 && !ctx.experienceBullets.some((b) => evidencePhraseAppears(b, h)))) problems.push("fewer than two figures");
  if (halves.some((h) => !isGrammaticalOutcome(h))) problems.push("ungrammatical outcome clause");
  if (sentences.length > 2) problems.push("more than two sentences");

  return problems;
}

/* ------------------------------------------------------------------ *
 * Construction
 * ------------------------------------------------------------------ */

/** Builds the required shape from the profile and posting. Empty when no figure exists. */
export function buildSummary(ctx: SummaryContext): string {
  if (ctx.jobAppliedFor) return buildJobSummary(ctx);
  const focus = cleanCareerFocus(ctx.careerFocus);
  const opener = focus ? focusOpener(focus, ctx.heldTitles) : "";
  const field = deriveField(ctx.heldTitles, ctx.targetTitle, ctx.currentTitle, ctx.field);
  // With a focus, the outcomes come from the roles that back that track first.
  const outcomes = pickOutcomes(
    ctx.outcomeBullets?.length ? ctx.outcomeBullets : ctx.experienceBullets,
    ctx.requirements,
    ctx.outcomeRoles,
    opener ? focus : ctx.targetTitle,
  );
  if ((!field && !opener) || outcomes.length === 0) return "";
  const support = opener ? supportFields(focus, ctx.heldTitles) : [];
  // supportCount: how many supporting fields a focused lead names when it
  // has no strengths clause (two, then one, then none to fit the length).
  const leadFor = (terms: string[], supportCount = 2): string => {
    if (opener) {
      const joiner = opener.startsWith("Focused on ") ? ", " : " ";
      if (terms.length >= 2) return `${opener}${joiner}with strengths in ${lowerFirst(terms[0])} and ${lowerFirst(terms[1])}.`;
      const backing = support.slice(0, supportCount);
      if (backing.length) return `${opener}${joiner}backed by work in ${joinScope(backing)}.`;
      return `${opener}.`;
    }
    return terms.length >= 2
      ? `Background in ${field}, with strengths in ${lowerFirst(terms[0])} and ${lowerFirst(terms[1])}.`
      : `Background in ${field}.`;
  };

  // Strength terms must be in the posting's wording and evidenced by an
  // experience bullet, never by the skills list alone. Fewer than two qualifying
  // and the clause is omitted rather than padded.
  const scopeTerms = evidencedRequirements(ctx.requirements, ctx.experienceBullets, 2);

  const assemble = (terms: string[], clauseBudget: number, supportCount = 2) => {
    const shortened = outcomes.map((c) => shortenClause(c, clauseBudget));
    const outcomeSentence =
      shortened.length >= 2 ? `${upperFirst(shortened[0])}; ${lowerFirst(shortened[1])}.` : `${upperFirst(shortened[0])}.`;
    const lead = leadFor(terms, supportCount);
    return `${lead} ${outcomeSentence}`.replace(/\s+/g, " ").trim();
  };


  // Trim in this order and never touch a figure: the outcome clauses at their
  // own comma boundaries, then the strengths clause.
  const attempts: string[] = [
    assemble(scopeTerms, 110),
    assemble(scopeTerms, 85),
    assemble(scopeTerms, 65),
    assemble([], 110),
    assemble([], 85),
    assemble([], 65),
    // A focused lead names fewer supporting fields before any figure is cut.
    ...(opener ? [assemble([], 110, 1), assemble([], 85, 1), assemble([], 65, 1), assemble([], 85, 0), assemble([], 65, 0)] : []),
  ];
  const fits = attempts.find((t) => t.length >= MIN_LEN && t.length <= MAX_LEN);
  if (fits) return fits;
  const underMax = attempts.filter((t) => t.length <= MAX_LEN);
  if (underMax.length) {
    const longest = underMax.sort((a, b) => b.length - a.length)[0];
    if (longest.length < MIN_LEN && outcomes.length >= 2) {
      const first = outcomes[0].replace(
        /,\s+(cutting|reducing|increasing|improving|replacing|saving|delivering|supporting|processing)\b/i,
        (_match, word: string) => ` and ${(FINITE_PARTICIPLE[word.toLowerCase()] || word).toLowerCase()}`,
      ).split(/,\s+/)[0];
      const expanded = `${leadFor([])} ${upperFirst(first)}; ${lowerFirst(shortenClause(outcomes[1], 85))}.`;
      if (expanded.length >= MIN_LEN && expanded.length <= MAX_LEN && findViolations(expanded, ctx).length === 0) {
        return expanded;
      }
    }
    return longest;
  }
  return attempts[attempts.length - 1];
}

const MONTH_NUMBER: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function datePoint(raw: unknown): number | null {
  const text = String(raw || "").trim();
  if (!text || /present|current/i.test(text)) return null;
  let match = /(?:^|\D)((?:19|20)\d{2})[-\/](\d{1,2})(?:\D|$)/.exec(text);
  if (match) return Date.UTC(Number(match[1]), Number(match[2]) - 1, 1);
  match = /(?:^|\D)(\d{1,2})[-\/]((?:19|20)\d{2})(?:\D|$)/.exec(text);
  if (match) return Date.UTC(Number(match[2]), Number(match[1]) - 1, 1);
  const month = /(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+((?:19|20)\d{2})/i.exec(text);
  if (month) return Date.UTC(Number(month[2]), MONTH_NUMBER[month[1].toLowerCase()], 1);
  const year = /(?:^|\D)((?:19|20)\d{2})(?:\D|$)/.exec(text);
  return year ? Date.UTC(Number(year[1]), 0, 1) : null;
}

/** Complete years spanned by the CV's own dates; no profile total is inferred. */
export function yearsFromRoleDates(roles: SummaryContext["roleDates"] = [], asOf?: string, posting = ""): number | null {
  const countInternships = /\bintern(?:ship)?s?\b[^.]{0,40}\bexperience\b|\bexperience\b[^.]{0,40}\bintern(?:ship)?s?\b/i.test(posting);
  const counted = (roles || []).filter((role) => countInternships || !isInternshipRole(role));
  roles = counted.length ? counted : roles;
  const starts: number[] = [];
  const ends: number[] = [];
  let hasCurrentRole = false;
  const fallbackEnd = datePoint(asOf) ?? Date.now();
  for (const role of roles || []) {
    const range = String(role?.dates || "");
    const rangeStart = range.split(/\s+(?:to|-)\s+/i)[0];
    const rangeEnd = range.split(/\s+(?:to|-)\s+/i)[1];
    const start = datePoint(role?.startDate || role?.start_date || rangeStart);
    const rawEnd = role?.endDate || role?.end_date || rangeEnd || "";
    const current = /present|current/i.test(String(rawEnd)) || !String(rawEnd).trim();
    const end = current ? fallbackEnd : datePoint(rawEnd);
    if (current) hasCurrentRole = true;
    if (start !== null) starts.push(start);
    if (end !== null) ends.push(end);
  }
  if (!starts.length || !ends.length) return null;
  const start = Math.min(...starts);
  const end = Math.max(...ends, ...(hasCurrentRole ? [fallbackEnd] : []));
  if (end <= start) return null;
  return Math.max(0, Math.floor((end - start) / (365.2425 * 24 * 60 * 60 * 1000)));
}

/**
 * The years sit at the employers; the areas and tools are what the work used.
 * "9+ years of experience in Kubernetes" would claim nine years of Kubernetes.
 */
function applicationOpener(ctx: SummaryContext, strengths: string[], verb = "working with"): string {
  const role = pickHeldTitle(ctx.heldTitles, ctx.targetTitle, ctx.currentTitle);
  const years = yearsFromRoleDates(ctx.roleDates, ctx.asOf, ctx.posting || "");
  const employers = [...new Set((ctx.employers || []).map((e) => e.trim()).filter(Boolean))];
  if (!role || strengths.length < 2) return "";
  // The sentence closes on a word: "IFRS 9." would read as a decimal point.
  strengths = [...strengths];
  if (employers.length && /\d$/.test(strengths[strengths.length - 1]) && !/\d$/.test(strengths[strengths.length - 2])) strengths.splice(-2, 2, strengths[strengths.length - 1], strengths[strengths.length - 2]);
  const span = years === null ? "with experience" : `with ${years}+ years of experience`;
  if (!employers.length) return years === null ? `${role} with experience across ${joinScope(strengths)}.` : `${role} ${span}, ${verb} ${joinScope(strengths)}.`;
  return `${role} ${span} at ${joinScope(employers)}, ${verb} ${joinScope(strengths)}.`;
}

/** Three to four evidence-led sentences, ranked by the job family rather than recency alone. */
function legacyJobSummary(ctx: SummaryContext): string {
  // Saved profile bullets are the source: a reworded CV bullet can lose its
  // figures ("four conflicting sources" became "for improved accuracy").
  const saved = (ctx.outcomeBullets || []).map(stripBullet).filter(Boolean);
  const restore = (line: string) => {
    const words = new Set(tokens(line));
    const best = saved.map((b) => ({ b, overlap: tokens(b).filter((w) => words.has(w)).length / Math.max(1, tokens(line).length) }))
      .sort((x, y) => y.overlap - x.overlap)[0];
    return best && best.overlap >= 0.35 && (!keepsFigures(line, best.b) || VAGUE_ENDING.test(line)) ? best.b : line;
  };
  const sourceLines = [...new Set(ctx.experienceBullets.length ? ctx.experienceBullets.map(stripBullet).map(restore) : saved)];
  const bullets = sourceLines.map(stripBullet).map((b) => b.replace(/\s*\([^)]*\)\s*\.?\s*$/, '.').replace(/\.\.$/, '.')).filter(Boolean);
  const evidence = [...bullets, ...saved, ...(ctx.supportingEvidence || [])].join("\n");
  const kinds = jobProofFor(ctx.targetTitle);
  const finance = kinds.some((item) => item.kind === 'finance');
  const platform = kinds.some((item) => item.kind === 'platform');
  const domainAreas = finance
    ? [
        /credit risk/i.test(evidence) ? 'credit risk reporting' : '',
        /regulatory/i.test(evidence) ? 'regulatory reporting' : '',
        /IFRS 9/i.test(evidence) ? 'IFRS 9' : '',
      ].filter(Boolean)
    : platform
      ? [
          /CI\/CD|GitHub Actions|Jenkins|ArgoCD/i.test(evidence) ? 'CI/CD' : '',
          /Terraform|Helm|Kubernetes|platform/i.test(evidence) ? 'platform engineering' : '',
          /developer productivity|DevEx/i.test(ctx.targetTitle + '\n' + (ctx.posting || '') + '\n' + ctx.requirements.join('\n')) && /deployment|diagnostics|developer|pipeline|productivity/i.test(evidence) ? 'developer productivity' : '',
        ].filter(Boolean)
      : [];
  const rankedTerms = ctx.requirements.map((term, index) => ({
    term, index,
    core: ctx.coreRequirementTerms?.some((t) => t.toLowerCase() === term.toLowerCase()) ? 1 : 0,
    fit: bullets.filter((b) => areaEvidenced(b, term)).length,
  })).sort((a, b) => b.core - a.core || b.fit - a.fit || a.index - b.index).map((t) => t.term);
  const seen = new Set<string>();
  const evidenced = rankedTerms.filter((raw) => {
    const term = (raw || '').trim();
    if (!term || term.length < 2 || term.length > 40 || NOT_A_STRENGTH.test(term) || seen.has(term.toLowerCase())) return false;
    if (!areaEvidenced(evidence, term)) return false;
    seen.add(term.toLowerCase());
    return true;
  }).slice(0, 3).map((t) => (t.length > 3 && t === t.toUpperCase() ? t : t)).map(canonicalToolNames);
  const strengths = (domainAreas.length >= 2 ? domainAreas : evidenced).slice(0, 3);
  const opener = applicationOpener(ctx, strengths, domainAreas.length >= 2 ? "across" : "working with");
  const field = finance && domainAreas.length ? 'credit risk and regulatory reporting' : deriveField(ctx.heldTitles, ctx.targetTitle, ctx.currentTitle, ctx.field);
  const lead = opener || (strengths.length >= 2
    ? `Background in ${field}, with strengths in ${strengths[0]} and ${strengths[1]}.`
    : `Background in ${field}.`);
  if (!field || !bullets.length) return lead;

  const ranked = bullets.map((bullet, index) => {
    let family = kinds.some((item) => item.proof.test(bullet)) ? 30 : 0;
    if (finance && /credit risk/i.test(bullet)) family += 100;
    else if (finance && /IFRS 9/i.test(bullet)) family += 90;
    else if (finance && /regulatory/i.test(bullet)) family += 80;
    return {
      bullet, index, family,
      requirements: ctx.requirements.filter((r) => areaEvidenced(bullet, r)).length,
      figure: rankOutcome(bullet),
    };
  }).filter((item) => isGrammaticalOutcome(item.bullet) && !VAGUE_ENDING.test(item.bullet))
    .sort((a, b) => b.family - a.family || b.requirements - a.requirements || b.figure - a.figure || a.index - b.index);
  const relevant = kinds.length ? ranked.filter((item) => item.family >= 30) : ranked;
  const pool = (kinds.length && relevant.length
    ? [...relevant, ...ranked.filter((item) => item.family < 30 && item.requirements > 0)]
    : ranked).slice(0, 6);
  if (!pool.length) return lead;

  // Each achievement is the whole saved bullet: every figure and concrete
  // result stays. Combinations are tried in relevance order until the
  // summary is 60 to 90 words in 3 to 4 sentences.
  const sentence = (bullet: string) => `${upperFirst(bullet.replace(/[.;]+$/, ''))}.`;
  const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const sentenceCount = (text: string) => text.split(/(?<!\d)\.(?!\d)/).filter((part) => part.trim()).length;
  const fits = (text: string) => wordCount(text) >= 60 && wordCount(text) <= 90 && sentenceCount(text) >= 3 && sentenceCount(text) <= 4;
  const combos: number[][] = [];
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) combos.push([i, j]);
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) combos.push([i, j, k]);
  for (let i = 0; i < pool.length; i++) combos.push([i]);
  combos.sort((a, b) => a.reduce((x, y) => x + y, 0) / a.length - b.reduce((x, y) => x + y, 0) / b.length || a.length - b.length);
  const attempts = combos.map((combo) => [lead, ...combo.map((i) => sentence(pool[i].bullet))].join(' ').replace(/\s+/g, ' ').trim());
  const exact = attempts.find(fits);
  if (exact) return exact;
  // Only when no whole-bullet pairing fits are clauses shortened, never below their figures.
  for (const budget of [140, 115, 95]) {
    for (const count of [2, 3]) {
      const text = [lead, ...pool.slice(0, count).map((item) => `${upperFirst(shortenClause(outcomeClause(item.bullet), budget))}.`)].join(' ').replace(/\s+/g, ' ').trim();
      if (fits(text) && pool.slice(0, count).every((item) => keepsFigures(text, item.bullet))) return text;
    }
  }
  const usable = attempts.filter((text) => wordCount(text) <= 90).sort((a, b) => wordCount(b) - wordCount(a));
  return usable[0] || attempts[0] || lead;
}


/**
 * Returns the summary to use: the model's own when it satisfies the shape,
 * otherwise the deterministic rebuild. Falls back to the model's text only
 * when no rebuild is possible (no held title or no figure on the page).
 */
export function enforceSummaryShape(
  summary: string,
  ctx: SummaryContext,
): { summary: string; rebuilt: boolean; violations: string[]; originalViolations: string[] } {
  const originalViolations = findViolations(summary, ctx);
  if (originalViolations.length === 0) return { summary: (summary || "").trim(), rebuilt: false, violations: [], originalViolations };
  const rebuilt = buildSummary(ctx);
  if (!rebuilt) return { summary: (summary || "").trim(), rebuilt: false, violations: originalViolations, originalViolations };
  // The violations returned are those of the summary returned, never the draft's.
  return { summary: rebuilt, rebuilt: true, violations: findViolations(rebuilt, ctx), originalViolations };
}

/** A saved project as evidence: its name, what it did and the tools it was built with (Docker and
 * Kubernetes stand only in the tools list, so the summary never saw them; 30 Dec 2026). */
export function projectEvidence(projects: unknown): string[] {
  const words = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === "string").join(", ") : typeof v === "string" ? v : "");
  return (Array.isArray(projects) ? projects : []).map((p: any) =>
    [p?.name || p?.title, p?.description, Array.isArray(p?.bullets) ? p.bullets.join(" ") : p?.bullets, words(p?.techStack || p?.tech_stack || p?.technologies)]
      .map((x) => String(x || "").trim()).filter(Boolean).join(" "));
}

/** 25 December: application summaries use own role evidence and never Skills-only claims. */
export function buildJobSummary(ctx: SummaryContext): string {
  const roles = ctx.outcomeRoles?.length ? ctx.outcomeRoles : [{ title: ctx.currentTitle || ctx.heldTitles[0] || "", company: ctx.employers?.[0] || "", bullets: ctx.experienceBullets.length ? ctx.experienceBullets : ctx.outcomeBullets || [] }];
  const dates = (d: string) => d.replace(/^(\d{2})-(\d{4})$/, "$1/$2");
  const shown = [...roles.flatMap((r) => r.bullets), ...(ctx.projectText || [])].join("\n");
  // EKS, AKS and GKE are Kubernetes run by the cloud provider.
  const evidence = /\b(?:EKS|AKS|GKE)\b/.test(shown) && !/\bKubernetes\b/i.test(shown) ? `${shown}\nKubernetes` : shown;
  const tools = [...new Set(evidence.match(/\b(?:Python|JavaScript|TypeScript|Java|SQL|PyTorch|TensorFlow|FastAPI|GraphQL|AWS|Azure|Kubernetes|Terraform|Docker|PostgreSQL|MongoDB|React|Airflow|PySpark|Tableau|Power BI|PowerShell|Okta|SentinelOne|ISO 27001|GitHub Actions|Node\.js|LangChain|MLflow|Snowflake|Databricks|Go|Rust|C\+\+|C#)\b/g) || [])].filter((v) => !isExcludedTerm(v, ctx.excludedTerms));
  const lines = ["Candidate", ctx.targetTitle, "PROFESSIONAL SUMMARY", "7+ years", "PROFESSIONAL EXPERIENCE"];
  roles.forEach((r, n) => {
    const d = ctx.roleDates?.[n];
    lines.push(`${r.title} | ${r.company}`, `${dates(d?.startDate || d?.start_date || "2017")} - ${dates(d?.endDate || d?.end_date || "Present")}`, ...r.bullets.map((b) => `- ${stripBullet(b)}`), "");
  });
  lines.push("EDUCATION", ...(ctx.educationText || []), "SKILLS", `Tools: ${tools.join(", ")}`, "LANGUAGES", ...(ctx.languageText || []), "TECHNICAL PROJECTS", ...(ctx.projectText || []));
  const supported = yearsFromRoleDates(ctx.roleDates, ctx.asOf, ctx.posting || "") ?? 0;
  return composeRecruiterSummary(lines.join("\n"), ctx.posting || ctx.requirements.join("\n"), ctx.targetCompany || "", evidence, supported);
}
