// UNDER THE WORD LIMIT WITHOUT LOSING A JOB'S BULLET (extension 3.13.112-113,
// 26 Dec 2026). The room comes from what a CV says twice: first Skills neither
// the ad nor a bullet names, then the summary's closing line (the headline
// carries the same title), then Skills the ad does not ask for and a bullet
// already shows, then the tail of a long project line. When that is not
// enough the text comes back untouched, or (asFarAsItGoes) with that room made,
// so fewer bullets have to go.
const CLOSER = / Aiming to apply this expertise to the [^\n]*\.\s*$/;
const HEAD = /^[A-Z][A-Z &/]{3,}:?$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const names = (text: string, term: string) => new RegExp(`(^|[^A-Za-z0-9])${esc(term)}(?![A-Za-z0-9+#])`, "i").test(text);
const countWords = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function underTheRule(cv: string, ad: string, maxWords = 990, asFarAsItGoes = false): string {
  const text = String(cv || "");
  if (countWords(text) <= maxWords) return text;
  const lines = text.split("\n");
  let sec = "";
  const at = lines.map((x) => { if (HEAD.test(x.trim())) sec = x.trim(); return sec; });
  const work = lines.filter((_x, n) => /EXPERIENCE|EMPLOYMENT|PROJECT/i.test(at[n])).join("\n");
  // A tool the summary names stays in Skills.
  const kept = ad + "\n" + lines.filter((_x, n) => /SUMMARY|PROFILE/i.test(at[n])).map((x) => x.replace(CLOSER, "")).join("\n");
  const over = () => countWords(lines.join("\n")) > maxWords;
  const rows = lines.map((_x, n) => n).filter((n) => /SKILL/i.test(at[n]) && !HEAD.test(lines[n].trim()) && !/^\s*Languages?\s*:/i.test(lines[n]) && lines[n].includes(","));
  const total = () => rows.reduce((a, n) => a + lines[n].split(",").length, 0);
  for (const want of [false, true]) {
    if (want && over()) {
      const n = lines.findIndex((x) => CLOSER.test(x));
      if (n !== -1) lines[n] = lines[n].replace(CLOSER, "");
    }
    for (let r = rows.length - 1; r >= 0 && over(); r--) {
      const m = /^([^:,]{3,60}:\s*)?(.+)$/.exec(lines[rows[r]]);
      if (!m) continue;
      const items = m[2].split(/\s*,\s*/).filter(Boolean);
      for (let k = items.length - 1; k >= 0 && items.length > 3 && total() > 18 && over(); k--) {
        if (names(kept, items[k]) || names(work, items[k]) !== want) continue;
        items.splice(k, 1);
        lines[rows[r]] = (m[1] || "") + items.join(", ");
      }
    }
  }
  for (let n = lines.length - 1; n >= 0 && over(); n--) {
    if (!/^(?:SELECTED |KEY |PERSONAL |RELEVANT |TECHNICAL )?PROJECTS?:?$/i.test(at[n]) || !/^\s*[-•*]\s/.test(lines[n])) continue;
    const m = /^(\s*[-•*]\s+[^,]{45,}?),\s.*$/.exec(lines[n]);
    if (m) lines[n] = m[1].replace(/[.\s]+$/, "") + ".";
  }
  return over() && !asFarAsItGoes ? text : lines.join("\n");
}

/** "I also" once for each employer the letter tells about, never "also also". */
export function alsoOnce(letter: string): string {
  let also = 0;
  return String(letter || "").replace(/(\b[Aa]t [A-Z][^,.\n]{1,40}, )?I ((?:also )*)(?=[a-z])/g, (whole, lead, al) => {
    if (lead) also = 0;
    if (!al) return whole;
    return (lead || "") + (also++ ? "I " : "I also ");
  });
}
