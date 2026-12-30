import { expect, test } from "bun:test";
import { composeRecruiterSummary } from "../supabase/functions/_shared/recruiterSummary";

// An account or sales job opens on the client-facing title held (Major Account Manager, 30 Dec 2026). Made-up person.
const cv = (title: string, held = "Solutions Architect") => `JANE DOE
${title}

PROFESSIONAL SUMMARY
Software Engineer with 9+ years of experience at Acme and Globex, working with SQL.

PROFESSIONAL EXPERIENCE
Software Engineer | Acme, Inc.  01/2023 – Present
- Build and own Python and SQL backend services for the ads delivery platform.
${held} | Globex plc  04/2021 – 07/2022
- Wrote the architecture sections of 5 pre-sales bids for retail clients.
- Moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months.

SKILLS
Tools & technologies: Python, AWS, SQL, Kubernetes`;
const ad = "Own strategic accounts. Pre-sales workshops, solution design and stakeholder management. AWS, Kubernetes, SQL and Python. 5+ years with clients.";
const open = (t: string, held?: string) => composeRecruiterSummary(cv(t, held), ad, "Hooli", "", 7);

for (const t of ["Major Account Manager, Federal", "Sales Engineer", "Customer Success Manager"])
  test(t, () => expect(open(t)).toMatch(/^Solutions Architect with a strong background in client consulting/));
for (const t of ["Backend Engineer", "Software Engineer, Sales Systems", "Accountant"])
  test(t, () => expect(open(t)).toMatch(/^Developer with /));
test("a title never held is not claimed", () => expect(open("Account Manager", "Cloud Engineer")).toMatch(/^Developer with /));

// Its example is work done with clients, whether or not the ad says "sales" (Customer Success Manager, 30 Dec 2026).
const cs = (t: string, posting: string) => composeRecruiterSummary(cv(t)
  .replace("- Wrote the architecture sections of 5 pre-sales bids for retail clients.", "- Acted as technical lead on 5 pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs.")
  .replace("- Moved a retail", "- Authored the Terraform modules and Helm charts the client continues to operate, reducing environment provisioning from a multi-week request to a single automated pipeline run (multi-account/landing zones).\n- Moved a retail"), posting, "Hooli", "", 7);
const csAd = "Own onboarding, adoption and renewals for cloud customers. Stakeholder management and solution design workshops with each client. Knowledge of cloud, security and data platforms, Kubernetes, Terraform modules and environment provisioning.";
for (const t of ["Customer Success Manager", "Client Success Manager", "Technical Account Manager"])
  test(t + " leads with the bids", () => expect(cs(t, csAd)).toContain("At Globex, acted as technical lead on 5 pre-sales bids"));
test("even when the ad shares no word with them", () => expect(cs("Customer Success Manager", "Renewals and adoption. Python, SQL and AWS.")).toContain("pre-sales bids"));
test("a coding job keeps its engineering example", () => expect(cs("Platform Engineer", csAd)).not.toContain("pre-sales bids"));
test("no loose bracket ends the example", () => expect(cs("Platform Engineer", csAd)).not.toContain("landing zones"));

// The tools it names are the cloud ones his bullets show, web tools last ("React, GraphQL and PyTorch"
// for a Customer Success Manager, 30 Dec 2026). The live site lists tools in the order the bullets name them.
const kit = (t: string, posting: string) => /, with ([^.]+)\.|Works with ([^.]+)\./.exec(composeRecruiterSummary(cv(t)
  .replace("- Build and own", "- Rewrote the diagnostics tool in React and GraphQL.\n- Improved ranking models in PyTorch.\n- Build and own")
  .replace("technologies: Python, AWS, SQL, Kubernetes", "technologies: React, GraphQL, PyTorch, Python, AWS, SQL, Kubernetes"), posting, "Hooli", "", 7))?.slice(1).find(Boolean) || "";
const plain = "Own onboarding, adoption and renewals. Stakeholder management and solution design workshops.";
for (const t of ["Customer Success Manager", "Major Account Manager", "Solutions Architect"])
  test(t + " names cloud tools first", () => expect(kit(t, plain)).toBe("AWS, Kubernetes and PyTorch"));
test("a tool the ad asks for still comes first", () => expect(kit("Customer Success Manager", plain + " Our product is built on GraphQL.")).toMatch(/^GraphQL, AWS/));
test("a front-end job keeps its web tools", () => expect(kit("Front-end Engineer", plain)).toMatch(/React/));
test("an AI job leads with PyTorch", () => expect(kit("AI Engineer", plain)).toMatch(/^PyTorch/));
