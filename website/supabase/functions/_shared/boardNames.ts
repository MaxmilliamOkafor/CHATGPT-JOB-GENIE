/**
 * The employer's real name, read from the career board itself and cached per
 * board in board_names, so "Precisionmedicinegroup" reads "Precision Medicine
 * Group". Network and database work only: the naming rules are in jobNames.ts.
 */

import { NAMED_BOARD_PROVIDERS, type Board } from './jobNames.ts';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 5_000;
const CACHE_DAYS = 30;
const MISS_DAYS = 7;

export const boardKey = (board: Board) => `${board.provider}/${board.token.toLowerCase()}`;

async function getJson(url: string, fetchImpl: Fetch): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const tidy = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** The name the board gives for its employer, or null when it gives none. */
export async function fetchBoardName(board: Board, fetchImpl: Fetch = fetch): Promise<string | null> {
  const token = encodeURIComponent(board.token);
  let name = '';
  if (board.provider === 'smartrecruiters') {
    const data = await getJson(`https://api.smartrecruiters.com/v1/companies/${token}/postings?limit=1`, fetchImpl);
    name = tidy(data?.content?.[0]?.company?.name);
  } else if (board.provider === 'greenhouse') {
    const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${token}`, fetchImpl);
    name = tidy(data?.name);
  } else if (board.provider === 'workable') {
    const data = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${token}`, fetchImpl);
    name = tidy(data?.name);
  }
  return name || null;
}

/**
 * Names for these boards: the cache first, then the board itself for the ones
 * the cache lacks (at most `maxFetches`, six at a time). A board that gives no
 * name is remembered for a week so it is not asked on every search.
 */
export async function resolveBoardNames(
  supabase: any,
  boards: Board[],
  options: { maxFetches?: number; fetchImpl?: Fetch } = {},
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const wanted = new Map<string, Board>();
  for (const board of boards) {
    if (NAMED_BOARD_PROVIDERS.includes(board.provider)) wanted.set(boardKey(board), board);
  }
  if (!wanted.size) return out;

  const fresh = new Set<string>();
  const tokens = Array.from(new Set(Array.from(wanted.values()).map((b) => b.token.toLowerCase())));
  for (let i = 0; i < tokens.length; i += 200) {
    const { data } = await supabase
      .from('board_names')
      .select('provider, token, name, fetched_at')
      .in('token', tokens.slice(i, i + 200));
    for (const row of data ?? []) {
      const key = `${row.provider}/${row.token}`;
      const ageDays = (Date.now() - new Date(row.fetched_at).getTime()) / 86_400_000;
      if (row.name) out.set(key, row.name);
      if (ageDays < (row.name ? CACHE_DAYS : MISS_DAYS)) fresh.add(key);
    }
  }

  const missing = Array.from(wanted.entries())
    .filter(([key]) => !fresh.has(key))
    .slice(0, options.maxFetches ?? 30);
  const rows: { provider: string; token: string; name: string | null; fetched_at: string }[] = [];
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(
      missing.slice(i, i + 6).map(async ([key, board]) => {
        const name = await fetchBoardName(board, options.fetchImpl ?? fetch);
        if (name) out.set(key, name);
        rows.push({ provider: board.provider, token: board.token.toLowerCase(), name, fetched_at: new Date().toISOString() });
      }),
    );
  }
  if (rows.length) await supabase.from('board_names').upsert(rows, { onConflict: 'provider,token' });
  return out;
}
