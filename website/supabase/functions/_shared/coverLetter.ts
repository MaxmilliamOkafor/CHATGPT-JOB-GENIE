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

import { handsOnTerm, proseCase, jobProofFor } from './decemberRules.ts';
import { rolePostingText } from './postingRequirements.ts';
import { sharedThemes, LETTER_THEMES } from './letterThemes.ts';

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

export const EVIDENCE_LETTER_CLOSING = "I would welcome a conversation about how I can help.";
const LETTER_CLOSE_RE = /I (?:would welcome (?:the opportunity to discuss how I can contribute|a conversation about how I can help)|am available for a call[^.!?\n]*)[.!?]?/gi;

/** Old saved letters and new drafts share one closing, without altering eligibility or notice. */
export function stripLetterClosings(text: string): string {
  return String(text || "").replace(LETTER_CLOSE_RE, "").replace(/[ \t]{2,}/g, " ").trim();
}

export function normaliseLetterClosing(letter: string): string {
  const text = stripLetterClosings(letter);
  const signOff = /^(?:Sincerely|Kind regards|Yours sincerely|Yours faithfully|Best regards|Regards)[^\n]*$/im;
  const match = signOff.exec(text);
  if (!match) return `${text}\n\n${EVIDENCE_LETTER_CLOSING}`.trim();
  return `${text.slice(0, match.index).trim()} ${EVIDENCE_LETTER_CLOSING}\n\n${text.slice(match.index).trim()}`;
}

/** Letter-only names: no inferred brand, and no changes to CV or saved job names. */
export function letterTargetNames(role: string, company: string, posting = ""): { role: string; company: string } {
  const title = String(role || "").trim().replace(/([A-Za-z])\s*-\s*(Finance)\b/gi, "$1, $2");
  let name = String(company || "").trim().replace(/^(?:\d+|[A-Z]{2,4}\d+)\s+/, "");
  const words = String(role || "").trim().split(/\s+/);
  for (let count = words.length; count >= 2; count--) {
    const suffix = words.slice(0, count).join(" ");
    if (name.toLowerCase().endsWith(` ${suffix.toLowerCase()}`)) {
      name = name.slice(0, -suffix.length).trim();
      break;
    }
  }
  const plain = name.replace(/(?:,?\s+)(?:Limited|Ltd\.?|Inc\.?|LLC|PLC|GmbH|Corporation)(?:\s*)$/i, "").trim();
  if (/\bSFDC\b/i.test(name) && termInText("Salesforce", posting)) name = "Salesforce";
  else if (plain && termInText(plain, posting)) name = plain;
  return { role: title, company: name };
}

export function normaliseLetterTargets(letter: string, role: string, company: string, posting = ""): string {
  const names = letterTargetNames(role, company, posting);
  let text = String(letter || "");
  for (const [before, after] of [[company, names.company], [role, names.role]]) {
    if (!before || before === after) continue;
    text = text.replace(new RegExp(before.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), after);
  }
  return text;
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
  const { role, company } = letterTargetNames(input.role, input.company, input.posting);
  if (!role || !company || !input.roles.length) return "";

  const rolePosting = rolePostingText(input.posting);
  const kinds = jobProofFor(role, rolePosting);
  const finance = kinds.some((item) => item.kind === 'finance');
  const experienceText = input.roles.flatMap(roleBullets).join('\n');
  const named = [...new Set(input.requirements.map((r) => r.trim()).filter((term) =>
    handsOnTerm(term) && (!/^[A-Z]{2,}$/.test(term) || /^(?:SQL|AWS|GCP|NLP)$/.test(term)) && termInText(term, rolePosting) && termInText(term, experienceText)
  ))].slice(0, 3);
  // Fewer than two named needs: the kinds of work the ad asks for and a saved
  // bullet shows complete the opening, instead of "the work I did at Meta".
  const ARCHITECTURE = 'solution architecture';
  const shows = (duty: string, bullet: string): boolean => (duty === ARCHITECTURE && /\barchitect/i.test(bullet)) || termInText(duty, bullet)
    || LETTER_THEMES.some((theme) => theme.label === duty && theme.shown.test(bullet));
  const asked = finance || named.length >= 2 ? named : [
    ...named,
    ...sharedThemes(role, rolePosting, input.roles.flatMap(roleBullets)).map((theme) => theme.label)
      .filter((label) => !named.some((term) => termInText(term, label) || termInText(label, term))),
  ].slice(0, 3);
  // An architect job is about architecture, not three tools (GE Vernova, 29 Dec 2026).
  const duties = !finance && /\barchitect\b/i.test(role) && /\barchitect/i.test(experienceText) && !asked.some((duty) => /architect/i.test(duty))
    ? [ARCHITECTURE, ...asked].slice(0, 3) : asked;

  const postingWords = new Set(contentWords(rolePosting));
  const postingPairs = bigrams(rolePosting);
  const titleWords = new Set(contentWords(role));
  const salesRole = /\b(sales|account executive|business development)\b/i.test(role);
  const ranked = (item: EvidenceRole) => roleBullets(item)
    .map((text, index) => {
      let score = bulletScore(text, postingWords, postingPairs, titleWords, salesRole)
        + duties.filter((term) => shows(term, text)).length * 12
        + (kinds.some((kind) => kind.proof.test(text)) ? 30 : 0)
        - (!salesRole && /\bmentor|junior engineers/i.test(text) && !/\bmentor/i.test(rolePosting) ? 12 : 0);
      if (finance && /credit risk/i.test(text)) score += 100;
      else if (finance && /IFRS 9/i.test(text)) score += 90;
      else if (finance && /regulatory/i.test(text)) score += 80;
      return { text, index, score, role: item };
    }).sort((a, b) => b.score - a.score || a.index - b.index);

  const currentIndex = input.roles.findIndex((item) => {
    const end = String(item?.endDate || item?.end_date || "").trim();
    return !end || /present|current/i.test(end);
  });
  const current = input.roles[currentIndex >= 0 ? currentIndex : 0];
  const all = input.roles.flatMap(ranked);
  let selected = finance
    ? all.filter((item) => kinds.some((kind) => kind.proof.test(item.text))).sort((a, b) => b.score - a.score).slice(0, 4)
    : [
        ...ranked(current).slice(0, 2),
        ...all.filter((item) => item.role !== current).sort((a, b) => b.score - a.score).filter((item) => item.score > 0).slice(0, 2),
      ];
  if (!selected.length) return "";

  const fallback = selected[0];
  const fallbackKind = kinds.find((kind) => kind.label && kind.proof.test(fallback.text));
  // Find the smallest employer set covering every duty, in saved history order.
  const employers = [...new Set(input.roles.map((item) => String(item.company || '').trim()).filter(Boolean))];
  const covers = (names: string[]) => duties.every((duty) => input.roles.some((item) => names.includes(String(item.company || '').trim()) && roleBullets(item).some((bullet) => shows(duty, bullet))));
  let dutyEmployers: string[] = [];
  const choose = (size: number, from = 0, names: string[] = []): boolean => {
    if (names.length === size) { if (covers(names)) { dutyEmployers = names; return true; } return false; }
    for (let i = from; i < employers.length; i++) if (choose(size, i + 1, [...names, employers[i]])) return true;
    return false;
  };
  if (duties.length) for (let size = 1; size <= Math.min(3, employers.length); size++) if (choose(size)) break;
  // THE LETTER PROVES WHAT ITS OPENING NAMES (26 Dec 2026). Ornua's opened on
  // "the work I did at Citi" and never told any of it; Toast's named data
  // pipelines without the pipeline. Each named need gets a saved bullet from an
  // employer the opening credits, then the best of the rest fills the places.
  if (!finance && dutyEmployers.length) {
    const credited = (item: typeof selected[number]) => dutyEmployers.includes(String(item.role.company || '').trim());
    const open = new Set(duties);
    const byProof = (pool: typeof selected, places: number, most: number): typeof selected => {
      const picks: typeof selected = [];
      while (picks.length < most && open.size) {
        const best = pool.filter((item) => credited(item) && !picks.includes(item))
          .map((item) => {
            const told = duties.filter((duty) => open.has(duty) && shows(duty, item.text));
            // Doing the work proves it better than teaching it; ties follow the opening's order.
            return { item, n: told.length && told.length - (/^(?:Trained|Mentor)/.test(item.text) ? 0.9 : 0), first: duties.indexOf(told[0]) };
          })
          .filter((x) => x.n).sort((a, b) => b.n - a.n || a.first - b.first || b.item.score - a.item.score)[0];
        if (!best) break;
        picks.push(best.item);
        duties.forEach((duty) => { if (shows(duty, best.item.text)) open.delete(duty); });
      }
      for (const item of [...pool.filter(credited), ...pool.filter((x) => !credited(x))]) if (picks.length < places && !picks.includes(item)) picks.push(item);
      return picks;
    };
    const now = byProof(ranked(current), 2, 3);
    const before = byProof(all.filter((item) => item.role !== current && item.score > 0).sort((a, b) => b.score - a.score), 2, 3);
    // One employer's stories stay together.
    const order = [...new Set(before.map((item) => String(item.role.company || '').trim()))];
    selected = [...now, ...order.flatMap((name) => before.filter((item) => String(item.role.company || '').trim() === name))];
  }
  const onlyCurrent = dutyEmployers.length === 1 && currentIndex >= 0 && dutyEmployers[0] === String(current.company || '').trim();
  const opening = duties.length && dutyEmployers.length
    ? `${sentence(`I am applying for the ${role} role at ${company}`)} ${sentence(`It centres on ${joinWords(duties)}, ${dutyEmployers.length === 1 ? `the work I ${onlyCurrent ? 'do' : 'did'} at ${dutyEmployers[0]}` : `work I have done at ${joinWords(dutyEmployers)}`}`)}`
    : fallbackKind && String(fallback.role.company || '').trim()
      ? sentence(`I am applying for the ${role} role at ${company} because it builds on the ${fallbackKind.label} work I did at ${String(fallback.role.company).trim()}`)
      // Nothing shared to name: the letter goes straight to the work itself.
      : sentence(`I am applying for the ${role} role at ${company}`);

  let lastEmployer = '';
  let currentMentioned = false;
  let previouslyUsed = false;
  const proofSentence = (item: typeof selected[number]) => {
    const employer = String(item.role.company || '').trim();
    const isCurrent = currentIndex >= 0 && employer === String(current.company || '').trim();
    let prefix = `At ${employer}, I`;
    if (isCurrent && !currentMentioned) {
      prefix = `In my current role${onlyCurrent ? '' : ` at ${employer}`}, I`;
      currentMentioned = true;
    } else if (lastEmployer === employer) prefix = 'I also';
    else if (!isCurrent && !previouslyUsed) { prefix = `Previously, at ${employer}, I`; previouslyUsed = true; }
    lastEmployer = employer;
    return sentence(`${prefix} ${lowerBullet(item.text)}`);
  };
  const split = finance ? 2 : Math.max(1, selected.filter((item) => item.role === current).length);
  const firstProof = selected.slice(0, split).map(proofSentence).join(' ');
  const secondProof = selected.slice(split).map(proofSentence).join(' ');

  const paragraphs = [opening, firstProof];
  if (secondProof) paragraphs.push(secondProof);
  const closing: string[] = [];
  if (input.rightToWork) closing.push(sentence(input.rightToWork));
  closing.push(EVIDENCE_LETTER_CLOSING);

  let text = proseCase([`Dear ${company} team,`, ...paragraphs, closing.join(' '), "Sincerely,", String(input.candidateName || "").trim()].filter(Boolean).join("\n\n"));
  const words = () => text.split(/\s+/).filter(Boolean).length;
  if (words() < 180) {
    {
      // 14 Dec: a short letter gains more saved work, never a line that could
      // sit in any letter ("These examples show how my saved work history...").
      const used = new Set(selected.map((item) => item.text));
      const more = all.filter((item) => !used.has(item.text) && item.score > 0 && String(item.role.company || '').trim()).sort((a, b) => b.score - a.score || a.index - b.index);
      const extra: string[] = [];
      const count = (value: string) => value.split(/\s+/).filter(Boolean).length;
      for (const item of more) {
        if (extra.length >= 3 || words() + count(extra.join(' ')) >= 180) break;
        // 18 Dec: opened "At <employer>, I ..." with the bullet's own words, no "also".
        extra.push(proofSentence(item));
      }
      if (extra.length) {
        if (paragraphs.length >= 3) paragraphs[paragraphs.length - 1] = `${paragraphs[paragraphs.length - 1]} ${extra.join(' ')}`;
        else paragraphs.push(extra.join(' '));
      }
    }
    text = proseCase([`Dear ${company} team,`, ...paragraphs, closing.join(' '), "Sincerely,", String(input.candidateName || "").trim()].filter(Boolean).join("\n\n"));
  }
  return text;
}
