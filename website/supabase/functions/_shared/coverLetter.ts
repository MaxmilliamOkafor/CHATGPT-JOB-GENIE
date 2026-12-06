// ============================================================
// THE LETTER IS THE PAGE THAT SAYS SOMETHING THE CV DOES NOT.
//
// Measured on real output, two paragraphs shared 61% and 41% of their content
// words with CV bullets. A reviewer holds both documents, so a restated bullet
// spends the only page that can add anything on repetition. This module drops
// restating sentences outright and reports what was measured, so a paragraph
// that merely re-tells an achievement cannot survive to the PDF.
//
// It also decides the line under the candidate's name. That line is a JOB
// TITLE. Real output printed the employer's name there, twice.
// ============================================================

import { handsOnTerm, proseCase } from './decemberRules.ts';

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "of", "to", "in", "on", "at", "by", "for", "with",
  "from", "into", "over", "under", "as", "is", "are", "was", "were", "be", "been", "being", "it",
  "its", "this", "that", "these", "those", "i", "my", "me", "we", "our", "us", "you", "your",
  "they", "their", "them", "he", "she", "his", "her", "which", "who", "whom", "whose", "what",
  "when", "where", "while", "than", "then", "so", "such", "not", "no", "nor", "all", "any", "both",
  "each", "more", "most", "other", "some", "only", "own", "same", "too", "very", "can", "will",
  "would", "should", "could", "have", "has", "had", "do", "does", "did", "there", "here", "also",
  "across", "within", "after", "before", "during", "through", "about", "up", "out", "down", "off",
]);

/** Lowercase content words: punctuation stripped, stopwords and one/two letter noise dropped. */
export function contentWords(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9%£$#+./&\s-]/g, " ")
    .split(/[\s,;:()"']+/)
    .map((w) => w.replace(/^[-.]+|[-.]+$/g, ""))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/** Share of `sentence`'s content words that also appear in `bullet`. 0 when either is empty. */
export function overlapRatio(sentence: string, bullet: string): number {
  const a = contentWords(sentence);
  if (!a.length) return 0;
  const b = new Set(contentWords(bullet));
  if (!b.size) return 0;
  const shared = new Set(a.filter((w) => b.has(w)));
  return shared.size / new Set(a).size;
}

const MASK = "\u0001";

function splitSentences(paragraph: string): string[] {
  const masked = paragraph
    .replace(/(\d)\.(?=\d)/g, `$1${MASK}`)
    .replace(/\b([A-Z])\.(?=[A-Z]\.)/g, `$1${MASK}`);
  const parts = masked.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g);
  if (!parts) return [paragraph];
  return parts.map((s) => s.replaceAll(MASK, ".").trim()).filter(Boolean);
}

/** Salutation, Re: line, signature and contact block are structure, not prose. */
export function isStructuralParagraph(paragraph: string): boolean {
  const p = paragraph.trim();
  return /^(dear|re:|sincerely|date:|kind regards|yours|best regards)/i.test(p) || /[@|]/.test(p);
}

const FIGURE = /(\d+(?:[.,]\d+)?\s*(?:%|percent|k|m|bn|months?|weeks?|days?|years?|hours?)|[£$€]\s?\d)/i;

/** A sentence that recounts something already done, rather than claiming something forward-looking. */
export function looksLikePastExample(sentence: string, bullets: string[]): boolean {
  const hasFigure = FIGURE.test(sentence);
  const echoes = bullets.some((b) => overlapRatio(sentence, b) >= 0.2);
  return echoes || (hasFigure && /\b(?:delivered|led|built|migrated|architected|reduced|cut|owned|ran|managed|shipped|rolled out|automated|scaled|launched|implemented|designed)\b/i.test(sentence));
}

export interface CoverLetterOriginality {
  text: string;
  removedSentences: string[];
  /** Highest single-sentence overlap with a CV bullet that survived, 0-1. */
  maxSentenceOverlap: number;
  /** Paragraph-level overlap with the CV, measured after removal, 0-1. */
  paragraphOverlaps: number[];
  /**
   * Paragraphs where EVERY sentence restated a bullet. The least-restating one
   * is kept so the paragraph still exists, and the paragraph is reported here as
   * one the writing model should redo: a letter reached a real employer at 85
   * words, opening "Additionally, I mentored two junior engineers" with nothing
   * in front of it, because each individual removal was correct and the hole was
   * invisible to the loop that made it.
   */
  emptiedParagraphs: string[];
  /**
   * Sentences put back because removal had taken the body under 150 words.
   * Reported so the letter can be regenerated rather than the reader handed less.
   */
  restoredForLength: string[];
  /**
   * A first body paragraph opening on a demonstrative (This, These, Those, That,
   * Such, It) points back at a paragraph that went, but the word cannot be cut:
   * removing it leaves a sentence with no subject. Reported for a rewrite instead.
   * A real letter went out opening "This consultative approach resulted in
   * improved patient outcomes".
   */
  danglingOpening: string | null;
}

const LEADING_CONNECTIVE = /^(additionally|furthermore|moreover|in addition|also|secondly|similarly|likewise)\b[\s,:-]*/i;
const LEADING_DEMONSTRATIVE = /^(this|these|those|that|such|it)\b/i;

/**
 * A connective at the start of the FIRST body paragraph points back at something
 * that is not there. A connective in a later paragraph refers to the paragraph
 * above it, which is ordinary English, so it is left alone.
 */
export function stripOpeningConnective(paragraph: string): string {
  const stripped = paragraph.replace(LEADING_CONNECTIVE, "");
  if (stripped === paragraph || !stripped.trim()) return paragraph;
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

/** True when the paragraph opens on a demonstrative with nothing above it to refer to. */
export function hasDanglingOpening(paragraph: string): boolean {
  return LEADING_DEMONSTRATIVE.test(paragraph.trim());
}

const bodyWordCount = (paragraphs: string[]): number =>
  paragraphs
    .filter((p) => p.trim() && !isStructuralParagraph(p))
    .reduce((n, p) => n + p.trim().split(/\s+/).filter(Boolean).length, 0);

/**
 * Drops any sentence that restates a CV bullet, and keeps at most ONE past
 * example per paragraph. A sentence is a restatement when 45% or more of its
 * content words come from a single bullet: at that level a reviewer is reading
 * the same claim twice, whatever the wording.
 *
 * REMOVAL STOPS AT A 150-WORD BODY. Thinning paragraphs instead of deleting them
 * keeps every paragraph in place but still allowed a letter to come out as three
 * sentences. Once the surviving body would fall below 150 words there is no room
 * for an opening, a proof and a close, so the least-restating removals are put
 * back, lowest overlap first, until the body clears the floor. The paragraphs
 * that needed restoring are reported for a rewrite.
 */
export function enforceCoverLetterOriginality(
  letter: string,
  cvBullets: string[],
  options: { restatementThreshold?: number; minBodyWords?: number } = {},
): CoverLetterOriginality {
  const threshold = options.restatementThreshold ?? 0.45;
  const minBodyWords = options.minBodyWords ?? 150;
  const bullets = (cvBullets || []).map((b) => String(b || "").replace(/^\s*[-•*]\s*/, "")).filter(Boolean);
  const paragraphOverlaps: number[] = [];
  const emptied = new Set<string>();
  let maxSentenceOverlap = 0;

  interface Slot {
    sentence: string;
    overlap: number;
    kept: boolean;
    paraIndex: number;
  }

  const rawParagraphs = (letter || "").split(/\n{2,}/);
  const slots: Slot[] = [];
  const structural = new Map<number, string>();

  rawParagraphs.forEach((para, paraIndex) => {
    if (!para.trim() || isStructuralParagraph(para)) {
      structural.set(paraIndex, para);
      return;
    }
    let pastExampleKept = false;
    const paraSlots: Slot[] = [];

    for (const sentence of splitSentences(para)) {
      const best = bullets.reduce((max, b) => Math.max(max, overlapRatio(sentence, b)), 0);
      let kept = true;
      if (bullets.length && best >= threshold) {
        kept = false;
      } else if (looksLikePastExample(sentence, bullets)) {
        if (pastExampleKept) kept = false;
        else pastExampleKept = true;
      }
      paraSlots.push({ sentence, overlap: best, kept, paraIndex });
    }

    // A paragraph is thinned, never deleted. When every sentence would go, the
    // least-restating one stays so the paragraph still exists, and the paragraph
    // is reported for a rewrite. The removal itself is not weakened: a paragraph
    // holding one restatement and one original sentence still loses the restatement.
    if (paraSlots.length && !paraSlots.some((s) => s.kept)) {
      const least = paraSlots.reduce((min, s) => (s.overlap < min.overlap ? s : min), paraSlots[0]);
      least.kept = true;
      emptied.add(para.trim());
    }
    slots.push(...paraSlots);
  });

  const compose = (): string[] => {
    const out: string[] = [];
    let firstBodySeen = false;
    rawParagraphs.forEach((para, paraIndex) => {
      if (structural.has(paraIndex)) {
        out.push(structural.get(paraIndex)!);
        return;
      }
      let rebuilt = slots
        .filter((s) => s.paraIndex === paraIndex && s.kept)
        .map((s) => s.sentence)
        .join(" ")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
      if (rebuilt && !firstBodySeen) {
        firstBodySeen = true;
        rebuilt = stripOpeningConnective(rebuilt);
      }
      out.push(rebuilt);
    });
    return out;
  };

  // Put the least-restating removals back, lowest overlap first, until the body
  // clears the floor. A letter that survives removal is worth more than a letter
  // with nothing left to read, and what came back is reported so the letter can
  // be regenerated rather than the reader handed less.
  const restoredForLength: string[] = [];
  let composed = compose();
  if (minBodyWords > 0 && bodyWordCount(composed) < minBodyWords) {
    const restorable = slots.filter((s) => !s.kept).sort((a, b) => a.overlap - b.overlap);
    for (const slot of restorable) {
      slot.kept = true;
      restoredForLength.push(slot.sentence);
      emptied.add(rawParagraphs[slot.paraIndex].trim());
      composed = compose();
      if (bodyWordCount(composed) >= minBodyWords) break;
    }
  }

  const removedSentences = slots.filter((s) => !s.kept).map((s) => s.sentence);
  for (const s of slots) if (s.kept) maxSentenceOverlap = Math.max(maxSentenceOverlap, s.overlap);
  const body = composed.filter((p) => p.trim() && !isStructuralParagraph(p));
  for (const para of body) {
    paragraphOverlaps.push(bullets.reduce((max, b) => Math.max(max, overlapRatio(para, b)), 0));
  }

  return {
    text: composed.filter((p) => p.trim()).join("\n\n"),
    removedSentences,
    maxSentenceOverlap,
    paragraphOverlaps,
    emptiedParagraphs: [...emptied],
    restoredForLength,
    danglingOpening: body.length && hasDanglingOpening(body[0]) ? body[0].trim() : null,
  };
}

const RANK_WORDS = /\b(senior|junior|lead|principal|staff|head|chief|director|manager|officer|associate|assistant|analyst|engineer|coordinator|specialist|executive|vp|vice president)\b/gi;

const normalise = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The line under the name is a job title, never the employer. When the posting
 * title is missing, or is nothing but the company name, the candidate's most
 * relevant HELD title is used instead.
 */
export function chooseHeadline(input: {
  targetTitle?: string;
  company?: string;
  currentTitle?: string;
  heldTitles?: string[];
}): { headline: string; usedFallback: boolean; reason: string } {
  const company = normalise(input.company || "");
  const held = (input.heldTitles || []).map((t) => String(t || "").trim()).filter(Boolean);
  const fallback = (input.currentTitle || "").trim() || held[0] || "";

  let target = String(input.targetTitle || "").trim().replace(/\s*[|\-–—]\s*careers?\s*$/i, "").trim();

  // A title that is only the company name (or the company name plus rank noise)
  // is not a title.
  if (target && company) {
    const stripped = normalise(target).split(" ").filter((w) => !company.split(" ").includes(w)).join(" ");
    const meaningful = stripped.replace(RANK_WORDS, "").trim();
    if (!stripped || (normalise(target) === company) || (!meaningful && stripped === normalise(target).replace(/\s+/g, " ") && stripped.split(" ").length <= 1)) {
      return {
        headline: fallback,
        usedFallback: true,
        reason: fallback
          ? "Posting title was the employer name; used the candidate's held title"
          : "Posting title was the employer name and no held title was available",
      };
    }
  }

  if (!target) {
    return {
      headline: fallback,
      usedFallback: true,
      reason: fallback ? "No posting title supplied; used the candidate's held title" : "No title available",
    };
  }

  return { headline: target, usedFallback: false, reason: "Posting title used as supplied" };
}

/** True when the line is the employer's name and nothing else. */
export function isEmployerNameLine(line: string, company?: string): boolean {
  const c = normalise(company || "");
  if (!c) return false;
  return normalise(line) === c;
}

export interface EvidenceRole {
  title?: string;
  company?: string;
  startDate?: string;
  endDate?: string;
  start_date?: string;
  end_date?: string;
  bullets?: unknown;
  description?: unknown;
}

export interface EvidenceLetterInput {
  role: string;
  company: string;
  candidateName: string;
  posting: string;
  requirements: string[];
  roles: EvidenceRole[];
  profileText: string;
  rightToWork?: string;
}

const SALES_EVIDENCE = /\b(pre[- ]sales|bids?|quota|account executive|business development|selling)\b/i;
const cleanBullet = (value: unknown) => String(value || "").replace(/^\s*[-•*]\s*/, "").replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, " ").trim().replace(/[.;]+$/, "");
const roleBullets = (role: EvidenceRole): string[] => {
  if (Array.isArray(role?.bullets)) return role.bullets.map(cleanBullet).filter(Boolean);
  return String(role?.description || "").split(/\r?\n/).map(cleanBullet).filter(Boolean);
};
const lowerBullet = (bullet: string) => bullet
  .replace(/^(?:I|we)\s+/i, "")
  .replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());
const joinWords = (items: string[]) => items.length <= 1
  ? items.join("")
  : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const sentence = (text: string) => `${text.replace(/[.!?]+$/, "")}.`;

function bigrams(text: string): Set<string> {
  const words = contentWords(text);
  const out = new Set<string>();
  for (let i = 0; i < words.length - 1; i++) out.add(`${words[i]} ${words[i + 1]}`);
  return out;
}

function bulletScore(bullet: string, postingWords: Set<string>, postingPairs: Set<string>, titleWords: Set<string>, salesRole: boolean): number {
  const words = new Set(contentWords(bullet));
  const pairs = bigrams(bullet);
  let score = 0;
  for (const word of words) if (postingWords.has(word)) score += 1;
  for (const pair of pairs) if (postingPairs.has(pair)) score += 3;
  for (const word of titleWords) if (words.has(word)) score += 4;
  if (!salesRole && SALES_EVIDENCE.test(bullet)) score -= 12;
  const backend = titleWords.has('backend') || titleWords.has('software');
  if (backend && /\b(loan|credit|trading|audit|iso 27001|on[- ]call)\b/i.test(bullet) && !/\b(api|java|python|node\.js|backend|microservices|unit tests|integration tests)\b/i.test(bullet)) score -= 30;
  return score;
}

function termInText(term: string, text: string): boolean {
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !!escaped && new RegExp(`(?<![\\w+#])${escaped}(?![\\w+#])`, "i").test(text);
}

/**
 * Deterministic four-paragraph letter. Every achievement is a saved bullet,
 * attributed to its own employer; the model cannot introduce a new result.
 */
export function buildEvidenceLetter(input: EvidenceLetterInput): string {
  const role = String(input.role || "").trim();
  const company = String(input.company || "").trim();
  const duties = [...new Set(input.requirements.map((r) => r.trim()).filter(handsOnTerm))].slice(0, 3);
  if (!role || !company || duties.length < 2 || !input.roles.length) return "";

  const postingWords = new Set(contentWords(input.posting));
  const postingPairs = bigrams(input.posting);
  const titleWords = new Set(contentWords(role));
  const salesRole = /\b(sales|account executive|business development)\b/i.test(role);
  const currentIndex = input.roles.findIndex((item) => {
    const end = String(item?.endDate || item?.end_date || "").trim();
    return !end || /present|current/i.test(end);
  });
  const current = input.roles[currentIndex >= 0 ? currentIndex : 0];
  const ranked = (item: EvidenceRole) => roleBullets(item)
    .map((text, index) => ({ text, index, score: bulletScore(text, postingWords, postingPairs, titleWords, salesRole) + duties.filter((term) => termInText(term, text)).length * 12 - (!salesRole && /\bmentor|junior engineers/i.test(text) && !/\bmentor/i.test(input.posting) ? 12 : 0) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const currentBullets = ranked(current).slice(0, 2);
  if (!currentBullets.length) return "";

  const earlier = input.roles
    .filter((item) => item !== current)
    .flatMap((item) => ranked(item).map((bullet) => ({ ...bullet, role: item })))
    .sort((a, b) => b.score - a.score)
    .filter((bullet) => bullet.score > 0)
    .slice(0, 2);

  const opening = `${sentence(`I am applying for the ${role} role at ${company} because it centres on ${joinWords(duties)}`)} I have selected the examples below from my work history because they relate to the requirements in your posting. Each example describes work I carried out at the employer named.`;
  const currentParagraph = currentBullets.map((bullet, index) => {
    const prefix = index === 0
      ? `At ${String(current.company || "").trim()}, I `
      : "I also ";
    return `- ${sentence(`${prefix}${lowerBullet(bullet.text)}`)}`;
  }).join("\n");

  let previousEmployer = "";
  const earlierParagraph = earlier.map((bullet, index) => {
    const employer = String(bullet.role.company || "").trim();
    const prefix = index === 0
      ? `Previously, at ${employer}, I `
      : employer === previousEmployer
        ? "I also "
        : `At ${employer}, I `;
    previousEmployer = employer;
    return `- ${sentence(`${prefix}${lowerBullet(bullet.text)}`)}`;
  }).join("\n");

  const selectedText = [...currentBullets.map((b) => b.text), ...earlier.map((b) => b.text)].join("\n");
  const skills = input.requirements.filter(handsOnTerm).filter((term) => termInText(term, `${selectedText}\n${input.profileText}`)).slice(0, 4);
  const paragraphs = [opening, currentParagraph];
  if (earlierParagraph) paragraphs.push(earlierParagraph);
  if (skills.length >= 2) {
    const skillParagraph = sentence(`With hands-on experience in ${joinWords(skills)}, I would welcome a discussion about the responsibilities of this position and how the experience described above relates to the work your team needs`);
    paragraphs.push(`${skillParagraph}${input.rightToWork ? ` ${sentence(input.rightToWork)}` : ""}`);
  } else if (input.rightToWork) {
    paragraphs.push(sentence(input.rightToWork));
  }
  paragraphs.push("I would welcome the opportunity to discuss how I can contribute.");
  return proseCase([
    `Dear ${company} team,`,
    ...paragraphs,
    "Sincerely,",
    String(input.candidateName || "").trim(),
  ].filter(Boolean).join("\n\n"));
}
