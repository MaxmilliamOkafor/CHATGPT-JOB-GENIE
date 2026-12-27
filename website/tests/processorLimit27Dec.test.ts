// 27 Dec 2026: a long ad (MongoDB Solutions Architect) took tailor-application
// over the host's processor limit, error 546, 6 runs in 7. The helpers it calls
// thousands of times now keep their answers; the answers must not change.
import { expect, test } from "bun:test";
import { excludedKeyword } from "../supabase/functions/_shared/keywordChecks.ts";
import { realWords } from "../supabase/functions/_shared/underTheRule.ts";
import { evidenceStem } from "../supabase/functions/_shared/documentChecks.ts";
import { KeywordTaxonomy } from "../supabase/functions/_shared/jobscanTaxonomy.ts";
import { adSkillNames } from "../supabase/functions/_shared/december18.ts";
import { readFileSync } from "node:fs";
const ad = readFileSync(new URL("./fixtures/ads-27dec/icsec.txt", import.meta.url), "utf8");

test("country names are looked up once, not for every word", () => {
  excludedKeyword("warm up");
  const real = Intl.DisplayNames; let made = 0;
  (Intl as any).DisplayNames = class { constructor() { made++; } of() { return ""; } };
  try { for (let n = 0; n < 500; n++) excludedKeyword("skill number " + n); } finally { (Intl as any).DisplayNames = real; }
  expect(made).toBe(0);
  for (const t of ["Ireland", "france", "United Kingdom", "Quebec"]) expect(excludedKeyword(t)).toBe(true);
  for (const t of ["Python", "ie", "Project Management"]) expect(excludedKeyword(t)).toBe(false);
});
test("a word is anything with a letter or a figure in it", () => {
  for (const t of [ad, "", "- a | b\n• C++ (x) — 99%", "…éa b"]) expect(realWords(t)).toBe(t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
});
test("kept answers are the same on every call, whatever the caller does with them", () => {
  const a = KeywordTaxonomy.variantsOf("Kubernetes")!; const was = [...a]; a.length = 0;
  expect(KeywordTaxonomy.variantsOf("Kubernetes")).toEqual(was);
  const s = adSkillNames(ad, "Fin"); const names = s.map((x) => x.name); expect(names.length).toBeGreaterThan(5); s.pop(); s[0].name = "changed";
  expect(adSkillNames(ad, "Fin").map((x) => x.name)).toEqual(names);
  expect(evidenceStem("Analysts")).toBe("analys"); expect(evidenceStem("Analysts")).toBe("analys");
});
