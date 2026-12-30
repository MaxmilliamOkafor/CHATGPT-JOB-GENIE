import { assert } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "./fonts/fontBytes.ts";
import { createCandidatePdf } from "./documentIntegrity.ts";
import { renderAtsResume, type CvPdfData } from "./cvPdfTemplate.ts";
import { fullEmployerName } from "../_shared/employerNames.ts";

// A copy of the CV shape tailoring returns; never a profile row.
const roles = [
  { company: "Meta", title: "Software Engineer", dates: "Jan 2023 - Present", bullets: ["Built and owned Python and C++ backend services for Meta's ads delivery platform."] },
  { company: "Accenture", title: "Solutions Architect", dates: "Apr 2021 - Jul 2022", bullets: ["Acted as technical lead on 5 pre-sales bids."] },
  { company: "Citi", title: "Data Analyst", dates: "May 2019 - Mar 2021", bullets: ["Rebuilt credit risk reporting in SQL and Python."] },
  { company: "Citi", title: "Junior Analyst", dates: "Aug 2017 - Apr 2019", bullets: ["Trained 24 analysts in SQL and Power BI."] },
];
const data: CvPdfData = {
  personalInfo: { name: "Maxmilliam Okafor", contact: { location: "Lucan, Co. Dublin, Ireland", phone: "+353 87 426 1508", email: "maxokafordev@gmail.com" } },
  targetTitle: "Associate Solutions Architect",
  summary: "Associate Solutions Architect with 9+ years of experience at Meta, Solim Health, Accenture and Citi, working with SQL, C++ and AWS.",
  experience: roles.map((role) => ({ ...role, company: fullEmployerName(role.company) })),
  education: [{ degree: "BSc Computer Science", school: "University of Derby", dates: "2020" }],
  skillGroups: [{ label: "Tools & technologies", items: ["Python", "SQL", "Leadership"] }, { label: "Job skills", items: ["Effective communication", "Demand generation", "Problem-solving skills"] }],
  certifications: [],
  projects: [],
};

Deno.test("18 Dec: role lines print the full employer name, the Job skills row keeps the ad's soft skills, the address is whole", async () => {
  const pdf = await createCandidatePdf(PDFDocument, "Maxmilliam Okafor CV", "Maxmilliam Okafor");
  pdf.registerFontkit(fontkit);
  const fonts = {
    regular: await pdf.embedFont(decodeFont(REGULAR_TTF), { subset: true }),
    bold: await pdf.embedFont(decodeFont(BOLD_TTF), { subset: true }),
    italic: await pdf.embedFont(decodeFont(ITALIC_TTF), { subset: true }),
  };
  const trace: string[] = [];
  renderAtsResume(pdf, fonts, data, 0, trace);
  const drawn = trace.join("\n");
  for (const line of ["Software Engineer | Meta Platforms Inc", "Solutions Architect | Accenture plc", "Data Analyst | Citigroup Inc", "Junior Analyst | Citigroup Inc"]) assert(drawn.includes(line), `missing role line: ${line}\n${drawn.slice(0, 900)}`);
  assert(drawn.includes("Meta's ads delivery platform"));
  for (const skill of ["Effective communication", "Demand generation", "Problem-solving skills"]) assert(trace.includes(skill), `missing job skill: ${skill}`);
  // Fourth follow-up: a section that carries the "Job skills" row was fitted to
  // its job ad and prints as fitted, whichever row the fit put a name on. A
  // section without the row still drops soft words (december11_test.ts).
  assert(trace.includes("Leadership"), "a fitted Skills section prints every name on it");
  assert(trace.includes("Dublin, Ireland") && !drawn.includes("Lucan"), "the header says the city, never the postal town");
  assert(!/date of birth/i.test(drawn));
});
