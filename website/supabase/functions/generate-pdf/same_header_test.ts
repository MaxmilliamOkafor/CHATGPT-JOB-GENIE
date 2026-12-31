// Max, 30 Dec 2026: "permanently fix the CV header for every possible scenario".
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PDFDocument, PDFPage, StandardFonts } from "https://esm.sh/pdf-lib@1.17.1";
import { renderAtsResume } from "./cvPdfTemplate.ts";
import { CV_TEMPLATE } from "./templateRules.ts";

const REACH = ["+353 87 426 1508", "jane@example.com", "linkedin.com/in/janedoe", "github.com/JaneDoe", "janedoe.web.app"];
const make = async (targetTitle: string, location: string, name = "Jane Doe") => {
  const doc = await PDFDocument.create();
  const fonts = { regular: await doc.embedFont(StandardFonts.TimesRoman), bold: await doc.embedFont(StandardFonts.TimesRomanBold), italic: await doc.embedFont(StandardFonts.TimesRomanItalic) };
  const seen: Array<{ t: string; x: number; y: number; end: number }> = [];
  const draw = PDFPage.prototype.drawText;
  // deno-lint-ignore no-explicit-any
  (PDFPage.prototype as any).drawText = function (t: string, o: any) { seen.push({ t, x: o.x, y: o.y, end: o.x + o.font.widthOfTextAtSize(t, o.size) }); return draw.call(this, t, o); };
  try {
    renderAtsResume(doc, fonts, { personalInfo: { name, contact: { location, phone: "+353874261508", email: REACH[1], linkedin: "https://www.linkedin.com/in/janedoe", github: "https://github.com/JaneDoe", portfolio: "https://janedoe.web.app" } }, targetTitle, summary: "An analyst.", experience: [{ company: "Acme", title: "Software Engineer", dates: "Jan 2023 - Present", bullets: ["Built a thing."] }], education: [], certifications: [], projects: [] });
  } finally { PDFPage.prototype.drawText = draw; }
  return { head: seen.slice(0, seen.findIndex((s) => s.t === "SUMMARY")), doc };
};
Deno.test("four centred lines in the same places for every title, place and move", async () => {
  let heights = "";
  for (const title of ["Major Account Manager", "Analyst", "Senior Consultant (m/w/d)", "Stage - Data Engineer F/M", "Senior Staff Machine Learning Engineer, Ranking and Discovery Platform, Growth and Monetisation", ""]) {
    for (const place of ["Dublin, Ireland", "Lucan, Co. Dublin, Ireland", "Dublin, IE", "Dublin, Ireland · Relocating to Munich, Germany", "Dublin, Ireland · Relocating to North Rhine-Westphalia, Germany (EU citizen) · EU work authorised"]) {
      const { head } = await make(title, place, title.length % 2 ? "JANE DOE" : "Jane Doe");
      const ys = [...new Set(head.map((s) => s.y.toFixed(1)))];
      assertEquals(ys.length, 4, `${title} / ${place}`);
      heights ||= ys.join(); assertEquals(ys.join(), heights);
      const row = (n: number) => head.filter((s) => s.y.toFixed(1) === ys[n]);
      assertEquals(row(0).map((s) => s.t), ["J", "ANE", "D", "OE"]);
      const words = (n: number) => row(n).map((s) => s.t).filter((t) => t !== "|");
      assertEquals(row(1).length, 1);
      assertEquals(words(2)[0], "Dublin, Ireland");
      assertEquals(words(2).length, place.includes("Relocating") ? 4 : 3);
      assertEquals(words(2).slice(-2), REACH.slice(0, 2));
      assertEquals(words(3), REACH.slice(2));
      for (const n of [0, 1, 2, 3]) { const line = row(n); assert(Math.abs((line[0].x + line[line.length - 1].end) / 2 - (CV_TEMPLATE.left + CV_TEMPLATE.right) / 2) < 0.6, `${title} / ${place} line ${n}`); }
      if (!title) assertEquals(row(1)[0].t, "Software Engineer");
    }
  }
});
