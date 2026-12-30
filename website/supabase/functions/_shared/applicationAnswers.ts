export interface ApplicationQuestion { id: string; label: string; type?: string; options?: string[] }
export interface AnswerContext { country?: string; company?: string; now?: Date }
const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const aliases: Record<string, string> = { 'northern ireland': 'United Kingdom', ireland: 'Ireland', irish: 'Ireland', ie: 'Ireland', nigeria: 'Nigeria', nigerian: 'Nigeria', ng: 'Nigeria', 'united states': 'United States', usa: 'United States', us: 'United States', 'u s': 'United States', 'u s a': 'United States', 'united states of america': 'United States', american: 'United States', 'united kingdom': 'United Kingdom', uk: 'United Kingdom', 'u k': 'United Kingdom', gb: 'United Kingdom', 'great britain': 'United Kingdom', britain: 'United Kingdom', british: 'United Kingdom', germany: 'Germany', german: 'Germany', france: 'France', french: 'France', canada: 'Canada', canadian: 'Canada', india: 'India', indian: 'India', cuba: 'Cuba', iran: 'Iran', 'north korea': 'North Korea', syria: 'Syria', crimea: 'Crimea', 'austria': 'Austria', 'austrian': 'Austria', 'belgium': 'Belgium', 'belgian': 'Belgium', 'bulgaria': 'Bulgaria', 'bulgarian': 'Bulgaria', 'croatia': 'Croatia', 'croatian': 'Croatia', 'cyprus': 'Cyprus', 'cypriot': 'Cyprus', 'czechia': 'Czechia', 'czech': 'Czechia', 'czech republic': 'Czechia', 'denmark': 'Denmark', 'danish': 'Denmark', 'estonia': 'Estonia', 'estonian': 'Estonia', 'finland': 'Finland', 'finnish': 'Finland', 'greece': 'Greece', 'greek': 'Greece', 'hungary': 'Hungary', 'hungarian': 'Hungary', 'italy': 'Italy', 'italian': 'Italy', 'latvia': 'Latvia', 'latvian': 'Latvia', 'lithuania': 'Lithuania', 'lithuanian': 'Lithuania', 'luxembourg': 'Luxembourg', 'luxembourgish': 'Luxembourg', 'malta': 'Malta', 'maltese': 'Malta', 'netherlands': 'Netherlands', 'dutch': 'Netherlands', 'holland': 'Netherlands', 'poland': 'Poland', 'polish': 'Poland', 'portugal': 'Portugal', 'portuguese': 'Portugal', 'romania': 'Romania', 'romanian': 'Romania', 'slovakia': 'Slovakia', 'slovak': 'Slovakia', 'slovenia': 'Slovenia', 'slovenian': 'Slovenia', 'spain': 'Spain', 'spanish': 'Spain', 'sweden': 'Sweden', 'swedish': 'Sweden', 'switzerland': 'Switzerland', 'swiss': 'Switzerland', 'norway': 'Norway', 'norwegian': 'Norway', 'iceland': 'Iceland', 'icelandic': 'Iceland', 'liechtenstein': 'Liechtenstein' };
/** A form's choice that declines to answer a demographic question. */
export const DECLINE_CHOICE = /^(?:(?:i\s+)?(?:decline|prefer not|do not wish|don[’']?t wish|do not want|choose not|would rather not)\b.*|(?:i\s+)?prefer not to (?:say|answer|disclose|self[- ]identify).*)$/i;
const EU_STATES = ['Austria','Belgium','Bulgaria','Croatia','Cyprus','Czechia','Denmark','Estonia','Finland','France','Germany','Greece','Hungary','Ireland','Italy','Latvia','Lithuania','Luxembourg','Malta','Netherlands','Poland','Portugal','Romania','Slovakia','Slovenia','Spain','Sweden'];
// Where an EU citizen works without a visa or sponsorship: the EU, the EEA and Switzerland.
const FREE_MOVEMENT = [...EU_STATES, 'Iceland', 'Liechtenstein', 'Norway', 'Switzerland'];
const EMBARGOED = ['Cuba','Iran','North Korea','Syria','Crimea'];
const DEMONYM: Record<string, string> = { Ireland: 'Irish', 'United Kingdom': 'British', 'United States': 'US', Nigeria: 'Nigerian', Germany: 'German', France: 'French', Canada: 'Canadian', India: 'Indian' };
const withThe = (c: string) => /^United /.test(c) ? `the ${c}` : c;
/** EU citizenships first, then the United Kingdom, the United States, then the rest. */
const byOrder = (held: string[]) => [...held].sort((a, b) => rank(a) - rank(b));
const rank = (c: string) => EU_STATES.includes(c) ? 0 : c === 'United Kingdom' ? 1 : c === 'United States' ? 2 : 3;
const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
/** Every citizenship the saved profile holds: the citizenship field, then learned_preferences.citizenships. */
export function heldCitizenships(p: Record<string, any>): string[] {
  const learned = Array.isArray(p?.learned_preferences?.citizenships) ? p.learned_preferences.citizenships : [];
  const own = Array.isArray(p?.citizenships) ? p.citizenships : [];
  const raw = [...String(p?.citizenship || '').split(/,|\/|;|&|\band\b|\bplus\b/i), ...learned, ...own];
  return [...new Set(raw.map(answerCountry).filter(Boolean))];
}
/** Free-text answer to "In what countries do you have the right to work?". */
export function rightToWorkCountries(held: string[]): string | null {
  if (!held.length) return null;
  const eu = held.filter((c) => EU_STATES.includes(c));
  const rest = byOrder(held).filter((c) => !EU_STATES.includes(c));
  const places = [...(eu.length ? [`${list(eu)} and all EU/EEA member states`] : []), ...rest.map(withThe)];
  const who = [...eu, ...rest].map((c) => DEMONYM[c] || c);
  return `${list(places)} (${list(who)} citizen)`;
}
export function answerCountry(raw: unknown): string {
  const text = norm(raw).replace(/\b(?:citizen|citizenship|resident|permanent)\b/g, '').trim();
  return aliases[text] || Object.entries(aliases).find(([key]) => new RegExp(`\\b${key}\\b`).test(text))?.[1] || '';
}
export function profileIdentityQuestion(label: string): boolean {
  return /^(?:(?:your|candidate|applicant|contact|personal)\s+)?(?:(?:first|last|middle|full|given|family)\s+)?name\b|\b(?:email(?: address)?|phone(?: number)?|mobile(?: number)?|postcode|postal code|zip code|eircode|street address|home address|city|county|state\/province)\b/i.test(label.trim());
}
export function secretQuestion(label: string, answer = ''): boolean {
  const text = norm(label);
  return /\b(?:password|passcode|passphrase|pin|cvv|cvc|security code|card number|iban|bic|swift code|sort code|routing number|account number|ssn|social security number|pps|ppsn|national insurance|national id|tax id|passport number|driving licence number|driver license number)\b/.test(text)
    || /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(answer.replace(/[\s-]/g, ''))
    || /^\d{13,19}$/.test(answer.replace(/[\s-]/g, ''));
}

function option(answer: string, choices?: string[]): string | null {
  if (!choices?.length) return answer;
  const exact = choices.find((item) => norm(item) === norm(answer));
  if (exact) return exact;
  if (/^(Yes|No)$/i.test(answer)) return choices.find((item) => new RegExp(`^${answer}(?:[ ,.-]|$)`, 'i').test(item.trim())) || null;
  return null;
}

// Your own answer, 29 Dec 2026: you are not bound by any confidentiality, patent, non-compete or
// similar agreement. 'held' = the question asks whether you are bound by one, 'free' = whether you
// are free of them, '' = anything else (being asked to SIGN one is another question).
export function agreementAsks(question: string): "held" | "free" | "" {
  const q = String(question || '').toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9?]+/g, ' ').trim();
  if (!q || /^if\b/.test(q)) return '';
  const strong = /\bnon ?(compet\w*|solicit\w*)\b|\brestrictive covenants?\b|\bgarden leave\b|\bpost ?employment (restriction|obligation|covenant)s?\b/.test(q);
  const paper = /\b(agreements?|clauses?|covenants?|undertakings?|obligations?|contracts?|restrictions?|ndas?)\b/.test(q);
  const topic = /\b(ndas?|non ?disclosure|confidentiality|secrecy|trade secrets?|patents?|inventions?|intellectual property)\b/.test(q);
  const limits = paper && /\b((current|former|previous|past|prior|another|other|any|third) (or (current|former|previous|past|prior) )?(employers?|compan(y|ies)|organi[sz]ations?|part(y|ies)))\b/.test(q) &&
    /\b(restrict|prevent|limit|prohibit|impair|interfere|affect|conflict)(s|ed|ing)?\b/.test(q);
  if (!strong && !(topic && paper) && !limits) return '';
  if (/\b(sponsor\w*|visas?|work permit|right to work|authori[sz]\w*|experience|experienced|familiar\w*|knowledge|relatives?|holidays?|vacations?|exclude|prior inventions?)\b/.test(q)) return '';
  if (/\b(free (from|of)|not (currently |presently )?(bound|subject|(a )?party|restricted|under)|do not have any)\b/.test(q)) return /\bor (are |am )?not\b/.test(q) ? '' : 'free';
  if (/\b(willing|willingness|prepared|happy|comfortable|agree|consent|acknowledge|understand|have (you )?read|accept|able to sign|required to sign|sign (a|an|our|the|this))\b|^(would|will|can|could) you\b/.test(q)) return '';
  return /\b(bound|subject to|part(y|ies) to|signed|agreed to|entered into|under|restricted|restrict you|have|hold|covered by|obligated|obliged)\b/.test(q) ? 'held' : '';
}

/** Facts always come from the saved profile. Unknown facts and unmatched choices stay blank. */
export function profileAnswer(q: ApplicationQuestion, p: Record<string, any>, ctx: AnswerContext = {}): string | null {
  const label = norm(q.label), choices = q.options;
  if (secretQuestion(q.label)) return null;
  const chosen = (value: unknown) => value === null || value === undefined || value === '' ? null : option(String(value), choices);
  const bound = agreementAsks(q.label);
  if (bound) return chosen(bound === 'held' ? 'No' : 'Yes');
  const boolean = (value: unknown) => typeof value === 'boolean' ? chosen(value ? 'Yes' : 'No') : null;
  const history = Array.isArray(p.professional_experience) ? p.professional_experience : [];
  const held = heldCitizenships(p);
  const home = answerCountry(p.country), citizen = held[0] || '';
  const euCitizen = held.some((c) => EU_STATES.includes(c)) || /\b(?:eu|european union)\b/.test(norm(p.citizenship));
  const yesNo = !choices?.length || !!option('Yes', choices);
  // A status list ("British citizen", "Irish citizen", "U.S. Citizen/Permanent Resident"):
  // the job's country when held, else the EU one, else any other held country.
  const statusChoice = (): string | null => {
    if (!choices?.length || !held.length) return null;
    const targets = [...new Set([...(held.includes(jobCountry) ? [jobCountry] : []), ...held.filter((c) => EU_STATES.includes(c)), ...held])];
    for (const target of targets) {
      const bracket = choices.find((item) => /^citizen\s*\(/i.test(item.trim()) && answerCountry(item) === target);
      if (bracket) return bracket;
      const named = choices.find((item) => !/\bnon\b|\bnot\b|visa|require|sponsor/i.test(item) && answerCountry(item) === target);
      if (named) return named;
    }
    return choices.find((item) => norm(item) === (euCitizen ? 'eu citizen' : 'non eu citizen')) || null;
  };
  const jobCountry = answerCountry(ctx.country);
  // "work with us" is not the United States.
  const askedCountry = answerCountry(q.label.replace(/(?<!\bthe )\bus\b/g, ' ')) || jobCountry;
  if (profileIdentityQuestion(q.label)) {
    if (/first|given/.test(label)) return chosen(p.first_name);
    if (/last|family|surname/.test(label)) return chosen(p.last_name);
    if (/middle/.test(label)) return chosen(p.middle_name);
    if (/email/.test(label)) return chosen(p.email);
    if (/phone|mobile/.test(label)) return chosen(p.phone);
    if (/postcode|postal|zip|eircode/.test(label)) return chosen(p.zip_code);
    if (/city/.test(label)) return chosen(p.city);
    if (/county|state|province/.test(label)) return chosen(p.state);
    if (/address/.test(label)) return chosen(p.address);
    return chosen([p.first_name, p.last_name].filter(Boolean).join(' '));
  }
  if (/job alerts?|marketing|updates about new job opportunities|subscribe|new job opportunities/.test(label)) return chosen('No');
  if (/keep|retain/.test(label) && /application|future roles|future opportunit/.test(label)) return chosen('Yes');
  if (/screenshot|verification consent/.test(label)) return chosen('I Agree');
  if (/preferred contact|contact method/.test(label)) return chosen('Email');
  if (/non compete|agreement.*restrict|restrict.*ability.*work/.test(label)) return chosen('No');
  if (/reseller|personnel.*on site|staff.*on site|employer.*relationship|relationship.*employer/.test(label)) {
    const current = history.find((r: any) => !r.endDate || /present|current/i.test(r.endDate)) || history[0];
    if (!current) return null;
    const company = norm(ctx.company);
    const explicit = company && norm(JSON.stringify(current)).includes(company) && /reseller|personnel|on site|partnership|relationship/.test(norm(JSON.stringify(current)));
    return chosen(explicit ? 'Yes' : 'No');
  }
  if (/recent graduate|graduated.*(?:last|within)|graduate.*less than/.test(label)) {
    const ends = (p.education || []).map((e: any) => String(e.end_year || e.endDate || e.end_date || e.graduation_year || '').match(/(?:19|20)\d{2}/g)?.pop()).filter(Boolean).map(Number);
    if (!ends.length) return null;
    const threshold = Number(label.match(/(?:less than|within|last|under)\s+(\d+)/)?.[1] || 2);
    const elapsed = (ctx.now || new Date()).getUTCFullYear() - Math.max(...ends);
    // The completion month is unknown: do not decide at the boundary year.
    if (elapsed === threshold) return null;
    return chosen(elapsed < threshold ? 'Yes' : 'No');
  }
  if (/export control|citizen or resident of.*(?:cuba|iran|north korea|syria|crimea)/.test(label)) {
    if (!held.length || !home) return null;
    return chosen([...held, home].some((c) => EMBARGOED.includes(c)) ? 'Yes' : 'No');
  }
  if (/employee of|employed by|worked for|worked at/.test(label)) {
    const firm = q.label.match(/(?:employee of|employed by|worked for|worked at)\s+(.+?)(?:[?.]|$)/i)?.[1];
    if (!firm || !history.length) return null;
    return chosen(history.some((r: any) => norm(firm).includes(norm(r.company)) && norm(r.company).length > 2) ? 'Yes' : 'No');
  }
  if (/authori[sz]ed.*work|right to work|legally.*work|sponsor|work authori[sz]ation|\b(?:require|need)\b.*\b(?:visa|work permit)\b/.test(label)) {
    if (!choices?.length && /(?:what|which|list)\b.*countr|countries/.test(label)) return rightToWorkCountries(held);
    if (!yesNo) return statusChoice();
    if (!askedCountry) return null;
    const countries = [...(p.authorized_countries || []), ...(p.work_authorized_countries || [])].map(answerCountry).filter(Boolean);
    const free = FREE_MOVEMENT.includes(askedCountry) && euCitizen;
    if (!countries.length && !held.includes(askedCountry) && !free) return null;
    const authorised = countries.includes(askedCountry) || held.includes(askedCountry) || free;
    const requires = /(?:require|need|requirement).*(?:sponsor|visa|work permit)/.test(label) && !/without.*(?:sponsor|visa|work permit)|\bnot (?:require|need)\b/.test(label);
    return chosen((requires ? !authorised : authorised) ? 'Yes' : 'No');
  }
  if (/tax residen/.test(label)) return home && askedCountry ? chosen(home === askedCountry ? 'Yes' : 'No') : null;
  if (/citizen|nationalit|national\b|passport/.test(label)) {
    if (!held.length) return euCitizen && choices?.length ? choices.find((item) => norm(item) === 'eu citizen') || null : null;
    const asked = label.replace(/^if you answered\b.*?\b(?:yes|no)\b\s*/, '');
    // "Dual / more than one / additional citizenship?"
    if (/\bdual\b|more than one|two or more|multiple|additional|second|other (?:citizenship|nationalit)/.test(asked)) {
      const na = /additional/.test(asked) ? choices?.find((item) => /^(?:n\s*\/?\s*a|not applicable)\b/i.test(item.trim())) : undefined;
      return na || chosen(held.length > 1 ? 'Yes' : 'No');
    }
    // "Are you a British / UK or Irish / EU citizen?", "Do you hold a US passport?"
    if (yesNo && choices?.length !== 0) {
      const claims = [asked.match(/(?:are you|do you (?:hold|have)|is your)\s+(?:an?\s+|the\s+)?(.{1,60}?)\s+(?:citizen|national|passport|citizenship|nationality)\b/)?.[1],
        asked.match(/(?:citizen|national)s?(?:\s+or\s+(?:a\s+)?(?:lawful\s+)?(?:permanent\s+)?resident)?\s+of\s+(?:the\s+)?(.{1,60}?)(?:\s+or any\b|$)/)?.[1]];
      for (const claim of claims) {
        const parts = String(claim || '').split(/\s+or\s+|\s+and\s+/);
        const eu = parts.some((x) => /\b(?:eu|eea|european union)\b/.test(x));
        const named = parts.map(answerCountry).filter(Boolean);
        if (!named.length && !eu) continue;
        return chosen(named.some((c) => held.includes(c)) || (eu && euCitizen) ? 'Yes' : 'No');
      }
    }
    if (choices?.length) return statusChoice();
    return held.length > 1 ? `${list(byOrder(held).map((c) => DEMONYM[c] || c))} citizen` : `Citizen (${citizen})`;
  }
  // Race, ethnicity and Hispanic/Latino always take the form's decline option,
  // whatever the profile's Race/Ethnicity field says (owner's rule, 18 Dec
  // seventh follow-up); null when the form offers none. Gender stays his own.
  if (/ethnic|race|hispanic|latin[oax]\b/.test(label)) {
    return choices?.find((item) => DECLINE_CHOICE.test(String(item).trim())) || null;
  }
  const fields: Array<[RegExp, string]> = [[/willing.*relocat/, 'willing_to_relocate'], [/willing.*travel/, 'willing_to_travel'], [/driv.*licen[cs]e/, 'driving_license'], [/accommodation/, 'needs_accommodation'], [/veteran/, 'veteran_status'], [/criminal record/, 'criminal_record'], [/over 18|at least 18/, 'over_18'], [/disability/, 'disability']];
  for (const [pattern, field] of fields) if (pattern.test(label)) return boolean(p[field]);
  if (/how.*hear|where.*find.*job/.test(label)) return chosen(p.how_heard);
  if (/notice period/.test(label)) return chosen(p.notice_period);
  if (/expected salary|salary expectation/.test(label)) return chosen(p.expected_salary);
  if (/country/.test(label)) return chosen(home);
  if (/gender/.test(label)) return chosen(p.gender);
  return null;
}