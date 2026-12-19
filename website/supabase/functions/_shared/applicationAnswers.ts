export interface ApplicationQuestion { id: string; label: string; type?: string; options?: string[] }
export interface AnswerContext { country?: string; company?: string; now?: Date }
const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const aliases: Record<string, string> = { ireland: 'Ireland', irish: 'Ireland', ie: 'Ireland', nigeria: 'Nigeria', nigerian: 'Nigeria', ng: 'Nigeria', 'united states': 'United States', usa: 'United States', us: 'United States', american: 'United States', 'united kingdom': 'United Kingdom', uk: 'United Kingdom', british: 'United Kingdom', germany: 'Germany', german: 'Germany', france: 'France', french: 'France', canada: 'Canada', canadian: 'Canada', india: 'India', indian: 'India', cuba: 'Cuba', iran: 'Iran', 'north korea': 'North Korea', syria: 'Syria', crimea: 'Crimea' };
/** A form's choice that declines to answer a demographic question. */
export const DECLINE_CHOICE = /^(?:(?:i\s+)?(?:decline|prefer not|do not wish|don[’']?t wish|do not want|choose not|would rather not)\b.*|(?:i\s+)?prefer not to (?:say|answer|disclose|self[- ]identify).*)$/i;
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

/** Facts always come from the saved profile. Unknown facts and unmatched choices stay blank. */
export function profileAnswer(q: ApplicationQuestion, p: Record<string, any>, ctx: AnswerContext = {}): string | null {
  const label = norm(q.label), choices = q.options;
  if (secretQuestion(q.label)) return null;
  const chosen = (value: unknown) => value === null || value === undefined || value === '' ? null : option(String(value), choices);
  const boolean = (value: unknown) => typeof value === 'boolean' ? chosen(value ? 'Yes' : 'No') : null;
  const history = Array.isArray(p.professional_experience) ? p.professional_experience : [];
  const home = answerCountry(p.country), citizen = answerCountry(p.citizenship);
  const jobCountry = answerCountry(ctx.country);
  const askedCountry = answerCountry(q.label) || jobCountry;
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
    if (!citizen || !home) return null;
    return chosen(['Cuba','Iran','North Korea','Syria','Crimea'].some((c) => c === citizen || c === home) ? 'Yes' : 'No');
  }
  if (/employee of|employed by|worked for|worked at/.test(label)) {
    const firm = q.label.match(/(?:employee of|employed by|worked for|worked at)\s+(.+?)(?:[?.]|$)/i)?.[1];
    if (!firm || !history.length) return null;
    return chosen(history.some((r: any) => norm(firm).includes(norm(r.company)) && norm(r.company).length > 2) ? 'Yes' : 'No');
  }
  if (/authori[sz]ed.*work|right to work|legally.*work|sponsor|work authori[sz]ation/.test(label)) {
    if (!askedCountry) return null;
    const countries = [...(p.authorized_countries || []), ...(p.work_authorized_countries || [])].map(answerCountry).filter(Boolean);
    if (!countries.length && citizen !== askedCountry) return null;
    const authorised = countries.includes(askedCountry) || citizen === askedCountry;
    const requires = /(?:require|need|requirement).*sponsor/.test(label) && !/without.*sponsor/.test(label);
    return chosen((requires ? !authorised : authorised) ? 'Yes' : 'No');
  }
  if (/tax residen/.test(label)) return home && askedCountry ? chosen(home === askedCountry ? 'Yes' : 'No') : null;
  if (/citizenship status|citizen/.test(label)) {
    if (!citizen) return null;
    const matching = choices?.find((item) => /^citizen\s*\(/i.test(item.trim()) && answerCountry(item) === citizen);
    if (matching) return matching;
    if (choices?.length) {
      const eu = ['Ireland','Germany','France','Italy','Spain','Netherlands','Portugal','Poland'].includes(citizen);
      return choices.find((item) => norm(item) === (eu ? 'eu citizen' : 'non eu citizen')) || null;
    }
    return `Citizen (${citizen})`;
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