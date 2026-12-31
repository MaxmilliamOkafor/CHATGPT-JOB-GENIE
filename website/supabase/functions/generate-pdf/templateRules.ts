import { EVIDENCE_LETTER_CLOSING, stripLetterClosings } from "../_shared/coverLetter.ts";
import { linkedInRange } from "../_shared/december11.ts";
export const CV_TEMPLATE = {
  pageWidth: 595,
  pageHeight: 842,
  left: 36,
  right: 560,
  nameSize: 24,
  contactSize: 9.5,
  sectionSize: 13.5,
  bodySize: 10.5,
  lineHeight: 15,
  bulletX: 66,
  skillColumns: [36, 211, 385],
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
  nameColour: [0.200, 0.200, 0.200] as const,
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
  // A bullet is never a heading ("- Investigative Skills", 31 Dec 2026).
  if (/^[-•*▪]\s/.test(trimmed)) return false;
  if (/[,;]/.test(trimmed) || /:\s*\S/.test(trimmed) || trimmed.split(/\s+/).length > 5) return false;
  return headers.some((h) => upper.startsWith(h) || upper.endsWith(h));
}

// ---- ONE HEADER, ALWAYS THE SAME (Max, 30 Dec 2026) ------------------------
// Three lines in fixed places on every CV, the same as the extension's
// (aiapply-format.js drawHeader): the name centred; the job title at the left
// margin with where you live and the move at the right one; phone, email,
// LinkedIn, GitHub and website from margin to margin.

const HEADER_COUNTRY: Record<string, string> = { ie: "Ireland", uk: "United Kingdom", gb: "United Kingdom", de: "Germany", fr: "France", nl: "Netherlands", es: "Spain", it: "Italy", pl: "Poland", pt: "Portugal", be: "Belgium", ch: "Switzerland", at: "Austria", se: "Sweden", dk: "Denmark", fi: "Finland", no: "Norway", lu: "Luxembourg", us: "United States" };

/** Where you live, one way: "Dublin, IE" and "Lucan, Co. Dublin, Ireland" are "Dublin, Ireland". */
export function headerPlace(value: string): string {
  return String(value || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim().replace(/[,;.]+$/, "")
    .replace(/^[^,]+,\s*(?:Co\.?|County)\s+([^,]+),/i, "$1,")
    .replace(/,\s*([A-Za-z]{2})$/, (whole, code) => HEADER_COUNTRY[code.toLowerCase()] ? `, ${HEADER_COUNTRY[code.toLowerCase()]}` : whole);
}

/** The move in a few words: city and country while short, then the country alone. */
export function headerMove(value: string): string {
  const found = /^relocating\s+(to|within)\s+(.+)$/i.exec(String(value || "").replace(/\s*\([^)]*\)/g, "").trim());
  if (!found) return "";
  let where = headerPlace(found[2]);
  if (where.length > 23 && where.includes(",")) {
    const bits = where.split(/\s*,\s*/), land = bits[bits.length - 1];
    const short = ({ "united kingdom": "UK", "united states": "US", "united arab emirates": "UAE" } as Record<string, string>)[land.toLowerCase()] || land;
    where = short !== land && `${bits[0]}, ${short}`.length <= 23 ? `${bits[0]}, ${short}` : (/^(?:UK|US|UAE)$|^netherlands/i.test(short) ? "the " : "") + short;
  }
  return `Relocating ${found[1].toLowerCase()} ${where}`;
}

/** The title in its room on one line: a long one gives up its last parts, whole. */
export function headerTitle(title: string, fits: (value: string) => boolean): string {
  const given = String(title || "").replace(/\s+/g, " ").trim();
  let value = given.replace(/\s*[([]?\s*\b[mfwdhx]\s*\/\s*[mfwdhx](?:\s*\/\s*[mfwdhx*])*\b\*?\s*[)\]]?/gi, " ").replace(/\s{2,}/g, " ").replace(/[\s,;:/-]+$/, "").trim() || given;
  if (fits(value)) return value;
  value = value.replace(/\s*\([^)]*\)/g, "").trim() || value;
  if (fits(value)) return value;
  const cuts = [...value.matchAll(/\s+[-|]\s+|\s*[,;:]\s+|\s*\/\s*/g)].map((cut) => cut.index as number).reverse();
  for (const at of cuts) { const part = value.slice(0, at).trim(); if (part.length > 5 && fits(part)) return part; }
  const words = value.split(" ");
  while (words.length > 1 && !fits(words.join(" "))) words.pop();
  while (words.length > 1 && /^(?:and|or|of|for|the|in|with|to|at|on|&|-|,)$/i.test(words[words.length - 1])) words.pop();
  let left = words.join(" ").replace(/[\s,;:&/-]+$/, "");
  while (left.length > 3 && !fits(left)) left = left.slice(0, -1);
  return left;
}
