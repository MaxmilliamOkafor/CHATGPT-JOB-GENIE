import { PDFArray, PDFDocument, PDFFont, PDFName, PDFPage, PDFString, rgb } from "https://esm.sh/pdf-lib@1.17.1";
import { formatContactPhone } from "../_shared/contactPhone.ts";
import { sanitizeText } from "./documentIntegrity.ts";
import { nameOnly } from "../_shared/decemberRules.ts";
import { CV_TEMPLATE, CV_FITS, certificateParts, formatExperienceDates, headerMove, headerPlace, headerTitle } from "./templateRules.ts";
import { contactLink } from "../_shared/december14.ts";
import { cleanSkillLines } from "../_shared/december11.ts";
import { RoleCv } from "../_shared/roleCv.ts";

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
  /** Core Competencies printed as a section of its own, beside Skills. */
  competencies?: string[];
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
 * name, the job title and place on one line, every contact on the next, fixed section order,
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
  const bullet = (value: string, x = C.left + 30) => {
    // The strongest words of a one-line bullet stand out (roleCv names them).
    const strong = RoleCv.strong(sanitizeText(value));
    if (strong && strong.reduce((sum, part, index) => sum + measure(part, index === 1 ? fonts.bold : fonts.regular, bodySize), 0) <= C.right - x + 0.5) {
      ensureSpace(lineHeight);
      if (!dry) page.drawRectangle({ x: x - 11.2, y: y + bodySize * 0.36 - 1.5, width: 3, height: 3, color: colour });
      let at = x;
      strong.forEach((part, index) => { const font = index === 1 ? fonts.bold : fonts.regular; if (part) text(part, at, bodySize, font); at += measure(part, font, bodySize); });
      y -= lineHeight + F.gap;
      return;
    }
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
  // Always three columns (Max, 31 Dec 2026): a skill too wide for its column
  // takes two, whole, on the last row.
  const grid = (items: string[]) => {
    const columnWidth = contentWidth / 3;
    const isWide = (item: string) => measure(sanitizeText(item), fonts.bold, bodySize) > columnWidth - 6;
    const rows: Array<Array<[string, number]>> = []; let row: Array<[string, number]> = [], column = 0;
    const put = (item: string, span: number) => { if (column + span > 3) { rows.push(row); row = []; column = 0; } row.push([item, column]); column += span; };
    items.filter((item) => !isWide(item)).forEach((item) => put(item, 1));
    items.filter(isWide).forEach((item) => put(item, 2));
    if (row.length) rows.push(row);
    for (const cells of rows) {
      ensureSpace(lineHeight);
      for (const [item, at] of cells) {
        let value = sanitizeText(item);
        while (value.length > 3 && measure(value, fonts.bold, bodySize) > contentWidth - at * columnWidth) value = value.slice(0, -1);
        text(value, C.left + at * columnWidth, bodySize, fonts.bold);
      }
      y -= F.sk;
    }
    y += F.sk - lineHeight;
  };

  // ---- The one header (Max's own, 31 Dec 2026; extension drawHeader): the
  // name in small capitals, the job title, then two contact lines, centred.
  const contact = data.personalInfo.contact;
  const headerY = y;
  const middle = C.left + contentWidth / 2;
  const name = nameOnly(sanitizeText(data.personalInfo.name)).trim().toUpperCase();
  let big = C.nameSize;
  const nameRuns = () => name.split(/(\s+)/).filter(Boolean).flatMap((word): Array<[string, number]> => /^\s+$/.test(word) ? [[" ", big]] : word.length > 1 ? [[word[0], big], [word.slice(1), big * 0.8]] : [[word, big]]);
  const runsWidth = (runs: Array<[string, number]>) => runs.reduce((sum, [part, size]) => sum + measure(part, fonts.regular, size), 0);
  if (runsWidth(nameRuns()) > contentWidth) big *= contentWidth / runsWidth(nameRuns());
  let x = middle - runsWidth(nameRuns()) / 2;
  y = headerY + 2;
  for (const [part, size] of nameRuns()) { if (part !== " ") text(part, x, size, fonts.regular); x += part === " " ? size * 0.25 : measure(part, fonts.regular, size); }
  y = headerY - 13;
  const where = String(contact.location || "").split(/\s*[·|•]\s*|\s{2,}/).map((part) => sanitizeText(part).trim()).filter(Boolean);
  const place = where.find((part) => !/^(?:relocating|open to|willing to)\b/i.test(part) && !/citizen|sponsorship|right to work|authori[sz]ed|visa/i.test(part)) || "";
  const heldTitle = String(data.targetTitle || "").trim() || String(data.experience[0]?.title || "").trim();
  const title = headerTitle(sanitizeText(heldTitle), (value) => measure(value, fonts.bold, 11) <= contentWidth);
  if (title) text(title, middle - measure(title, fonts.bold, 11) / 2, 11, fonts.bold);
  const contactRow = (list: Array<[string, string]>, atY: number) => {
    const items = list.map(([value, url]) => ({ value: sanitizeText(value).trim(), url })).filter((item) => item.value);
    if (!items.length) return;
    const total = (size: number) => items.reduce((sum, item) => sum + measure(item.value, fonts.regular, size), 0) + (items.length - 1) * (measure("|", fonts.regular, size) + size * 0.5);
    let size: number = C.contactSize;
    while (size > 6.5 && total(size) > contentWidth) size -= 0.1;
    let at = middle - total(size) / 2;
    y = atY;
    items.forEach((item, index) => {
      const wide = measure(item.value, fonts.regular, size);
      text(item.value, at, size, fonts.regular);
      if (item.url) { addLink(item.url, at, y, wide, size); if (!dry) page.drawLine({ start: { x: at, y: y - 1.9 }, end: { x: at + wide, y: y - 1.9 }, thickness: 0.4, color: colour }); }
      at += wide;
      if (index < items.length - 1) { at += size * 0.25; text("|", at, size, fonts.regular); at += measure("|", fonts.regular, size) + size * 0.25; }
    });
  };
  contactRow([
    [headerPlace(place), ""], [headerMove(where.find((part) => /^relocating\b/i.test(part)) || ""), ""],
    [formatContactPhone(contact.phone || ""), ""], [contact.email || "", contact.email ? `mailto:${contact.email}` : ""],
  ], headerY - 25.5);
  contactRow([contact.linkedin, contact.github, contact.portfolio].map((url): [string, string] => url ? [displayUrl(url), ensureUrl(url)] : ["", ""]), headerY - 37.5);
  y = headerY - 43.5;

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
      twoSided(`${entry.degree}${entry.gpa ? ` | ${entry.gpa}` : ""}`, entry.school || "", sanitizeText(entry.dates || ""), 1.1);
    });
    y -= 6;
  }

  if (data.competencies?.length) {
    const items = data.competencies.map((item) => sanitizeText(item)), rows = Math.ceil(items.length / 3);
    section("CORE COMPETENCIES");
    ensureSpace(rows * lineHeight);
    const topRow = y;
    items.forEach((item, index) => {
      const at = C.left + 18 + Math.floor(index / rows) * (contentWidth / 3);
      y = topRow - (index % rows) * lineHeight;
      if (!dry) page.drawRectangle({ x: at - 9, y: y + bodySize * 0.36 - 1.5, width: 3, height: 3, color: colour });
      text(item, at, bodySize, fonts.regular);
    });
    y = topRow - rows * lineHeight - 6;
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
    const said = languages.map((item) => sanitizeText(item)).join(", ");
    if (measure(said, fonts.regular, bodySize) <= contentWidth) wrapped(said, C.left, contentWidth); else grid(languages);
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
      for (const item of project.bullets || []) if (!isMetadata(item)) bullet(item, C.left + 11);
      const links = (project.links || []).map((link) => link.replace(/https?:\/\/(?:www\.)?/gi, "").replace(/\/(\s|$)/g, "$1").trim()).filter(Boolean);
      if (links.length) wrapped(links.join(" | "), C.left, contentWidth);
    });
  }

  return { pages, count, trace: drawn };
}
