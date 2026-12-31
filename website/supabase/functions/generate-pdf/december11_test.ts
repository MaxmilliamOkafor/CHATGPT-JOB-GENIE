import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "./fonts/fontBytes.ts";
import { createCandidatePdf } from "./documentIntegrity.ts";
import { renderAtsResume, type CvPdfData } from "./cvPdfTemplate.ts";

// A copy of the base CV, never read from a profile row.
const long = (text: string, n: number) => Array.from({ length: n }, (_, i) => `${text} Delivered ${40 + i} services in ${i + 9} months for the client's platform team and cut the overnight run from six hours to under one.`);
const certificates = ["AWS Certified Machine Learning - Specialty", "AWS Certified Solutions Architect - Professional", "Google Cloud Professional Machine Learning Engineer", "Microsoft Certified: Azure AI Engineer Associate", "Certified Kubernetes Administrator (CKA)"];
const languages = ["English (Native)", "French (Native)", "Spanish (Advanced)", "German (Advanced)"];
const projects = [
  { name: "SignalDesk", technologies: ["Python", "LLMs (RAG)", "Kafka", "FastAPI", "React", "AWS"], bullets: ["Streams live financial news and filings through an LLM that extracts ticker level sentiment, citing the source line behind every signal and testing itself for hallucination."], links: ["Live demo: https://maxmilliamokafor.github.io/signaldesk/ | Code: https://github.com/MaxmilliamOkafor/signaldesk"] },
  { name: "DriftGuard", technologies: ["Python", "MLflow", "Evidently", "Docker", "Kubernetes", "GitHub Actions"], bullets: ["Open source framework that detects data and concept drift in a deployed model, then retrains, validates and canary deploys the replacement without human intervention."] },
  { name: "LedgerLens", technologies: ["Python", "XGBoost", "SHAP", "FastAPI", "Fairlearn", "Docker"], bullets: ["Credit risk API that returns the reasons behind every score alongside a fairness audit and a published model card, with a live demo that updates both as inputs change."] },
];
const data: CvPdfData = {
  personalInfo: { name: "Maxmilliam Okafor", contact: { location: "Dublin, Ireland", phone: "+353 87 426 1508", email: "maxokafordev@gmail.com", linkedin: "https://www.linkedin.com/in/maxokafor/" } },
  targetTitle: "CX Engineer",
  summary: "Software Engineer with 9+ years of experience at Meta, Solim Health, Accenture and Citi, working with Kubernetes and APIs. Built a UK retail client's move to AWS microservices on EKS, delivering 47 services in 11 months.",
  experience: [
    { company: "Meta", title: "Software Engineer", dates: "Jan 2023 - Present", bullets: long("Build and own Python and C++ backend services.", 5) },
    { company: "Solim Health", title: "AI Product Manager", dates: "Aug 2022 - Dec 2022", bullets: long("Built the speech analysis pipeline.", 4) },
    { company: "Accenture", title: "Solutions Architect", dates: "Apr 2021 - Jul 2022", bullets: long("Authored the Terraform modules and Helm charts.", 4) },
    { company: "Citi", title: "Data Analyst", dates: "May 2019 - Mar 2021", bullets: long("Rebuilt the credit risk reporting suite.", 4) },
    { company: "Citi", title: "Junior Analyst", dates: "Aug 2017 - Apr 2019", bullets: long("Replaced a 40 tab Excel reporting pack.", 3) },
  ],
  education: [{ degree: "MSc Artificial Intelligence and Machine Learning", school: "Imperial College London", dates: "2021" }, { degree: "BSc Computer Science", school: "University of Derby", dates: "2020" }],
  skillGroups: [
    { label: "Languages", items: ["Python", "SQL", "TypeScript"] },
    { label: "Cloud", items: ["AWS", "Google Cloud", "Google Cloud Platform", "Kubernetes", "Docker", "Terraform", "LLMs", "large language models", "Communication", "Stakeholder Management"] },
  ],
  languages,
  certifications: certificates,
  projects,
};

Deno.test("11 Dec CV template: two A4 pages, fixed section order, no continued line, title set, base sections word for word", async () => {
  const pdf = await createCandidatePdf(PDFDocument, "Maxmilliam Okafor CV", "Maxmilliam Okafor");
  pdf.registerFontkit(fontkit);
  const fonts = {
    regular: await pdf.embedFont(decodeFont(REGULAR_TTF), { subset: true }),
    bold: await pdf.embedFont(decodeFont(BOLD_TTF), { subset: true }),
    italic: await pdf.embedFont(decodeFont(ITALIC_TTF), { subset: true }),
  };
  const trace: string[] = [];
  const pages = renderAtsResume(pdf, fonts, data, 0, trace);
  assertEquals(pages.length, 2);
  for (const page of pages) assertEquals([Math.round(page.getWidth()), Math.round(page.getHeight())], [595, 842]);
  assertEquals(pdf.getTitle(), "Maxmilliam Okafor CV");
  const reloaded = await PDFDocument.load(await pdf.save(), { updateMetadata: false });
  assertEquals(reloaded.getPageCount(), 2);
  assertEquals(reloaded.getTitle(), "Maxmilliam Okafor CV");

  const order = ["SUMMARY", "EXPERIENCE", "EDUCATION", "SKILLS", "LANGUAGES", "CERTIFICATES", "TECHNICAL PROJECTS"];
  assertEquals(trace.filter((line) => order.includes(line)), order);
  assert(!trace.some((line) => /\(continued\)/i.test(line)));

  // Max's own header (31 Dec 2026): the name; the title; place, phone, email; the links.
  const at = (value: string) => trace.indexOf(value);
  assert(at("CX Engineer") > 0 && at("CX Engineer") < at("Dublin, Ireland") && at("Dublin, Ireland") < at("+353 87 426 1508") && at("+353 87 426 1508") < at("maxokafordev@gmail.com") && at("maxokafordev@gmail.com") < at("linkedin.com/in/maxokafor"));
  assertEquals(trace.filter((t) => t !== "|").slice(trace.filter((t) => t !== "|").indexOf("CX Engineer")).slice(0, 4), ["CX Engineer", "Dublin, Ireland", "+353 87 426 1508", "maxokafordev@gmail.com"]);

  // Five roles, each "Role | Company" with its own dates as LinkedIn writes them.
  const roles = [["Software Engineer | Meta", "Jan 2023 \u2013 Present"], ["AI Product Manager | Solim Health", "Aug 2022 \u2013 Dec 2022"], ["Solutions Architect | Accenture", "Apr 2021 \u2013 Jul 2022"], ["Data Analyst | Citi", "May 2019 \u2013 Mar 2021"], ["Junior Analyst | Citi", "Aug 2017 \u2013 Apr 2019"]];
  let last = -1;
  for (const [role, dates] of roles) {
    const index = trace.indexOf(role);
    assert(index > last, `${role} is missing or out of order`);
    assertEquals(trace[index + 1], dates);
    assertEquals(trace.filter((line) => line === role).length, 1);
    last = index;
  }
  assert(!trace.some((line) => /\(Internship\)/i.test(line)));

  // Skills: one per cell, no group labels, one name per skill, no soft words.
  const skills = trace.slice(at("SKILLS") + 1, at("LANGUAGES"));
  assertEquals(skills, ["Python", "SQL", "TypeScript", "AWS", "Google Cloud", "Kubernetes", "Docker", "Terraform", "LLMs"]);

  // Languages, certificates and projects are the base CV's own words.
  assertEquals(trace.slice(at("LANGUAGES") + 1, at("CERTIFICATES")), [languages.join(", ")]);
  const drawnCertificates = trace.slice(at("CERTIFICATES") + 1, at("TECHNICAL PROJECTS"));
  for (const name of certificates) assert(drawnCertificates.includes(name), `${name} is not word for word`);
  assert(drawnCertificates.includes(" | AWS") && drawnCertificates.includes(" | CNCF"));
  const projectText = trace.slice(at("TECHNICAL PROJECTS") + 1).join(" ");
  for (const project of projects) {
    assert(projectText.includes(project.name));
    assert(projectText.includes(project.technologies.join(", ")));
    assert(projectText.replace(/\s+/g, " ").includes(project.bullets[0]));
  }
});
