import { literalPostingTerms } from './postingText.ts';
import { isRemoteLocation, contactLink } from "./december14.ts";
import { categoriseSkill, isSoftCapability } from './skillsPlacement.ts';
import { formatContactPhone } from './contactPhone.ts';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (text: string, term: string) => new RegExp(`(?<![\\w+#])${escape(term)}(?![\\w+#])`, 'i').test(text);
export const NON_SKILLS = /^(?:roadmaps?|strategy|governance|audit|stakeholder management|architecture direction|software engineering|scalability)$/i;
export function handsOnTerm(term: string): boolean {
  return !NON_SKILLS.test(term.trim()) && !isSoftCapability(term) && !/^(?:Agile|Scrum|Agile\/Scrum|Kanban|client|delivery|Network|Cloud|pre-sales|consulting)$/i.test(term.trim());
}

export function employerBrand(raw: string): string {
  const text = String(raw || '').trim().replace(/^[-|]+\s*/, '');
  if (/\bMcKesson\b/i.test(text)) return 'McKesson';
  if (/\bDell Technologies\b/i.test(text)) return 'Dell Technologies';
  if (/^Dell$/i.test(text)) return 'Dell Technologies';
  return text.replace(/\s+(?:Inc\.?|Ltd\.?|Limited|LLC|PLC|Corporation)\b.*$/i, '').trim();
}

export function proseCase(text: string): string {
  return text.replace(/\bapi design\b/gi, 'API design').replace(/\bapis\b/gi, 'APIs')
    .replace(/\bjava\b/gi, 'Java').replace(/\bnode\.js\b/gi, 'Node.js')
    .replace(/\bMicroservices\b/g, 'microservices');
}

/** Tools across the whole section precede named methods; excluded practices never become skills. */
export function toolsFirstSkills(cv: string): string {
  const lines = cv.split('\n');
  const start = lines.findIndex((line) => /^TECHNICAL SKILLS\s*$/i.test(line.trim()));
  if (start < 0) return cv;
  let end = start + 1;
  while (end < lines.length && !/^[A-Z][A-Z &/-]{3,}$/.test(lines[end].trim())) end++;
  const seen = new Set<string>();
  const tools: string[] = [], methods: string[] = [], other: string[] = [];
  for (const line of lines.slice(start + 1, end)) {
    if (/^(?:Languages?(?: & Citizenship)?|Citizenship):/i.test(line.trim())) { other.push(line); continue; }
    const content = line.includes(':') ? line.slice(line.indexOf(':') + 1) : line;
    for (const term of content.split(/[,|]/).map((item) => item.trim()).filter(Boolean)) {
      if (NON_SKILLS.test(term) || /^Agile\/Scrum$/i.test(term)) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      (categoriseSkill(term) === 'methods' || isSoftCapability(term) ? methods : tools).push(proseCase(term));
    }
  }
  const chunks = (items: string[], label: string) => {
    const result: string[] = [];
    for (let i = 0; i < items.length; i += 10) result.push(`${i ? label + ' continued' : label}: ${items.slice(i, i + 10).join(', ')}`);
    return result;
  };
  lines.splice(start + 1, end - start - 1, ...chunks(tools, 'Tools & technologies'), ...chunks(methods, 'Methods & professional skills'), ...other, '');
  return lines.join('\n');
}

/** Repeated product names in outcome prose refer back to the already named technology. */
export function uniqueSummaryTools(summary: string): string {
  const result = proseCase(summary.replace(/\s*\([^)]*\)/g, ''));
  const terms = literalPostingTerms(result).filter(handsOnTerm).sort((a, b) => b.length - a.length);
  if (!terms.length) return result;
  // One longest-first pass prevents SQL from being cut out of SQL Server or
  // GitHub out of GitHub Actions when a complete product name appears again.
  const pattern = new RegExp(`(?<![\\w+#])(?:${terms.map(escape).join('|')})(?![\\w+#])`, 'gi');
  const seen = new Set<string>();
  return result.replace(pattern, (value, offset) => {
    const key = terms.find((term) => term.toLowerCase() === value.toLowerCase())?.toLowerCase() || value.toLowerCase();
    if (seen.has(key)) {
      // Before a compound noun, removing the repeated tool reads naturally:
      // "AWS microservices" becomes "microservices", never "same technology microservices".
      if (/^\s+(?:microservices|modules|services|systems|pipelines)\b/i.test(result.slice(offset + value.length))) return '';
      return 'the same technology';
    }
    seen.add(key);
    return value;
  }).replace(/\s+([.,;])/g, '$1').replace(/\s{2,}/g, ' ');
}

const DEGREE_AFTER_NAME = /\s*[,|·]\s*(?:(?:Master|Bachelor|Doctor)\s+of\s+[A-Za-z ]+|M\.?Sc\.?|B\.?Sc\.?|MBA|MEng|BEng|Ph\.?D\.?|BA|MA|CPA|ACA|ACCA|CFA|PMP|CISSP)(?:\s*[,|·]\s*.*)?$/i;

/** The name line never doubles as a qualification line. */
export function nameOnly(raw: string): string {
  const text = String(raw || '').trim();
  return text.replace(DEGREE_AFTER_NAME, '').trim() || text;
}

/** Expand a trailing ISO country code without changing a full country name. */
export function fullCountryNames(raw: string): string {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  return text.replace(/^(.*,\s*)([A-Za-z]{2})$/, (_match, prefix: string, code: string) => {
    if (/^relocating to /i.test(prefix) && /^(?:UK|US)$/.test(code)) return _match;
    const upper = code.toUpperCase();
    const special: Record<string, string> = { UK: 'United Kingdom', GB: 'United Kingdom', HU: 'Hungary', IE: 'Ireland', US: 'United States' };
    let country = special[upper] || '';
    if (!country) {
      try {
        const shown = new Intl.DisplayNames(['en'], { type: 'region' }).of(upper);
        if (shown && shown !== upper) country = shown;
      } catch { /* keep the saved code when the runtime has no locale data */ }
    }
    return `${prefix}${country || code.toUpperCase()}`;
  });
}

export function cleanContactItem(raw: string): string {
  let value = String(raw || '').trim();
  const opens = (value.match(/\(/g) || []).length;
  const closes = (value.match(/\)/g) || []).length;
  if (opens > closes) value = value.replace(/\((?![^(]*\))/g, '');
  else if (closes > opens) value = value.replace(/(^|[^(]*?)\)/, '$1');
  value = value.replace(/^\(([^()]*)\)$/, '$1').replace(/^[\s,;|·]+|[\s,;|·]+$/g, '').replace(/\s{2,}/g, ' ');
  if (/^[+(\d]/.test(value) && /\d{6,}/.test(value.replace(/\D/g, ''))) value = formatContactPhone(value);
  return fullCountryNames(value);
}

export interface CvHeaderInput {
  candidateName: string;
  targetTitle: string;
  city?: string;
  country?: string;
  jobLocation?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  rightToWork?: string;
}

// SEVERAL CITIES TO CHOOSE FROM (Jump Trading, 19 Dec 2026): "Mumbai, Hong Kong
// or London" printed as one place. Each offered place is read on its own; one in
// the candidate's own country means no move, otherwise one real place is named:
// in the EU first, then the UK, then the first the posting gives. Same rule as
// the extension's recruiter-audit.js.
const OFFER_CITY_COUNTRY: Record<string, string> = {
  london: 'United Kingdom', manchester: 'United Kingdom', edinburgh: 'United Kingdom', belfast: 'United Kingdom',
  glasgow: 'United Kingdom', cambridge: 'United Kingdom', oxford: 'United Kingdom',
  dublin: 'Ireland', cork: 'Ireland', galway: 'Ireland', limerick: 'Ireland',
  mumbai: 'India', bangalore: 'India', bengaluru: 'India', pune: 'India', hyderabad: 'India', chennai: 'India',
  delhi: 'India', 'new delhi': 'India', gurgaon: 'India', gurugram: 'India', noida: 'India',
  'hong kong': 'Hong Kong', singapore: 'Singapore', tokyo: 'Japan', shanghai: 'China', beijing: 'China',
  sydney: 'Australia', melbourne: 'Australia', toronto: 'Canada', vancouver: 'Canada', montreal: 'Canada',
  'new york': 'United States', 'new york city': 'United States', chicago: 'United States', 'san francisco': 'United States',
  austin: 'United States', boston: 'United States', seattle: 'United States', 'los angeles': 'United States', miami: 'United States',
  amsterdam: 'Netherlands', rotterdam: 'Netherlands', berlin: 'Germany', munich: 'Germany', frankfurt: 'Germany', hamburg: 'Germany',
  paris: 'France', madrid: 'Spain', barcelona: 'Spain', lisbon: 'Portugal', milan: 'Italy', rome: 'Italy',
  zurich: 'Switzerland', geneva: 'Switzerland', stockholm: 'Sweden', copenhagen: 'Denmark', oslo: 'Norway', helsinki: 'Finland',
  warsaw: 'Poland', krakow: 'Poland', prague: 'Czechia', budapest: 'Hungary', bucharest: 'Romania', sofia: 'Bulgaria',
  brussels: 'Belgium', vienna: 'Austria', athens: 'Greece', 'tel aviv': 'Israel', dubai: 'United Arab Emirates',
};
const OFFER_COUNTRIES: Record<string, string> = {
  uk: 'United Kingdom', gb: 'United Kingdom', 'united kingdom': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom',
  ie: 'Ireland', ireland: 'Ireland', us: 'United States', usa: 'United States', 'united states': 'United States',
  in: 'India', india: 'India', de: 'Germany', germany: 'Germany', fr: 'France', france: 'France', nl: 'Netherlands', netherlands: 'Netherlands',
  es: 'Spain', spain: 'Spain', it: 'Italy', italy: 'Italy', pt: 'Portugal', portugal: 'Portugal', pl: 'Poland', poland: 'Poland',
  ch: 'Switzerland', switzerland: 'Switzerland', ca: 'Canada', canada: 'Canada', au: 'Australia', australia: 'Australia',
  jp: 'Japan', japan: 'Japan', cn: 'China', china: 'China', hu: 'Hungary', hungary: 'Hungary', be: 'Belgium', belgium: 'Belgium',
};
const OFFER_EU = new Set(['Ireland', 'Germany', 'France', 'Netherlands', 'Spain', 'Italy', 'Portugal', 'Belgium', 'Austria', 'Sweden',
  'Denmark', 'Finland', 'Poland', 'Czechia', 'Greece', 'Hungary', 'Romania', 'Bulgaria', 'Croatia', 'Slovakia', 'Slovenia',
  'Estonia', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Cyprus']);

/** One place from a posting that offers several; null when it offers just one. */
export function pickOfferedPlace(jobLocation: string, homeCountry: string): { home: boolean; place: string } | null {
  // "Munich, Dublin" (Personio, 26 Dec 2026) is two cities, not a city and
  // its country: a second known city after a comma is another offer.
  let seen = '';
  const raw = String(jobLocation || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(/\s*,\s*/).reduce((out, part, n) => {
    const key = part.trim().toLowerCase();
    const isCity = !!OFFER_CITY_COUNTRY[key] && !OFFER_COUNTRIES[key];
    const apart = isCity && !!seen && seen !== key;
    if (isCity) seen = key;
    return n === 0 ? part : out + (apart ? '; ' : ', ') + part;
  }, '');
  const segs = raw.split(/\s*(?:;|\/|\bor\b)\s*/i).map((x) => x.trim()).filter(Boolean);
  if (segs.length < 2) return null;
  const places: { city: string; country: string }[] = [];
  const add = (piece: string) => {
    const city = piece.replace(/^\s*(hybrid|on[- ]?site|onsite|in[- ]office|office)\s*[-–:,]?\s*/i, '').trim();
    places.push({ city, country: OFFER_CITY_COUNTRY[city.toLowerCase()] || '' });
  };
  if (!segs[segs.length - 1].includes(',')) {
    for (const sg of segs) {
      for (const piece of sg.split(',').map((x) => x.trim()).filter(Boolean)) {
        const k = piece.toLowerCase().replace(/\./g, '');
        const last = places[places.length - 1];
        if (OFFER_COUNTRIES[k] && last && (!last.country || last.country === OFFER_COUNTRIES[k]) && !OFFER_CITY_COUNTRY[k]) { last.country = OFFER_COUNTRIES[k]; continue; }
        add(piece);
      }
    }
  } else {
    for (const sg of segs) {
      const bits = sg.split(',').map((x) => x.trim()).filter(Boolean);
      add(bits[0] || sg);
      const tail = (bits[bits.length - 1] || '').toLowerCase().replace(/\./g, '');
      if (bits.length > 1 && OFFER_COUNTRIES[tail]) places[places.length - 1].country = OFFER_COUNTRIES[tail];
    }
  }
  const home = fullCountryNames(String(homeCountry || '')).trim().toLowerCase();
  if (home && places.some((p) => p.country.toLowerCase() === home)) return { home: true, place: '' };
  const pick = places.find((p) => OFFER_EU.has(p.country)) || places.find((p) => p.country === 'United Kingdom')
    || places.find((p) => p.country) || places[0];
  if (!pick || !pick.city) return null;
  const place = pick.country && pick.country.toLowerCase() !== pick.city.toLowerCase() ? `${pick.city}, ${pick.country}` : pick.city;
  return { home: false, place };
}

/**
 * The move in a few words (Max, 29 Dec 2026: "Relocating to North
 * Rhine-Westphalia, Germany" took half the line): city and country while they
 * are short, then the country's short name, then the country alone.
 */
export function shortMove(place: string): string {
  const full = String(place || '').trim();
  const cut = full.lastIndexOf(',');
  if (full.length <= 23 || cut < 0) return full;
  const city = full.split(',')[0].trim(), country = full.slice(cut + 1).trim();
  const abbr = ({ 'united kingdom': 'UK', 'united states': 'US', 'united arab emirates': 'UAE' } as Record<string, string>)[country.toLowerCase()];
  if (`${city}, ${country}`.length <= 23) return `${city}, ${country}`;
  if (abbr && `${city}, ${abbr}`.length <= 23) return `${city}, ${abbr}`;
  return /^(?:united|netherlands)/i.test(country) ? `the ${abbr || country}` : country;
}

/** Rebuild the header from saved evidence, with relocation only across cities. */
export function normaliseCvHeader(document: string, input: CvHeaderInput): string {
  const lines = String(document || '').split('\n');
  const summary = lines.findIndex((line) => /^(?:PROFESSIONAL\s+SUMMARY|SUMMARY|PROFILE)\s*:?/i.test(line.trim()));
  const body = summary >= 0 ? lines.slice(summary) : lines;
  const home = fullCountryNames([input.city, input.country].map((v) => String(v || '').trim()).filter(Boolean).join(', '));
  // "Budapest, Hungary (Hybrid)" is a place plus a working pattern; only the place is printed.
  const offered = pickOfferedPlace(String(input.jobLocation || ''), String(input.country || ''));
  const job = offered ? offered.place : fullCountryNames(String(input.jobLocation || '').replace(/\s*\((?:hybrid|remote|on-?site|in[- ]office)[^)]*\)/gi, '').trim()).replace(/^Co\.\s*/i, '');
  const homeCity = String(input.city || '').trim().toLowerCase();
  const jobCity = job.split(',').slice(0, -1).join(',').replace(/^Co\.\s*/i, '').trim() || job.split(',')[0].trim();
  // 14 Dec: a remote or "anywhere" job has nowhere to relocate to. The check
  // reads the job's own location text, never a city worked out from it.
  const remote = isRemoteLocation(input.jobLocation);
  // A job given only as the home country ("Ireland" for someone in Dublin) is not a move.
  const plainCountry = (value: string) => fullCountryNames(String(value || '')).trim().toLowerCase().replace(/^(?:the\s+)?republic of\s+/, '');
  const homeCountryOnly = !job.includes(',') && !!plainCountry(input.country || '') && plainCountry(job) === plainCountry(input.country || '');
  const relocating = !(offered && offered.home) && !remote && !homeCountryOnly && jobCity && homeCity && jobCity.toLowerCase() !== homeCity ? `Relocating to ${shortMove(job)}` : '';
  const right = /EU citizen|EU work/i.test(String(input.rightToWork || ''))
    ? 'EU work authorised'
    : String(input.rightToWork || '').trim();
  const first = [home, relocating, right].filter(Boolean).map(cleanContactItem);
  const second = [input.phone, input.email, input.linkedin, input.github, input.portfolio]
    .map((value) => cleanContactItem(/@/.test(String(value || '')) || /^[+(\d]/.test(String(value || '').trim()) ? String(value || '') : contactLink(value)))
    .filter(Boolean);
  return [nameOnly(input.candidateName), String(input.targetTitle || '').trim(), first.join(' · '), second.join(' · '), '', ...body]
    .filter((line, index) => line.trim() || index >= 4).join('\n').replace(/\n{3,}/g, '\n\n');
}

/**
 * Export-only degree repairs confined to EDUCATION. The profile uses MSc/BSc;
 * a posting that explicitly asks for a degree level makes every row spelled out.
 */
export function educationWording(text: string, posting = ''): string {
  const lines = String(text || '').split('\n');
  const start = lines.findIndex((line) => /^EDUCATION\s*:?/i.test(line.trim()));
  if (start < 0) return String(text || '');
  let end = start + 1;
  while (end < lines.length && !/^[A-Z][A-Z &/-]{3,}$/.test(lines[end].trim())) end++;
  const spellOut = /\b(?:bachelor|master)(?:'s|’s)?\s+degree\b/i.test(posting);
  const section = lines.slice(start, end).join('\n');
  const replaced = spellOut
    ? section
      .replace(/\b(?:Master\s+of\s+Science|M\.?Sc\.?)(?:\s*\(MSc\))?\s*(?:in\s*)?/gi, 'Master of Science (MSc) in ')
      .replace(/\b(?:Bachelor\s+of\s+Science|B\.?Sc\.?)(?:\s*\(BSc\))?\s*(?:in\s*)?/gi, 'Bachelor of Science (BSc) in ')
    : section
      .replace(/\bMaster\s+of\s+Science(?:\s*\(MSc\))?(?:\s+in)?\b/gi, 'MSc')
      .replace(/\bBachelor\s+of\s+Science(?:\s*\(BSc\))?(?:\s+in)?\b/gi, 'BSc')
      .replace(/\bM\.?Sc\.?(?:\s+in)?\b/gi, 'MSc')
      .replace(/\bB\.?Sc\.?(?:\s+in)?\b/gi, 'BSc');
  return [...lines.slice(0, start), ...replaced.split('\n'), ...lines.slice(end)].join('\n');
}

export type JobProofKind = 'finance' | 'security' | 'platform' | 'data' | 'ai' | 'product' | 'architecture' | 'backend';
export interface JobProof {
  kind: JobProofKind;
  role: RegExp;
  proof: RegExp;
  label?: string;
}
export const JOB_PROOF: JobProof[] = [
  { kind: 'finance', label: 'credit risk and regulatory reporting', role: /\btreasur|\bfinanc|\baccount(?:ant|ing)\b|\bcontroller\b|\bfp&a\b|\bcredit\b|\brisk (?:analyst|manager|management)\b|\bpayments?\b|\bliquidity\b/i, proof: /credit risk|exposure|lending|loan|\bfinance\b|financial (?:risk|reporting|close|statements?|controls?)|regulatory|ifrs|anti-money|\baml\b|reconcil|ledger|\bcash\b|liquidity|payment|treasury|risk committee|submissions?/i },
  { kind: 'security', role: /\bsecurity|infosec|soc\b|threat|vulnerab/i, proof: /on-?call|incident|security|vulnerab|access control|encryption|iso 27001|audit|threat|siem|segmentation|credential/i },
  { kind: 'platform', role: /\b(?:sre|reliability|platform|devops|infrastructure)\b/i, proof: /on-?call|incident|reliab|monitor|alert|kubernetes|terraform|helm|deploy|ci\/cd|developer productivity/i },
  { kind: 'data', role: /\bdata (?:engineer|platform)|analytics engineer/i, proof: /pipeline|spark|airflow|warehouse|sql|dbt|etl/i },
  { kind: 'ai', role: /\b(?:machine learning|ml|ai|nlp)\b|data scien|applied scien/i, proof: /model|pytorch|tensorflow|ranking|training|inference|llm|natural language|speech|nltk|dementia/i },
  { kind: 'product', role: /product (?:manager|owner|lead)/i, proof: /roadmap|requirements|acceptance criteria|shipped|launch|clinician|customer|stakeholder/i },
  { kind: 'architecture', role: /architect/i, proof: /architect|migration|microservices|eks|aws|client|ci\/cd|deployment/i },
  { kind: 'backend', role: /\b(?:software|backend|back[- ]end|full[- ]?stack|java|python|application) (?:engineer|developer)|\bdeveloper\b/i, proof: /backend|back-end|\bapis?\b|\brest\b|\bjava\b|python|c\+\+|microservices?|requests|latency|response times|github actions|ci\/cd|build pipeline|code review|(?:automated|unit|integration|end-to-end) test|test coverage|pytest|deploy|terraform|infrastructure as code|helm/i },
];
export function jobProofFor(title: string, posting = ''): JobProof[] {
  const direct = JOB_PROOF.filter((item) => item.role.test(title));
  return direct.length ? direct : JOB_PROOF.filter((item) => item.role.test(String(posting || '').slice(0, 3000)));
}

/** Depth is measured before export caps remove lower-priority evidence. */
export function bulletTailoringDepth(cv: string, roles: Array<{ bullets?: unknown; description?: unknown }>): { bullets_total: number; bullets_unchanged: number; bullets_reworded: number } {
  const normal = (value: unknown) => String(value || '').replace(/^\s*[-•*]\s+/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const source = new Set(roles.flatMap((role) => Array.isArray(role?.bullets) ? role.bullets : String(role?.description || '').split('\n')).map(normal).filter(Boolean));
  const bullets = String(cv || '').split('\n').filter((line) => /^\s*[-•*]\s+/.test(line)).map(normal).filter(Boolean);
  const unchanged = bullets.filter((bullet) => source.has(bullet)).length;
  return { bullets_total: bullets.length, bullets_unchanged: unchanged, bullets_reworded: bullets.length - unchanged };
}

/** 5/4/4/3 by newest role, ranked for this posting. Sole requirement evidence survives. */
export function limitCvBullets(cv: string, requirements: string[], targetTitle = '', alwaysKeep: string[] = [], keepAll = false): { cv: string; notes: string[] } {
  // 18 Dec fifth follow-up: a bullet named here (the summary's proof) is kept
  // whatever the cap ranks it.
  const pinned = new Set(alwaysKeep.map((b) => String(b || '').replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean));
  const lines = cv.split('\n');
  const start = lines.findIndex((line) => /^PROFESSIONAL EXPERIENCE$/i.test(line.trim()));
  if (start < 0) return { cv, notes: [] };
  let end = start + 1;
  while (end < lines.length && !/^(?:TECHNICAL SKILLS|PROJECTS|CERTIFICATIONS|EDUCATION|LANGUAGES)$/.test(lines[end].trim())) end++;
  const blocks: number[][] = [];
  let indices: number[] = [];
  for (let i = start + 1; i < end; i++) {
    if (/^\s*[-•*]\s+/.test(lines[i])) indices.push(i);
    else if (lines[i].trim() && indices.length) { blocks.push(indices); indices = []; }
  }
  if (indices.length) blocks.push(indices);
  const all = blocks.flat();
  const notes: string[] = [];
  const replacements = new Map<number, string[]>();
  const proof = jobProofFor(targetTitle);
  blocks.forEach((block, role) => {
    // The word limit decides what goes, not a count per role (26 Dec 2026:
    // 5/4/4/3/3 printed 19 of 27 bullets on a CV that had room for all).
    const cap = keepAll ? block.length : [5, 4, 4, 3][role] ?? 3;
    const score = (index: number) => {
      const text = lines[index];
      const asked = requirements.filter((term) => whole(text, term)).length;
      const finance = proof.some((item) => item.kind === 'finance');
      const family = finance && /credit risk/i.test(text) ? 1000 : finance && /IFRS 9/i.test(text) ? 900 : finance && /regulatory/i.test(text) ? 800 : 0;
      return family + asked * 20 + (proof.some((item) => item.proof.test(text)) ? 8 : 0);
    };
    const ranked = [...block].sort((a, b) => score(b) - score(a) || a - b);
    const keep = new Set(block.filter((index) => requirements.some((term) => whole(lines[index], term) && all.filter((j) => whole(lines[j], term)).length === 1)));
    // The pinned bullet takes one of the role's places rather than adding one.
    const pin = block.filter((index) => pinned.has(lines[index].replace(/^\s*[-•*]\s+/, '').trim()));
    pin.forEach((i) => keep.add(i));
    for (const i of ranked) if (keep.size < cap) keep.add(i);
    const ordered = ranked.filter((i) => keep.has(i));
    if (ordered.length > cap) notes.push(`Role ${role + 1} retains ${ordered.length} bullets to preserve sole requirement evidence.`);
    replacements.set(block[0], ordered.map((i) => lines[i]));
  });
  const skip = new Set(blocks.flat().filter((i) => !replacements.has(i)));
  const output: string[] = [];
  lines.forEach((line, index) => {
    if (replacements.has(index)) output.push(...(replacements.get(index) || []));
    else if (!skip.has(index)) output.push(line);
  });
  return { cv: output.join('\n'), notes };
}
