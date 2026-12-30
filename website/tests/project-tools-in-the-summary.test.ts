import { describe, expect, test } from "bun:test";
import { buildJobSummary, projectEvidence } from "../supabase/functions/_shared/summaryShape.ts";

// The live site gave the summary each project's name and text but not its tools, so Docker and
// Kubernetes were never named (Customer Success Manager and Senior Software Engineer, 30 Dec 2026).
const PROJECTS = [
  { name: "SignalDesk", bullets: ["Streams live financial news through an LLM."], techStack: "Python, Kafka, FastAPI, React, AWS", description: "" },
  { name: "DriftGuard", bullets: ["Detects data and concept drift in a deployed model."], techStack: "Python, MLflow, Evidently, Docker, Kubernetes", description: "" },
];
const ctx = (targetTitle: string, posting: string, projectText: string[], cloud = "AWS microservices on EKS", excludedTerms: any[] = []): any => ({
  jobAppliedFor: true, targetCompany: "Northwind", excludedTerms, targetTitle, posting, projectText, requirements: [], experienceBullets: [],
  heldTitles: ["Software Engineer", "Solutions Architect"], currentTitle: "Software Engineer", employers: ["Meta", "Accenture"],
  educationText: ["MSc Artificial Intelligence and Machine Learning | Imperial College London"], languageText: [], asOf: new Date("2026-12-30"),
  outcomeRoles: [
    { title: "Software Engineer", company: "Meta", bullets: ["Delivered ranking model improvements in Python and PyTorch, which held across a 4-week live test.", "Rewrote the diagnostics tool in React, TypeScript and GraphQL."] },
    { title: "Solutions Architect", company: "Accenture", bullets: [`Built a UK retail client's move to ${cloud}, delivering 47 services in 11 months.`, "Authored the Terraform modules the client continues to operate.", "Acted as technical lead on 5 pre-sales bids, presenting proposed solutions to client CTOs."] },
  ],
  roleDates: [{ startDate: "01-2023", endDate: "Present" }, { startDate: "08-2017", endDate: "12-2022" }],
});
const CS = "We are looking for a Customer Success Manager.\nRequirements\nKnowledge of cloud platforms.\nStakeholder management and solution design.\n";
const SWE = "We are looking for a Senior Software Engineer.\nRequirements\nBackend services in Python and TypeScript.\nDeploy on AWS and Kubernetes.\n";

describe("project tools reach the summary", () => {
  test("a project's tools are part of what it shows, however they are saved", () => {
    expect(projectEvidence(PROJECTS)[1]).toContain("Docker, Kubernetes");
    expect(projectEvidence([{ title: "X", tech_stack: ["Docker", "Go"] }])).toEqual(["X Docker, Go"]);
    expect(projectEvidence(undefined)).toEqual([]);
  });
  test("a customer success job names Docker, not PyTorch", () => {
    const s = buildJobSummary(ctx("Customer Success Manager", CS, projectEvidence(PROJECTS)));
    expect(s).toContain("AWS, Terraform and Docker");
    expect(s).not.toContain("PyTorch");
  });
  test("a coding job that asks for Kubernetes names it", () => {
    expect(buildJobSummary(ctx("Senior Software Engineer", SWE, projectEvidence(PROJECTS)))).toMatch(/AWS, Kubernetes/);
  });
  test("EKS alone backs Kubernetes; without EKS or a project it is never claimed", () => {
    expect(buildJobSummary(ctx("Senior Software Engineer", SWE, []))).toContain("Kubernetes");
    const none = buildJobSummary(ctx("Senior Software Engineer", SWE, [], "AWS microservices"));
    expect(none).toContain("AWS");
    expect(none).not.toMatch(/Kubernetes|Docker/);
  });
});
