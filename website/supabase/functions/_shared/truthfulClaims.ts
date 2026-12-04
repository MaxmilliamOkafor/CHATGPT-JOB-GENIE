// TRUTHFUL AND WHOLE (3 Dec), the same rules as extension 3.10.90.
//
// 1. A related skill is not the same skill. Quality assurance is not User
//    Acceptance Testing, Agile is not being a Scrum Master, Jira is not
//    owning a backlog, data validation is not running test cases, meeting
//    stakeholders is not executive leadership. Each of these stays only
//    where the saved profile names it.
// 2. A bullet ends as a sentence: "...automating the workflow by" ends on
//    what it said, and an empty bullet goes.
// 3. A letter is in the candidate's voice ("I can", never "Maxmilliam
//    can") and never points at a gap ("not listed on my resume").
//
// Pure and idempotent: the extension runs the same rules on every preview
// and download, and a second pass here returns the same text.

const BULLET = /^(\s*(?:[•●▪◦‣∙·*]|-)\s+)(.*)$/;
const EMPTY_BULLET = /^\s*(?:[•●▪◦‣∙·*]|-)\s*$/;
const HEADING = /^\s*[A-Z][A-Z &/]{3,}\s*$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface AdjacentClaim { name: string; claim: RegExp; proof: RegExp }

export const ADJACENT: AdjacentClaim[] = [
  { name: "Scrum Master", claim: /\bscrum master\b/i, proof: /\bscrum master\b/i },
  { name: "Product Owner", claim: /\bproduct owner\b/i, proof: /\bproduct owner\b/i },
  { name: "UAT", claim: /\b(?:UAT|user acceptance testing)\b/i, proof: /\b(?:UAT|user acceptance test)/i },
  { name: "test cases", claim: /\btest (?:cases?|plans?|scripts?)\b/i, proof: /\btest (?:cases?|plans?|scripts?)\b/i },
  {
    name: "backlog ownership",
    claim: /\b(?:own(?:ed|ing)? (?:(?:the|a|our|product|team) ){0,2}backlogs?|backlog (?:ownership|owner|management|refinement|grooming)|(?:managed|prioriti[sz]ed|refined|groomed) (?:(?:the|a|our|product|team) ){0,2}backlogs?)\b/i,
    proof: /\bbacklog\b/i,
  },
  { name: "Scrum ceremonies", claim: /\b(?:scrum|agile) ceremonies\b|\bsprint (?:planning|reviews?|retrospectives?)\b/i, proof: /\b(?:ceremon|sprint|stand-?ups?|retrospective)/i },
  { name: "executive leadership", claim: /\bexecutive leadership\b|\bC-suite\b|\bC-level\b/i, proof: /\bexecutive|\bC-suite\b|\bC-level\b|\bCTO\b|\bCEO\b|\bCFO\b/i },
  { name: "people management", claim: /\bline[- ]manag(?:ed|ing|er)\b|\bdirect reports\b/i, proof: /\bline[- ]manag|\bdirect reports\b|\bmanaged (?:a )?team of\b/i },
];

/** The adjacent terms in text that the profile does not name. Nothing is judged without a profile. */
export function unbackedAdjacent(text: string, evidence: string): AdjacentClaim[] {
  const t = String(text || ""), e = String(evidence || "");
  if (!e) return [];
  return ADJACENT.filter((a) => a.claim.test(t) && !a.proof.test(e));
}

/** A list item that is only the claim comes out; a trailing clause that makes it comes off.
 *  A claim in the main clause is left as it is and reported. */
export function withoutClaim(text: string, a: AdjacentClaim): string {
  // A skills row's label ("Delivery: ") is kept aside so its first item is seen.
  const label = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(String(text));
  if (label && !/[.!?]\s/.test(label[1]) && a.claim.test(label[2])) {
    const rest = withoutClaim(label[2], a);
    return rest ? label[1] + rest : "";
  }
  const s = String(text);
  const parts = s.split(/(\s*,\s*|\s+and\s+|\s*;\s*)/);
  for (let i = 0; i < parts.length; i += 2) {
    const bare = parts[i].replace(/[.()]+$/g, "").replace(/^[(]/, "").trim();
    const rest = bare.replace(a.claim, "").replace(/\b(?:and|or|the|of|in|for|formal|end-to-end)\b/gi, "").trim();
    if (bare && a.claim.test(bare) && rest.length < 3) {
      parts.splice(i > 0 ? i - 1 : i, 2);
      if (i === 0 && parts.length) parts[0] = parts[0].replace(/^\s*(?:,|and|;)\s*/, "");
      return parts.join("").replace(/\s*,\s*(?=[.)]|$)/, "").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim();
    }
  }
  const comma = s.search(/,\s+(?:supporting|including|covering|through|via|with|while|and|alongside|plus)\b[^,]*$/i);
  if (comma > 0 && a.claim.test(s.slice(comma))) return s.slice(0, comma).replace(/[,;\s]+$/, "") + (/[.!?]$/.test(s) ? "." : "");
  return s;
}

/** Every CV line (summary, bullets, skills) loses the adjacent claims the profile does not back. */
export function noAdjacentClaimsInCv(cv: string, evidence: string): { cv: string; notes: string[] } {
  const notes: string[] = [];
  if (!evidence || String(evidence).length < 200) return { cv, notes };
  const lines = String(cv || "").split("\n").map((l) => {
    if (HEADING.test(l)) return l;
    const bad = unbackedAdjacent(l, evidence);
    if (!bad.length) return l;
    let out = l;
    for (const a of bad) out = withoutClaim(out, a);
    notes.push(out !== l ? `adjacent claim removed: ${bad.map((a) => a.name).join(", ")}` : `adjacent claim left in a main clause: ${bad.map((a) => a.name).join(", ")}`);
    return out || null;
  }).filter((l): l is string => l !== null);
  const next = lines.join("\n");
  return { cv: next === cv ? cv : next, notes };
}

const DANGLING_END = /(?:[\s,;:]+(?:by|from|to|of|with|and|or|the|a|an|for|in|on|at|as|via|using|including|such as|while|through|into|across|within|that|which|whose|plus|but))+[\s,;:]*$/i;

/** A bullet cut off mid-phrase ends on what it said; an empty bullet goes. A fragment too short to stand is left. */
export function noCutOffBullets(cv: string): { cv: string; notes: string[] } {
  const notes: string[] = [];
  const out: string[] = [];
  for (const l of String(cv || "").split("\n")) {
    if (EMPTY_BULLET.test(l)) { notes.push("empty bullet removed"); continue; }
    const m = BULLET.exec(l);
    if (!m) { out.push(l); continue; }
    const body = m[2].replace(/\s+$/, "");
    if (!/[.!?)]$/.test(body) && DANGLING_END.test(body)) {
      const cut = body.replace(DANGLING_END, "").replace(/[,;:\s]+$/, "");
      if (cut.split(/\s+/).length >= 4) { out.push(`${m[1]}${cut}.`); notes.push(`cut-off bullet ended: ${cut}.`); continue; }
    }
    out.push(l);
  }
  const next = out.join("\n");
  return { cv: next === cv ? cv : next, notes };
}

/** A sentence that points the reader at what the CV lacks. */
export const GAP_ADMISSION = new RegExp([
  "\\b(?:is|are|was|were)\\s+not\\s+(?:yet\\s+)?(?:listed|shown|included|mentioned|stated|reflected|detailed|captured)\\s+(?:on|in)\\s+my\\s+(?:resume|r[ée]sum[ée]|cv)\\b",
  "\\bmy\\s+(?:resume|r[ée]sum[ée]|cv)\\s+(?:does\\s+not|doesn't|did\\s+not|may\\s+not)\\s+(?:show|list|mention|include|reflect|state)\\b",
  "\\b(?:although|while|though)\\s+(?:it\\s+is\\s+|this\\s+is\\s+)?not\\s+(?:on|in)\\s+my\\s+(?:resume|r[ée]sum[ée]|cv)\\b",
  "\\bI\\s+(?:do\\s+not|don't)\\s+(?:yet\\s+|currently\\s+)?(?:hold|have|possess)\\s+(?:the\\s+|a\\s+|an\\s+|any\\s+)?[^.]{0,40}(?:clearance|certification|certificate|licen[cs]e|degree)\\b",
  "\\b(?:lack|lacking)\\s+(?:formal\\s+|direct\\s+)?(?:experience|certification|clearance)\\b",
].join("|"), "i");

const VERB: Record<string, string> = {
  can: "I can", will: "I will", would: "I would", could: "I could", has: "I have", is: "I am", was: "I was",
  brings: "I bring", offers: "I offer", looks: "I look", welcomes: "I welcome", believes: "I believe",
};

/** "Maxmilliam can help" is "I can help"; "Maxmilliam's background" is "My background". */
export function inOwnVoice(paragraph: string, candidateName: string): string {
  const name = String(candidateName || "").trim();
  const first = name.split(/\s+/)[0] || "";
  if (!first) return paragraph;
  const who = `(?:${esc(name)}|${esc(first)})`;
  const third = new RegExp(`(^|[.!?]\\s+)${who}\\s+(${Object.keys(VERB).join("|")})\\b`, "g");
  const poss = new RegExp(`(^|[.!?]\\s+|\\s)${who}'s\\b`, "g");
  return String(paragraph)
    .replace(third, (_m, lead: string, verb: string) => lead + VERB[verb.toLowerCase()])
    .replace(poss, (_m, lead: string) => lead + (/^$|[.!?]\s+$/.test(lead) ? "My" : "my"));
}
