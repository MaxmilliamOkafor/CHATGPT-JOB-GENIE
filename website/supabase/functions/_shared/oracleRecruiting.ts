import { employerBrand } from './decemberRules.ts';
import { restorePostingLines } from './postingText.ts';

export function oracleJob(raw: string): { url: string; feedUrl: string; id: string; site: string } | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    // The employer may host Oracle on its own domain; never allow local/IP destinations.
    if (!host.includes('.') || /^(?:localhost|.*\.localhost|.*\.local|.*\.internal)$/.test(host) || /^[\d.]+$/.test(host) || host.includes(':')) return null;
    const match = url.pathname.match(/\/hcmUI\/CandidateExperience\/[^/]+\/sites\/([^/]+)\/job\/(\d+)/i);
    if (!match) return null;
    const site = match[1];
    if (!/^[\w-]{1,80}$/.test(site)) return null;
    const id = match[2];
    const feed = new URL('/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails', url.origin);
    feed.searchParams.set('expand', 'all'); feed.searchParams.set('onlyData', 'true');
    feed.searchParams.set('finder', `ById;Id="${id}",siteNumber=${site}`);
    url.pathname = url.pathname.slice(0, (match.index ?? 0) + match[0].length);
    url.search = ''; url.hash = '';
    return { url: url.toString(), feedUrl: feed.toString(), id, site };
  } catch { return null; }
}

const plain = (raw: unknown) => restorePostingLines(String(raw || '')).replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;|&apos;/g, "'").trim();
export function oraclePosting(payload: unknown): { title: string; company: string; location: string; description: string } | null {
  const items = (payload as { items?: Record<string, unknown>[] })?.items;
  const item = items?.[0];
  if (!item || !item.Title) return null;
  const corporate = plain(item.CorporateDescriptionStr).replace(/^(?:About\s+(?:us|the company)\s*:?\s*)/i, '');
  const brand = corporate.match(/(?:^|[.!?\n]\s*)([A-Z][\w&]*(?:\s+[A-Z][\w&]*){0,4})\s+(?:is|are|has|provides|offers|helps|designs|delivers|enables)\b/m)?.[1] || '';
  const company = employerBrand(brand);
  return { title: plain(item.Title), company, location: plain(item.PrimaryLocation), description: [item.ExternalDescriptionStr, item.ExternalResponsibilitiesStr, item.ExternalQualificationsStr].map(plain).filter(Boolean).join('\n\n') };
}

export async function readOraclePosting(raw: string) {
  const job = oracleJob(raw);
  if (!job) throw new Error('This is not a valid Oracle Recruiting job link.');
  const response = await fetch(job.feedUrl, { signal: AbortSignal.timeout(8000), redirect: 'error', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`The employer job feed returned ${response.status}.`);
  const result = oraclePosting(await response.json());
  if (!result) throw new Error('The employer job feed did not return this vacancy.');
  return { ...result, url: job.url };
}