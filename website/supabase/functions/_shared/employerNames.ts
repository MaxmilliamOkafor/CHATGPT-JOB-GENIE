// 18 Dec (C1): the registered employer name, for a CV role line only. ATS
// checks fail a bare "Meta", "Accenture" or "Citi" as an employer; the
// summary, bullets and letter keep the short name a person uses. Kept apart
// from the Jobscan rules so the PDF function loads nothing else. No comma,
// full stop or bracket (27 Dec): a careers site read "Meta Platforms, Inc."
// as no company at all.
const FULL_EMPLOYER: Record<string, string> = { meta: "Meta Platforms Inc", accenture: "Accenture plc", citi: "Citigroup Inc", citibank: "Citigroup Inc", citigroup: "Citigroup Inc" };
/** The registered employer name for a CV role line only; prose keeps the short name. */
export function fullEmployerName(company: unknown): string {
  const k = String(company || "").trim();
  return FULL_EMPLOYER[k.toLowerCase()] || k;
}
