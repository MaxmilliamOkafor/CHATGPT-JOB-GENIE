// Page count of a tailored CV text, drawn with the deployed CV PDF template.
// Used by tests/december18.test.ts (deno run --allow-read --allow-net
// scripts/cvPageCount.ts <file.json>): the file holds an array of CV texts
// and one page count per CV is printed as JSON. Nothing is saved.
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "../supabase/functions/generate-pdf/fonts/fontBytes.ts";
import { createCandidatePdf } from "../supabase/functions/generate-pdf/documentIntegrity.ts";
import { renderAtsResume, type CvPdfData } from "../supabase/functions/generate-pdf/cvPdfTemplate.ts";
import { fullEmployerName } from "../supabase/functions/_shared/employerNames.ts";

const HEAD = /^[A-Z][A-Z &]{3,40}$/;
const BULLET = /^\s*[-•●▪◦*]\s+/;

/** The plain CV text tailoring returns, as the template's input. */
export function cvTextToPdfData(cv: string): CvPdfData {
  const lines = String(cv || "").replace(/\r/g, "").split("\n");
  const sections = new Map<string, string[]>();
  let current = "";
  for (const line of lines.slice(3)) {
    if (HEAD.test(line.trim())) { current = line.trim(); sections.set(current, []); continue; }
    if (current) sections.get(current)!.push(line);
  }
  const of = (re: RegExp) => [...sections.entries()].find(([k]) => re.test(k))?.[1] || [];
  const contact = String(lines[2] || "").split(/\s*\|\s*/).map((v) => v.trim());
  const experience: CvPdfData["experience"] = [];
  const exp = of(/EXPERIENCE/);
  for (let n = 0; n < exp.length; n++) {
    if (/\t/.test(exp[n])) experience.push({ company: fullEmployerName(exp[n].split("\t")[0].trim()), location: exp[n].split("\t")[1]?.trim(), title: String(exp[n + 1] || "").trim(), dates: String(exp[n + 2] || "").trim(), bullets: [] });
    else if (BULLET.test(exp[n]) && experience.length) experience[experience.length - 1].bullets.push(exp[n].replace(BULLET, "").trim());
  }
  const blocks = (rows: string[]) => rows.join("\n").split(/\n\s*\n/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  return {
    personalInfo: { name: String(lines[0] || "").trim(), contact: { location: contact[0], phone: contact[1], email: contact[2], linkedin: contact[3], github: contact[4], portfolio: contact[5] } },
    targetTitle: String(lines[1] || "").trim(),
    summary: of(/SUMMARY/).join(" ").replace(/\s+/g, " ").trim(),
    experience,
    education: blocks(of(/^EDUCATION$/)).map((b) => ({ degree: b[0], school: String(b[1] || "").replace(/\s+\d{4}$/, ""), dates: /(\d{4})$/.exec(String(b[1] || ""))?.[1] })),
    skillGroups: of(/SKILLS/).map((l) => l.trim()).filter(Boolean).map((l) => { const at = l.indexOf(":"); return { label: at > 0 ? l.slice(0, at) : "", items: (at > 0 ? l.slice(at + 1) : l).split(/\s*,\s*/).map((v) => v.trim()).filter(Boolean) }; }),
    languages: of(/^LANGUAGES$/).join(" ").split(/\s*,\s*/).map((v) => v.trim()).filter(Boolean),
    certifications: of(/CERTIFICAT/).map((l) => l.replace(BULLET, "").trim()).filter(Boolean),
    projects: blocks(of(/PROJECTS/)).map((b) => ({ name: b[0], bullets: b.slice(1).map((l) => l.replace(BULLET, "")) })),
  };
}

export async function cvPages(cv: string): Promise<number> {
  const pdf = await createCandidatePdf(PDFDocument, "CV", "Candidate");
  pdf.registerFontkit(fontkit);
  const fonts = {
    regular: await pdf.embedFont(decodeFont(REGULAR_TTF), { subset: true }),
    bold: await pdf.embedFont(decodeFont(BOLD_TTF), { subset: true }),
    italic: await pdf.embedFont(decodeFont(ITALIC_TTF), { subset: true }),
  };
  return renderAtsResume(pdf, fonts, cvTextToPdfData(cv)).length;
}

if (import.meta.main) {
  const texts: string[] = JSON.parse(await Deno.readTextFile(Deno.args[0]));
  const counts: number[] = [];
  for (const text of texts) counts.push(await cvPages(text));
  console.log(JSON.stringify(counts));
}
