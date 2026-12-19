import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "./fonts/fontBytes.ts";
import { createCandidatePdf } from "./documentIntegrity.ts";
import { renderAtsResume, type CvPdfData } from "./cvPdfTemplate.ts";
import { CV_TEMPLATE, contactRowSize } from "./templateRules.ts";
import { documentEnvelope } from "./fileDelivery.ts";

// The ABBYY header that wrapped onto two lines on 11 December. A copy, never a profile row.
const data: CvPdfData = {
  personalInfo: { name: "Maxmilliam Okafor", contact: { location: "Dublin, Ireland · Relocating to Budapest, Hungary · EU work authorised", phone: "+353 87 426 1508", email: "maxokafordev@gmail.com", linkedin: "https://www.linkedin.com/in/maxokafor/" } },
  targetTitle: "Sr. Manager, Treasury",
  summary: "Data Analyst with 9+ years of experience at Meta, Solim Health, Accenture and Citi, working with credit risk and IFRS 9.",
  experience: [{ company: "Citi", title: "Data Analyst", dates: "May 2019 - Mar 2021", bullets: ["Rebuilt the credit risk reporting suite in SQL and Python for 12 regional desks."] }],
  education: [{ degree: "BSc Computer Science", school: "University of Derby", dates: "2020" }],
  skillGroups: [{ label: "Languages", items: ["Python", "SQL"] }],
  certifications: [],
  projects: [],
};

Deno.test("14 Dec: the contact row fits one A4 line and prints the short LinkedIn link", async () => {
  const pdf = await createCandidatePdf(PDFDocument, "Maxmilliam Okafor CV", "Maxmilliam Okafor");
  pdf.registerFontkit(fontkit);
  const fonts = {
    regular: await pdf.embedFont(decodeFont(REGULAR_TTF), { subset: true }),
    bold: await pdf.embedFont(decodeFont(BOLD_TTF), { subset: true }),
    italic: await pdf.embedFont(decodeFont(ITALIC_TTF), { subset: true }),
  };
  const trace: string[] = [];
  renderAtsResume(pdf, fonts, data, 0, trace);
  const items = ["Sr. Manager, Treasury", "+353 87 426 1508", "maxokafordev@gmail.com", "Dublin, Ireland", "Relocating to Budapest, Hungary", "EU work authorised", "linkedin.com/in/maxokafor"];
  // The title on its own line first (Terzo, 19 Dec 2026), then the contact
  // items in order with a separator between every pair: one row, never split.
  const start = trace.indexOf(items[0]);
  assertEquals(trace[start + 1], items[1]);
  const row = items.slice(1);
  assertEquals(trace.slice(start + 1, start + 1 + row.length * 2 - 1), row.flatMap((item, index) => index ? [" | ", item] : [item]));
  assert(!trace.some((line) => /https?:|www\./.test(line)));

  const width = CV_TEMPLATE.right - CV_TEMPLATE.left;
  const rowAt = (size: number) => row.reduce((sum, item) => sum + fonts.regular.widthOfTextAtSize(item, size), 0) + (row.length - 1) * fonts.regular.widthOfTextAtSize(" | ", size);
  // With the title on its own line the row no longer needs to shrink.
  const size = contactRowSize(rowAt, width);
  assert(size !== null && size <= 9 && rowAt(size) <= width);
});

Deno.test("14 Dec: the document envelope carries a PDF and nothing else", async () => {
  assertEquals(Object.keys(documentEnvelope("JVBERi0xLjQ=", "Maxmilliam_Okafor_CV.docx")), ["pdf", "fileName"]);
  assertEquals(documentEnvelope("JVBERi0xLjQ=", "Maxmilliam_Okafor_CV.docx").fileName, "Maxmilliam_Okafor_CV.pdf");
  const source = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(!/npm:docx|DocxBytes|base64Docx/.test(source));
});
