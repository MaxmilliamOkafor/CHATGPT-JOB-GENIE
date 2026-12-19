/**
 * Employer names and job titles on saved jobs (19 December).
 *
 * Saved jobs arrive from several writers, and some carry text that is not a
 * name at all: a Workday legal-entity code before the employer ("441 SFDC
 * Ireland"), a web address ("Https://workday"), a board slug
 * ("Precisionmedicinegroup"), a LinkedIn job id ("Cloudflare 4310719234"), or
 * the title of a bot-check or error page ("Just a moment..."). These pure
 * helpers say what the row should hold. They never invent an employer: a name
 * comes from the row, from the board itself (through `boardName`) or, last,
 * from the board's own address.
 */

import { CITY_COUNTRY, COUNTRY_ALIASES } from './jobPlace.ts';

const squash = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const keyOf = (value: string) => value.toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');

// ---------------------------------------------------------------- boards

export interface Board {
  provider: string;
  token: string;
}

/** Boards whose own API gives the employer's real name. */
export const NAMED_BOARD_PROVIDERS = ['smartrecruiters', 'greenhouse', 'workable'];

const RESERVED_TOKENS = new Set(['embed', 'api', 'j', 'jobs', 'job', 'company', 'view', 'search', 'www', 'careers']);

/** The career board a posting address belongs to, or null when it names none. */
export function boardOf(url: string | null | undefined): Board | null {
  const u = squash(url);
  if (!u) return null;
  let host = '';
  let path = '';
  let query = '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    host = parsed.hostname.toLowerCase();
    path = parsed.pathname;
    query = parsed.search;
  } catch {
    return null;
  }
  const first = decodeURIComponent((path.split('/').filter(Boolean)[0] ?? '').trim());
  const board = (provider: string, token: string): Board | null =>
    token && !RESERVED_TOKENS.has(token.toLowerCase()) ? { provider, token } : null;

  let m: RegExpMatchArray | null;
  if ((m = host.match(/^([^.]+)\.wd\d+\.myworkdayjobs\.com$/))) return board('workday', m[1]);
  if (/^(?:jobs|careers)\.smartrecruiters\.com$/.test(host)) return board('smartrecruiters', first);
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host)) {
    if (first.toLowerCase() === 'embed') {
      const forToken = new URLSearchParams(query).get('for') ?? '';
      return board('greenhouse', forToken);
    }
    return board('greenhouse', first);
  }
  if (host === 'apply.workable.com') return board('workable', first);
  if ((m = host.match(/^([^.]+)\.workable\.com$/)) && !['jobs', 'www', 'apply', 'help'].includes(m[1])) {
    return board('workable', m[1]);
  }
  if ((m = host.match(/^([^.]+)\.teamtailor\.com$/)) && !['www', 'support', 'app'].includes(m[1])) {
    return board('teamtailor', m[1]);
  }
  if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') return board('lever', first);
  if (host === 'jobs.ashbyhq.com') return board('ashby', first);
  // "uscareers-nyu.icims.com": the employer is the last part.
  if ((m = host.match(/^([^.]+)\.icims\.com$/)) && m[1] !== 'www') {
    const last = m[1].split('-').pop() ?? '';
    return last.length >= 4 ? board('icims', last) : null;
  }
  if ((m = host.match(/^([^.]+)\.bamboohr\.com$/)) && m[1] !== 'www') return board('bamboohr', m[1]);
  if ((m = host.match(/^([^.]+)\.recruitee\.com$/)) && m[1] !== 'www') return board('recruitee', m[1]);
  return null;
}

const SMALL_WORDS = new Set(['and', 'of', 'the', 'for', 'de', 'la', 'du', 'van', 'von', 'und']);

/**
 * "ai-robot-association" reads "Ai Robot Association" and "PaloAltoNetworks2"
 * reads "Palo Alto Networks": the last resort, when the board gives no name.
 */
export function slugName(token: string): string {
  let text = squash(token);
  try {
    text = decodeURIComponent(text);
  } catch { /* keep as written */ }
  const words = text
    .replace(/[-_+.]+/g, ' ')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .replace(/(\p{Ll})(\d)$/u, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  // A board adds one digit to a name that was already taken ("PaloAltoNetworks2").
  // Otherwise the digit stays where the board wrote it ("Version1", "F5").
  if (/^\d$/.test(words[words.length - 1] ?? '')) {
    const digit = words.pop() as string;
    if (words.length < 2 && words.length > 0) words[words.length - 1] += digit;
  }
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      if (/^\p{Lu}{2,}$/u.test(w)) return w;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/** jobs.workable.com/company/<id>/jobs-at-<employer> names the employer in words. */
function workableListingEmployer(url: string): string {
  const m = squash(url).match(/jobs\.workable\.com\/company\/[^/]+\/jobs-at-([^/?#]+)/i);
  return m ? slugName(m[1]) : '';
}

/** linkedin.com/jobs/view/<role>-at-<employer>-<id> names the employer in words. */
export function linkedInEmployer(url: string | null | undefined): string {
  const u = squash(url);
  if (!/linkedin\.com\/jobs\/view\//i.test(u)) return '';
  const tail = (u.split(/[?#]/)[0].split('/jobs/view/')[1] ?? '').replace(/\/+$/, '');
  const at = tail.toLowerCase().lastIndexOf('-at-');
  if (at < 0) return '';
  const slug = tail.slice(at + 4).replace(/-\d{4,}$/, '');
  return /[a-z]/i.test(slug) ? slugName(slug) : '';
}

// ---------------------------------------------------------------- companies

const PLACEHOLDER_COMPANY = /^(?:unknown(?:\s+(?:company|employer))?|n\/?a|none|null|undefined|company|-+)?$/i;
const ADDRESS_COMPANY = /^(?:https?:\/\/|www\.)/i;
const LETTER_CODE = /^[A-Z]{2,4}\d{2,6}\s+(?=\S)/;
const DIGIT_CODE = /^\d{3,7}\s+(?=\p{L})/u;
const TRAILING_ID = /\s+\d{6,}$/;

/** What a row holds when nothing names its employer. */
export const UNKNOWN_COMPANY = 'Unknown Company';

export function isPlaceholderCompany(name: string | null | undefined): boolean {
  return PLACEHOLDER_COMPANY.test(squash(name));
}

/** "Https://workday" and "Www.acme": an address where the employer should be. */
export function isAddressCompany(name: string | null | undefined): boolean {
  return ADDRESS_COMPANY.test(squash(name));
}

/** One word with no inner capital or punctuation: how a board slug reads. */
function looksLikeSlug(name: string): boolean {
  return /^[\p{L}][\p{Ll}\p{N}]{3,}$/u.test(name);
}

const isCountry = (value: string) => Boolean(COUNTRY_ALIASES[value.toLowerCase().replace(/\.$/, '')]);

export interface NameContext {
  url?: string | null;
  platform?: string | null;
  /** The employer's own name for a board, when it is known (cached from the board). */
  boardName?: (board: Board) => string | null | undefined;
}

/**
 * The company a row should hold.
 * - a leading Workday legal-entity code goes ("441 SFDC Ireland", "DEU15 Carrier
 *   Klimatechnik GmbH"), then a leading "<Country> - ";
 * - a trailing job id of six or more digits goes ("Cloudflare 4310719234");
 * - an address, a placeholder or the board's slug is replaced by the board's
 *   own name, and only by the slug in words when the board gives none.
 */
export function cleanCompanyName(raw: string | null | undefined, ctx: NameContext = {}): string {
  let name = squash(raw);
  if (/%[0-9a-f]{2}/i.test(name)) {
    try {
      name = squash(decodeURIComponent(name));
    } catch { /* keep as written */ }
  }
  const url = squash(ctx.url);
  const board = boardOf(url);
  const workday = board?.provider === 'workday' || /workday/i.test(squash(ctx.platform));

  name = name.replace(TRAILING_ID, '').trim();
  if (!isAddressCompany(name)) {
    const coded = name.replace(LETTER_CODE, '');
    if (coded !== name) name = coded.trim();
    else if (workday || /^\d{3,7}\s+[\p{L} .]+?\s+-\s+\S/u.test(name)) name = name.replace(DIGIT_CODE, '').trim();
    const lead = name.match(/^([\p{L} .]+?)\s+-\s+(\S.*)$/u);
    if (lead && isCountry(lead[1])) name = lead[2].trim();
  }

  const fromAddress = isAddressCompany(name) || isPlaceholderCompany(name);
  const isSlug = !fromAddress && board !== null && looksLikeSlug(name) && keyOf(name) === keyOf(board.token);
  if (!fromAddress && !isSlug) return name;

  const known = board ? squash(ctx.boardName?.(board)) : '';
  if (known) return known;
  // The board's own address keeps the word breaks its slug lost ("PaloAltoNetworks2").
  if (isSlug) return /\p{Ll}\p{Lu}|[-_]/u.test(board!.token) ? slugName(board!.token) : name;
  const listed = workableListingEmployer(url) || linkedInEmployer(url);
  if (listed) return listed;
  if (board) return slugName(board.token).replace(TRAILING_ID, '').trim() || UNKNOWN_COMPANY;
  return isAddressCompany(name) ? UNKNOWN_COMPANY : name;
}

// ---------------------------------------------------------------- titles

const PLACEHOLDER_TITLE = new RegExp(
  '^(?:' +
    [
      'just a moment',
      'one moment(?:,? please)?',
      'please wait',
      'loading',
      'redirecting',
      'error(?: \\d{3})?',
      '\\d{3}(?: error)?',
      '(?:\\d{3} )?(?:page )?not found',
      '(?:\\d{3} )?forbidden',
      'access denied',
      'attention required!?(?: \\| cloudflare)?',
      'checking your browser(?: before accessing.*)?',
      'verif(?:y|ying) (?:that )?you are (?:a )?human',
      'are you a (?:robot|human)\\??',
      'security check(?: required)?',
      'captcha',
      'robot check',
      'untitled(?: (?:role|job|position|page))?',
      'unknown(?: (?:role|job|position|title))?',
      'no title',
      'sign in',
      'log in',
      'n\\/?a',
    ].join('|') +
    ')[\\s.\u2026!]*$',
  'i',
);

/** A bot-check, error or placeholder page title: never a job title. */
export function isPlaceholderTitle(title: string | null | undefined): boolean {
  const t = squash(title);
  return !t || PLACEHOLDER_TITLE.test(t);
}

/** What a row holds while its posting has not given a real title; kept out of Top Matches. */
export const UNREAD_TITLE = 'Untitled role';

const NOT_A_JOB_HOST = /^(?:help|support|kb|docs|developer|developers|community|status)\./i;

/** A help-centre or documentation article is not a job. */
export function isNotAJobUrl(url: string | null | undefined): boolean {
  const u = squash(url);
  if (!u) return false;
  try {
    const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    if (NOT_A_JOB_HOST.test(parsed.hostname)) return true;
    return /^\/(?:hc|help-cent(?:er|re)|knowledge-?base)\//i.test(parsed.pathname);
  } catch {
    return false;
  }
}

const ROLE_WORD =
  /\b(?:trainee|engineer(?:ing)?|developer|manager|analyst|intern(?:ship)?|lead|specialist|designer|architect|consultant|javascript|java|python|react|testing|test|cloud|data|sales|production|development|charge|training)\b/i;

/** What follows the last " in " of a LinkedIn title: a place, unless it still reads as part of the role. */
function looksLikePlace(text: string): boolean {
  if (!text) return false;
  const parts = text.split(',').map((p) => p.trim().toLowerCase().replace(/\.$/, '')).filter(Boolean);
  if (parts.some((p) => CITY_COUNTRY[p] || COUNTRY_ALIASES[p])) return true;
  return text.split(/\s+/).length <= 5 && !ROLE_WORD.test(text) && /^\p{Lu}/u.test(text);
}

export interface HiringTitle {
  title: string;
  company: string;
  place: string;
}

/**
 * LinkedIn's page title, "<employer> hiring <role> in <place>", gives the role.
 * It is read that way only for a LinkedIn address or when the words before
 * "hiring" are the row's own company, so "We are hiring engineers" is untouched.
 */
export function unwrapHiringTitle(
  rawTitle: string | null | undefined,
  rawCompany: string | null | undefined = '',
  url: string | null | undefined = '',
): HiringTitle | null {
  const title = squash(rawTitle).replace(/\s*\|\s*LinkedIn\s*$/i, '');
  const m = title.match(/^(.{2,80}?)\s+hiring\s+(?!for\b)(.+)$/);
  if (!m) return null;
  const employer = m[1].trim();
  const linkedIn = /linkedin\.com\//i.test(squash(url));
  const own = cleanCompanyName(rawCompany, {});
  const sameEmployer = Boolean(own) && !isPlaceholderCompany(own) && keyOf(own) === keyOf(employer);
  if (!linkedIn && !sameEmployer) return null;
  let role = m[2].trim();
  let place = '';
  const at = role.toLowerCase().lastIndexOf(' in ');
  if (at > 0) {
    const tail = role.slice(at + 4).replace(/[\s.,{\u2026]+$/, '').trim();
    // "Automated Testing in JavaScript" is a role; only a place ends the title.
    if (!tail || looksLikePlace(tail)) {
      place = tail;
      role = role.slice(0, at).trim();
    }
  }
  role = role.replace(/[\s.\u2026]+$/, '').trim();
  if (!role || isPlaceholderTitle(role)) return null;
  return { title: role, company: employer, place };
}

/** A Workday or board address often spells the role: ".../job/Dublin/Java-Software-Engineer_JR-0101297". */
export function titleFromUrl(url: string | null | undefined): string {
  const u = squash(url).split(/[?#]/)[0];
  const workday = u.match(/myworkdayjobs\.com\/.*\/job\/(?:[^/]+\/)?([^/]+?)(?:\/apply.*)?$/i);
  if (workday) {
    let slug = workday[1];
    try {
      slug = decodeURIComponent(slug);
    } catch { /* keep as written */ }
    const words = slug
      .replace(/_[A-Za-z]{0,4}-?\d[\w-]*$/, '')
      .replace(/-{3,}/g, ' \u0000 ')
      .replace(/--/g, ', ')
      .replace(/-/g, ' ')
      .replace(/\u0000/g, '-')
      .replace(/\s+,/g, ',')
      .replace(/\s+/g, ' ')
      .trim();
    return isPlaceholderTitle(words) ? '' : words;
  }
  return '';
}

export interface NamedJob {
  title: string;
  company: string;
  /** A place read from the title, offered only when the row has none. */
  place: string;
  /** True while the title is still a bot-check, error or placeholder page. */
  unread: boolean;
}

/** Title and company as a saved job should hold them. */
export function nameJob(
  rawTitle: string | null | undefined,
  rawCompany: string | null | undefined,
  ctx: NameContext = {},
): NamedJob {
  let title = squash(rawTitle);
  let company = cleanCompanyName(rawCompany, ctx);
  let place = '';
  const hiring = unwrapHiringTitle(title, rawCompany, ctx.url);
  if (hiring) {
    title = hiring.title;
    place = hiring.place;
    if (!company || isPlaceholderCompany(company)) company = hiring.company;
    else if (keyOf(company) === keyOf(hiring.company)) company = hiring.company;
  }
  let unread = false;
  if (isPlaceholderTitle(title)) {
    const fromAddress = titleFromUrl(ctx.url);
    if (fromAddress) title = fromAddress;
    else {
      title = UNREAD_TITLE;
      unread = true;
    }
  }
  return { title, company, place, unread };
}
