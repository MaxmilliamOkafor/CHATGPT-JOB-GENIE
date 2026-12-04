import { PDFArray, PDFDocument, PDFFont, PDFName, PDFPage, PDFString, rgb } from "https://esm.sh/pdf-lib@1.17.1";
import { formatContactPhone } from "../_shared/contactPhone.ts";
import { sanitizeText } from "./documentIntegrity.ts";
import { CV_TEMPLATE, balancedContactRows, formatExperienceDates } from "./templateRules.ts";

export interface CvPdfData {
  personalInfo: {
    name: string;
    contact: {
      location?: string;
      phone?: string;
      email?: string;
      linkedin?: string;
      github?: string;
      portfolio?: string;
    };
  };
  targetTitle?: string;
  summary?: string;
  coreCompetencies?: string[];
  experience: Array<{ company: string; title: string; dates?: string; location?: string; bullets: string[] }>;
  education: Array<{ degree: string; school: string; dates?: string; gpa?: string }>;
  skillGroups?: Array<{ label: string; items: string[] }>;
  skills?: { primary?: string[]; secondary?: string[] };
  languages?: string[];
  certifications: string[];
  achievements?: Array<{ title: string; date: string; description: string }>;
  projects: Array<{ name: string; role?: string; dates?: string; technologies?: string[]; links?: string[]; bullets: string[] }>;
}

const displayUrl = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
const ensureUrl = (url: string) => /^https?:\/\//i.test(url) ? url : `https://${url}`;
const isMetadata = (text: string) => !text.trim() || /^(?:tech|tech stack|stack|technologies|tools|skills)\s*:/i.test(text.trim()) || /^(?:code|live|demo|repo|repository|source|url|link)\s*:\s*https?:\/\//i.test(text.trim()) || /^https?:\/\/\S+$/i.test(text.trim());

function certifications(items: string[]): string[] {
  return items.flatMap((raw) => String(raw || "").replace(/\s*[•▪◦⁃]\s*/g, "|").split(/\s*(?:;|\||\n|,(?![^()]*\)))\s*/).map((item) => item.trim()).filter(Boolean));
}

function groups(data: CvPdfData) {
  const out: Array<{ label: string; items: string[] }> = [];
  if (data.coreCompetencies?.length) out.push({ label: "Core", items: data.coreCompetencies });
  if (data.skillGroups?.length) out.push(...data.skillGroups);
  if (data.skills?.primary?.length) out.push({ label: "Technical", items: data.skills.primary });
  if (data.skills?.secondary?.length) out.push({ label: "Additional", items: data.skills.secondary });
  const seen = new Set<string>();
  return out.map((group) => ({
    label: group.label.trim(),
    items: group.items.map((item) => item.trim()).filter((item) => {
      const key = item.toLowerCase().replace(/\s*\(.*\)$/, "");
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  })).filter((group) => group.label && group.items.length);
}

export function renderAtsResume(pdfDoc: PDFDocument, fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont }, data: CvPdfData): PDFPage[] {
  const C = CV_TEMPLATE;
  const colour = rgb(...C.text);
  const lightRule = rgb(...C.lightRule);
  const contentWidth = C.right - C.left;
  const pages: PDFPage[] = [];
  let page = pdfDoc.addPage([C.pageWidth, C.pageHeight]);
  pages.push(page);
  let y = C.pageHeight - 42;

  const addPage = () => {
    page = pdfDoc.addPage([C.pageWidth, C.pageHeight]);
    pages.push(page);
    y = C.pageHeight - 28.35;
  };
  const ensureSpace = (needed: number) => {
    if (y - needed < 28.35) addPage();
  };
  const wrap = (text: string, font: PDFFont, size: number, maxWidth: number): string[] => {
    const words = sanitizeText(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        lines.push(current);
        current = word;
      } else current = candidate;
    }
    if (current) lines.push(current);
    return lines;
  };
  const addLink = (url: string, x: number, baseline: number, width: number, height: number) => {
    const annotation = pdfDoc.context.register(pdfDoc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: [x, baseline - 1, x + width, baseline + height],
      Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
    }));
    const existing = page.node.get(PDFName.of("Annots"));
    if (existing instanceof PDFArray) existing.push(annotation);
    else page.node.set(PDFName.of("Annots"), pdfDoc.context.obj([annotation]));
  };
  const wrapped = (text: string, x: number, maxWidth: number, font = fonts.regular, size = C.bodySize) => {
    for (const line of wrap(text, font, size, maxWidth)) {
      ensureSpace(C.lineHeight);
      page.drawText(line, { x, y, size, font, color: colour });
      y -= C.lineHeight;
    }
  };
  const section = (label: string) => {
    y -= 8;
    ensureSpace(52);
    page.drawLine({ start: { x: C.left, y }, end: { x: C.right, y }, thickness: 0.6, color: lightRule });
    y -= 17;
    page.drawText(label, { x: C.left, y, size: C.sectionSize, font: fonts.bold, color: colour });
    y -= 5;
    page.drawLine({ start: { x: C.left, y }, end: { x: C.right, y }, thickness: 0.8, color: colour });
    y -= 17;
  };
  const heading = (title: string, dates: string) => {
    const dateWidth = dates ? fonts.bold.widthOfTextAtSize(dates, C.bodySize) : 0;
    const lines = wrap(title, fonts.bold, C.bodySize, contentWidth - dateWidth - (dates ? 12 : 0));
    ensureSpace(lines.length * C.lineHeight + C.lineHeight);
    lines.forEach((line, index) => {
      page.drawText(line, { x: C.left, y, size: C.bodySize, font: fonts.bold, color: colour });
      if (index === 0 && dates) page.drawText(dates, { x: C.right - dateWidth, y, size: C.bodySize, font: fonts.bold, color: colour });
      y -= C.lineHeight;
    });
  };
  const bullet = (text: string) => {
    const lines = wrap(text, fonts.regular, C.bodySize, C.right - 57);
    lines.forEach((line, index) => {
      ensureSpace(C.lineHeight);
      if (index === 0) page.drawCircle({ x: C.bulletX, y: y + 3.2, size: 1.45, color: colour });
      page.drawText(line, { x: 57, y, size: C.bodySize, font: fonts.regular, color: colour });
      y -= C.lineHeight;
    });
    y -= 3;
  };

  const name = sanitizeText(data.personalInfo.name);
  const nameWidth = fonts.bold.widthOfTextAtSize(name, C.nameSize);
  page.drawText(name, { x: C.left + (contentWidth - nameWidth) / 2, y, size: C.nameSize, font: fonts.bold, color: colour });
  y -= 29;

  const contactItems = [
    data.personalInfo.contact.location,
    formatContactPhone(data.personalInfo.contact.phone || ""),
    data.personalInfo.contact.email,
    data.targetTitle,
    data.personalInfo.contact.linkedin ? displayUrl(data.personalInfo.contact.linkedin) : "",
  ].map((item) => sanitizeText(String(item || "")).trim()).filter(Boolean);
  const widths = contactItems.map((item) => fonts.regular.widthOfTextAtSize(item, C.contactSize));
  for (const row of balancedContactRows(contactItems, widths, contentWidth)) {
    const rowWidth = row.reduce((sum, index) => sum + widths[index], 0) + Math.max(0, row.length - 1) * 14;
    let x = C.left + (contentWidth - rowWidth) / 2;
    row.forEach((index, position) => {
      const text = contactItems[index];
      page.drawText(text, { x, y, size: C.contactSize, font: fonts.regular, color: colour });
      const link = text.includes("@") ? `mailto:${text}` : /linkedin\.com/i.test(text) ? ensureUrl(data.personalInfo.contact.linkedin || text) : "";
      if (link) addLink(link, x, y, widths[index], C.contactSize);
      x += widths[index];
      if (position < row.length - 1) {
        page.drawCircle({ x: x + 5, y: y + 3, size: 1.25, color: colour });
        x += 14;
      }
    });
    y -= 14;
  }
  y -= 5;

  if (data.summary?.trim()) {
    section("SUMMARY");
    wrapped(data.summary, C.left, contentWidth);
  }

  const experience = data.experience.filter((entry) => entry.company?.trim().length >= 2 && !/^(?:professional |work )?experience$/i.test(entry.company.trim()));
  if (experience.length) {
    section("EXPERIENCE");
    experience.forEach((entry, index) => {
      heading(`${sanitizeText(entry.title)} | ${sanitizeText(entry.company)}`, formatExperienceDates(entry.dates || ""));
      for (const item of entry.bullets || []) if (!isMetadata(item)) bullet(item);
      if (index < experience.length - 1) y -= 5;
    });
  }

  if (data.education.length) {
    section("EDUCATION");
    for (const entry of data.education) {
      heading(`${entry.degree}${entry.gpa ? ` | ${entry.gpa}` : ""} | ${entry.school}`, sanitizeText(entry.dates || ""));
      y -= 3;
    }
  }

  const skillGroups = groups(data);
  if (skillGroups.length) {
    section("SKILLS");
    for (const group of skillGroups) {
      wrapped(group.label, C.left, contentWidth, fonts.bold);
      for (let offset = 0; offset < group.items.length; offset += 3) {
        const cells = group.items.slice(offset, offset + 3);
        const lines = cells.map((item, index) => wrap(item, fonts.bold, C.bodySize, (index === 2 ? C.right : C.skillColumns[index + 1]) - C.skillColumns[index] - 10));
        const rowLines = Math.max(...lines.map((cell) => cell.length));
        ensureSpace(rowLines * C.lineHeight);
        for (let line = 0; line < rowLines; line++) {
          cells.forEach((_, index) => {
            const text = lines[index][line];
            if (text) page.drawText(text, { x: C.skillColumns[index], y, size: C.bodySize, font: fonts.bold, color: colour });
          });
          y -= C.lineHeight;
        }
      }
      y -= 3;
    }
  }

  if (data.languages?.length) {
    section("LANGUAGES");
    const columns = data.languages.length === 4 ? 4 : Math.min(3, data.languages.length);
    const width = contentWidth / columns;
    for (let offset = 0; offset < data.languages.length; offset += columns) {
      const cells = data.languages.slice(offset, offset + columns);
      const lines = cells.map((item) => wrap(item, fonts.bold, C.bodySize, width - 8));
      const rowLines = Math.max(...lines.map((cell) => cell.length));
      ensureSpace(rowLines * C.lineHeight);
      for (let line = 0; line < rowLines; line++) {
        cells.forEach((_, index) => {
          const text = lines[index][line];
          if (text) page.drawText(text, { x: C.left + index * width, y, size: C.bodySize, font: fonts.bold, color: colour });
        });
        y -= C.lineHeight;
      }
    }
  }

  const certificateLines = certifications(data.certifications || []);
  for (const item of data.achievements || []) certificateLines.push(`${item.title}${item.date ? ` (${item.date})` : ""}${item.description ? `, ${item.description}` : ""}`);
  if (certificateLines.length) {
    section("CERTIFICATES");
    for (const item of certificateLines) wrapped(item, C.left, contentWidth);
  }

  if (data.projects.length) {
    section("TECHNICAL PROJECTS");
    data.projects.forEach((project, index) => {
      heading(`${project.name || ""}${project.role ? ` | ${project.role}` : ""}`, formatExperienceDates(project.dates || ""));
      if (project.technologies?.length) wrapped(`Tech: ${project.technologies.join(", ")}`, C.left, contentWidth, fonts.italic);
      for (const item of project.bullets || []) if (!isMetadata(item)) bullet(item);
      for (const link of project.links || []) wrapped(link, C.bulletX, C.right - C.bulletX, fonts.regular, 9);
      if (index < data.projects.length - 1) y -= 5;
    });
  }
  return pages;
}
