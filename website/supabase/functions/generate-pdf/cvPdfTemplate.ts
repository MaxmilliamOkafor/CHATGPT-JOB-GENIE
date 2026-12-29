import { PDFArray, PDFDocument, PDFFont, PDFName, PDFPage, PDFString, rgb } from "https://esm.sh/pdf-lib@1.17.1";
import { formatContactPhone } from "../_shared/contactPhone.ts";
import { sanitizeText } from "./documentIntegrity.ts";
import { nameOnly } from "../_shared/decemberRules.ts";
import { CV_TEMPLATE, CV_FITS, certificateParts, contactRowSize, formatExperienceDates } from "./templateRules.ts";
import { contactLink } from "../_shared/december14.ts";
import { cleanSkillLines } from "../_shared/december11.ts";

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

const displayUrl = (url: string) => contactLink(url);
const ensureUrl = (url: string) => /^https?:\/\//i.test(url) ? url : `https://${url}`;
const isMetadata = (text: string) => !text.trim() || /^(?:tech|tech stack|stack|technologies|tools|skills)\s*:/i.test(text.trim()) || /^(?:code|live|demo|repo|repository|source|url|link)\s*:\s*https?:\/\//i.test(text.trim()) || /^https?:\/\/\S+$/i.test(text.trim());

function certifications(items: string[]): string[] {
  return items.flatMap((raw) => String(raw || "").replace(/\s*[•▪◦⁃]\s*/g, "\n").split(/\s*(?:;|\n)\s*/).map((item) => item.trim()).filter(Boolean));
}

/** Every skill once, no group labels, no soft words (a section fitted to its job ad prints as fitted); spoken languages apart. */
function skillCells(data: CvPdfData): { skills: string[]; spoken: string[] } {
  const lines: string[] = [];
  if (data.coreCompetencies?.length) lines.push(data.coreCompetencies.join(", "));
  for (const group of data.skillGroups || []) lines.push(`${group.label}: ${group.items.join(", ")}`);
  if (data.skills?.primary?.length) lines.push(data.skills.primary.join(", "));
  if (data.skills?.secondary?.length) lines.push(data.skills.secondary.join(", "));
  const cleaned = cleanSkillLines(lines, [], String((data as any).posting || ""));
  return { skills: cleaned.skills.map((item) => (/^[a-z]/.test(item) && !/^[a-z]+[A-Z.]/.test(item) ? item[0].toUpperCase() + item.slice(1) : item)), spoken: cleaned.spoken };
}

/**
 * The layout of the CVs that won interviews (extension buildCvAA): centred
 * name, the job title on its own line, one " | " contact row, fixed section order,
 * "Role | Company" with dates, square bullets, skills three per row, and
 * "Name | Issuer" certificates. Two A4 pages are reached by tightening size
 * and spacing in small steps, never by cutting a role, a figure or a section,
 * and no role line is repeated at the top of a page.
 * `trace` receives every string drawn, in order, for tests.
 */
export function renderAtsResume(pdfDoc: PDFDocument, fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont }, data: CvPdfData, fit = 0, trace?: string[]): PDFPage[] {
  // The fit is found by measuring only (no drawing), then the page is drawn
  // once: ten full renders exceeded the function's CPU allowance.
  let chosen = Math.min(fit, CV_FITS.length - 1);
  while (chosen < CV_FITS.length - 1 && layoutCv(pdfDoc, fonts, data, chosen, true).count > 2) chosen++;
  const drawn = layoutCv(pdfDoc, fonts, data, chosen, false);
  if (trace) trace.push(...drawn.trace);
  return drawn.pages;
}

const widthCache = new WeakMap<PDFFont, Map<string, number>>();
/** Width of text at a size, from per-word widths measured once per font. */
function measure(value: string, font: PDFFont, size: number): number {
  let cache = widthCache.get(font);
  if (!cache) { cache = new Map(); widthCache.set(font, cache); }
  const unit = (word: string) => {
    let width = cache!.get(word);
    if (width === undefined) { width = font.widthOfTextAtSize(word, 1000) / 1000; cache!.set(word, width); }
    return width;
  };
  const words = value.split(" ");
  let total = (words.length - 1) * unit(" ");
  for (const word of words) if (word) total += unit(word);
  return total * size;
}

function layoutCv(pdfDoc: PDFDocument, fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont }, data: CvPdfData, fit: number, dry: boolean): { pages: PDFPage[]; count: number; trace: string[] } {
  const C = CV_TEMPLATE;
  const F = CV_FITS[Math.min(fit, CV_FITS.length - 1)];
  const bodySize = F.body;
  const lineHeight = F.lead;
  const colour = rgb(...C.text);
  const lightRule = rgb(...C.lightRule);
  const contentWidth = C.right - C.left;
  const bottom = 18;
  const pages: PDFPage[] = [];
  const drawn: string[] = [];
  let count = 1;
  let page = null as unknown as PDFPage;
  if (!dry) { page = pdfDoc.addPage([C.pageWidth, C.pageHeight]); pages.push(page); }
  let y = C.pageHeight - F.top - 8;

  const addPage = () => {
    count++;
    if (!dry) { page = pdfDoc.addPage([C.pageWidth, C.pageHeight]); pages.push(page); }
    y = C.pageHeight - F.top - bodySize;
  };
  const ensureSpace = (needed: number) => {
    if (y - needed < bottom) addPage();
  };
  const text = (value: string, x: number, size: number, font: PDFFont) => {
    if (dry) return;
    page.drawText(value, { x, y, size, font, color: colour });
    drawn.push(value);
  };
  const line = (atY: number, color: ReturnType<typeof rgb>) => { if (!dry) page.drawLine({ start: { x: C.left, y: atY }, end: { x: C.right, y: atY }, thickness: 0.75, color }); };
  const wrap = (value: string, font: PDFFont, size: number, maxWidth: number, raw = false): string[] => {
    const words = (raw ? value : sanitizeText(value)).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measure(candidate, font, size) > maxWidth) {
        lines.push(current);
        current = word;
      } else current = candidate;
    }
    if (current) lines.push(current);
    return lines;
  };
  const addLink = (url: string, x: number, baseline: number, width: number, height: number) => {
    if (dry) return;
    const annotation = pdfDoc.context.register(pdfDoc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: [x, baseline - 1, x + width, baseline + height],
      Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
    }));
    const existing = page.node.get(PDFName.of("Annots"));
    if (existing instanceof PDFArray) existing.push(annotation);
    else page.node.set(PDFName.of("Annots"), pdfDoc.context.obj([annotation]));
  };
  const wrapped = (value: string, x: number, maxWidth: number, font = fonts.regular, size = bodySize) => {
    for (const line of wrap(value, font, size, maxWidth)) {
      ensureSpace(lineHeight);
      text(line, x, size, font);
      y -= lineHeight;
    }
  };
  let firstSection = true;
  const section = (label: string) => {
    // Heading and first entry together (24 Dec 2026: counted short, one CV in
    // five left EDUCATION alone at the foot of page 1). Same as the extension.
    ensureSpace(4 + F.head * 1.42 + 9.7 + lineHeight * (label === "EXPERIENCE" ? 3.4 : 3));
    y -= firstSection ? 4 : 2;
    line(y, lightRule);
    y -= F.head * 0.42 + 9.7;
    text(label, C.left, C.sectionSize, fonts.bold);
    line(y - 5, colour);
    y -= F.head;
    firstSection = false;
  };
  /** Bold left part, optional regular tail after " | ", bold right part. */
  const twoSided = (bold: string, tail: string, right: string, lines = 3) => {
    ensureSpace(lineHeight * lines);
    const left = sanitizeText(bold), rest = tail ? ` | ${sanitizeText(tail)}` : "";
    const rightWidth = right ? measure(right, fonts.bold, bodySize) : 0;
    const room = contentWidth - rightWidth - (right ? 14 : 0);
    const leftWidth = measure(left, fonts.bold, bodySize);
    if (leftWidth + (rest ? measure(rest, fonts.regular, bodySize) : 0) <= room) {
      text(left, C.left, bodySize, fonts.bold);
      if (rest) text(rest, C.left + leftWidth, bodySize, fonts.regular);
      if (right) text(right, C.right - rightWidth, bodySize, fonts.bold);
      y -= lineHeight;
      return;
    }
    wrap(`${left}${rest}`, fonts.bold, bodySize, room).forEach((line, index) => {
      text(line, C.left, bodySize, fonts.bold);
      if (index === 0 && right) text(right, C.right - rightWidth, bodySize, fonts.bold);
      y -= lineHeight;
    });
  };
  const bullet = (value: string, x = 45) => {
    const lines = wrap(value, fonts.regular, bodySize, C.right - x);
    ensureSpace(lineHeight * Math.min(lines.length, 2));
    lines.forEach((line, index) => {
      if (index) ensureSpace(lineHeight);
      if (index === 0 && !dry) page.drawRectangle({ x: x - 11.2, y: y + bodySize * 0.36 - 1.5, width: 3, height: 3, color: colour });
      text(line, x, bodySize, fonts.regular);
      y -= lineHeight;
    });
    y -= F.gap;
  };
  const grid = (items: string[]) => {
    const columnWidth = contentWidth / 3;
    for (let offset = 0; offset < items.length; offset += 3) {
      const cells = items.slice(offset, offset + 3).map((item) => wrap(item, fonts.bold, bodySize, columnWidth - 8));
      const rowLines = Math.max(...cells.map((cell) => cell.length));
      ensureSpace(rowLines * lineHeight);
      for (let line = 0; line < rowLines; line++) {
        cells.forEach((cell, index) => { if (cell[line]) text(cell[line], C.left + index * columnWidth, bodySize, fonts.bold); });
        y -= line < rowLines - 1 ? lineHeight : F.sk;
      }
    }
    y += F.sk - lineHeight;
  };

  // ---- Name and one contact row: job title, phone, email, location, LinkedIn.
  const name = nameOnly(sanitizeText(data.personalInfo.name));
  const nameWidth = measure(name, fonts.bold, C.nameSize);
  text(name, C.left + (contentWidth - nameWidth) / 2, C.nameSize, fonts.bold);
  y -= 18;
  // THREE LINES, THE WIDTH OF THE PAGE (Max, 29 Dec 2026): the name; the job
  // title in bold with where you are and the move; every way to reach you.
  // The type gives a little before anything wraps (extension buildCvAA).
  const headTitle = sanitizeText(String(data.targetTitle || "")).trim();
  const contact = data.personalInfo.contact;
  const seenItems = new Set<string>(headTitle ? [headTitle.toLowerCase()] : []);
  const itemsOf = (list: string[]) => list.map((item) => sanitizeText(String(item || "")).trim())
    .filter((item) => { const key = item.toLowerCase(); if (!item || seenItems.has(key)) return false; seenItems.add(key); return true; })
    .map((value) => ({ value, head: false }));
  const place = itemsOf(String(contact.location || "").split(" · "));
  const reach = itemsOf([
    formatContactPhone(contact.phone || ""),
    contact.email || "",
    contact.linkedin ? displayUrl(contact.linkedin) : "",
    contact.github ? displayUrl(contact.github) : "",
    contact.portfolio ? displayUrl(contact.portfolio) : "",
  ]);
  const head = headTitle ? [{ value: headTitle, head: true }] : [];
  type HeaderItem = { value: string; head: boolean };
  const SEPARATOR = " | ";
  const itemWidth = (item: HeaderItem, size: number) => measure(item.value, item.head ? fonts.bold : fonts.regular, item.head ? size + 2 : size);
  const rowWidth = (row: HeaderItem[], size: number) => row.reduce((sum, item) => sum + itemWidth(item, size), 0) + Math.max(0, row.length - 1) * measure(SEPARATOR, fonts.regular, size);
  const rowsFor = (list: HeaderItem[]): Array<{ row: HeaderItem[]; size: number }> => {
    if (!list.length) return [];
    const size = contactRowSize((at) => rowWidth(list, at), contentWidth, [9, 8.6, 8.2]);
    if (size) return [{ row: list, size }];
    const out: HeaderItem[][] = [];
    let current: HeaderItem[] = [];
    for (const item of list) {
      if (current.length && rowWidth([...current, item], C.contactSize) > contentWidth) { out.push(current); current = []; }
      current.push(item);
    }
    if (current.length) out.push(current);
    return out.map((row) => ({ row, size: C.contactSize }));
  };
  const together = rowsFor([...head, ...place]);
  const headerRows = together.length <= 1 ? [...together, ...rowsFor(reach)] : [...rowsFor(head), ...rowsFor(place), ...rowsFor(reach)];
  for (const { row, size } of headerRows) {
    const separatorWidth = measure(SEPARATOR, fonts.regular, size);
    let x = C.left + (contentWidth - rowWidth(row, size)) / 2;
    row.forEach((entry, position) => {
      const item = entry.value;
      const wide = itemWidth(entry, size);
      text(item, x, entry.head ? size + 2 : size, entry.head ? fonts.bold : fonts.regular);
      const link = entry.head ? "" : item.includes("@") ? `mailto:${item}` : /linkedin\.com/i.test(item) ? ensureUrl(contact.linkedin || item) : /github\.com/i.test(item) ? ensureUrl(contact.github || item) : "";
      if (link) addLink(link, x, y, wide, size);
      x += wide;
      if (position < row.length - 1) { text(SEPARATOR, x, size, fonts.regular); x += separatorWidth; }
    });
    y -= row.some((entry) => entry.head) ? 14 : 12;
  }
  y -= 2;

  // ---- Sections, always in this order.
  if (data.summary?.trim()) {
    section("SUMMARY");
    wrapped(data.summary, C.left, contentWidth);
    y -= 6;
  }

  const experience = data.experience.filter((entry) => entry.company?.trim().length >= 2 && !/^(?:professional |work )?experience$/i.test(entry.company.trim()));
  if (experience.length) {
    section("EXPERIENCE");
    experience.forEach((entry, index) => {
      if (index) y -= F.role;
      twoSided([entry.title, entry.company].map((part) => String(part || "").trim()).filter(Boolean).join(" | "), "", formatExperienceDates(entry.dates || ""), 3.4);
      y -= lineHeight * 0.3;
      for (const item of entry.bullets || []) if (!isMetadata(item)) bullet(item);
    });
    y -= 3;
  }

  if (data.education.length) {
    section("EDUCATION");
    data.education.forEach((entry, index) => {
      if (index) y -= lineHeight * 0.4;
      twoSided(`${entry.degree}${entry.gpa ? ` | ${entry.gpa}` : ""}`, entry.school || "", sanitizeText(entry.dates || ""));
    });
    y -= 6;
  }

  const cells = skillCells(data);
  if (cells.skills.length) {
    section("SKILLS");
    grid(cells.skills);
    y -= 6;
  }

  const languages = data.languages?.length ? data.languages : cells.spoken;
  if (languages.length) {
    section("LANGUAGES");
    grid(languages);
    y -= 6;
  }

  const certificateLines = certifications(data.certifications || []);
  for (const item of data.achievements || []) certificateLines.push(`${item.title}${item.date ? ` (${item.date})` : ""}${item.description ? `, ${item.description}` : ""}`);
  if (certificateLines.length) {
    section("CERTIFICATES");
    certificateLines.forEach((item, index) => {
      const [certificate, issuer] = certificateParts(item);
      if (index) y -= lineHeight * 0.3;
      twoSided(certificate, issuer, "");
    });
    y -= 6;
  }

  if (data.projects.length) {
    section("TECHNICAL PROJECTS");
    data.projects.forEach((project, index) => {
      if (index) y -= lineHeight * 0.5;
      ensureSpace(lineHeight * 3);
      twoSided(`${project.name || ""}${project.role ? ` | ${project.role}` : ""}`, "", formatExperienceDates(project.dates || ""));
      if (project.technologies?.length) wrapped(project.technologies.join(", "), C.left, contentWidth);
      for (const item of project.bullets || []) if (!isMetadata(item)) bullet(item, 26);
      const links = (project.links || []).map((link) => link.replace(/https?:\/\/(?:www\.)?/gi, "").replace(/\/(\s|$)/g, "$1").trim()).filter(Boolean);
      if (links.length) wrapped(links.join(" | "), C.left, contentWidth);
    });
  }

  return { pages, count, trace: drawn };
}
