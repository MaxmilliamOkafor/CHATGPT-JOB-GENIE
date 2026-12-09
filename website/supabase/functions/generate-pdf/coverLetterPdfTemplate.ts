import { PDFDocument, PDFFont, PDFPage, rgb, setWordSpacing } from "https://esm.sh/pdf-lib@1.17.1";
import { formatContactPhone } from "../_shared/contactPhone.ts";
import { sanitizeText } from "./documentIntegrity.ts";
import { LETTER_CLOSING, LETTER_TEMPLATE, coverLetterBodyParagraphs, justifiedWordSpacing } from "./templateRules.ts";

export interface LetterPdfData {
  personalInfo: { name: string; contact: { phone?: string; email?: string } };
  company?: string;
  paragraphs: string[];
  greeting?: string;
}

export function renderAtsCoverLetter(
  pdfDoc: PDFDocument,
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont },
  data: LetterPdfData,
): PDFPage[] {
  const C = LETTER_TEMPLATE;
  const page = pdfDoc.addPage([C.pageWidth, C.pageHeight]);
  const width = C.pageWidth - C.margin * 2;
  const nameColour = rgb(...C.nameColour);
  const contactColour = rgb(...C.contactColour);
  const bodyColour = rgb(...C.bodyColour);
  let y = C.pageHeight - C.margin - C.nameSize;
  const name = sanitizeText(data.personalInfo.name);

  page.drawText(name, { x: C.margin, y, size: C.nameSize, font: fonts.bold, color: nameColour });
  y -= 31;
  page.drawText("P:", { x: C.margin, y, size: C.bodySize, font: fonts.bold, color: contactColour });
  page.drawText(formatContactPhone(data.personalInfo.contact.phone || ""), {
    x: C.margin + 18, y, size: C.bodySize, font: fonts.regular, color: contactColour,
  });
  y -= C.lineHeight;
  page.drawText("E:", { x: C.margin, y, size: C.bodySize, font: fonts.bold, color: contactColour });
  page.drawText(sanitizeText(data.personalInfo.contact.email || ""), {
    x: C.margin + 18, y, size: C.bodySize, font: fonts.regular, color: contactColour,
  });
  y -= 20;
  page.drawLine({
    start: { x: C.margin, y },
    end: { x: C.margin + width, y },
    thickness: 0.6,
    color: rgb(...C.ruleColour),
  });
  y -= 22;
  const date = new Date().toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });
  page.drawText(date, { x: C.margin, y, size: C.bodySize, font: fonts.regular, color: contactColour });
  y -= 27;
  const greeting = data.greeting || (data.company ? `Dear ${sanitizeText(data.company)} team,` : "Dear Hiring Manager,");
  page.drawText(greeting, { x: C.margin, y, size: C.bodySize, font: fonts.regular, color: bodyColour });
  y -= 24;

  const wrap = (text: string, availableWidth = width): string[] => {
    const words = sanitizeText(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && fonts.regular.widthOfTextAtSize(candidate, C.bodySize) > availableWidth) {
        lines.push(current);
        current = word;
      } else current = candidate;
    }
    if (current) lines.push(current);
    return lines;
  };

  const drawSpaced = (text: string, spacing: number, font = fonts.regular, x = C.margin) => {
    page.pushOperators(setWordSpacing(spacing));
    page.drawText(text, { x, y, size: C.bodySize, font, color: bodyColour });
    page.pushOperators(setWordSpacing(0));
  };

  for (const paragraph of coverLetterBodyParagraphs(data.paragraphs, name)) {
    const items = /^\s*[-•]\s/m.test(paragraph) ? paragraph.split(/\n(?=\s*[-•]\s)/) : [paragraph];
    for (const item of items) {
      const bullet = /^\s*[-•]\s/.test(item);
      const indent = bullet ? 12 : 0;
      const lines = wrap(item.replace(/^\s*[-•]\s+/, ''), width - indent);
      if (bullet) page.drawCircle({ x: C.margin + 3, y: y + 3, size: 1.7, color: bodyColour });
      lines.forEach((line, index) => {
        const last = index === lines.length - 1;
        const spacing = last ? 0 : justifiedWordSpacing(line, fonts.regular.widthOfTextAtSize(line, C.bodySize), width - indent);
        drawSpaced(line, spacing, fonts.regular, C.margin + indent);
        y -= C.lineHeight;
      });
      if (bullet) y -= 4;
    }
    y -= 8;
  }

  y -= 8;
  drawSpaced(LETTER_CLOSING, 0);
  y -= 24;
  drawSpaced("Sincerely,", 0);
  y -= 24;
  drawSpaced(name, 0, fonts.bold);
  return [page];
}
