import { PDFDocument, PDFFont, PDFPage, rgb } from "https://esm.sh/pdf-lib@1.17.1";
import { formatContactPhone } from "../_shared/contactPhone.ts";
import { sanitizeText } from "./documentIntegrity.ts";
import { LETTER_CLOSING, LETTER_TEMPLATE, coverLetterBodyParagraphs } from "./templateRules.ts";
import { signatureDimensions, type CoverLetterStyle } from "./coverLetterStyle.ts";
import { letterTargetNames, normaliseLetterTargets } from "../_shared/coverLetter.ts";

export interface LetterPdfData {
  personalInfo: { name: string; contact: { location?: string; phone?: string; email?: string; linkedin?: string } };
  company?: string;
  paragraphs: string[];
  greeting?: string;
  signOff?: string;
  style?: CoverLetterStyle;
  jobTitle?: string;
  posting?: string;
}

export function letterContactLine(contact: LetterPdfData["personalInfo"]["contact"]): string {
  return [contact.location, formatContactPhone(contact.phone || ""), contact.email, contact.linkedin]
    .map((item) => sanitizeText(String(item || "")).trim()).filter(Boolean).join(" · ");
}

export async function renderAtsCoverLetter(
  pdfDoc: PDFDocument,
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont },
  data: LetterPdfData,
): Promise<PDFPage[]> {
  const C = LETTER_TEMPLATE;
  const width = C.pageWidth - C.margin * 2;
  const nameColour = rgb(...C.nameColour);
  const contactColour = rgb(...C.contactColour);
  const bodyColour = rgb(...C.bodyColour);
  const name = sanitizeText(data.personalInfo.name);
  const wrap = (text: string): string[] => {
    const words = sanitizeText(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && fonts.regular.widthOfTextAtSize(candidate, C.bodySize) > width) {
        lines.push(current);
        current = word;
      } else current = candidate;
    }
    if (current) lines.push(current);
    return lines;
  };
  const target = letterTargetNames(data.jobTitle || "", data.company || "", data.posting || "");
  const clean = (text: string) => normaliseLetterTargets(text, data.jobTitle || "", data.company || "", data.posting || "");
  const body = coverLetterBodyParagraphs(data.paragraphs.map(clean), name);
  if (body.length) body[body.length - 1] += ` ${LETTER_CLOSING}`;
  else body.push(LETTER_CLOSING);
  const rows = body.map(wrap);
  const savedSignOff = data.paragraphs.join("\n").match(/^(?:sincerely|yours sincerely|yours faithfully|kind regards|best regards|regards)[^\n]*$/im)?.[0];
  const signOff = sanitizeText(data.signOff || savedSignOff || "Sincerely,");
  let image;
  let dimensions = { width: 0, height: 0 };
  if (data.style?.signature) {
    const bytes = Uint8Array.from(atob(data.style.signature.png), (c) => c.charCodeAt(0));
    image = await pdfDoc.embedPng(bytes);
    const inches = signatureDimensions({ ...data.style.signature, w: image.width, h: image.height });
    dimensions = { width: inches.width * 72, height: inches.height * 72 };
  }
  const top = C.pageHeight - C.margin - C.nameSize;
  const bodyTop = top - 22 - 20 - 22 - 27 - 24;
  const lineCount = rows.reduce((count, lines) => count + lines.length, 0);
  const ending = 24 + 24 + (image ? 9 + dimensions.height : 0);
  const fit = [{ lead: C.lineHeight, gap: 8 }, { lead: 15, gap: 6 }, { lead: 14, gap: 4 }, { lead: 13.2, gap: 2 }]
    .find(({ lead, gap }) => bodyTop - lineCount * lead - rows.length * gap - ending >= C.margin);
  if (!fit) throw new Error("The cover letter is too long for one page at 11pt. Shorten the letter before exporting.");

  const page = pdfDoc.addPage([C.pageWidth, C.pageHeight]);
  let y = top;
  // The same name line as the CV (31 Dec 2026): small capitals, centred.
  const nameRuns = name.toUpperCase().split(/(\s+)/).filter(Boolean).flatMap((word): Array<[string, number]> => /^\s+$/.test(word) ? [["", 5.5]] : word.length > 1 ? [[word[0], 22], [word.slice(1), 17.6]] : [[word, 22]]);
  const runWidth = ([part, size]: [string, number]) => part ? fonts.regular.widthOfTextAtSize(part, size) : size;
  let nameX = C.margin + (width - nameRuns.reduce((sum, run) => sum + runWidth(run), 0)) / 2;
  for (const run of nameRuns) { if (run[0]) page.drawText(run[0], { x: nameX, y, size: run[1], font: fonts.regular, color: nameColour }); nameX += runWidth(run); }
  y -= 22;
  const contact = letterContactLine(data.personalInfo.contact);
  const contactWidth = fonts.regular.widthOfTextAtSize(contact, C.contactSize);
  const contactSize = contactWidth > width ? C.contactSize * width / contactWidth : C.contactSize;
  if (contact) page.drawText(contact, { x: C.margin + (width - contactWidth * contactSize / C.contactSize) / 2, y, size: contactSize, font: fonts.regular, color: contactColour });
  y -= 20;
  page.drawLine({ start: { x: C.margin, y }, end: { x: C.margin + width, y }, thickness: 0.6, color: rgb(...C.ruleColour) });
  y -= 22;
  const date = new Date().toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });
  page.drawText(date, { x: C.margin, y, size: C.bodySize, font: fonts.regular, color: contactColour });
  y -= 27;
  page.drawText(sanitizeText(clean(data.greeting || (target.company ? `Dear ${target.company} team,` : "Dear Hiring Manager,"))), { x: C.margin, y, size: C.bodySize, font: fonts.regular, color: bodyColour });
  y -= 24;
  const draw = (text: string) => page.drawText(text, { x: C.margin, y, size: C.bodySize, font: fonts.regular, color: bodyColour });
  for (const lines of rows) {
    for (const line of lines) { draw(line); y -= fit.lead; }
    y -= fit.gap;
  }
  y -= 8;
  draw(signOff);
  y -= 24;
  draw(name);
  if (image && data.style?.signature) {
    y -= 9 + dimensions.height;
    const align = data.style.signature.align;
    const x = align === "right" ? C.margin + width - dimensions.width : align === "center" ? C.margin + (width - dimensions.width) / 2 : C.margin;
    page.drawImage(image, { x, y, ...dimensions });
  }
  return [page];
}
