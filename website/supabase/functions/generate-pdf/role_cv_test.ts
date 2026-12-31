// Max, 31 Dec 2026: version C, the same on the website as in the extension.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PDFDocument, StandardFonts } from "https://esm.sh/pdf-lib@1.17.1";
import { renderAtsResume } from "./cvPdfTemplate.ts";
import { isCvSectionHeader } from "./templateRules.ts";
import { RoleCv } from "../_shared/roleCv.ts";

const fonts = async (doc: PDFDocument) => ({ regular: await doc.embedFont(StandardFonts.TimesRoman), bold: await doc.embedFont(StandardFonts.TimesRomanBold), italic: await doc.embedFont(StandardFonts.TimesRomanItalic) });
Deno.test("bold words, competencies of their own, three skill columns, languages on one line", async () => {
  const doc = await PDFDocument.create(), seen: string[] = [];
  const pages = renderAtsResume(doc, await fonts(doc), {
    personalInfo: { name: "Jane Doe", contact: { location: "Dublin, Ireland", email: "jane@example.com" } }, targetTitle: "Data Analyst", summary: "Analyst.",
    experience: [{ company: "Citi", title: "Junior Analyst", dates: "Aug 2017 - Apr 2019", bullets: ["Cut month-end reporting from 9 working days to 3 by replacing a 40-tab Excel pack (Power BI, Tableau)."] }],
    education: [], competencies: ["Stakeholder Management", "User Stories, Use Cases", "Data Warehousing"], skills: { primary: ["SQL", "Communication and presentation skills", "Python", "Tableau"] }, languages: ["English (Native)", "French (Native)"], certifications: [], projects: [],
  } as never, 0, seen);
  assertEquals(pages.length, 1);
  assert(seen.includes("from 9 working days to 3"));
  assert(seen.includes("CORE COMPETENCIES") && seen.includes("User Stories, Use Cases"));
  assert(seen.includes("Communication and presentation skills"), "a wide skill stays whole");
  assert(seen.indexOf("Communication and presentation skills") > seen.indexOf("Tableau"), "and goes last");
  assert(seen.includes("English (Native), French (Native)"));
});
Deno.test("a job kind for every title", () => {
  assertEquals(RoleCv.familyOf("Customer Success Manager - Tableau").id, "csm");
  assertEquals(RoleCv.familyOf("Senior Product Manager, Applied AI").id, "aipm");
});
Deno.test("a competency that ends in Skills is no heading", () => {
  const heads = ["SKILLS", "CORE COMPETENCIES", "PROJECTS"];
  assertEquals(isCvSectionHeader("- Investigative Skills", heads), false);
  assertEquals(isCvSectionHeader("TECHNICAL SKILLS", heads), true);
});
