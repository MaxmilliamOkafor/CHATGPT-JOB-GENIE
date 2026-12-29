import { expect, test } from "bun:test";
import { buildEvidenceLetter } from "../supabase/functions/_shared/coverLetter";

// An architect job's letter leads with architecture (GE Vernova, 29 Dec 2026). Made-up person.
const roles = [
  { company: "Acme", title: "Software Engineer", startDate: "2023-01", endDate: "Present", bullets: ["Built Python services on AWS and Kubernetes for the billing platform."] },
  { company: "Globex", title: "Solutions Architect", startDate: "2021-01", endDate: "2022-12", bullets: ["Wrote the architecture sections of 5 client bids covering AWS and Kubernetes.", "Moved a retail client to AWS microservices on Kubernetes, with CI/CD in Jenkins."] },
];
const letter = (role: string) => buildEvidenceLetter({
  role, company: "Hooli", roles, requirements: ["Kubernetes", "AWS", "CI/CD"],
  posting: `${role} at Hooli. You run Kubernetes on AWS with CI/CD for clients.`, name: "Jane Doe",
} as never);

test("an architect job leads with architecture", () => {
  expect(letter("Delivery Solution Architect")).toContain("It centres on solution architecture, ");
});
test("an engineer's letter does not", () => {
  expect(letter("Platform Engineer")).not.toContain("solution architecture");
});
