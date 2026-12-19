/**
 * Re-reads a posting's title once, for a job whose saved title is a bot-check,
 * error or placeholder page. The board's own API is asked first, then the page.
 * Network only: what counts as a real title is decided by jobNames.ts.
 */

import { boardOf, isPlaceholderTitle } from './jobNames.ts';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 6_000;

async function get(url: string, fetchImpl: Fetch, accept: string): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: accept, 'User-Agent': 'Mozilla/5.0 (compatible; JobGenie/1.0)' },
    });
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const tidy = (value: unknown) =>
  String(value ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s*[\u2013\u2014]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();

/** The title in a page's own posting data (schema.org JobPosting), or ''. */
export function titleFromHtml(html: string): string {
  const text = String(html ?? '');
  for (const block of text.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(block[1]);
      for (const item of Array.isArray(data) ? data : [data]) {
        if (item?.['@type'] === 'JobPosting' && !isPlaceholderTitle(item.title)) return tidy(item.title);
      }
    } catch { /* not posting data */ }
  }
  // A page's own <title> is not trusted: a careers home page or a check page has one too.
  return '';
}

/** A real title for this posting, or '' when one read does not give it. */
export async function readPostingTitle(url: string, fetchImpl: Fetch = fetch): Promise<string> {
  const board = boardOf(url);
  if (board?.provider === 'greenhouse') {
    const id = url.match(/\/jobs\/(\d+)/)?.[1] ?? url.match(/[?&](?:gh_jid|token)=(\d+)/)?.[1];
    if (id) {
      const res = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs/${id}`, fetchImpl, 'application/json');
      const title = tidy((await res?.json().catch(() => null))?.title);
      if (title && !isPlaceholderTitle(title)) return title;
    }
  }
  if (board?.provider === 'workday') {
    const m = url.split(/[?#]/)[0].match(/^(https?:\/\/[^/]+)\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)(\/job\/.+?)(?:\/apply.*)?$/);
    if (m) {
      const res = await get(`${m[1]}/wday/cxs/${board.token}/${m[2]}${m[3]}`, fetchImpl, 'application/json');
      const title = tidy((await res?.json().catch(() => null))?.jobPostingInfo?.title);
      if (title && !isPlaceholderTitle(title)) return title;
    }
  }
  const page = await get(url, fetchImpl, 'text/html');
  if (!page) return '';
  return titleFromHtml((await page.text().catch(() => '')).slice(0, 400_000));
}
