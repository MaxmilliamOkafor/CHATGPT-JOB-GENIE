// 14 DECEMBER 2026 RULES.
//
// Pure and idempotent:
//  1. a remote or "anywhere" job never prints a relocation item;
//  2. a reworded bullet keeps every figure of its saved bullet;
//  3. every letter sentence names something from the posting or a fact from
//     the CV; a weak "the role also calls for X, which I have used at Y" line
//     becomes the saved work and its result, or is left out;
//  4. "an EU" / "an EEA";
//  5. a job held back is saved as "needs you" with its reason, never applied.
import { tailoringComplete } from "./december11.ts";

/* --------------------------------------------------------------- location */

/** True when the job's own location text says remote or anywhere. */
export function isRemoteLocation(raw: unknown): boolean {
  return /\b(?:remote|remotely|anywhere|work from home|wfh|home[- ]based|fully distributed|virtual)\b/i.test(String(raw || ""));
}

/** True for a Europe-wide place with no single country ("Remote - Europe", "EMEA", "EU"). */
export function isEuropeWide(raw: unknown): boolean {
  return /\b(?:europe|european union|emea|eea)\b|\bEU\b/i.test(String(raw || ""));
}

/** "an EU" / "an EEA", never "a EU" / "a EEA". */
export function anEu(text: string): string {
  return String(text || "").replace(/\b([Aa]) (EU|EEA)\b/g, (_m, a: string, w: string) => `${a}n ${w}`);
}

/** A contact link as printed: no "https://", no "www.", no trailing slash. */
export function contactLink(url: unknown): string {
  return String(url || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#]+$/, "");
}

/* ---------------------------------------------------------------- figures */

const FIGURE = /(?<![A-Za-z\d.])([£€$])?\s?(\d+(?:[.,]\d+)*)(?:\s?(%|percent|bn|billion|million|thousand)|(m|k|x)(?![A-Za-z]))?/g;
const UNIT: Record<string, string> = { percent: "%", billion: "bn", million: "m", thousand: "k" };

/** Every figure of a text: percentages, amounts, counts and times, in one comparable form. */
export function figuresOf(text: unknown): string[] {
  const out: string[] = [];
  for (const m of String(text || "").matchAll(FIGURE)) {
    const number = m[2].replace(/,(?=\d{3}(?!\d))/g, "").replace(/[.,]$/, "");
    const unit = (m[3] || m[4] || "").toLowerCase();
    out.push(`${m[1] || ""}${number}${UNIT[unit] || unit}`);
  }
  return out;
}

/** True when the reworded bullet no longer carries a figure the saved bullet has. */
export function losesFigure(base: unknown, reworded: unknown): boolean {
  const kept = new Set(figuresOf(reworded));
  return figuresOf(base).some((f) => !kept.has(f));
}

/* ----------------------------------------------------------------- letter */

const STOP = new Set("a an and are as at be been but by for from had has have i in into is it its me my of on or our so that the their them this to was we were which who will with you your also can could would should not".split(" "));
const words = (text: string) => String(text || "").toLowerCase().replace(/[^a-z0-9+#.\s-]/g, " ").split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, "")).filter((w) => w.length > 2 && !STOP.has(w));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasTerm = (text: string, term: string) => !!term.trim() && new RegExp(`(?<![\\w+#])${esc(term.trim())}(?![\\w+#])`, "i").test(text);
const ABBREVIATION = /\b(?:Sr|Jr|Mr|Mrs|Ms|Dr|Inc|Ltd|Co|vs|etc|No|St|e\.g|i\.e)\.$/;

/** Sentences of one paragraph; "Sr. Manager" and "Node.js" stay whole. */
export function letterSentences(paragraph: string): string[] {
  const parts = String(paragraph || "").split(/(?<=[.!?])\s+(?=["'(]?[A-Z])/);
  const out: string[] = [];
  for (const part of parts) {
    if (out.length && ABBREVIATION.test(out[out.length - 1])) out[out.length - 1] += ` ${part}`;
    else out.push(part);
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Lines that could sit in any letter for any job. */
export const GENERIC_LETTER_LINE = new RegExp([
  "\\b(?:excited|thrilled|delighted|eager|keen|enthusiastic)\\b[^.]*\\b(?:opportunity|contribute|join|team|prospect)\\b",
  "\\bcontribute to (?:your|the) team\\b",
  "\\bI (?:am confident|believe|am certain)\\b[^.]*\\b(?:skills|background|experience|expertise)\\b[^.]*\\b(?:make|makes|align|aligns|would|will|fit)\\b",
  "\\b(?:perfect|ideal|great|strong|excellent) (?:fit|match|candidate)\\b",
  "\\bsaved work history\\b",
  "\\bthese examples show\\b",
  "\\bvaluable (?:asset|addition)\\b",
  "\\bhit the ground running\\b",
].join("|"), "i");

const WEAK_REQUIREMENT = /\b(?:the|this) (?:role|position|job|posting) (?:also )?(?:calls for|requires|asks for|needs|mentions|involves)\s+(.+?),\s*(?:which|that|something) I (?:have |had |also )*(?:used|done|worked (?:with|on)|applied|practised|handled)\b/i;
const CLOSING = /\b(?:available for a call|welcome (?:the opportunity|a conversation|the chance)|happy to discuss|notice period|available (?:from|to start|immediately))\b/i;
const RIGHT_TO_WORK = /\b(?:right to work|visa sponsorship|authori[sz]ed to work|work permit)\b/i;
const RESULT = /\d|\b(?:cut|reduc\w+|increas\w+|improv\w+|sav\w+|deliver\w+|launch\w+|shipp\w+|grew|rais\w+|halv\w+|doubl\w+|eliminat\w+|automat\w+|enabl\w+)\b/i;

export interface LetterRole { company?: string; title?: string; bullets?: unknown; description?: unknown }
export interface LetterGroundingContext {
  company: string;
  role: string;
  /** Requirement terms taken from the posting. */
  postingTerms: string[];
  /** Saved roles: employer names and bullets are the CV facts. */
  roles: LetterRole[];
}

const bulletsOf = (role: LetterRole): string[] =>
  (Array.isArray(role?.bullets) ? role.bullets : String(role?.description || "").split(/\r?\n/))
    .map((b) => String(b || "").replace(/^\s*[-•*]\s*/, "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim().replace(/[.;]+$/, "")).filter(Boolean);

/** True when the sentence names the employer, the role, a posting term, a past employer, a figure or a saved bullet. */
export function sentenceIsGrounded(sentence: string, ctx: LetterGroundingContext): boolean {
  const s = String(sentence || "");
  if (CLOSING.test(s) || RIGHT_TO_WORK.test(s)) return true;
  if (figuresOf(s).length) return true;
  const company = String(ctx.company || "").replace(/\s*,?\s+\b(?:Inc|Ltd|Limited|LLC|PLC|GmbH|Corp|Corporation|Co)\.?$/i, "").trim();
  if (company && hasTerm(s, company)) return true;
  if (ctx.role && hasTerm(s, ctx.role)) return true;
  if ((ctx.postingTerms || []).some((t) => t && t.length > 1 && hasTerm(s, t))) return true;
  if ((ctx.roles || []).some((r) => r?.company && hasTerm(s, String(r.company)))) return true;
  const own = words(s);
  if (own.length < 3) return false;
  return (ctx.roles || []).flatMap(bulletsOf).some((b) => {
    const pool = new Set(words(b));
    return own.filter((w) => pool.has(w)).length >= Math.max(3, Math.ceil(own.length * 0.5));
  });
}

/** The saved work and its result for a requirement, as a sentence, or "". */
export function requirementProof(term: string, roles: LetterRole[], letter = ""): string {
  const said = String(letter || "").toLowerCase();
  for (const role of roles || []) {
    const employer = String(role?.company || "").trim();
    if (!employer) continue;
    for (const bullet of bulletsOf(role)) {
      if (!hasTerm(bullet, term) || !RESULT.test(bullet)) continue;
      if (said.includes(bullet.toLowerCase().split(/\s+/).slice(0, 6).join(" "))) continue;
      return `At ${employer}, I ${bullet.replace(/^(?:I|we)\s+/i, "").replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}.`;
    }
  }
  return "";
}

const isBody = (paragraph: string) => {
  const t = paragraph.trim();
  return t.split(/\s+/).length >= 8 && /[.!?]$/.test(t) && !/^dear\b/i.test(t) && !/@/.test(t);
};

/**
 * Body paragraphs only. Generic lines go; a weak requirement line becomes the
 * saved work and result or goes; a sentence that names nothing from the
 * posting or the CV goes while the body keeps at least `minWords` words.
 */
export function groundLetter(letter: string, ctx: LetterGroundingContext, minWords = 180): { letter: string; dropped: string[]; strengthened: number } {
  const dropped: string[] = [];
  let strengthened = 0;
  const paragraphs = String(letter || "").split(/\n{2,}/);
  const bodyWords = () => paragraphs.filter(isBody).join(" ").split(/\s+/).filter(Boolean).length;
  const rewrite = (keep: (s: string) => string | null) => {
    paragraphs.forEach((p, i) => {
      if (!isBody(p)) return;
      const next = letterSentences(p).map((s) => {
        const r = keep(s);
        if (r === null) dropped.push(s);
        return r;
      }).filter((s): s is string => !!s);
      paragraphs[i] = next.join(" ");
    });
  };
  rewrite((s) => {
    const weak = WEAK_REQUIREMENT.exec(s);
    if (weak) {
      const proof = requirementProof(weak[1].replace(/^(?:a|an|the|some)\s+/i, "").trim(), ctx.roles, paragraphs.join("\n"));
      if (proof) { strengthened++; return proof; }
      return null;
    }
    if (GENERIC_LETTER_LINE.test(s) && !figuresOf(s).length && !(ctx.roles || []).some((r) => r?.company && hasTerm(s, String(r.company)))) return null;
    return s;
  });
  // Ungrounded sentences go one at a time, last first, while the body stays long enough.
  for (let i = paragraphs.length - 1; i >= 0; i--) {
    if (!isBody(paragraphs[i])) continue;
    const sentences = letterSentences(paragraphs[i]);
    for (let j = sentences.length - 1; j >= 0; j--) {
      if (sentenceIsGrounded(sentences[j], ctx)) continue;
      const count = sentences[j].split(/\s+/).filter(Boolean).length;
      if (bodyWords() - count < minWords) continue;
      dropped.push(sentences[j]);
      sentences.splice(j, 1);
      paragraphs[i] = sentences.join(" ");
    }
  }
  return { letter: paragraphs.filter((p) => p.trim()).join("\n\n"), dropped, strengthened };
}

/* -------------------------------------------------------------- needs you */

export interface NeedsYouUpdate { status: "needs_you"; needs_you_reason: string; needs_you_at: string }

/** What is saved on the job row when a job is held back. Never "applied". */
export function needsYouUpdate(reason: unknown, now: Date = new Date()): NeedsYouUpdate {
  const text = String(reason || "").replace(/\s+/g, " ").trim().slice(0, 500) || "Tailoring did not finish.";
  return { status: "needs_you", needs_you_reason: text, needs_you_at: now.toISOString() };
}

/** The job row update for a tailoring response: applied only when it is complete with both PDFs. */
export function jobOutcomeUpdate(tailored: any, now: Date = new Date()):
  | { applied: true; update: { status: "applied"; applied_at: string; needs_you_reason: null; needs_you_at: null } }
  | { applied: false; update: NeedsYouUpdate } {
  const check = tailoringComplete(tailored);
  if (tailored?.complete === true && check.complete) {
    return { applied: true, update: { status: "applied", applied_at: now.toISOString(), needs_you_reason: null, needs_you_at: null } };
  }
  return { applied: false, update: needsYouUpdate(tailored?.incompleteReason || check.reason || tailored?.error, now) };
}
