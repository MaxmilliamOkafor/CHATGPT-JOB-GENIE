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
