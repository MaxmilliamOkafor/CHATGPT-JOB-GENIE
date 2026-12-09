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

export const LETTER_TEMPLATE = {
  pageWidth: 595,
  pageHeight: 842,
  margin: 28.35,
  nameSize: 24,
  bodySize: 11,
  lineHeight: 16,
  nameColour: [0.102, 0.239, 0.400] as const,
  contactColour: [0.333, 0.333, 0.333] as const,
  bodyColour: [0.200, 0.200, 0.200] as const,
  ruleColour: [0.867, 0.867, 0.867] as const,
};

export const LETTER_CLOSING = "I would welcome the opportunity to discuss how I can contribute.";

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function monthYear(raw: string): string {
  const text = String(raw || "").trim();
  if (/present|current/i.test(text)) return "Present";
  let match = /(?:^|\D)(\d{1,2})[-\/]((?:19|20)\d{2})(?:\D|$)/.exec(text);
  if (match) return `${match[1].padStart(2, "0")}/${match[2]}`;
  match = /(?:^|\D)((?:19|20)\d{2})[-\/](\d{1,2})(?:\D|$)/.exec(text);
  if (match) return `${match[2].padStart(2, "0")}/${match[1]}`;
  const named = /(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+((?:19|20)\d{2})/i.exec(text);
  if (named) return `${String(MONTHS[named[1].toLowerCase()]).padStart(2, "0")}/${named[2]}`;
  const year = /(?:19|20)\d{2}/.exec(text);
  return year?.[0] || "";
}

/** Employment dates only; education continues to use its graduation year rule. */
export function formatExperienceDates(raw: string): string {
  const text = String(raw || "").trim().replace(/[\u2012-\u2015\u2212]/g, "-");
  if (!text) return "";
  const parts = text.split(/\s+(?:to|-)\s+/i).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const start = monthYear(parts[0]);
    const end = monthYear(parts.slice(1).join(" "));
    return [start, end].filter(Boolean).join(" to ");
  }
  return monthYear(text);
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
  return paragraphs.map((paragraph) => paragraph.split(LETTER_CLOSING).join('').replace(/\s{2,}/g, ' ').trim()).filter((paragraph) => {
    if (!paragraph || paragraph === LETTER_CLOSING) return false;
    if (/^(?:dear\b|sincerely\s*,|kind regards\s*,|yours\s|re\s*:|date\s*:|subject\s*:)/i.test(paragraph)) return false;
    if (candidateName && paragraph === candidateName.trim()) return false;
    if (paragraph.includes("@") && paragraph.length < 200) return false;
    return true;
  });
}
