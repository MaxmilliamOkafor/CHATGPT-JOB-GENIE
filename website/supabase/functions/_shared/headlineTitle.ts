// The job title as a CV headline writes it (18 Dec fourth follow-up, extension
// 3.13.48). Kept apart from the Jobscan fit so the PDF export can use the same
// clean-up without loading the fit and its keyword table.
// 3.13.48: a sales territory is part of the job ("Customer Success Manager II
// - EMEA": Jobscan reported the title missing once "- EMEA" was cut). Cities
// and work modes are not.
export const JF_TERRITORY = /\s+[-–—]\s+(?:EMEA|APAC|APJ|LATAM|AMER|Americas|North America|Europe|DACH|Nordics|Benelux|UK&I|UKI|CEE|MENA)$/i;
export const JF_DASH_PLACE = /\s+[-–—]\s+(?:remote|hybrid|dublin|london|ireland|uk|us|usa|new york|san francisco|berlin|paris|amsterdam|toronto|singapore|sydney)(?:,\s*[A-Za-z ]+)?(?=\s+[–—|]|$)/i;
export const JF_PLACE = /\s*\((?=[^)]*(?:,|\b(?:remote|hybrid|on-?site|in-?office|uk|us|usa|emea|apac|ireland|london|dublin|united|europe|anywhere)\b))[^)]{2,60}\)/i;
/** The title with no place: "(London, United Kingdom)", "- Dublin", "- Remote". */
export const jfNoPlace = (t: unknown): string => String(t || '').replace(JF_PLACE, ' ').replace(JF_DASH_PLACE, '').replace(/,(?=[A-Za-z])/g, ', ').replace(/\s{2,}/g, ' ').trim();
// The headline is the job title alone: no bracketed aside ("(f/m/d)",
// "(m/w/d)", "(all genders)", "(12 Month Fixed Term Contract)").
export const jfNoAside = (t: unknown): string => String(t || '').replace(/\s*\([^)]*\)/g, ' ').replace(/\s{2,}/g, ' ').trim();
// The cleaned job title: no place, no aside, the territory kept.
// "2026 - Senior Researcher - Permanent" (Huawei, 25 Dec 2026): the hiring
// year, the kind of contract and "m/w/d" are not the job (3.13.112).
const jfNoTerms = (t: string): string => {
  const u = t.replace(/\s+(?:[-–|]\s*)?(?:[mwfdx]\/){2}[mwfdx]$/i, '').replace(/^20\d\d\s*(?:[-–—|:]\s*)?(?=[A-Z])/, '')
    .replace(/\s*(?:\s[-–—]|[,|])\s*(?:permanent|contract(?:or)?|full[- ]?time|part[- ]?time|fixed[- ]term|temporary|FTC|perm)(?:\s+(?:role|position|contract))?$/i, '').trim();
  return /[A-Za-z]{3}/.test(u) ? u : t;
};
export const jfCleanTitle = (t: unknown): string => jfNoAside(jfNoPlace(jfNoTerms(jfNoAside(jfNoPlace(String(t || '').trim())))));
/** The job title as the headline writes it: no place, no bracketed aside, the territory kept. */
export const cleanJobTitle: (title: string) => string = jfCleanTitle;

/**
 * A title tidy-up that cut the ad's territory ("Customer Success Manager II"
 * from "Customer Success Manager II - EMEA | Careers") gets it back, written
 * as the ad wrote it. Anything else is returned as it came.
 */
export function keepTerritory(raw: unknown, cleaned: unknown): string {
  const whole = String(raw || "").trim(), short = String(cleaned || "").trim();
  if (!short || JF_TERRITORY.test(short) || !whole.toLowerCase().startsWith(short.toLowerCase())) return short;
  const m = /^(\s+[-–—]\s+(?:EMEA|APAC|APJ|LATAM|AMER|Americas|North America|Europe|DACH|Nordics|Benelux|UK&I|UKI|CEE|MENA))(?=$|\s*[|·•»(]|\s+[-–—]\s)/i.exec(whole.slice(short.length));
  return m ? short + m[1].replace(/\s+/g, " ").replace(/\s+$/, "") : short;
}
