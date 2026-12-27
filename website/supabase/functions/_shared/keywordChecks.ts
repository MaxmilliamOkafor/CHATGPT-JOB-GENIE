import { ownerNotSkill } from "./adFit.ts";
import { isGoLanguageMention } from './documentChecks.ts';
import { stripNonRequirementSections, rolePostingText } from './postingRequirements.ts';
const REGIONS = new Set(`Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Ontario|Prince Edward Island|Quebec|Saskatchewan|Northwest Territories|Nunavut|Yukon|EMEA|APAC|LATAM|Europe|Asia|Africa|North America|South America|Middle East|Caribbean`.toLowerCase().split('|'));
const STATES = new Set('Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia|United Kingdom|United States|UK|USA|US|EU|European Union|Scotland|England|Wales|Northern Ireland'.toLowerCase().split("|"));
const PLACE_WORDS = new Set(('uae ksa uk usa us eu emea apac mena gcc latam anz dach nordics benelux sar remote hybrid onsite global worldwide '
  + 'dubai abu dhabi sharjah riyadh jeddah doha kuwait manama muscat cairo istanbul tel aviv london dublin belfast edinburgh manchester '
  + 'paris berlin munich frankfurt hamburg amsterdam rotterdam brussels zurich geneva vienna madrid barcelona lisbon milan rome warsaw '
  + 'krakow prague budapest bucharest stockholm oslo copenhagen helsinki tallinn singapore hong kong kowloon kuala lumpur jakarta bangkok '
  + 'manila ho chi minh hanoi taipei seoul tokyo osaka shanghai beijing shenzhen bangalore bengaluru mumbai delhi hyderabad pune chennai '
  + 'sydney melbourne auckland toronto vancouver montreal new york san francisco seattle austin boston chicago los angeles dallas miami '
  + 'denver atlanta washington lagos nairobi johannesburg cape town city region area').split(/\s+/));
let countryWords: Set<string> | null = null;
function placeOnly(key: string): boolean {
  if (!countryWords) {
    countryWords = new Set();
    try {
      const names = new Intl.DisplayNames(['en'], { type: 'region' });
      for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
        const n = names.of(String.fromCharCode(a, b));
        if (n && n.length > 2 && !/^[A-Z]{2}$/.test(n)) {
          for (const w of n.toLowerCase().replace(/[(),.&]/g, ' ').split(/\s+/)) {
            if (w.length > 2 && !/^(?:and|the|of|islands?|republic|united|states|saint|new|south|north|east|west|central)$/.test(w)) countryWords.add(w);
          }
        }
      }
    } catch { /* the list above only */ }
  }
  const words = key.replace(/[(),.]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => PLACE_WORDS.has(w) || countryWords!.has(w));
}

// Read once, not per term (27 Dec 2026): 676 look-ups for each word of a long
// ad took the function over the host's processor limit (error 546).
let countryNames: Set<string> | null = null;
function isCountryName(key: string): boolean {
  if (!countryNames) {
    countryNames = new Set();
    const countries = new Intl.DisplayNames(['en'], { type: 'region' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b), name = countries.of(code)?.toLowerCase();
      if (name && name !== code.toLowerCase()) countryNames.add(name);
    }
  }
  return countryNames.has(key);
}
export function excludedKeyword(term: string): boolean {
  const key = term.toLowerCase().trim();
  if (/\b(?:consultants|managers|engineers|analysts|developers|stakeholders|clients|partners|users|customers|vendors|employees|teams)$/.test(key)) return true;
  if (/\b(?:provinces?|states?|regions?|countries|territories|time zones?)$/.test(key)) return true;
  if (/^(?:utc|gmt|[ecmp][ds]t|bst|ist|cet|cest|aest|aedt)(?:\s*[+-]\s*\d+)?$/.test(key)) return true;
  if (/^go[- ](?:live|to)(?:\b|[- ])/.test(key)) return true;
  if (REGIONS.has(key) || STATES.has(key)) return true;
  // "Dubai UAE", "Hong Kong SAR", "Kuala Lumpur, Malaysia", "UK Remote"
  // (Bybit, 5 Nov): every word a place, so the phrase is where the job is.
  if (placeOnly(key)) return true;
  if (/\b(?:hsa|fsa|eap|401\s*\(?k\)?|pto|pension|dental|vision|gym|wellness|cycle to work|health savings|insurance|perks?)\b/i.test(key)) return true;
  if (/^(?:take ownership of your work|thought leadership)$/i.test(key)) return true;
  return isCountryName(key);
}
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeTerm = (term: string, flags = 'i') => new RegExp(`(?<![\\w&/+#])${escRe(term)}(?![\\w&/+#])`, flags);
const normName = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const HEADING_PARTS = new Set('role do you your our team about skills skill requirements requirement experience benefits benefit what who how why summary details responsibilities responsibility qualifications qualification overview description company position work working join perks offer offers'.split(' '));
const SENTENCE_STARTERS = new Set('lead our you your we the a an at in on for with by to from do what who how why role team about skills requirements experience benefits summary details'.split(' '));
const REAL_CAMEL_CASE = new Set(['grpc', 'mongodb', 'opentelemetry', 'pgadmin', 'macos', 'sentinelone', 'typescript', 'javascript', 'nodejs', 'github', 'gitlab', 'powerbi', 'powershell']);

/** Scraped headings glued to the next sentence are not requirements. Real tool casing is retained. */
export function isScrapeFusedKeyword(raw: string): boolean {
  const term = String(raw || '').trim();
  if (!term || REAL_CAMEL_CASE.has(term.toLowerCase()) || /[\s/&+#.-]/.test(term)) return false;
  const match = /^([a-z]+)([A-Z][A-Za-z0-9]*)$/.exec(term) || /^([A-Z][a-z]+)([A-Z][a-z0-9]*)$/.exec(term);
  if (!match) return false;
  const left = match[1].toLowerCase();
  const right = match[2].toLowerCase();
  return HEADING_PARTS.has(left) || SENTENCE_STARTERS.has(right);
}

/** Employer-specific collective nouns such as "Paddlers" are people, not skills. */
export function isEmployerGroupName(raw: string, posting: string, company = ''): boolean {
  const term = String(raw || '').trim();
  if (!/^[A-Z][A-Za-z]+(?:s|ers|ians|ites|ists)$/.test(term)) return false;
  const stems = new Set<string>();
  const add = (value: string) => { if (value.length > 2) stems.add(value); };
  add(term.slice(0, -1));
  if (term.endsWith('ers')) add(term.slice(0, -2));
  if (term.endsWith('ians') || term.endsWith('ites') || term.endsWith('ists')) {
    add(term.slice(0, -3));
    add(`${term.slice(0, -3)}e`);
  }
  const employer = String(company || '').trim();
  if (employer && normName(term).startsWith(`${normName(employer)} `)) add(employer);
  for (const stem of stems) {
    if (!/^[A-Z]/.test(stem)) continue;
    const named = new RegExp(`(?<![A-Za-z0-9])${escRe(stem)}(?![A-Za-z0-9])`).test(String(posting || ''));
    if (named || (employer && normName(stem) === normName(employer))) return true;
  }
  return false;
}

function hasMakeToolContext(posting: string): boolean {
  const text = String(posting || '');
  if (/\bmake\.com\b|\bMakefile\b|\bGNU\s+make\b/i.test(text)) return true;
  return /\bmake\b[\s\S]{0,60}\b(?:Zapier|n8n|Workato)\b|\b(?:Zapier|n8n|Workato)\b[\s\S]{0,60}\bmake\b/i.test(text);
}

function hasHiringContext(posting: string): boolean {
  return /\bhiring\s+(?:managers?|process|team|experience)\b|\brecruiting\b|\btalent\s+acquisition\b/i.test(String(posting || ''));
}

const exclusionKey = (value: unknown) => String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-');

/** Applies the user's stored excluded_keywords entries and their covered wordings. */
export function applyExcludedKeywords(terms: string[], rawExclusions: unknown): string[] {
  if (!Array.isArray(rawExclusions) || !rawExclusions.length) return terms;
  const excluded = new Set<string>();
  for (const raw of rawExclusions) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    for (const value of [entry.id, entry.term, ...(Array.isArray(entry.covers) ? entry.covers : [])]) {
      const key = exclusionKey(value);
      if (key) excluded.add(key);
    }
  }
  return terms.filter((term) => !excluded.has(exclusionKey(term)));
}

// Phrases where a skill-shaped word is not asked of the candidate (10 Nov):
// "X is hiring", "our leadership team", "shipping models to production", and
// the departments a role partners with ("Partner with FP&A, Tax and Treasury").
const NOT_ASKED_SPANS: RegExp[] = [
  /\b(?:is|are|we're|we are|now|currently)\s+hiring\b/gi,
  /\b(?:our|the|senior|executive|wider|global)\s+leadership\s+team\b/gi,
  /\bshipping\s+(?:[\w-]+\s+){0,3}?(?:models?|features?|code|products?|software|updates?|releases?|to production)\b/gi,
  // Capitalised department names only, so "partner with engineering to build in Python" still asks for Python.
  /\b(?:[Pp]artner(?:s|ing)?|[Ww]ork(?:s|ing)?\s+closely|[Cc]ollaborat(?:e|es|ing)|[Ll]iais(?:e|es|ing))\s+(?:closely\s+)?with\s+(?:our\s+|the\s+)?[A-Z][\w&]*(?:\s+[A-Z][\w&]*)*(?:\s*,\s*[A-Z][\w&]*(?:\s+[A-Z][\w&]*)*)*(?:,?\s+and\s+[A-Z][\w&]*(?:\s+[A-Z][\w&]*)*)?/g,
];

/** The employer named by "X is hiring" when no company is supplied. */
export function postingEmployer(posting: string): string {
  const m = /^\s*([A-Z][\w&.' -]{1,40}?)\s+(?:is|are)\s+hiring\b/m.exec(String(posting || ''));
  return m ? m[1].trim() : '';
}

/** True when the posting only uses the term in a phrase that does not ask for it. */
export function onlyInNonRequirementPhrase(term: string, posting: string): boolean {
  const text = String(posting || '');
  const re = wholeTerm(term);
  if (!text || !re.test(text)) return false;
  let blanked = text;
  for (const span of NOT_ASKED_SPANS) blanked = blanked.replace(span, (m) => ' '.repeat(m.length));
  return !re.test(blanked);
}

/** "FP" from "FP&A" and "CI" from "CI/CD": never on its own in the posting. */
export function isFragmentOfLongerTerm(term: string, posting: string): boolean {
  const text = String(posting || '');
  if (!text || /[&/]/.test(term)) return false;
  const glued = new RegExp(`(?:[A-Za-z][&/]${escRe(term)}|${escRe(term)}[&/][A-Za-z])`, 'i');
  return glued.test(text) && !wholeTerm(term).test(text);
}

/** The employer's own name, unless the posting asks for experience with it by name. */
export function isEmployerName(term: string, posting: string, company = ''): boolean {
  const name = normName(company || postingEmployer(posting));
  if (!name || normName(term) !== name) return false;
  const asked = new RegExp(`\\b(?:experience|familiarity|knowledge|proficiency|expertise|background|hands-on)\\s+(?:\\w+\\s+){0,3}?(?:with|of|in|using)\\s+(?:[\\w-]+\\s+){0,4}?${escRe(String(term).trim())}\\b`, 'i');
  return !asked.test(String(posting || ''));
}

/** The requirement the posting actually names: "SOX controls" is SOX, "GAAP" under "US GAAP" is US GAAP. */
export function canonicalRequirement(term: string, posting: string): string {
  const t = String(term || '').trim();
  const text = String(posting || '');
  if (/^sox(?:\s+it)?\s+controls?$/i.test(t) && !/\bSOX\s+IT\s+controls?\b/i.test(text)) return 'SOX';
  if (/^gaap$/i.test(t)) {
    const q = /\b(US|U\.S\.|UK)\s+GAAP\b/i.exec(text);
    const bare = text.replace(/\b(?:US|U\.S\.|UK)\s+GAAP\b/gi, ' ');
    if (q && !/\bGAAP\b/i.test(bare)) return `${q[1].replace(/\./g, '').toUpperCase()} GAAP`;
  }
  return t;
}

const KNOWN_ALL_CAPS = /^(?:AI|ML|NLP|LLM|LLMs|SQL|HTML|CSS|JSON|XML|YAML|AWS|GCP|EKS|ECS|RDS|SRE|SLO|SLA|ETL|ELT|KPI|QA|UX|CI\/CD|REST|SAP|HRIS|AML|KYC|GTM|OKR|P&L|STR|SOP|ADP|PHP|C|C#|C\+\+|R|JS|TS|IT|EU|UK|US|GDPR|HIPAA|IFRS|SOX|PCI DSS|SOC 2|ISO 27001|TOGAF|FinOps|RAG)$/;

export function filterJobKeywords(terms: string[], posting: string, company = '', excludedKeywords: unknown = []): string[] {
  const extractedRoleText = rolePostingText(stripNonRequirementSections(posting).text);
  // Legacy standalone checks supply terms without a posting; real postings with
  // no identifiable role text still produce no terms rather than pitch words.
  const requirementText = String(posting || '').trim() ? extractedRoleText : (terms || []).join(' ');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of applyExcludedKeywords(terms || [], excludedKeywords)) {
    const term = canonicalRequirement(String(raw || ''), posting);
    if (!term) continue;
    if (/^(?:US\s+)?GAAP$/i.test(term) && /\bUS GAAP\b/i.test(requirementText)) { out.push('US GAAP'); continue; }
    if (excludedKeyword(term)) continue;
    if (/^[A-Z][A-Z &.-]{1,}$/.test(term) && !KNOWN_ALL_CAPS.test(term)) continue;
    if (/^Windows$/i.test(term) && !/\bWindows\b/.test(requirementText)) continue;
    if (/^(?:BLOCK|NOTE)$/i.test(term)) continue;
    if (new RegExp(`\\b(?:clients?|customers?|client names|companies)\\b[^.\\n]*\\b(?:such as|including)\\b[^.\\n]*${escRe(term)}`, 'i').test(posting)) continue;
    if (isScrapeFusedKeyword(term)) continue;
    if (isEmployerGroupName(term, requirementText, company)) continue;
    if (/^make$/i.test(term) && !hasMakeToolContext(requirementText)) continue;
    if (/^hiring$/i.test(term) && !hasHiringContext(requirementText)) continue;
    if (!wholeTerm(term).test(requirementText)) continue;
    const partnerPitch = new RegExp(`\\b(?:joint venture|partnership|partner(?:ed)?)\\s+(?:with|of)\\s+${escRe(term)}(?![\\w-])`, 'i');
    if (partnerPitch.test(requirementText) && !wholeTerm(term).test(requirementText.replace(partnerPitch, ' '))) continue;
    if (term.toLowerCase() === 'go' && !isGoLanguageMention(posting)) continue;
    // Bare numbers and counts ("6+", "10", "6+ years") are never requirements.
    if (/^\d+(?:\.\d+)?\s*\+?\s*%?(?:\s*(?:yrs?|years?))?$/i.test(term)) continue;
    if (isEmployerName(term, posting, company) || ownerNotSkill(posting, term)) continue;
    if (isFragmentOfLongerTerm(term, posting)) continue;
    if (onlyInNonRequirementPhrase(term, posting)) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(term);
  }
  return out;
}

/** Filter each extracted category before it can feed a prompt or score. */
export function filterJobKeywordLists<T extends Record<string, string[]>>(lists: T, posting: string, company = '', excludedKeywords: unknown = []): T {
  return Object.fromEntries(Object.entries(lists).map(([key, terms]) => [key, filterJobKeywords(terms, posting, company, excludedKeywords)])) as T;
}

/** Standards are ATS requirements too; only prose-like secondary buckets stay fallback-only. */
export function combinedExtractedKeywords(keywords: Record<string, string[]>): string[] {
  const primary = ['priority_keywords', 'required_skills', 'preferred_skills', 'tools_and_platforms', 'soft_skills', 'industry_keywords'];
  const combined = primary.flatMap((key) => keywords[key] || []);
  if (combined.length) return combined;
  return ['experience_requirements', 'education_requirements', 'key_responsibilities'].flatMap((key) => keywords[key] || []);
}