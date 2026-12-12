import { formatContactPhone, normaliseHeaderPhones } from "../_shared/contactPhone.ts";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "./fonts/fontBytes.ts";
import { nameOnly, cleanContactItem, fullCountryNames, educationWording } from "../_shared/decemberRules.ts";
import { renderAtsResume } from "./cvPdfTemplate.ts";
import { renderAtsCoverLetter } from "./coverLetterPdfTemplate.ts";
import { documentEnvelope, documentFileName } from "./fileDelivery.ts";

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { sanitizeText, candidateDocumentProperties, createCandidatePdf } from "./documentIntegrity.ts";
import { normaliseLocation } from "../_shared/location.ts";
import { educationDisplayDate, yearOnlyText } from "../_shared/educationDates.ts";
import { removeMonetaryClaimsFromPayload } from "../_shared/monetaryClaims.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseCoverLetterStyle, signatureDimensions, coverLetterClosingSpacing, type CoverLetterStyle } from "./coverLetterStyle.ts";
import {
  PDFDocument,
  rgb,
  PDFPage,
  PDFFont,
  PDFName,
  PDFString,
  PDFArray,
} from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import {
  Document as DocxDocument,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  ExternalHyperlink,
  AlignmentType,
  TabStopType,
  BorderStyle,
} from "npm:docx@8.5.0";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ============================================================
// TYPES
// ============================================================

interface ResumeData {
  type: "resume" | "cover_letter";
  personalInfo: {
    name: string;
    email: string;
    phone: string;
    location: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
  };
  summary?: string;
  coreCompetencies?: string[];
  experience?: Array<{
    company: string;
    title: string;
    dates: string;
    location?: string;
    bullets: string[];
  }>;
  projects?: Array<{
    name: string;
    role: string;
    dates?: string;
    technologies?: string[];
    bullets: string[];
  }>;
  education?: Array<{
    degree: string;
    school: string;
    dates: string;
    gpa?: string;
  }>;
  skills?: {
    primary: string[];
    secondary?: string[];
  };
  certifications?: string[];
  languages?: string[];
  achievements?: Array<{
    title: string;
    date: string;
    description: string;
  }>;
  coverLetter?: {
    recipientCompany: string;
    jobTitle: string;
    jobId?: string;
    paragraphs: string[];
  };
  customFileName?: string;
  candidateName?: string;
}

const normaliseSkillGroups = (groups: Array<{ label: string; items: string[] }>) => {
  const byLabel = new Map<string, { label: string; items: string[] }>();
  const seenItems = new Set<string>();
  for (const group of groups) {
    const label = String(group?.label || "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const current = byLabel.get(key) || { label, items: [] };
    for (const raw of Array.isArray(group?.items) ? group.items : []) {
      const item = String(raw || "").trim();
      const itemKey = item.toLowerCase().replace(/\s*\(.*\)$/, "").trim();
      if (!item || seenItems.has(itemKey)) continue;
      current.items.push(item);
      seenItems.add(itemKey);
    }
    byLabel.set(key, current);
  }
  return [...byLabel.values()].filter((group) => group.items.length > 0);
};

const normaliseLanguages = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === "string") return item.trim();
    if (!item || typeof item !== "object") return "";
    const value = item as Record<string, unknown>;
    const name = String(value.name || value.language || "").trim();
    const level = String(value.level || value.proficiency || value.fluency || "").trim();
    return name && level ? `${name} (${level})` : name || level;
  }).filter(Boolean);
};

const shortTitle = (title: string): string => {
  const whole = String(title || "").trim();
  const trimmed = whole.replace(/^\([^)]*\)\s+/, "").split(/ - | \u2013 | \| |: | \(|, /)[0].trim();
  return trimmed.split(/\s+/).filter(Boolean).length >= 2 ? trimmed : whole;
};

// ============================================================
// SANITIZATION / DATE-STRIP HELPERS (preserved verbatim)
// ============================================================

const DATE_PATTERNS = [
  /\d{4}[-\/]\d{1,2}\s*[-–—]\s*(Present|\d{4}[-\/]\d{1,2}|\d{4})/gi,
  /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\.?\s*\d{4}\s*[-–—]\s*(Present|\w+\.?\s*\d{4})/gi,
  /\b\d{4}\s*[-–—]\s*(Present|\d{4})\b/gi,
];

const stripDatesFromField = (fieldValue: string): string => {
  if (!fieldValue) return "";
  let cleaned = fieldValue;
  for (const pattern of DATE_PATTERNS) cleaned = cleaned.replace(pattern, "");
  return cleaned
    .replace(/\s*\|\s*$/g, "")
    .replace(/^\s*\|\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
};


// ============================================================
// PREMIUM PDF DESIGN SYSTEM (Deep Navy, ATS-safe, single column)
// ============================================================

// A4
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 45; // ~0.62 inch
const CONTENT_W = PAGE_W - MARGIN * 2;

// Accent #1F4E79 - name and section headings only.
const NAVY = rgb(0.122, 0.306, 0.475);
const BODY = rgb(0.13, 0.14, 0.16);
const MUTED = rgb(0.40, 0.43, 0.48);
const LINK = rgb(0.0, 0.40, 0.80);
const RULE = rgb(0.74, 0.78, 0.85);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

interface ContactInfo {
  location?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
}

interface ExperienceEntry {
  company: string;
  title: string;
  dates?: string;
  location?: string;
  bullets: string[];
}

interface ProjectEntry {
  name: string;
  role?: string;
  dates?: string;
  technologies?: string[];
  /** Code / live links, printed once under the project. */
  links?: string[];
  bullets: string[];
}


interface EducationEntry {
  degree: string;
  school: string;
  dates?: string;
  gpa?: string;
}

const displayUrl = (url: string): string =>
  url.replace(/^https?:\/\//i, "").replace(/\/$/, "");

const ensureUrl = (url: string): string =>
  /^https?:\/\//i.test(url) ? url : `https://${url}`;

// Tech stacks, certification names and bare Code/Live link lines never render
// as bullet list items - they are metadata, not achievements.
const isMetadataLine = (raw: string): boolean => {
  const t = (raw || "").trim();
  if (!t) return true;
  if (/^(tech|tech stack|stack|technologies|tools|skills)\s*:/i.test(t)) return true;
  if (/^(code|live|demo|repo|repository|source|url|link)\s*:\s*https?:\/\//i.test(t)) return true;
  if (/^https?:\/\/\S+$/i.test(t)) return true;
  return false;
};

function makeRenderer(pdfDoc: PDFDocument, fonts: Fonts) {
  const pages: PDFPage[] = [];
  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  const addPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN;
  };

  const ensureSpace = (need: number) => {
    if (y - need < MARGIN) addPage();
  };

  const wrap = (text: string, font: PDFFont, size: number, maxW: number): string[] => {
    const words = sanitizeText(text).split(" ").filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  const addLinkAnnot = (url: string, x: number, yBase: number, w: number, h: number) => {
    try {
      const linkAnnot = pdfDoc.context.register(
        pdfDoc.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [x, yBase - 1, x + w, yBase + h],
          Border: [0, 0, 0],
          A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
        }),
      );
      const existing = page.node.get(PDFName.of("Annots"));
      if (existing instanceof PDFArray) {
        existing.push(linkAnnot);
      } else {
        page.node.set(PDFName.of("Annots"), pdfDoc.context.obj([linkAnnot]));
      }
    } catch (_e) {
      // non-fatal; link decoration only
    }
  };

  const drawWrapped = (
    text: string,
    x: number,
    size: number,
    font: PDFFont,
    color = BODY,
    maxW?: number,
    lineGap = 1.35,
  ) => {
    const w = maxW ?? (PAGE_W - MARGIN - x);
    const lh = size * lineGap;
    for (const line of wrap(text, font, size, w)) {
      ensureSpace(lh);
      page.drawText(line, { x, y, size, font, color });
      y -= lh;
    }
  };

  // ---- Header block (name + hyperlinked contact line + navy hairline) ----
  const drawTopHeader = (name: string, contact: ContactInfo, targetTitle?: string) => {
    ensureSpace(80);
    const nameClean = sanitizeText(name);
    page.drawText(nameClean, {
      x: MARGIN,
      y,
      size: 22,
      font: fonts.bold,
      color: NAVY,
    });
    y -= 22 + 8;
    if (targetTitle) {
      drawWrapped(sanitizeText(targetTitle), MARGIN, 12, fonts.bold, NAVY, CONTENT_W);
      y -= 7;
    }

    type Seg = { text: string; link?: string; color: ReturnType<typeof rgb> };
    const segs: Seg[] = [];
    const loc = (contact.location || "").trim();
    if (loc) segs.push({ text: loc, color: BODY });
    if (contact.phone) segs.push({ text: formatContactPhone(contact.phone), color: BODY });
    if (contact.email)
      segs.push({ text: contact.email, link: `mailto:${contact.email}`, color: LINK });
    if (contact.linkedin)
      segs.push({
        text: displayUrl(contact.linkedin),
        link: ensureUrl(contact.linkedin),
        color: LINK,
      });
    if (contact.github)
      segs.push({
        text: displayUrl(contact.github),
        link: ensureUrl(contact.github),
        color: LINK,
      });
    if (contact.portfolio)
      segs.push({
        text: displayUrl(contact.portfolio),
        link: ensureUrl(contact.portfolio),
        color: LINK,
      });

    const size = 9.5;
    const sep = "  \u00B7  "; // space middot space
    const sepW = fonts.regular.widthOfTextAtSize(sep, size);
    const lh = size * 1.4;
    let x = MARGIN;

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const text = sanitizeText(seg.text);
      const w = fonts.regular.widthOfTextAtSize(text, size);
      if (x !== MARGIN && x + w > MARGIN + CONTENT_W) {
        y -= lh;
        x = MARGIN;
      }
      page.drawText(text, { x, y, size, font: fonts.regular, color: seg.color });
      if (seg.link) addLinkAnnot(seg.link, x, y, w, size);
      x += w;
      if (i < segs.length - 1) {
        if (x + sepW > MARGIN + CONTENT_W) {
          y -= lh;
          x = MARGIN;
        } else {
          page.drawText(sep, { x, y, size, font: fonts.regular, color: BODY });
          x += sepW;
        }
      }
    }

    y -= lh + 6;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: MARGIN + CONTENT_W, y },
      thickness: 0.75,
      color: NAVY,
    });
    y -= 14;
  };

  // ---- Section header ----
  const drawSectionHeader = (title: string) => {
    y -= 6;
    ensureSpace(40);
    page.drawText(title.toUpperCase(), {
      x: MARGIN,
      y,
      size: 11,
      font: fonts.bold,
      color: NAVY,
    });
    y -= 11 + 5;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: MARGIN + CONTENT_W, y },
      thickness: 0.5,
      color: RULE,
    });
    y -= 9;
  };

  // ---- Bullet with hanging indent ----
  const drawBullet = (text: string, size = 10.5) => {
    const bulletX = MARGIN;
    const textX = MARGIN + 12;
    const textMaxW = CONTENT_W - 12;
    const lh = size * 1.35;
    const lines = wrap(text, fonts.regular, size, textMaxW);
    if (lines.length === 0) return;
    ensureSpace(lh);
    page.drawText("\u2022", { x: bulletX, y, size, font: fonts.regular, color: MUTED });
    page.drawText(lines[0], { x: textX, y, size, font: fonts.regular, color: BODY });
    y -= lh;
    for (let i = 1; i < lines.length; i++) {
      ensureSpace(lh);
      page.drawText(lines[i], { x: textX, y, size, font: fonts.regular, color: BODY });
      y -= lh;
    }
    y -= 3;
  };

  // ---- Experience entry: Company — Title  ........  Dates ----
  const drawExperienceEntry = (entry: ExperienceEntry, isLast: boolean) => {
    ensureSpace(50);
    const company = sanitizeText(stripDatesFromField(entry.company || ""));
    const title = sanitizeText(stripDatesFromField(entry.title || ""));
    const dates = sanitizeText(entry.dates || "");
    const loc = sanitizeText(entry.location || "");
    const size = 10.5;

    const dsize = 9.5;
    const dw = dates ? fonts.italic.widthOfTextAtSize(dates, dsize) : 0;
    const headingWidth = CONTENT_W - (dates ? dw + 14 : 0);
    const headingLines = wrap([company, title].filter(Boolean).join(" | "), fonts.bold, size, headingWidth);
    ensureSpace(Math.max(1, headingLines.length) * size * 1.4 + 30);
    if (dates) page.drawText(dates, { x: MARGIN + CONTENT_W - dw, y: y + 0.5, size: dsize, font: fonts.italic, color: MUTED });
    for (const heading of headingLines) {
      page.drawText(heading, { x: MARGIN, y, size, font: fonts.bold, color: BODY });
      y -= size * 1.4;
    }

    if (loc) {
      ensureSpace(9 * 1.4);
      page.drawText(loc, { x: MARGIN, y, size: 9, font: fonts.regular, color: MUTED });
      y -= 9 * 1.4;
    }

    y -= 2;
    for (const b of entry.bullets || []) {
      if (!b || !b.trim() || isMetadataLine(b)) continue;
      drawBullet(b);
    }
    if (!isLast) y -= 7;
  };

  const drawProjectEntry = (p: ProjectEntry, isLast: boolean) => {
    ensureSpace(50);
    const name = sanitizeText(stripDatesFromField(p.name || ""));
    const role = sanitizeText(stripDatesFromField(p.role || ""));
    const dates = sanitizeText(p.dates || "");
    const size = 10.5;

    let lx = MARGIN;
    if (name) {
      page.drawText(name, { x: lx, y, size, font: fonts.bold, color: BODY });
      lx += fonts.bold.widthOfTextAtSize(name, size);
    }
    if (role) {
      const sepText = name ? " | " : "";
      if (sepText) {
        page.drawText(sepText, { x: lx, y, size, font: fonts.bold, color: BODY });
        lx += fonts.bold.widthOfTextAtSize(sepText, size);
      }
      page.drawText(role, { x: lx, y, size, font: fonts.bold, color: BODY });
    }
    if (dates) {
      const dsize = 9.5;
      const dw = fonts.italic.widthOfTextAtSize(dates, dsize);
      page.drawText(dates, {
        x: MARGIN + CONTENT_W - dw,
        y: y + 0.5,
        size: dsize,
        font: fonts.italic,
        color: MUTED,
      });
    }
    y -= size * 1.4;

    if (p.technologies && p.technologies.length) {
      drawWrapped(
        `Tech: ${p.technologies.join(", ")}`,
        MARGIN,
        9.5,
        fonts.italic,
        MUTED,
        CONTENT_W,
      );
    }

    y -= 2;
    for (const b of p.bullets || []) {
      if (!b || !b.trim() || isMetadataLine(b)) continue;
      drawBullet(b);
    }
    for (const link of p.links || []) drawWrapped(sanitizeText(link), MARGIN, 9.5, fonts.regular, MUTED, CONTENT_W);
    if (!isLast) y -= 7;
  };

  const drawEducationEntry = (edu: EducationEntry) => {
    ensureSpace(36);
    const degree = sanitizeText(stripDatesFromField(edu.degree || ""));
    const school = sanitizeText(stripDatesFromField(edu.school || ""));
    const dates = sanitizeText(edu.dates || "");
    const gpaRaw = sanitizeText(edu.gpa || "");
    // Don't append "/4.00" to UK classifications
    const isClassification =
      /distinction|merit|first class|second class|honours|honors|pass/i.test(gpaRaw);
    const gpaSuffix = gpaRaw ? (isClassification ? gpaRaw : `GPA: ${gpaRaw}`) : "";

    const size = 10.5;
    const headLine = gpaSuffix ? `${degree} | ${gpaSuffix}` : degree;
    let lx = MARGIN;
    if (degree) {
      page.drawText(degree, { x: lx, y, size, font: fonts.bold, color: BODY });
      lx += fonts.bold.widthOfTextAtSize(degree, size);
    }
    if (gpaSuffix) {
      const sepText = " | ";
      page.drawText(sepText, { x: lx, y, size, font: fonts.bold, color: BODY });
      lx += fonts.bold.widthOfTextAtSize(sepText, size);
      page.drawText(gpaSuffix, { x: lx, y, size, font: fonts.bold, color: BODY });
    }
    if (dates) {
      const dsize = 9.5;
      const dw = fonts.italic.widthOfTextAtSize(dates, dsize);
      page.drawText(dates, {
        x: MARGIN + CONTENT_W - dw,
        y: y + 0.5,
        size: dsize,
        font: fonts.italic,
        color: MUTED,
      });
    }
    y -= size * 1.4;

    if (school) {
      ensureSpace(10 * 1.4);
      page.drawText(school, { x: MARGIN, y, size: 10, font: fonts.regular, color: MUTED });
      y -= 10 * 1.4;
    }
    y -= 4;
  };

  // ---- Skills as labelled lines ----
  const drawSkillsBlock = (
    groups: Array<{ label: string; items: string[] }>,
  ) => {
    const size = 10;
    for (const g of groups) {
      if (!g.items || g.items.length === 0) continue;
      const label = `${g.label}: `;
      const labelW = fonts.bold.widthOfTextAtSize(label, size);
      const items = g.items.join(", ");
      const lh = size * 1.4;
      const maxW = CONTENT_W - labelW;
      const lines = wrap(items, fonts.regular, size, maxW);
      ensureSpace(lh);
      page.drawText(label, { x: MARGIN, y, size, font: fonts.bold, color: BODY });
      if (lines.length) {
        page.drawText(lines[0], {
          x: MARGIN + labelW,
          y,
          size,
          font: fonts.regular,
          color: BODY,
        });
        y -= lh;
        for (let i = 1; i < lines.length; i++) {
          ensureSpace(lh);
          page.drawText(lines[i], {
            x: MARGIN + labelW,
            y,
            size,
            font: fonts.regular,
            color: BODY,
          });
          y -= lh;
        }
      } else {
        y -= lh;
      }
      y -= 2;
    }
  };

  // Certification names are plain lines, never bullet list items.
  const drawCertifications = (items: string[]) => {
    for (const c of items) {
      if (!c || !c.trim()) continue;
      drawWrapped(c, MARGIN, 10, fonts.regular, BODY, CONTENT_W, 1.35);
      y -= 2;
    }
  };

  const drawSummary = (text: string) => {
    drawWrapped(text, MARGIN, 10.5, fonts.regular, BODY, CONTENT_W, 1.4);
    y -= 2;
  };

  // ---- Cover letter body ----
  const drawCoverLetterBody = async (opts: {
    jobTitle: string;
    paragraphs: string[];
    signatureName: string;
    style?: CoverLetterStyle;
    greeting?: string;
    signOff?: string;
  }) => {
    const dateStr = new Date().toLocaleDateString("en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    ensureSpace(20);
    page.drawText(dateStr, { x: MARGIN, y, size: 10, font: fonts.regular, color: MUTED });
    y -= 10 * 1.5 + 6;

    if (opts.jobTitle && opts.style?.template !== "block") {
      ensureSpace(20);
      const subj = `Re: ${sanitizeText(opts.jobTitle)}`;
      page.drawText(subj, { x: MARGIN, y, size: 11, font: fonts.bold, color: NAVY });
      y -= 11 * 1.5 + 8;
    }

    ensureSpace(20);
    page.drawText(opts.greeting || "Dear Hiring Manager,", {
      x: MARGIN,
      y,
      size: 10.5,
      font: fonts.regular,
      color: BODY,
    });
    y -= 10.5 * 1.5 + 6;

    for (const p of opts.paragraphs) {
      if (!p || !p.trim()) continue;
      drawWrapped(p, MARGIN, 10.5, fonts.regular, BODY, CONTENT_W, 1.4);
      y -= 6;
    }

    y -= 6;
    const closing = coverLetterClosingSpacing();
    const signatureHeight = opts.style?.signature ? signatureDimensions(opts.style.signature).height * 72 : 0;
    ensureSpace(closing.nameOffset + closing.signatureGap + signatureHeight + 35);
    page.drawText(opts.signOff || "Sincerely,", {
      x: MARGIN,
      y,
      size: 10.5,
      font: fonts.regular,
      color: BODY,
    });
    y -= closing.nameOffset;
    page.drawText(sanitizeText(opts.signatureName), {
      x: MARGIN,
      y,
      size: 11,
      font: fonts.bold,
      color: NAVY,
    });
    if (opts.style?.signature) {
      y -= closing.signatureGap;
      await drawSignature(opts.style);
    }
  };

  const drawBlockHeader = (name: string, role: string, contact: ContactInfo, accent: string) => {
    const colour = rgb(parseInt(accent.slice(0, 2), 16) / 255, parseInt(accent.slice(2, 4), 16) / 255, parseInt(accent.slice(4, 6), 16) / 255);
    drawWrapped(name.toUpperCase(), MARGIN, 22, fonts.bold, colour);
    for (const text of [role, contact.location, formatContactPhone(contact.phone || ""), contact.email]) if (text) drawWrapped(text, MARGIN, 10.5, fonts.regular);
    y -= 12;
  };

  const drawSignature = async (style: CoverLetterStyle) => {
    if (!style.signature) return;
    const sig = style.signature;
    const image = await pdfDoc.embedPng(Uint8Array.from(atob(sig.png), (c) => c.charCodeAt(0)));
    const dimensions = signatureDimensions({ ...sig, w: image.width, h: image.height });
    const width = dimensions.width * 72, height = dimensions.height * 72;
    ensureSpace(height + 35);
    const x = sig.align === "right" ? PAGE_W - MARGIN - width : sig.align === "center" ? MARGIN + (CONTENT_W - width) / 2 : MARGIN;
    page.drawImage(image, { x, y: y - height, width, height });
    y -= height + 8;
  };

  return {
    get pages() {
      return pages;
    },
    drawTopHeader,
    drawBlockHeader,
    drawSignature,
    drawSectionHeader,
    drawSummary,
    drawExperienceEntry,
    drawProjectEntry,
    drawEducationEntry,
    drawSkillsBlock,
    drawCertifications,
    drawCoverLetterBody,
    drawWrapped,
    drawBullet,
  };
}

// ============================================================
// SHARED RESUME / COVER LETTER RENDER
// ============================================================

interface NormalisedResume {
  personalInfo: {
    name: string;
    contact: ContactInfo;
  };
  summary?: string;
  coreCompetencies?: string[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  skills?: { primary?: string[]; secondary?: string[] };
  /** The role applied for, printed once directly under the name. */
  targetTitle?: string;
  /** Labelled skill groups exactly as written, rendered in the profile's groups. */
  skillGroups?: Array<{ label: string; items: string[] }>;
  languages?: string[];

  certifications: string[];
  achievements?: Array<{ title: string; date: string; description: string }>;
}

// Filter section-header-as-company entries
const HEADER_NAMES_SET = new Set([
  "professional experience",
  "work experience",
  "experience",
  "employment history",
  "career history",
  "employment",
  "work history",
  "positions held",
]);
const isHeaderName = (v: string): boolean => {
  const n = (v || "")
    .toLowerCase()
    .replace(/[#:*|]/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (HEADER_NAMES_SET.has(n)) return true;
  for (const h of HEADER_NAMES_SET) if (n === `${h} ${h}`) return true;
  return false;
};

function renderResume(
  pdfDoc: PDFDocument,
  fonts: Fonts,
  data: NormalisedResume,
): PDFPage[] {
  const r = makeRenderer(pdfDoc, fonts);
  r.drawTopHeader(data.personalInfo.name, data.personalInfo.contact, data.targetTitle);

  if (data.summary) {
    r.drawSectionHeader("Professional Summary");
    r.drawSummary(data.summary);
  }

  const filteredExp = (data.experience || []).filter((e) => {
    if (isHeaderName(e.company)) return false;
    if (!e.company || e.company.trim().length < 2) return false;
    return true;
  });

  if (filteredExp.length > 0) {
    r.drawSectionHeader("Professional Experience");
    filteredExp.forEach((exp, i) =>
      r.drawExperienceEntry(exp, i === filteredExp.length - 1),
    );
  }

  // ONE skills section only: parsers take the first heading containing "skill"
  // and stop, so Core Competencies is folded in here rather than standing alone.
  const skillGroups: Array<{ label: string; items: string[] }> = [];
  if (data.coreCompetencies?.length)
    skillGroups.push({ label: "Core", items: data.coreCompetencies });
  if (data.skillGroups?.length) skillGroups.push(...data.skillGroups);
  if (data.skills?.primary?.length)
    skillGroups.push({ label: "Technical", items: data.skills.primary });
  if (data.skills?.secondary?.length)
    skillGroups.push({ label: "Additional", items: data.skills.secondary });

  const groupedSkills = normaliseSkillGroups(skillGroups);
  if (groupedSkills.length > 0) {
    r.drawSectionHeader("Technical Skills");
    r.drawSkillsBlock(groupedSkills);
  }

  if (data.projects && data.projects.length > 0) {
    r.drawSectionHeader("Projects");
    data.projects.forEach((p, i) =>
      r.drawProjectEntry(p, i === data.projects.length - 1),
    );
  }

  if (data.certifications && data.certifications.length > 0) {
    r.drawSectionHeader("Certifications");
    r.drawCertifications(data.certifications);
  }

  if (data.achievements && data.achievements.length > 0) {
    r.drawSectionHeader("Achievements");
    for (const a of data.achievements) {
      r.drawBullet(
        a.description
          ? `${a.title}${a.date ? ` (${a.date})` : ""}, ${a.description}`
          : `${a.title}${a.date ? ` (${a.date})` : ""}`,
      );
    }
  }

  if (data.education && data.education.length > 0) {
    r.drawSectionHeader("Education");
    for (const edu of data.education) r.drawEducationEntry(edu);
  }


  return r.pages;
}

async function renderCoverLetter(
  pdfDoc: PDFDocument,
  fonts: Fonts,
  data: {
    personalInfo: { name: string; contact: ContactInfo };
    jobTitle: string;
    paragraphs: string[];
    style?: CoverLetterStyle;
    greeting?: string;
    signOff?: string;
  },
): Promise<PDFPage[]> {
  const r = makeRenderer(pdfDoc, fonts);
  const style = data.style || parseCoverLetterStyle(null);
  if (style.template === "block") r.drawBlockHeader(data.personalInfo.name, shortTitle(data.jobTitle), data.personalInfo.contact, style.accent);
  else r.drawTopHeader(data.personalInfo.name, data.personalInfo.contact);
  await r.drawCoverLetterBody({
    jobTitle: data.jobTitle,
    paragraphs: data.paragraphs,
    signatureName: data.personalInfo.name,
    style,
    greeting: data.greeting,
    signOff: data.signOff,
  });
  return r.pages;
}

// ============================================================
// ADAPTIVE LOCATION HELPERS (preserved verbatim semantics)
// ============================================================

const cleanLocation = (loc: string): string =>
  (loc || "").replace(/\s*\|?\s*open\s+to\s+relocation\s*/gi, "").trim();

function buildLocationHeaderFromStructuredCv(
  personalInfo: StructuredCvPersonalInfo,
): string {
  let locationHeader = "";
  if (personalInfo.locations && personalInfo.locations.length) {
    const primary = personalInfo.locations.find((l) => l.isPrimary);
    const secondary = personalInfo.locations.filter((l) => !l.isPrimary);
    if (primary) locationHeader = `${primary.city}, ${primary.country}`;
    if (secondary.some((l) => l.type === "remote_based"))
      locationHeader += " | Remote Available";
    if (personalInfo.workAuthorizationStatus?.length) {
      const authCountries = personalInfo.workAuthorizationStatus
        .filter((w) => w.status === "authorized")
        .map((w) => w.country)
        .join(", ");
      if (authCountries && authCountries !== personalInfo.location) {
        locationHeader += ` | Authorized: ${authCountries}`;
      }
    }
  } else if (personalInfo.location) {
    locationHeader = personalInfo.location;
  }
  return locationHeader;
}

interface StructuredCvPersonalInfo {
  name?: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  locations?: Array<{ city: string; country: string; isPrimary: boolean; type: string }>;
  workAuthorizationStatus?: Array<{ country: string; status: string }>;
  workArrangement?: string;
}

interface StructuredCvExperience {
  company: string;
  title: string;
  location?: string;
  dates?: string;
  bullets: string[];
}

interface StructuredCvProject {
  name: string;
  role?: string;
  technologies?: string[];
  description?: string;
  impact?: string;
  bullets?: string[];
}

interface StructuredCvEducation {
  degree: string;
  school: string;
  dates?: string;
  gpa?: string;
}

interface StructuredCv {
  personalInfo: StructuredCvPersonalInfo;
  summary?: string;
  coreCompetencies?: string[];
  experience?: StructuredCvExperience[];
  projects?: StructuredCvProject[];
  relevantProjects?: StructuredCvProject[];
  education?: StructuredCvEducation[];
  skills?: { primary?: string[]; secondary?: string[] };
  certifications?: string[];
  languages?: string[];
}

interface StructuredCvRequest {
  type: "resume" | "coverletter";
  fileName: string;
  structuredCv: StructuredCv;
  personalInfo?: StructuredCvPersonalInfo;
  plainText?: string;
  company?: string;
}

// ============================================================
// PDF DOC SETUP
// ============================================================

let timesFontBytes: [Uint8Array, Uint8Array, Uint8Array] | undefined;
function embeddedTimesFonts(): [Uint8Array, Uint8Array, Uint8Array] {
  if (!timesFontBytes) timesFontBytes = [decodeFont(REGULAR_TTF), decodeFont(BOLD_TTF), decodeFont(ITALIC_TTF)];
  return timesFontBytes;
}

/**
 * The interview-winning Times layout is the default CV template. The earlier
 * blue template stays available when a caller asks for cvTemplate "blue".
 */
function renderCv(pdfDoc: PDFDocument, fonts: Fonts, norm: NormalisedResume, template?: unknown): PDFPage[] {
  return String(template || "").toLowerCase() === "blue" ? renderResume(pdfDoc, fonts, norm) : renderAtsResume(pdfDoc, fonts, norm);
}

async function setupPdf(
  title: string,
  author: string,
): Promise<{ pdfDoc: PDFDocument; fonts: Fonts }> {
  const pdfDoc = await createCandidatePdf(PDFDocument, title, author);
  pdfDoc.registerFontkit(fontkit);
  const [regularBytes, boldBytes, italicBytes] = embeddedTimesFonts();
  // Tinos is metrically compatible with Times New Roman and OFL licensed.
  // Embedding subsets keeps the files selectable and portable on every reader.
  const regular = await pdfDoc.embedFont(regularBytes, { subset: true });
  const bold = await pdfDoc.embedFont(boldBytes, { subset: true });
  const italic = await pdfDoc.embedFont(italicBytes, { subset: true });
  return { pdfDoc, fonts: { regular, bold, italic } };
}

// ============================================================
// ENTRY POINT
// ============================================================

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const requestBody = removeMonetaryClaimsFromPayload(await req.json());
    if (typeof requestBody.content === 'string') requestBody.content = normaliseHeaderPhones(educationWording(requestBody.content, requestBody.posting || requestBody.jobDescription || ''));
    const requestType = String(requestBody.type || "").toLowerCase().replace(/[^a-z]/g, "");
    let letterStyle: CoverLetterStyle | undefined;
    if (["coverletter", "letter"].includes(requestType)) {
      const authorization = req.headers.get("Authorization") || "";
      const token = authorization.replace(/^Bearer\s+/i, "");
      const client = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", {
        global: { headers: { Authorization: authorization } }, auth: { persistSession: false },
      });
      const { data: auth, error: authError } = await client.auth.getUser(token);
      if (authError || !auth.user) return new Response(JSON.stringify({ error: "Sign in to export a cover letter." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const { data: profile, error } = await client.from("profiles").select("cover_letter_style").eq("user_id", auth.user.id).maybeSingle();
      if (error) throw new Error("The saved cover letter style could not be loaded.");
      letterStyle = parseCoverLetterStyle(profile?.cover_letter_style);
    }

    if (requestBody.content && typeof requestBody.content === "string") {
      return handleRawContentRequest(requestBody, letterStyle);
    }

    if (requestBody.structuredCv && requestBody.type) {
      return handleStructuredCvRequest(requestBody, letterStyle);
    }

    // ResumeData (or profileData → ResumeData)
    let data: ResumeData;
    if (requestBody.profileData) {
      data = profileToResumeData(requestBody.profileData);
    } else {
      data = requestBody as ResumeData;
    }

    console.log(
      "Generating premium PDF for:",
      data.type,
      data.personalInfo?.name,
    );

    const sanitizedData = sanitizeObject(data) as ResumeData;
    const { pdfDoc, fonts } = await setupPdf(
      sanitizedData.type === "resume"
        ? `${sanitizedData.personalInfo.name} CV`
        : `${sanitizedData.personalInfo.name} Cover Letter`,
      sanitizedData.personalInfo.name,
    );

    let docxBytes: Uint8Array;
    let letterPdf: Uint8Array | undefined;
    if (sanitizedData.type === "resume") {
      const contact: ContactInfo = {
        location: normaliseLocation(cleanLocation(sanitizedData.personalInfo.location)),
        phone: sanitizedData.personalInfo.phone,
        email: sanitizedData.personalInfo.email,
        linkedin: sanitizedData.personalInfo.linkedin,
        github: sanitizedData.personalInfo.github,
        portfolio: sanitizedData.personalInfo.portfolio,
      };
      const norm: NormalisedResume = {
        personalInfo: { name: sanitizedData.personalInfo.name, contact },
        summary: sanitizedData.summary,
        coreCompetencies: sanitizedData.coreCompetencies,
        experience: (sanitizedData.experience || []).map((e) => ({
          company: e.company, title: e.title, dates: e.dates, location: e.location,
          bullets: e.bullets || [],
        })),
        projects: (sanitizedData.projects || []).map((p) => ({
          name: p.name, role: p.role, dates: p.dates, technologies: p.technologies,
          bullets: p.bullets || [],
        })),
        education: (sanitizedData.education || []).map((e) => ({
          degree: e.degree, school: e.school, dates: yearOnlyText(e.dates || ""), gpa: e.gpa,
        })),
        skills: sanitizedData.skills,
        certifications: sanitizedData.certifications || [],
        languages: normaliseLanguages(sanitizedData.languages),
        achievements: sanitizedData.achievements,
      };
      docxBytes = await buildResumeDocxBytes(norm);
      renderCv(pdfDoc, fonts, norm, (requestBody as any)?.cvTemplate);
      letterPdf = await pdfDoc.save();
    } else if (sanitizedData.type === "cover_letter" && sanitizedData.coverLetter) {
      const contact: ContactInfo = {
        location: normaliseLocation(cleanLocation(sanitizedData.personalInfo.location)),
        phone: sanitizedData.personalInfo.phone,
        email: sanitizedData.personalInfo.email,
        linkedin: sanitizedData.personalInfo.linkedin,
        github: sanitizedData.personalInfo.github,
        portfolio: sanitizedData.personalInfo.portfolio,
      };
      docxBytes = await buildCoverLetterDocxBytes({
        personalInfo: { name: sanitizedData.personalInfo.name, contact },
        jobTitle: sanitizedData.coverLetter.jobTitle,
        paragraphs: sanitizedData.coverLetter.paragraphs || [],
        style: letterStyle,
      });
      renderAtsCoverLetter(pdfDoc, fonts, { personalInfo: { name: sanitizedData.personalInfo.name, contact }, paragraphs: sanitizedData.coverLetter.paragraphs || [], company: sanitizedData.coverLetter.recipientCompany });
      letterPdf = await pdfDoc.save();
    } else {
      docxBytes = new Uint8Array();
    }

    const fileName = computeFileName(sanitizedData);
    const base64Docx = bytesToBase64(docxBytes);
    console.log(`Premium DOCX generated: ${fileName} Size: ${docxBytes.length} bytes`);

    return new Response(
      JSON.stringify(documentEnvelope(letterPdf ? bytesToBase64(letterPdf) : "", base64Docx, fileName)),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("DOCX generation error:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to generate DOCX";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});


// ---- profileData → ResumeData ----
function profileToResumeData(profile: Record<string, unknown>): ResumeData {
  const formatDateRange = (startDate?: string, endDate?: string): string => {
    const normalise = (raw?: string) => {
      if (!raw) return "";
      const seg = raw.split("|").map((s) => s.trim()).filter(Boolean).pop() ?? "";
      return seg;
    };
    const extractYear = (raw?: string) => {
      const date = normalise(raw);
      if (!date) return "";
      if (/present/i.test(date)) return "Present";
      const yearMatch = date.match(/\b(19|20)\d{2}\b/);
      return yearMatch ? yearMatch[0] : date;
    };
    const startRaw = normalise(startDate);
    const endRaw = normalise(endDate);
    const startHasPresent = /present/i.test(startRaw);
    const start = extractYear(startRaw);
    const end = endRaw ? extractYear(endRaw) : startHasPresent ? "Present" : "";
    if (!start && !end) return "";
    if (!end || start === end) return start;
    return `${start} - ${end}`;
  };

  const experience = Array.isArray(profile.professional_experience)
    ? (profile.professional_experience as Array<Record<string, unknown>>).map((exp) => ({
        company: (exp.company as string) || "",
        title: (exp.title as string) || "",
        location:
          (exp.location as string) ||
          (exp.role_location as string) ||
          (exp.city as string) ||
          (exp.job_location as string) ||
          (exp.work_location as string) ||
          (exp.based_in as string) ||
          "",
        dates: formatDateRange(exp.startDate as string, exp.endDate as string),
        bullets: Array.isArray(exp.bullets)
          ? (exp.bullets as string[])
          : exp.description
            ? (exp.description as string).split(/\r?\n/).filter(Boolean)
            : [],
      }))
    : [];

  const projects = Array.isArray(profile.relevant_projects)
    ? (profile.relevant_projects as Array<Record<string, unknown>>).map((proj) => ({
        name: (proj.name as string) || "",
        role: (proj.role as string) || "",
        dates: formatDateRange(proj.startDate as string, proj.endDate as string),
        bullets: Array.isArray(proj.bullets)
          ? (proj.bullets as string[])
          : proj.description
            ? (proj.description as string).split(/\r?\n/).filter(Boolean)
            : [],
      }))
    : [];

  const education = Array.isArray(profile.education)
    ? (profile.education as Array<Record<string, unknown>>).map((edu) => ({
        degree: (edu.degree as string) || "",
        school: (edu.institution as string) || (edu.school as string) || "",
        // Graduation year only ("2020"); a course still running shows "2025 - Present".
        dates: educationDisplayDate(edu),
        gpa: (edu.gpa as string) || "",
      }))
    : [];

  const sk = profile.skills as Record<string, unknown> | undefined;
  const skills = sk
    ? {
        primary: Array.isArray(sk.technical) ? (sk.technical as string[]) : [],
        secondary: Array.isArray(sk.soft) ? (sk.soft as string[]) : [],
      }
    : undefined;

  return {
    type: "resume",
    personalInfo: {
      name: `${profile.first_name || ""} ${profile.last_name || ""}`.trim(),
      email: (profile.email as string) || "",
      phone: (profile.phone as string) || "",
      location: [profile.city, profile.country].filter(Boolean).join(", "),
      linkedin: (profile.linkedin as string) || "",
      github: (profile.github as string) || "",
      portfolio: (profile.portfolio as string) || "",
    },
    experience,
    projects,
    education,
    skills,
    languages: normaliseLanguages(profile.languages),
    certifications: profile.certifications_hidden || !Array.isArray(profile.certifications)
      ? []
      : (profile.certifications as string[]),
  };
}

const sanitizeObject = (obj: unknown): unknown => {
  if (typeof obj === "string") return sanitizeText(obj);
  if (Array.isArray(obj)) return obj.map((item) => sanitizeObject(item));
  if (obj && typeof obj === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) result[key] = sanitizeObject(value);
    return result;
  }
  return obj;
};

function computeFileName(data: ResumeData): string {
  if (data.customFileName) return documentFileName(data.customFileName);
  const candidateName =
    data.candidateName ||
    data.personalInfo.name.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "");
  return data.type === "resume"
    ? `${candidateName}_CV.pdf`
    : `${candidateName}_Cover_Letter.pdf`;

}

// ============================================================
// STRUCTURED CV REQUEST HANDLER
// ============================================================

async function handleStructuredCvRequest(body: StructuredCvRequest, letterStyle?: CoverLetterStyle): Promise<Response> {
  const { type, fileName, structuredCv, personalInfo, plainText } = body;
  console.log("[generate-pdf] StructuredCv request:", {
    type,
    fileName,
    hasStructuredCv: !!structuredCv,
  });

  try {
    const pInfo = (structuredCv?.personalInfo || personalInfo) as StructuredCvPersonalInfo;
    const candidateName =
      pInfo?.name || `${pInfo?.firstName || ""} ${pInfo?.lastName || ""}`.trim();

    let docxBytes: Uint8Array = new Uint8Array();
    let letterPdf: Uint8Array | undefined;
    const baseName = (fileName || `${candidateName}_${type === "resume" ? "CV" : "Cover_Letter"}`).replace(/\.(pdf|docx)$/i, "");
    const outFileName = `${baseName}.pdf`;

    if (type === "resume" && structuredCv) {
      const locationHeader = buildLocationHeaderFromStructuredCv(pInfo);
      const loc = normaliseLocation(cleanLocation(locationHeader || pInfo.location || ""));
      const contact: ContactInfo = {
        location: loc, phone: pInfo.phone, email: pInfo.email,
        linkedin: pInfo.linkedin, github: pInfo.github, portfolio: pInfo.portfolio,
      };
      const projects = (structuredCv.projects || structuredCv.relevantProjects || []).map((p) => ({
        name: p.name, role: p.role, technologies: p.technologies,
        bullets: p.bullets && p.bullets.length
          ? p.bullets
          : p.description ? p.description.split("\n").filter(Boolean) : [],
      }));
      const norm: NormalisedResume = {
        personalInfo: { name: candidateName, contact },
        summary: structuredCv.summary,
        coreCompetencies: structuredCv.coreCompetencies,
        experience: (structuredCv.experience || []).map((e) => ({
          company: e.company, title: e.title, dates: e.dates, location: e.location,
          bullets: e.bullets || [],
        })),
        projects,
        education: (structuredCv.education || []).map((edu) => ({
          degree: edu.degree, school: edu.school, dates: yearOnlyText(edu.dates || ""), gpa: edu.gpa,
        })),
        skills: structuredCv.skills,
        certifications: structuredCv.certifications || [],
        languages: normaliseLanguages(structuredCv.languages),
      };
      docxBytes = await buildResumeDocxBytes(norm);
      const { pdfDoc, fonts } = await setupPdf(`${candidateName} CV`, candidateName);
      renderCv(pdfDoc, fonts, norm, (body as any)?.cvTemplate);
      letterPdf = await pdfDoc.save();
    } else if (type === "coverletter") {
      if (!pInfo || !plainText) {
        return new Response(
          JSON.stringify({ error: "Missing personalInfo or plainText for cover letter generation" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const loc = normaliseLocation(cleanLocation(pInfo.location || ""));
      const contact: ContactInfo = {
        location: loc, phone: pInfo.phone, email: pInfo.email,
        linkedin: pInfo.linkedin, github: pInfo.github, portfolio: pInfo.portfolio,
      };
      const paragraphs = plainText.split(/\n\s*\n/).filter((p) => p.trim());
      docxBytes = await buildCoverLetterDocxBytes({
        personalInfo: { name: candidateName, contact },
        jobTitle: "",
        paragraphs,
        style: letterStyle,
      });
      const { pdfDoc, fonts } = await setupPdf(`${candidateName} Cover Letter`, candidateName);
      renderAtsCoverLetter(pdfDoc, fonts, { personalInfo: { name: candidateName, contact }, paragraphs, company: body.company });
      letterPdf = await pdfDoc.save();
    }

    const base64Docx = bytesToBase64(docxBytes);
    console.log(`[generate-pdf] StructuredCv DOCX generated: ${outFileName}, size: ${docxBytes.length} bytes`);

    return new Response(
      JSON.stringify({ success: true, ...documentEnvelope(letterPdf ? bytesToBase64(letterPdf) : "", base64Docx, outFileName) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );

  } catch (error) {
    console.error("[generate-pdf] StructuredCv processing error:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to generate PDF";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

// ============================================================
// RAW CONTENT REQUEST HANDLER (extension text → structured → render)
// ============================================================

async function handleRawContentRequest(body: {
  content: string;
  type?: string;
  tailoredLocation?: string;
  jobTitle?: string;
  company?: string;
  greeting?: string;
  fileName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  summary?: string;
  posting?: string;
  jobDescription?: string;
}, letterStyle?: CoverLetterStyle): Promise<Response> {
  const {
    content,
    type: rawType = "cv",
    tailoredLocation,
    jobTitle,
    company,
    fileName,
    firstName,
    lastName,
    summary: passedSummary,
  } = body;

  // A CV ASKED FOR BY ANOTHER NAME IS STILL A CV.
  // Only the literal "cv" reached the resume renderer, so a caller sending
  // "resume" (the extension's own wording) had a full CV rendered through the
  // cover-letter path: letterhead, "Dear Hiring Manager" and every section
  // flattened into paragraphs. Type names are normalised instead.
  const t = String(rawType).toLowerCase().replace(/[^a-z]/g, "");
  const type = t === "coverletter" || t === "letter" ? "coverletter" : "cv";

  console.log(
    "[generate-pdf] Raw content request, tailoredLocation:",
    tailoredLocation,
    "firstName:",
    firstName,
    "lastName:",
    lastName,
    "passedSummary:",
    passedSummary ? `${passedSummary.length} chars` : "none",
  );

  try {
    // ---- Parse content into sections ----
    const lines = content.split("\n");
    const sections: { type: string; content: string[] }[] = [];
    let currentSection: { type: string; content: string[] } | null = null;
    let nameExtracted = "";
    let contactLine = "";
    let linksLine = "";

    const sectionHeaders = [
      "PROFESSIONAL SUMMARY",
      "SUMMARY",
      "PROFILE",
      "ABOUT",
      "EXPERIENCE",
      "WORK EXPERIENCE",
      "PROFESSIONAL EXPERIENCE",
      "EMPLOYMENT",
      "EDUCATION",
      "SKILLS",
      "TECHNICAL SKILLS",
      "TECHNICAL PROFICIENCIES",
      "TECHNICAL PROFICIENCY",
      "CERTIFICATIONS",
      "CERTIFICATES",
      "ACHIEVEMENTS",
      "LANGUAGES",
      "PROJECTS",
      "TECHNICAL PROJECTS",
      "RELEVANT PROJECTS",
      "SELECTED PROJECTS",
    ];

    // Read the whole header before section parsing: contacts may use middots,
    // pipes or scrape-fused double spaces, and relocation/authorisation matter.
    const firstSection = lines.findIndex((line) => sectionHeaders.includes(line.trim().toUpperCase().replace(/[:\s]+$/, "")));
    const headerLines = lines.slice(0, firstSection < 0 ? Math.min(lines.length, 8) : firstSection).map((line) => line.trim()).filter(Boolean);
    if (headerLines.length) nameExtracted = nameOnly(headerLines[0]);
    const headerParts = headerLines.slice(1)
      .filter((line) => line !== jobTitle)
      .flatMap((line) => line.split(/\s*[\u2502\u2503¦|·•]\s*|\s{2,}/))
      .map(cleanContactItem).filter(Boolean);
    if (headerParts.length) {
      contactLine = headerParts.join(" | ");
      linksLine = headerParts.filter((part) => /https?:|linkedin|github|\.github\.io/i.test(part)).join(" | ");
    }

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const upperTrimmed = trimmed.toUpperCase().replace(/[:\s]+$/, "");

      // The name is only taken from a line that actually looks like a person's
      // name: two to five words of letters, no digits, no colon, no comma.
      // The old test accepted any capitalised line, so a CV whose name was in
      // mixed case ended up headed "GPA: 3.9".
      const looksLikeAName =
        /^[A-Za-z][A-Za-z'’.\-]*(\s+[A-Za-z][A-Za-z'’.\-]*){1,4}$/.test(trimmed) &&
        !/\d/.test(trimmed) &&
        !/[:,]/.test(trimmed);

      if (
        !nameExtracted &&
        !trimmed.includes("|") &&
        !trimmed.includes("@") &&
        trimmed.length < 50 &&
        looksLikeAName &&
        !sectionHeaders.includes(upperTrimmed)
      ) {
        nameExtracted = trimmed;
        continue;
      }


      if (!contactLine && trimmed.includes("|") && trimmed.includes("@")) {
        contactLine = trimmed;
        continue;
      }

      if (!linksLine && trimmed.includes("http")) {
        linksLine = trimmed;
        continue;
      }

      const isSectionHeader =
        sectionHeaders.includes(upperTrimmed) ||
        sectionHeaders.some((h) => upperTrimmed.startsWith(h) || upperTrimmed.endsWith(h));

      if (isSectionHeader) {
        if (currentSection) sections.push(currentSection);
        let sectionType = upperTrimmed;
        if (
          sectionType.includes("SUMMARY") ||
          sectionType.includes("PROFILE") ||
          sectionType.includes("ABOUT")
        ) {
          sectionType = "PROFESSIONAL SUMMARY";
        }
        if (sectionType.includes("EXPERIENCE") || sectionType.includes("EMPLOYMENT")) {
          sectionType = "WORK EXPERIENCE";
        }
        if (sectionType.includes("PROJECTS")) sectionType = "PROJECTS";
        if (sectionType === "CERTIFICATES") sectionType = "CERTIFICATIONS";
        if (sectionType.includes("PROFICIENC") || sectionType.includes("SKILLS")) {
          sectionType = "SKILLS";
        }
        currentSection = { type: sectionType, content: [] };
        continue;
      }

      if (currentSection) currentSection.content.push(trimmed);
    }
    if (currentSection) sections.push(currentSection);

    // ---- Merge duplicate sections of the same type (e.g. two TECHNICAL PROFICIENCIES blocks) ----
    {
      const merged: { type: string; content: string[] }[] = [];
      const byType = new Map<string, { type: string; content: string[] }>();
      for (const s of sections) {
        const existing = byType.get(s.type);
        if (existing) {
          const seen = new Set(
            existing.content.flatMap((l) =>
              l.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean),
            ),
          );
          for (const line of s.content) {
            const parts = line.split(",").map((p) => p.trim()).filter(Boolean);
            const fresh = parts.filter((p) => !seen.has(p.toLowerCase()));
            fresh.forEach((p) => seen.add(p.toLowerCase()));
            if (fresh.length === parts.length) {
              existing.content.push(line);
            } else if (fresh.length > 0) {
              existing.content.push(fresh.join(", "));
            }
          }
        } else {
          byType.set(s.type, s);
          merged.push(s);
        }
      }
      sections.length = 0;
      sections.push(...merged);
    }



    const hasSummarySection = sections.some(
      (s) => s.type === "PROFESSIONAL SUMMARY" || s.type.includes("SUMMARY"),
    );
    if (!hasSummarySection && passedSummary && passedSummary.length > 30) {
      sections.unshift({ type: "PROFESSIONAL SUMMARY", content: [passedSummary] });
    } else if (hasSummarySection && passedSummary) {
      const summarySection = sections.find(
        (s) => s.type === "PROFESSIONAL SUMMARY" || s.type.includes("SUMMARY"),
      );
      const existingSummaryLength = summarySection?.content.join(" ").length || 0;
      if (existingSummaryLength < 50 && passedSummary.length > existingSummaryLength) {
        if (summarySection) summarySection.content = [passedSummary];
      }
    }

    // ---- Parse contact line ----
    let contactLoc = "";
    let contactPhone = "";
    let contactEmail = "";
    if (contactLine) {
      const cleaned = contactLine
        .replace(/\s*\|?\s*open\s+to\s+relocation\s*/gi, "")
        .trim();
      const parts = cleaned.split("|").map((p) => cleanContactItem(p)).filter(Boolean);
      const places: string[] = [];
      for (const p of parts) {
        if (p.includes("@")) contactEmail = p;
        else if (/^[+\d]/.test(p) || /\d{3}/.test(p)) {
          if (!contactPhone) contactPhone = formatContactPhone(p);
        } else if (!/https?:|linkedin|github|\.github\.io/i.test(p)) places.push(fullCountryNames(p));
      }
      contactLoc = places.join(" · ");
    }
    // THE DOCUMENT'S OWN CONTACT LINE WINS.
    // The reviewed text already carries the candidate's saved location, while
    // tailoredLocation has arrived from callers holding the posting's city
    // (a header reading "Boston, US" for a Dublin-based candidate). It is now
    // only a fallback for text that carries no location at all, and there is
    // no hardcoded default: an absent location prints nothing rather than a
    // guess.
    if (!contactLoc && tailoredLocation) {
      contactLoc = tailoredLocation
        .replace(/\s*\|?\s*open\s+to\s+relocation\s*/gi, "")
        .trim();
    }
    contactLoc = contactLoc.split(" · ").map(fullCountryNames).filter(Boolean).join(" · ");

    // ---- Parse links line ----
    let liUrl = "", ghUrl = "", portUrl = "";
    if (linksLine) {
      const urls = linksLine.split(/\s*\|\s*|\s+/).map((u) => u.trim()).filter(Boolean);
      for (const u of urls) {
        if (/linkedin\.com/i.test(u) && !liUrl) liUrl = u;
        else if (/github\.com/i.test(u) && !ghUrl) ghUrl = u;
        else if (!portUrl) portUrl = u;
      }
    }

    const displayName = nameOnly(firstName && lastName ? `${firstName} ${lastName}` : nameExtracted || "Applicant");

    // ---- Convert parsed sections into NormalisedResume ----
    const norm: NormalisedResume = {
      personalInfo: {
        name: displayName,
        contact: {
          location: contactLoc,
          phone: contactPhone || body.phone || "",
          email: contactEmail || body.email || "",
          linkedin: liUrl,
          github: ghUrl,
          portfolio: portUrl,
        },
      },
      experience: [],
      projects: [],
      education: [],
      certifications: [],
      languages: [],
    };

    // Helpers for experience parsing (preserved logic)
    const datePatterns = DATE_PATTERNS;
    const stripDates = (text: string) => stripDatesFromField(text);
    const extractDates = (text: string): string => {
      for (const pattern of datePatterns) {
        const match = text.match(pattern);
        if (match) return match[0];
      }
      return "";
    };
    // Employment dates are printed as written, with full month names. The old
    // helper reduced "January 2023 - Present" to "2023 - Present", which lost
    // the month from every role on the CV.
    const MONTHS: Record<string, string> = {
      jan: "January", feb: "February", mar: "March", apr: "April", may: "May", jun: "June",
      jul: "July", aug: "August", sep: "September", sept: "September", oct: "October",
      nov: "November", dec: "December",
    };
    const normaliseDateRange = (dateStr: string): string => {
      if (!dateStr) return "";
      return dateStr
        .replace(/[\u2012-\u2015\u2212]/g, "-")
        .replace(/\b([A-Za-z]{3,5})\.?\b/g, (m, w: string) => MONTHS[w.toLowerCase()] ?? m)
        .replace(/\s*-\s*/g, " - ")
        .replace(/\s+/g, " ")
        .trim();
    };

    const locationPatterns = [
      /^[A-Z][a-z]+,\s*[A-Z]{2}$/,
      /^[A-Z][a-z]+,\s*[A-Z][a-z]+$/,
      /^[A-Z][a-z]+,\s*[A-Za-z\s]+$/,
      /^[A-Z][a-z]+\s+[A-Z][a-z]+,/,
      /\b(United Kingdom|United States|USA|UK|Ireland|Germany|France|Netherlands|Canada|Australia)\b/i,
    ];
    const isLocation = (text: string): boolean => {
      const t = text.trim();
      if (t.length > 50) return false;
      return locationPatterns.some((p) => p.test(t));
    };
    const isJobTitle = (text: string): boolean =>
      [
        /\b(engineer|developer|architect|analyst|manager|director|scientist|specialist|lead|consultant|administrator|coordinator|officer|executive|vp|president|founder|cto|ceo|cfo|coo)\b/i,
        /\b(senior|junior|principal|staff|associate|assistant|intern|trainee|head of|chief)\b/i,
        /\b(product|project|program|data|software|cloud|ai|ml|machine learning|devops|sre|qa|test|security|network|system|solutions)\b/i,
      ].some((p) => p.test(text));
    const isCompanyName = (text: string): boolean =>
      [
        /\b(inc|llc|ltd|corp|corporation|company|co|plc|group|holdings|partners|ventures|labs|technologies|solutions|consulting|services|startup)\b/i,
        /\bformerly\b/i,
        /\b(google|meta|facebook|amazon|apple|microsoft|netflix|ibm|oracle|salesforce|adobe|intel|nvidia|cisco|dell|hp|accenture|deloitte|pwc|kpmg|ey|mckinsey|bain|bcg|citi|citigroup|jpmorgan|goldman|morgan stanley|barclays|hsbc)\b/i,
      ].some((p) => p.test(text));

    for (const section of sections) {
      if (section.type.includes("SUMMARY")) {
        norm.summary = section.content.join(" ");
        continue;
      }

      if (section.type.includes("EXPERIENCE")) {
        interface Job {
          company: string;
          title: string;
          dates: string;
          location?: string;
          bullets: string[];
        }

        let currentJob: Job | null = null;
        const jobs: Job[] = [];

        for (const line of section.content) {
          const bulletLine = /^[-•*\u2022]/.test(line.trimStart());
          // Company and location are separate fields even on a tabbed line.
          const tabbed = line.split(/\t+/).map((part) => part.trim());
          if (!bulletLine && tabbed.length > 1 && isLocation(tabbed[1])) {
            if (currentJob?.bullets.length) jobs.push(currentJob);
            currentJob = { company: tabbed[0], title: '', dates: '', location: tabbed[1], bullets: [] };
            continue;
          }
          // A location line belongs to the role above it, so it is kept rather
          // than discarded.
          if (!bulletLine && isLocation(line)) {
            if (currentJob && !currentJob.location) currentJob.location = line.trim();
            continue;
          }

          // A bullet is a bullet whatever glyph it uses. Without "*" here, any
          // starred bullet containing a hyphen ("post-launch") was read as a
          // new job header and printed as a bold heading with no dates.
          const isBulletLine = bulletLine;

          // A role written on three lines (company / title / date range) put its
          // date line through the job-header split, so the exported CV showed
          // "January 2023 | Present" as the employer and title and lost both.
          const isDateOnlyLine =
            !isBulletLine &&
            /^(?:[A-Za-z]{3,9}\.?\s+)?\d{4}\s*[-–—]\s*(?:present|current|(?:[A-Za-z]{3,9}\.?\s+)?\d{4})$/i.test(
              line.trim(),
            );
          if (isDateOnlyLine) {
            if (!currentJob) currentJob = { company: "", title: "", dates: "", bullets: [] };
            currentJob.dates = normaliseDateRange(line.trim());
            continue;
          }

          const hasPipe = line.includes("|");
          const hasDash = /\s*[–—-]\s*/.test(line) && !isBulletLine;
          const isJobHeader = (hasPipe || hasDash) && !isBulletLine;



          if (isJobHeader) {
            if (currentJob) jobs.push(currentJob);
            let parts: string[];
            if (hasPipe) {
              parts = line.split("|").map((p) => p.trim()).filter((p) => !isLocation(p));
            } else {
              parts = line
                .split(/\s*[–—]\s*/)
                .map((p) => p.trim())
                .filter((p) => !isLocation(p));
              if (parts.length === 1) {
                parts = line
                  .split(/\s+-\s+/)
                  .map((p) => p.trim())
                  .filter((p) => !isLocation(p));
              }
            }

            let company = stripDates(parts[0] || "");
            let title = "";
            let dates = "";
            if (parts.length >= 3) {
              title = stripDates(parts[1] || "");
              dates = parts[2] || extractDates(line);
            } else if (parts.length === 2) {
              const secondPart = parts[1] || "";
              const extractedDate = extractDates(secondPart);
              if (extractedDate && secondPart.replace(extractedDate, "").trim().length < 5) {
                dates = secondPart;
              } else {
                title = stripDates(secondPart);
                dates = extractDates(line);
              }
            }
            if (!dates) dates = extractDates(line);

            if (company && title) {
              const companyIsTitle = isJobTitle(company) && !isCompanyName(company);
              const titleIsCompany =
                isCompanyName(title) || (!isJobTitle(title) && !isCompanyName(company));
              if (companyIsTitle && titleIsCompany) {
                const tmp = company;
                company = title;
                title = tmp;
              }
            } else if (company && !title) {
              if (isJobTitle(company) && !isCompanyName(company)) {
                title = company;
                company = "";
              }
            }

            currentJob = { company, title, dates: normaliseDateRange(dates), bullets: [] };
          } else if (isBulletLine) {
            if (currentJob) currentJob.bullets.push(line.trimStart().replace(/^[-•*\u2022]\s*/, ""));

          } else if (line.length < 80 && !line.includes("@") && !isLocation(line)) {
            const cleanedLine = stripDates(line);
            if (!cleanedLine) continue;
            // A plain line arriving after a role's bullets is the next
            // employer, so it opens a new role instead of overwriting the
            // previous one.
            if (currentJob && currentJob.bullets.length > 0) {
              jobs.push(currentJob);
              currentJob = null;
            }
            if (!currentJob) currentJob = { company: "", title: "", dates: "", bullets: [] };
            const lineIsTitle = isJobTitle(cleanedLine);
            const lineIsCompany = isCompanyName(cleanedLine);
            if (!currentJob.company && lineIsCompany) currentJob.company = cleanedLine;
            else if (!currentJob.title && lineIsTitle) currentJob.title = cleanedLine;
            else if (!currentJob.company) currentJob.company = cleanedLine;
            else if (!currentJob.title) currentJob.title = cleanedLine;
          }

        }
        if (currentJob) jobs.push(currentJob);
        norm.experience = jobs.map((j) => ({
          company: j.company,
          title: j.title,
          dates: j.dates,
          location: j.location,
          bullets: j.bullets,
        }));

        continue;
      }

      if (section.type.includes("EDUCATION")) {
        // Each entry shows its graduation year only. A date on its own line,
        // or at the end of the institution line ("University of Derby 2020"),
        // becomes that entry's date; a study range becomes its last year.
        const edus: EducationEntry[] = [];
        const DATE_ONLY = /^(?:class\s+of\s+)?(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(?:19|20)\d{2}(?:\s*(?:-|\u2013|\u2014|to)\s*(?:(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(?:19|20)\d{2}|Present|Current))?$/i;
        const TRAILING_DATE = /\s+((?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(?:19|20)\d{2}(?:\s*(?:-|\u2013|\u2014|to)\s*(?:(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(?:19|20)\d{2}|Present|Current))?)\s*$/i;
        const split = (line: string): { text: string; dates: string } => {
          const m = TRAILING_DATE.exec(line);
          return m ? { text: line.slice(0, m.index).replace(/[\s,|]+$/, ""), dates: yearOnlyText(m[1].replace(/^class\s+of\s+/i, "")) } : { text: line, dates: "" };
        };
        const content = section.content.map((line) => line.trim()).filter(Boolean);
        for (let i = 0; i < content.length; i++) {
          const line = content[i];
          if (DATE_ONLY.test(line)) {
            const last = edus[edus.length - 1];
            if (last && !last.dates) last.dates = yearOnlyText(line.replace(/^class\s+of\s+/i, ""));
            continue;
          }
          if (line.includes("|")) {
            const parts = line.split("|").map((p) => p.trim());
            const tail = split(parts.slice(1).join(" | "));
            edus.push({
              degree: parts[0] || "",
              school: tail.text,
              dates: tail.dates,
            });
          } else {
            const head = split(line);
            const nextLine = content[i + 1] || "";
            const takesSchool = !!nextLine && !nextLine.includes("|") && !DATE_ONLY.test(nextLine);
            const school = takesSchool ? split(nextLine) : { text: "", dates: "" };
            edus.push({ degree: head.text, school: school.text, dates: school.dates || head.dates });
            if (takesSchool) i++;
          }
        }
        norm.education = edus;
        continue;
      }

      if (section.type === "SKILLS" || section.type.includes("SKILLS")) {
        // Labelled groups are kept as separate lines. Joining them together
        // produced one run-on line reading "Technical: Languages & Citizenship:
        // ..., Programming: ...", which buried every group label.
        const groups: Array<{ label: string; items: string[] }> = [];
        const loose: string[] = [];
        for (const line of section.content) {
          const clean = line.replace(/^[-•*]\s*/, "").trim();
          if (!clean) continue;
          const m = clean.match(/^([A-Za-z][A-Za-z0-9 &+/.\-]{1,40}):\s*(.+)$/);
          if (m) {
            const items = m[2].split(/,\s*/).map((s) => s.trim()).filter(Boolean);
            if (items.length) groups.push({ label: m[1].trim(), items });
            continue;
          }
          loose.push(clean);
        }
        const flatLoose = loose
          .join(", ")
          .split(/,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (groups.length) norm.skillGroups = groups;
        if (flatLoose.length) norm.skills = { primary: flatLoose };

        continue;
      }

      if (section.type === "LANGUAGES") {
        norm.languages = section.content.flatMap((line) => line.split(/[,|]/)).map((item) => item.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
        continue;
      }

      if (section.type.includes("CERTIFICATIONS") || section.type === "CERTIFICATES") {
        norm.certifications = section.content
          .map((l) => l.replace(/^[-•*]\s*/, "").trim())
          .filter(Boolean);
        continue;
      }

      if (section.type.includes("PROJECTS")) {
        const projs: ProjectEntry[] = [];
        let cur: ProjectEntry | null = null;
        for (const line of section.content) {
          if (cur && /^\s*(?:code|live(?: demo)?|demo|repo|repository|source|url|link)\s*:/i.test(line) && /https?:\/\//i.test(line)) {
            cur.links = [...(cur.links || []), ...line.split(/\s*\|\s*/).filter(Boolean)];
            continue;
          }
          if (cur && !/^[-•*]/.test(line) && line.includes(',') && !cur.bullets.length) {
            cur.technologies = line.split(/\s*,\s*/).filter(Boolean);
            continue;
          }
          if (line.startsWith("-") || line.startsWith("•") || line.startsWith("*")) {
            const body = line.replace(/^[-•*]\s*/, "").trim();
            // Link lines are kept as links rather than dropped as bullets, so
            // every project still shows its code and live addresses.
            if (/https?:\/\//i.test(body) && /^(code|live|demo|repo|repository|source|url|link)\s*:/i.test(body)) {
              if (cur) {
                cur.links = cur.links || [];
                for (const part of body.split(/\s*\|\s*/)) if (part.trim()) cur.links.push(part.trim());
              }
              continue;
            }
            if (cur) cur.bullets.push(body);
          } else {
            if (cur) projs.push(cur);
            cur = { name: line, bullets: [] };
          }
        }

        if (cur) projs.push(cur);
        norm.projects = projs;
        continue;
      }
    }

    // ---- Render ----
    let docxBytes: Uint8Array;
    let letterPdf: Uint8Array | undefined;
    if (type === "cv") {
      if (jobTitle) norm.targetTitle = jobTitle;
      docxBytes = await buildResumeDocxBytes(norm);
      const { pdfDoc, fonts } = await setupPdf(`${norm.personalInfo.name} CV`, norm.personalInfo.name);
      renderCv(pdfDoc, fonts, norm, (body as any)?.cvTemplate);
      letterPdf = await pdfDoc.save();
    } else {
      // The builder prints the letterhead, date, subject line, salutation and
      // sign-off itself. Any of those repeated inside the drafted text printed
      // twice, so the exported letter opened "Dear Hiring Manager" twice and
      // closed "Sincerely" twice.
      const isFurniture = (p: string): boolean => {
        const t = p.replace(/\s+/g, " ").trim();
        if (!t) return true;
        if (/^(date\s*:|re\s*:|subject\s*:)/i.test(t)) return true;
        if (/^dear\b/i.test(t) && t.length < 60) return true;
        if (/^(sincerely|yours sincerely|yours faithfully|kind regards|best regards|regards)\b/i.test(t)) return true;
        if (t.includes("@") && t.length < 200) return true;
        if (/^[A-Za-z]+\s+\d{1,2},?\s+\d{4}$/.test(t) || /^\d{1,2}\s+[A-Za-z]+\s+\d{4}$/.test(t)) return true;
        return false;
      };
      const paragraphs = content
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p && !isFurniture(p));
      const greeting = content.match(/^Dear[^\n]*$/im)?.[0];
      const signOff = content.match(/^(?:sincerely|yours sincerely|yours faithfully|kind regards|best regards|regards)[^\n]*$/im)?.[0];
      const headerLines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const headerRole = headerLines[1] && !headerLines[1].includes("@") && !headerLines[1].includes("|") && !/^Dear\b/i.test(headerLines[1]) ? headerLines[1] : "";
      void headerRole;

      docxBytes = await buildCoverLetterDocxBytes({
        personalInfo: norm.personalInfo,
        jobTitle: "", // The letter header carries name and contacts only.
        paragraphs,
        style: letterStyle,
        greeting,
        signOff,
      });
      const { pdfDoc, fonts } = await setupPdf(`${norm.personalInfo.name} Cover Letter`, norm.personalInfo.name);
      renderAtsCoverLetter(pdfDoc, fonts, { personalInfo: norm.personalInfo, paragraphs, company, greeting });
      letterPdf = await pdfDoc.save();
    }

    const base64Docx = bytesToBase64(docxBytes);

    let finalFileName = fileName;
    if (!finalFileName) {
      let nameForFile = "";
      if (firstName && lastName) nameForFile = `${firstName.trim()}_${lastName.trim()}`;
      else if (nameExtracted)
        nameForFile = nameExtracted
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join("_");
      else nameForFile = "Applicant";
      nameForFile = nameForFile.replace(/[^a-zA-Z0-9_]/g, "");
      finalFileName =
        type === "cv" ? `${nameForFile}_${(jobTitle || "").replace(/[^a-zA-Z0-9]+/g, "_")}_CV.pdf` : `${nameForFile}_${(jobTitle || "").replace(/[^a-zA-Z0-9]+/g, "_")}_Cover_Letter.pdf`;
    } else {
      finalFileName = documentFileName(finalFileName);
    }

    console.log(
      `[generate-pdf] Generated DOCX ${finalFileName}, size: ${docxBytes.length} bytes, location: ${tailoredLocation}`,
    );

    return new Response(
      JSON.stringify({
        ...documentEnvelope(letterPdf ? bytesToBase64(letterPdf) : "", base64Docx, finalFileName),
        location: tailoredLocation || "",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );

  } catch (error) {
    console.error("[generate-pdf] Raw content processing error:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to generate PDF";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

// ============================================================
// DOCX BUILDER — premium navy design, ATS-safe single column
// ============================================================

const DOCX_NAVY = "1F4E79";
const DOCX_BODY = "21232A";
const DOCX_MUTED = "66707A";
const DOCX_LINK = "0066CC";
const DOCX_RULE = "BDC7D9";
const DOCX_FONT = "Calibri";
const RIGHT_TAB = 9300; // ~6.45in in twips, inside 0.62in margins on A4

// Every DOCX text run goes through sanitizeText so no call site can bypass it.
// Surrounding whitespace is preserved; only the inner text is sanitised.
// Tab prefixes (right-aligned dates) and the literal bullet glyph are preserved.
type DocxRunOptions = ConstructorParameters<typeof TextRun>[0];
function TR(opts: DocxRunOptions): TextRun {
  if (opts && typeof opts === "object" && typeof (opts as { text?: unknown }).text === "string") {
    const raw = (opts as { text: string }).text;
    if (!/^[\u2022\s]*$/.test(raw)) {
      const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (m) {
        const [, lead, middle, trail] = m;
        return new TextRun({ ...(opts as object), text: lead + sanitizeText(middle) + trail } as DocxRunOptions);
      }
    }
  }
  return new TextRun(opts);
}

const UK_IE_CLASSIFICATION =
  /(first\s+class|second\s+class|upper\s+second|lower\s+second|2:1|2:2|distinction|merit|pass\s+with|honou?rs)/i;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function docxNavyRule(): Paragraph {
  return new Paragraph({
    spacing: { before: 60, after: 200 },
    border: { bottom: { color: DOCX_NAVY, space: 1, style: BorderStyle.SINGLE, size: 6 } },
  });
}
function docxHairline(): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: 160 },
    border: { bottom: { color: DOCX_RULE, space: 1, style: BorderStyle.SINGLE, size: 4 } },
  });
}

function docxContactChildren(contact: ContactInfo): Array<TextRun | ExternalHyperlink> {
  const sep = "   \u00B7   ";
  const out: Array<TextRun | ExternalHyperlink> = [];
  const push = (node: TextRun | ExternalHyperlink) => {
    if (out.length) {
      out.push(TR({ text: sep, font: DOCX_FONT, size: 19, color: DOCX_MUTED }));
    }
    out.push(node);
  };
  if (contact.location) push(TR({ text: contact.location, font: DOCX_FONT, size: 19, color: DOCX_BODY }));
  if (contact.phone) push(TR({ text: formatContactPhone(contact.phone), font: DOCX_FONT, size: 19, color: DOCX_BODY }));
  if (contact.email) {
    push(new ExternalHyperlink({
      link: `mailto:${contact.email}`,
      children: [TR({ text: contact.email, font: DOCX_FONT, size: 19, color: DOCX_LINK, underline: {} })],
    }));
  }
  for (const url of [contact.linkedin, contact.github, contact.portfolio]) {
    if (!url) continue;
    push(new ExternalHyperlink({
      link: ensureUrl(url),
      children: [TR({ text: displayUrl(url), font: DOCX_FONT, size: 19, color: DOCX_LINK, underline: {} })],
    }));
  }
  return out;
}

function docxHeader(name: string, contact: ContactInfo, targetTitle?: string): Paragraph[] {
  // THE TARGET ROLE LINE SURVIVES THE EXPORT.
  // The drafted CV carried it directly under the name; the exporter used to
  // read the header as name + contact only, so the printed document opened on a
  // contact line and lost the one line a reviewer reads first.
  const roleLine = (targetTitle || "").trim();
  return [
    new Paragraph({
      spacing: { after: roleLine ? 40 : 120 },
      children: [TR({ text: nameOnly(name), font: DOCX_FONT, size: 44, bold: true, color: DOCX_NAVY, characterSpacing: 4 })],
    }),
    ...(roleLine
      ? [new Paragraph({
          spacing: { after: 100 },
          children: [TR({ text: roleLine, font: DOCX_FONT, size: 24, bold: true, color: DOCX_NAVY, characterSpacing: 8 })],
        })]
      : []),
    ...(contact.location.includes(" · ") && (contact.phone || contact.email || contact.linkedin)
      ? [
          new Paragraph({ spacing: { after: 20 }, children: docxContactChildren({ ...contact, phone: "", email: "", linkedin: "", github: "", portfolio: "" }) }),
          new Paragraph({ spacing: { after: 60 }, children: docxContactChildren({ ...contact, location: "" }) }),
        ]
      : [new Paragraph({ spacing: { after: 60 }, children: docxContactChildren(contact) })]),
    docxNavyRule(),
  ];
}

function docxSectionHeader(label: string): Paragraph[] {
  return [
    new Paragraph({
      spacing: { before: 280, after: 60 },
      keepNext: true,
      keepLines: true,
      children: [TR({
        text: label.toUpperCase(),
        font: DOCX_FONT,
        size: 22,
        bold: true,
        color: DOCX_NAVY,
        characterSpacing: 20,
      })],
    }),
    docxHairline(),
  ];
}

function expandCertifications(items: string[]): string[] {
  const out: string[] = [];
  for (const raw of items) {
    if (!raw) continue;
    // Split on commas / semicolons / pipes / bullets / newlines, but keep
    // parenthetical content intact (e.g. "Administrator (CKA)").
    const parts = String(raw)
      .replace(/\s*[\u2022\u2023\u25E6\u2043]\s*/g, "|")
      .split(/\s*(?:;|\||\n|,(?![^()]*\)))\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const p of parts) out.push(p);
  }
  return out;
}


function docxBullet(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60, line: 290 },
    indent: { left: 360, hanging: 220 },
    children: [
      TR({ text: "\u2022  ", font: DOCX_FONT, size: 21, color: DOCX_MUTED }),
      TR({ text, font: DOCX_FONT, size: 21, color: DOCX_BODY }),
    ],
  });
}

// Plain (non-bullet) line, used for certification names and other metadata.
function docxPlainLine(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60, line: 290 },
    children: [TR({ text, font: DOCX_FONT, size: 21, color: DOCX_BODY })],
  });
}

function docxExperience(e: ExperienceEntry): Paragraph[] {
  const out: Paragraph[] = [];
  const header: TextRun[] = [];
  if (e.company) header.push(TR({ text: e.company, font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }));
  if (e.title) {
    if (header.length) header.push(TR({ text: " | ", font: DOCX_FONT, size: 21, color: DOCX_MUTED }));
    header.push(TR({ text: e.title, font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }));
  }
  if (e.dates) header.push(TR({ text: "\t" + e.dates, font: DOCX_FONT, size: 19, italics: true, color: DOCX_MUTED }));
  out.push(new Paragraph({
    spacing: { before: 200, after: 60 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: header,
  }));
  // The role's own location, printed under the header so it is never confused
  // with the company name.
  if (e.location) {
    out.push(new Paragraph({
      spacing: { after: 60 },
      children: [TR({ text: e.location, font: DOCX_FONT, size: 19, color: DOCX_MUTED })],
    }));
  }
  for (const b of (e.bullets || [])) { if (isMetadataLine(b)) continue; out.push(docxBullet(b)); }

  return out;
}

function docxProject(p: ProjectEntry): Paragraph[] {
  const out: Paragraph[] = [];
  const header: TextRun[] = [
    TR({ text: p.name || "", font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }),
  ];
  if (p.role) header.push(TR({ text: " | " + p.role, font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }));
  if (p.dates) header.push(TR({ text: "\t" + p.dates, font: DOCX_FONT, size: 19, italics: true, color: DOCX_MUTED }));
  out.push(new Paragraph({
    spacing: { before: 200, after: 60 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: header,
  }));
  if (p.technologies?.length) {
    out.push(new Paragraph({
      spacing: { after: 60 },
      children: [
        TR({ text: "Tech: ", font: DOCX_FONT, size: 20, bold: true, color: DOCX_BODY }),
        TR({ text: p.technologies.join(", "), font: DOCX_FONT, size: 20, color: DOCX_BODY }),
      ],
    }));
  }
  for (const b of (p.bullets || [])) { if (isMetadataLine(b)) continue; out.push(docxBullet(b)); }
  if (p.links?.length) {
    out.push(new Paragraph({
      spacing: { after: 60 },
      children: [TR({ text: p.links.join("  |  "), font: DOCX_FONT, size: 19, color: DOCX_MUTED })],
    }));
  }

  return out;
}

function docxEducation(e: EducationEntry): Paragraph[] {
  const out: Paragraph[] = [];
  let suffix = "";
  if (e.gpa) {
    suffix = UK_IE_CLASSIFICATION.test(e.gpa) ? ` | ${e.gpa}` : ` | GPA: ${e.gpa}`;
  }
  const header: TextRun[] = [
    TR({ text: (e.degree || "") + suffix, font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }),
  ];
  if (e.dates) header.push(TR({ text: "\t" + e.dates, font: DOCX_FONT, size: 19, italics: true, color: DOCX_MUTED }));
  out.push(new Paragraph({
    spacing: { before: 160, after: 40 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: header,
  }));
  if (e.school) {
    out.push(new Paragraph({
      spacing: { after: 80 },
      children: [TR({ text: e.school, font: DOCX_FONT, size: 20, color: DOCX_MUTED })],
    }));
  }
  return out;
}

function docxSkills(groups: Array<{ label: string; items: string[] }>): Paragraph[] {
  return groups.map((g) => new Paragraph({
    spacing: { after: 80, line: 290 },
    children: [
      TR({ text: `${g.label}: `, font: DOCX_FONT, size: 21, bold: true, color: DOCX_BODY }),
      TR({ text: g.items.join(", "), font: DOCX_FONT, size: 21, color: DOCX_BODY }),
    ],
  }));
}

async function buildResumeDocxBytes(data: NormalisedResume): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  children.push(...docxHeader(data.personalInfo.name, data.personalInfo.contact, data.targetTitle));

  if (data.summary) {
    children.push(...docxSectionHeader("Professional Summary"));
    children.push(new Paragraph({
      spacing: { after: 160, line: 300 },
      children: [TR({ text: data.summary, font: DOCX_FONT, size: 21, color: DOCX_BODY })],
    }));
  }

  const filteredExp = (data.experience || []).filter((e) => {
    if (isHeaderName(e.company)) return false;
    if (!e.company || e.company.trim().length < 2) return false;
    return true;
  });
  if (filteredExp.length) {
    children.push(...docxSectionHeader("Professional Experience"));
    for (const e of filteredExp) children.push(...docxExperience(e));
  }

  // ONE skills section only, headed TECHNICAL SKILLS. Core competencies are
  // folded in as a labelled line so no second "skill" heading can steal it.
  const skillGroups: Array<{ label: string; items: string[] }> = [];
  if (data.coreCompetencies?.length) skillGroups.push({ label: "Core", items: data.coreCompetencies });
  if (data.skillGroups?.length) skillGroups.push(...data.skillGroups);
  if (data.skills?.primary?.length) skillGroups.push({ label: "Technical", items: data.skills.primary });
  if (data.skills?.secondary?.length) skillGroups.push({ label: "Additional", items: data.skills.secondary });
  const groupedSkills = normaliseSkillGroups(skillGroups);
  if (groupedSkills.length) {

    children.push(...docxSectionHeader("Technical Skills"));
    children.push(...docxSkills(groupedSkills));
  }

  if (data.projects?.length) {
    children.push(...docxSectionHeader("Projects"));
    for (const p of data.projects) children.push(...docxProject(p));
  }


  if (data.certifications?.length) {
    children.push(...docxSectionHeader("Certifications"));
    for (const c of expandCertifications(data.certifications)) children.push(docxPlainLine(c));
  }

  if (data.achievements?.length) {
    children.push(...docxSectionHeader("Achievements"));
    for (const a of data.achievements) {
      const txt = a.description
        ? `${a.title}${a.date ? ` (${a.date})` : ""}, ${a.description}`
        : `${a.title}${a.date ? ` (${a.date})` : ""}`;
      children.push(docxBullet(txt));
    }
  }

  if (data.education?.length) {
    children.push(...docxSectionHeader("Education"));
    for (const ed of data.education) children.push(...docxEducation(ed));
  }



  const doc = new DocxDocument({
    ...candidateDocumentProperties(data.personalInfo.name, "resume"),
    styles: { default: { document: { run: { font: DOCX_FONT, size: 21 } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 893, right: 893, bottom: 893, left: 893 },
        },
      },
      children,
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return new Uint8Array(buf);
}

async function buildCoverLetterDocxBytes(data: {
  personalInfo: { name: string; contact: ContactInfo };
  jobTitle: string;
  paragraphs: string[];
  style?: CoverLetterStyle;
  greeting?: string;
  signOff?: string;
}): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  const style = data.style || parseCoverLetterStyle(null);
  const block = style.template === "block";
  if (block) {
    children.push(new Paragraph({ spacing: { after: 80 }, children: [TR({ text: data.personalInfo.name.toUpperCase(), font: DOCX_FONT, size: 44, bold: true, color: style.accent })] }));
    for (const text of [data.jobTitle, data.personalInfo.contact.location, formatContactPhone(data.personalInfo.contact.phone || ""), data.personalInfo.contact.email].filter(Boolean)) {
      children.push(new Paragraph({ spacing: { after: 60 }, children: [TR({ text, font: DOCX_FONT, size: 21, color: DOCX_BODY })] }));
    }
    children.push(new Paragraph({ spacing: { after: 120 } }));
  } else children.push(...docxHeader(data.personalInfo.name, data.personalInfo.contact));

  const today = new Date().toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });
  children.push(new Paragraph({
    spacing: { after: 200 },
    children: [TR({ text: today, font: DOCX_FONT, size: 21, color: DOCX_MUTED })],
  }));

  if (data.jobTitle && !block) {
    children.push(new Paragraph({
      spacing: { after: 200 },
      children: [
        TR({ text: "Re: ", font: DOCX_FONT, size: 21, bold: true, color: DOCX_NAVY }),
        TR({ text: data.jobTitle, font: DOCX_FONT, size: 21, bold: true, color: DOCX_NAVY }),
      ],
    }));
  }

  children.push(new Paragraph({
    spacing: { after: 200 },
    children: [TR({ text: data.greeting || "Dear Hiring Manager,", font: DOCX_FONT, size: 21, color: DOCX_BODY })],
  }));

  for (const p of data.paragraphs) {
    const t = (p || "").trim();
    if (!t) continue;
    children.push(new Paragraph({
      spacing: { after: 200, line: 320 },
      alignment: AlignmentType.JUSTIFIED,
      children: [TR({ text: t, font: DOCX_FONT, size: 21, color: DOCX_BODY })],
    }));
  }

  const closing = coverLetterClosingSpacing();
  children.push(new Paragraph({
    keepNext: true,
    spacing: { before: 200, after: closing.blankLineTwips },
    children: [TR({ text: data.signOff || "Sincerely,", font: DOCX_FONT, size: 21, color: DOCX_BODY })],
  }));
  children.push(new Paragraph({
    keepNext: Boolean(style.signature),
    spacing: { after: style.signature ? closing.signatureGapTwips : 0 },
    children: [TR({ text: data.personalInfo.name, font: DOCX_FONT, size: 21, bold: true, color: DOCX_NAVY })],
  }));
  if (style.signature) {
    const sig = style.signature;
    const dimensions = signatureDimensions(sig);
    const bytes = Uint8Array.from(atob(sig.png), (c) => c.charCodeAt(0));
    children.push(new Paragraph({
      alignment: sig.align === "right" ? AlignmentType.RIGHT : sig.align === "center" ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [new ImageRun({ data: bytes, transformation: { width: dimensions.width * 96, height: dimensions.height * 96 } })],
    }));
  }
  const doc = new DocxDocument({
    ...candidateDocumentProperties(data.personalInfo.name, "cover_letter"),
    styles: { default: { document: { run: { font: DOCX_FONT, size: 21 } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 893, right: 893, bottom: 893, left: 893 },
        },
      },
      children,
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return new Uint8Array(buf);
}
