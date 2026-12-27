// Toast, DOCOsoft and Zinc, 27 Dec 2026: none of the three ads names Go and
// all three summaries did. Named there only when the ad asks for it.
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { composeRecruiterSummary } from "../supabase/functions/_shared/recruiterSummary";

const at = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
// As the live drafts carry it: a software job on top, Go among the skills.
const cv = at("max-tailor-base-cv.txt").replace(/^Sr\. Data Analyst, Data Science$/m, "Platform Engineer").replace(/^((?:Tools|Programming)[^:\n]*: )/m, "$1Python, TypeScript, Go, ");
const sum = (ad: string) => composeRecruiterSummary(cv, ad, "Acme", cv);

describe("Go in the summary", () => {
  for (const k of ["toast", "bamboo", "pin", "jazz", "pay", "orn"]) {
    it(`${k}: the ad never names it, nor does the summary`, () => {
      const s = sum(at(`ads-26dec/${k}.txt`));
      expect(s).toMatch(/Skilled in|Works with/);
      expect(s).not.toMatch(/\bGo\b/);
    });
  }
  const toast = at("ads-26dec/toast.txt");
  for (const t of ["Work with the Go-to-Market team.", "Go-Live support.", "Go/No-Go decisions."]) {
    it(`not the language: ${t}`, () => expect(sum(`${toast}\n${t}`)).not.toMatch(/\bGo\b/));
  }
  for (const t of ["Python, Go and SQL.", "Golang.", "Services written in Go."]) {
    it(`asked for: ${t}`, () => expect(sum(`${toast}\n${t}`)).toMatch(/\bGo\b/));
  }
});
