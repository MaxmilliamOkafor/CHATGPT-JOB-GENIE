import { describe, expect, it } from "bun:test";
import { applyExcludedKeywords, combinedExtractedKeywords, filterJobKeywords } from "../supabase/functions/_shared/keywordChecks";
import { isSupportedJobUrl } from "../src/lib/jobSites";
import { buildSummary, yearsFromRoleDates, type SummaryContext } from "../supabase/functions/_shared/summaryShape";
import { buildEvidenceLetter } from "../supabase/functions/_shared/coverLetter";
import { CV_TEMPLATE, LETTER_TEMPLATE, balancedContactRows, coverLetterBodyParagraphs, formatExperienceDates, justifiedWordSpacing } from "../supabase/functions/generate-pdf/templateRules";

const paddle = "The roleOur InfoSec team protects Paddle. Our Paddlers defend Paddle. What you'll doLead our incident response work with Okta, SentinelOne, Google Workspace, SOC 2 and PCI DSS.";

describe("keyword scrape repairs", () => {
  it("passes the flattened Paddle posting regression", () => {
    const terms = ["roleOur", "doLead", "Paddlers", "Okta", "SentinelOne", "Google Workspace", "SOC 2", "PCI DSS"];
    expect(filterJobKeywords(terms, paddle, "Paddle")).toEqual(["Okta", "SentinelOne", "Google Workspace", "SOC 2", "PCI DSS"]);
  });
  it("retains real camel-case tools", () => {
    const tools = ["gRPC", "MongoDB", "OpenTelemetry", "pgAdmin", "macOS", "SentinelOne"];
    expect(filterJobKeywords(tools, `Requirements\n${tools.join(" ")}`)).toEqual(tools);
  });
  it("resolves Make and Hiring only in context", () => {
    expect(filterJobKeywords(["Make"], "Requirements\nBuild workflows in Make and Zapier.")).toEqual(["Make"]);
    expect(filterJobKeywords(["Make"], "Requirements\nMake internal tools reliable.")).toEqual([]);
    expect(filterJobKeywords(["Hiring"], "Requirements\nExperience with hiring managers and the hiring process.")).toEqual(["Hiring"]);
    expect(filterJobKeywords(["Hiring"], "Paddle is hiring for this role.")).toEqual([]);
  });
  it("applies exclusions and their covered wordings", () => {
    const excluded = [{ id: "kubernetes", term: "Kubernetes", covers: ["K8s"] }];
    expect(applyExcludedKeywords(["Kubernetes", "K8s", "Docker"], excluded)).toEqual(["Docker"]);
    expect(filterJobKeywords(["Kubernetes", "K8s", "Docker"], "Requirements\nKubernetes K8s Docker", "", excluded)).toEqual(["Docker"]);
  });
  it("keeps SOC 2 and PCI DSS in the combined ATS list", () => {
    expect(combinedExtractedKeywords({
      required_skills: ["Incident Response"],
      tools_and_platforms: ["Okta"],
      industry_keywords: ["SOC 2", "PCI DSS"],
      key_responsibilities: ["Lead Incident Response Capability"],
    })).toEqual(["Incident Response", "Okta", "SOC 2", "PCI DSS"]);
  });
});

describe("application sites", () => {
  it("accepts all 23 requested ATS platforms", () => {
    const urls = [
      "https://boards.greenhouse.io/acme/jobs/1",
      "https://jobs.ashbyhq.com/acme/abc",
      "https://acme.myworkdayjobs.com/en-US/careers/job/1",
      "https://apply.workable.com/acme/j/abc",
      "https://acme.teamtailor.com/jobs/1",
      "https://jobs.smartrecruiters.com/Acme/1",
      "https://acme.bamboohr.com/careers/1",
      "https://acme.applytojob.com/apply/abc",
      "https://acme.successfactors.com/careers?jobId=1",
      "https://acme.breezy.hr/p/abc",
      "https://acme.recruitee.com/o/engineer",
      "https://careers.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/1",
      "https://acme.dayforcehcm.com/CandidatePortal/en-US/acme/jobs/123",
      "https://acme.careerplug.com/jobs/123",
      "https://jobs.lever.co/acme/abc",
      "https://acme.paylocity.com/recruiting/jobs/Details/123",
      "https://acme.manatal.com/careers/jobs/123",
      "https://recruiting.ultipro.com/ACME/JobBoard/1/OpportunityDetail?opportunityId=2",
      "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?jobId=1",
      "https://careers.icims.com/jobs/123/login",
      "https://amazon.jobs/en/jobs/123/software-engineer",
      "https://www.metacareers.com/jobs/123",
    ];
    for (const url of urls) expect(isSupportedJobUrl(url)).toBe(true);
    expect(isSupportedJobUrl("https://boards.greenhouse.io/embed/job_app?for=acme&token=1")).toBe(true);
    expect(isSupportedJobUrl("https://evilgreenhouse.io.example.com/job")).toBe(false);
  });
});

const summaryContext: SummaryContext = {
  jobAppliedFor: true,
  heldTitles: ["Software Engineer", "Data Analyst"],
  currentTitle: "Software Engineer",
  targetTitle: "Staff Security Engineer",
  requirements: ["Okta", "SentinelOne", "incident response"],
  experienceBullets: ["Built Okta and SentinelOne controls for incident response across production services."],
  employers: ["Meta", "Solim Health"],
  roleDates: [{ startDate: "01-2018", endDate: "Present" }],
  asOf: "12-2026",
};

describe("summary opener", () => {
  it("uses a held role, CV years, evidenced skills and recent employers", () => {
    expect(yearsFromRoleDates(summaryContext.roleDates, summaryContext.asOf)).toBe(8);
    const summary = buildSummary(summaryContext);
    expect(summary).toContain("Software Engineer with 8+ years of experience at Meta and Solim Health, working with Okta, SentinelOne and incident response.");
    expect(summary).toContain("Built Okta and SentinelOne controls for incident response across production services.");
    expect(summary.split(/\s+/).length).toBeGreaterThanOrEqual(20);
  });
  it("does not invent years without role dates", () => {
    const summary = buildSummary({ ...summaryContext, roleDates: [] });
    expect(summary).toContain("Software Engineer with experience at Meta and Solim Health, working with");
    expect(summary).not.toMatch(/\d+\+ years/);
  });
  it("uses posting skills from the whole CV while keeping the achievement field-specific", () => {
    const summary = buildSummary({
      ...summaryContext,
      requirements: ["AWS", "Terraform", "Cloudflare", "incident response"],
      experienceBullets: [
        "Built AWS microservices and authored Terraform modules for a regulated client.",
        "Improved incident response documentation, leading to a reduction in response times during security incidents.",
      ],
    });
    expect(summary).toContain("Software Engineer with 8+ years of experience at Meta and Solim Health, working with AWS, Terraform and incident response.");
    expect(summary).toContain("Improved incident response documentation");
  });
});

describe("evidence-ranked letter", () => {
  it("uses current and earlier saved bullets with employer attribution and the required close", () => {
    const letter = buildEvidenceLetter({
      role: "Staff Security Engineer",
      company: "Paddle",
      candidateName: "Max Okafor",
      posting: paddle,
      requirements: ["Okta", "SentinelOne", "incident response"],
      profileText: "Okta SentinelOne incident response",
      rightToWork: "As an EU citizen, I have the right to work in Ireland without visa sponsorship.",
      roles: [
        { company: "Meta", endDate: "Present", bullets: [
          "Built Okta and SentinelOne controls for incident response across production services, reducing repeated manual review work for the security operations team.",
          "Led incident response reviews with engineering and security colleagues, documenting actions and improving readiness for production incidents across critical services.",
        ] },
        { company: "Accenture", endDate: "12-2022", bullets: [
          "Presented pre-sales bids and account development proposals to retail clients, supporting commercial teams with solution pricing.",
          "Delivered incident response workshops and Okta access reviews for a financial services client, giving security stakeholders clear remediation actions and documented ownership.",
          "Maintained security documentation and access review records for client engineering teams, keeping audit evidence current and assigning follow-up actions to the appropriate service owners.",
        ] },
      ],
    });
    expect(letter).toContain("I am applying for the Staff Security Engineer role at Paddle because it centres on Okta, SentinelOne and incident response.");
    expect(letter).toContain("At Meta, I built Okta");
    expect(letter).toContain("Previously, at Accenture, I delivered incident response");
    expect(letter).not.toContain("pre-sales");
    expect(letter).toContain("With hands-on experience in Okta, SentinelOne and incident response");
    expect(letter.endsWith("Sincerely,\n\nMax Okafor")).toBe(true);
    expect(letter).toContain("I would welcome the opportunity to discuss how I can contribute.");
    const words = letter.split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThanOrEqual(150);
    expect(words).toBeLessThanOrEqual(280);
  });
});

describe("PDF template rules", () => {
  it("keeps the exact measurements and colours", () => {
    expect(CV_TEMPLATE).toMatchObject({ pageWidth: 595, pageHeight: 842, left: 15, right: 581, nameSize: 22.5, contactSize: 9, sectionSize: 13.5, bodySize: 10.5, lineHeight: 15, bulletX: 45, skillColumns: [15, 208, 400] });
    expect(CV_TEMPLATE.text).toEqual([0.180, 0.239, 0.314]);
    expect(LETTER_TEMPLATE).toMatchObject({ margin: 28.35, nameSize: 24, bodySize: 11, lineHeight: 16 });
  });
  it("formats role dates", () => {
    expect(formatExperienceDates("January 2023 - Present")).toBe("Jan 2023 \u2013 Present");
    expect(formatExperienceDates("03-2020 to 11-2022")).toBe("Mar 2020 \u2013 Nov 2022");
  });
  it("balances contacts and calculates justified spacing", () => {
    expect(balancedContactRows(["a", "b", "c", "d"], [40, 50, 45, 35], 120)).toEqual([[0, 1], [2, 3]]);
    expect(justifiedWordSpacing("one two three", 80, 100)).toBe(10);
  });
  it("adds the closing and sign-off only once", () => {
    expect(coverLetterBodyParagraphs(["Dear Acme team,", "Evidence paragraph.", "I would welcome the opportunity to discuss how I can contribute.", "Sincerely,", "Max Okafor"], "Max Okafor")).toEqual(["Evidence paragraph."]);
    expect(coverLetterBodyParagraphs(["As an EU citizen, I have the right to work in Hungary without visa sponsorship. I would welcome the opportunity to discuss how I can contribute."], "Max Okafor")).toEqual(["As an EU citizen, I have the right to work in Hungary without visa sponsorship."]);
  });
});
