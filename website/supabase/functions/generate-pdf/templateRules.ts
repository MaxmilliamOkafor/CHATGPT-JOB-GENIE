import { EVIDENCE_LETTER_CLOSING, stripLetterClosings } from "../_shared/coverLetter.ts";
import { linkedInRange } from "../_shared/december11.ts";
export const CV_TEMPLATE = {
  pageWidth: 595,
  pageHeight: 842,
  left: 15,
  right: 581,
  nameSize: 22.5,
  contactSize: 9,
  sectionSize: 13.5,
  bodySize: 10.5,
  lineHeight: 15,
  bulletX: 45,
  skillColumns: [15, 208, 400],
  text: [0.180, 0.239, 0.314] as const,
  lightRule: [0.914, 0.918, 0.929] as const,
};

/**
 * Two A4 pages by tightening in small steps down to 9.2 pt (extension FITS_AA).
 * Size and spacing change; content never does.
 */
export const CV_FITS = [
  { body: 10.5, lead: 15, gap: 3.75, role: 10.5, head: 23, sk: 19, top: 28 },
  { body: 10.5, lead: 14.4, gap: 3, role: 9, head: 22, sk: 17.5, top: 28 },
  { body: 10.2, lead: 13.8, gap: 2.6, role: 8, head: 21, sk: 16.5, top: 28 },
  { body: 10, lead: 13.3, gap: 2.2, role: 7, head: 20, sk: 15.5, top: 28 },
  { body: 9.8, lead: 12.9, gap: 2, role: 6, head: 19.5, sk: 14.5, top: 28 },
  { body: 9.6, lead: 12.5, gap: 1.8, role: 6, head: 19, sk: 13.8, top: 28 },
  { body: 9.4, lead: 12.1, gap: 1.6, role: 5, head: 18.5, sk: 13.2, top: 24 },
  { body: 9.2, lead: 11.7, gap: 1.4, role: 5, head: 18, sk: 12.6, top: 22 },
  { body: 9.2, lead: 11.3, gap: 1.2, role: 4, head: 17, sk: 12, top: 20 },
  { body: 9.2, lead: 11, gap: 1, role: 3, head: 16, sk: 11.6, top: 18 },
] as const;

const ISSUERS: Array<[RegExp, string]> = [[/\baws\b|amazon/i, "AWS"], [/azure|microsoft/i, "Microsoft"], [/kubernetes|\bcka\b|\bckad\b/i, "CNCF"], [/cissp|\(isc\)/i, "(ISC)2"], [/comptia/i, "CompTIA"], [/tensorflow|google|\bgcp\b/i, "Google"], [/terraform|hashicorp/i, "HashiCorp"], [/\bpmp\b|\bpmi\b/i, "PMI"], [/scrum/i, "Scrum Alliance"], [/salesforce/i, "Salesforce"], [/cisco|ccna|ccnp/i, "Cisco"], [/oracle/i, "Oracle"], [/itil/i, "AXELOS"]];

/** A certificate as [name, issuer]. The issuer is the one written, or the body that awards a named certificate; otherwise none. */
export function certificateParts(line: string): [string, string] {
  const value = String(line || "").replace(/^\s*[-•*]\s+/, "").trim();
  const piped = /^(.*?)\s+\|\s+(.+)$/.exec(value);
  if (piped) return [piped[1].trim(), piped[2].trim()];
  const dash = /^(.*?)\s+-\s+(.+)$/.exec(value);
  if (dash && ISSUERS.some(([re, name]) => re.test(dash[2]) && dash[2].trim().length <= name.length + 12) && !/professional|associate|expert|practitioner|specialty|foundation/i.test(dash[2])) return [dash[1].trim(), dash[2].trim()];
  const issuer = ISSUERS.find(([re]) => re.test(value));
  return [value, issuer ? issuer[1] : ""];
}

export const LETTER_TEMPLATE = {
  pageWidth: 595,
  pageHeight: 842,
  margin: 28.35,
  nameSize: 20,
  contactSize: 9.5,
  bodySize: 11,
  lineHeight: 16,
  nameColour: [0.102, 0.239, 0.400] as const,
  contactColour: [0.333, 0.333, 0.333] as const,
  bodyColour: [0.200, 0.200, 0.200] as const,
  ruleColour: [0.867, 0.867, 0.867] as const,
};

export const LETTER_CLOSING = EVIDENCE_LETTER_CLOSING;

/** Employment dates as LinkedIn writes them ("Jan 2023 \u2013 Present"); education keeps its graduation year rule. */
export function formatExperienceDates(raw: string): string {
  return linkedInRange(String(raw || "").trim());
}

/**
 * 14 Dec: the contact row stays on one A4 line by tightening its type in small
 * steps before it is allowed to wrap. Returns the first size that fits, or
 * null when even the smallest does not.
 */
export const CONTACT_SIZES = [9, 8.6, 8.2, 7.8, 7.4, 7];
export function contactRowSize(rowWidthAt: (size: number) => number, maxWidth: number, sizes: number[] = CONTACT_SIZES): number | null {
  for (const size of sizes) if (rowWidthAt(size) <= maxWidth) return size;
  return null;
}

/** A header item that is a web address, with or without https:// ("maxmilliamlabs-ai.web.app" was read as a place). */
export function isWebLink(part: string): boolean {
  const value = String(part || "").trim();
  return !value.includes("@") && (/https?:|linkedin|github/i.test(value) || /^(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|io|dev|app|me|net|org|ai|co|site|page|tech|xyz)(?:\/\S*)?$/i.test(value));
}

/** One centred contact row, or two rows split at the most balanced boundary. */
export function balancedContactRows(items: string[], widths: number[], maxWidth: number, separatorWidth = 14): number[][] {
  const indexes = items.map((_, index) => index);
  const rowWidth = (row: number[]) => row.reduce((sum, index) => sum + (widths[index] || 0), 0) + Math.max(0, row.length - 1) * separatorWidth;
  if (rowWidth(indexes) <= maxWidth || items.length < 2) return [indexes];
  let best = 1;
  let difference = Number.POSITIVE_INFINITY;
  for (let split = 1; split < items.length; split++) {
    const first = indexes.slice(0, split);
    const second = indexes.slice(split);
    if (rowWidth(first) > maxWidth || rowWidth(second) > maxWidth) continue;
    const next = Math.abs(rowWidth(first) - rowWidth(second));
    if (next < difference) {
      difference = next;
      best = split;
    }
  }
  return [indexes.slice(0, best), indexes.slice(best)];
}

export function justifiedWordSpacing(line: string, lineWidth: number, availableWidth: number): number {
  const spaces = String(line || "").trim().split(/\s+/).length - 1;
  if (spaces <= 0) return 0;
  return Math.max(0, (availableWidth - lineWidth) / spaces);
}

/** Removes repeated letter furniture before the PDF renderer adds it once. */
export function coverLetterBodyParagraphs(paragraphs: string[], candidateName: string): string[] {
  return paragraphs.map((paragraph) => stripLetterClosings(paragraph).replace(/\s{2,}/g, " ").trim()).filter((paragraph) => {
    if (!paragraph || paragraph === LETTER_CLOSING) return false;
    if (/^(?:dear\b|sincerely\s*,|kind regards\s*,|yours\s|re\s*:|date\s*:|subject\s*:)/i.test(paragraph)) return false;
    if (candidateName && paragraph === candidateName.trim()) return false;
    if (paragraph.includes("@") && paragraph.length < 200) return false;
    return true;
  });
}

/**
 * A section heading is a short line of its own. A Skills row that happens to
 * end in a heading word ("Job skills: ..., Technical projects", "...,
 * Leadership skills") is a row of skills, not the start of a new section
 * (18 Dec: the job ad's skill phrases often end in "skills", "projects" or
 * "experience").
 */
export function isCvSectionHeader(line: string, headers: string[]): boolean {
  const trimmed = String(line || "").trim();
  const upper = trimmed.toUpperCase().replace(/[:\s]+$/, "");
  if (headers.includes(upper)) return true;
  if (/[,;]/.test(trimmed) || /:\s*\S/.test(trimmed) || trimmed.split(/\s+/).length > 5) return false;
  return headers.some((h) => upper.startsWith(h) || upper.endsWith(h));
}
