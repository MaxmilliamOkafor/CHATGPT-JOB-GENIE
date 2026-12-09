import { areaEvidenced } from "./summaryShape.ts";

export interface KeywordEvidence {
  evidence: Array<{ term: string; evidenced: boolean }>;
  backed: string[];
  missing: string[];
}

/** Profile text that can back a keyword: experience, projects and education, never Skills. */
export function profileEvidenceText(profile: { professional_experience?: unknown; relevant_projects?: unknown; education?: unknown } | null | undefined): string {
  const out: string[] = [];
  const walk = (v: unknown, key = "") => {
    if (v == null) return;
    if (typeof v === "string") { if (!/^(?:skills|id|startDate|endDate|start_date|end_date|url|link)$/i.test(key)) out.push(v); return; }
    if (Array.isArray(v)) { if (!/^skills$/i.test(key)) v.forEach((x) => walk(x, key)); return; }
    if (typeof v === "object") for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, k);
  };
  walk(profile?.professional_experience, "experience");
  walk(profile?.relevant_projects, "projects");
  walk(profile?.education, "education");
  return out.join("\n");
}

/** Marks each keyword as backed by the saved profile or not. */
export function keywordEvidence(terms: string[], evidenceText: string): KeywordEvidence {
  const seen = new Set<string>();
  const evidence: KeywordEvidence["evidence"] = [];
  for (const raw of terms || []) {
    const term = String(raw || "").trim();
    if (!term || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    evidence.push({ term, evidenced: !!evidenceText && areaEvidenced(evidenceText, term) });
  }
  return { evidence, backed: evidence.filter((e) => e.evidenced).map((e) => e.term), missing: evidence.filter((e) => !e.evidenced).map((e) => e.term) };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Removes posting keywords the profile does not back from Skills lines and
 * from bracketed keyword tails on bullets. Idempotent; prose is left alone.
 */
export function stripUnevidencedKeywords(cv: string, terms: string[], evidenceText: string): { cv: string; removed: string[] } {
  const missing = keywordEvidence(terms, evidenceText).missing;
  if (!missing.length) return { cv, removed: [] };
  const removed = new Set<string>();
  const isMissing = (item: string) => {
    const hit = missing.find((m) => m.toLowerCase() === item.trim().toLowerCase());
    if (hit) removed.add(hit);
    return !!hit;
  };
  let inSkills = false;
  const out = String(cv || "").split("\n").map((line) => {
    const t = line.trim();
    if (/^[A-Z][A-Z &/-]{3,}$/.test(t)) { inSkills = /SKILL|COMPETENC/.test(t); return line; }
    if (inSkills && t && !/^languages?\s*:/i.test(t)) {
      const m = /^(\s*[^:]{1,40}:\s*)?(.*)$/.exec(line)!;
      const items = m[2].split(/\s*,\s*/);
      const kept = items.filter((i) => !isMissing(i));
      if (kept.length === items.length) return line;
      return kept.length ? `${m[1] || ""}${kept.join(", ")}` : "";
    }
    if (/^\s*[-•*]\s+/.test(line)) {
      return line.replace(/\s*\(([^()]*)\)(\s*\.?\s*)$/, (all, inner: string, end: string) => {
        const items = inner.split(/\s*,\s*/);
        const kept = items.filter((i) => !isMissing(i));
        if (kept.length === items.length) return all;
        return kept.length ? ` (${kept.join(", ")})${end}` : end;
      });
    }
    return line;
  }).filter((line, i, arr) => !(line === "" && arr[i - 1] !== undefined && /^[A-Z][A-Z &/-]{3,}$/.test(String(arr[i - 1]).trim()) && false));
  void esc;
  return { cv: out.join("\n"), removed: [...removed] };
}
