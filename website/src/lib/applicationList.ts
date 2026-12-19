/**
 * What the application lists and counts load, and how one document's text is
 * fetched on demand.
 *
 * The saved CV and cover letter are large (about 25 KB a row), so lists never
 * download them: they load the small columns below plus two "has a CV / has a
 * letter" flags, and the text itself is read only when one document is opened,
 * copied or downloaded.
 */

/** Small columns only. Never add tailored_resume or tailored_cover_letter here. */
export const APPLICATION_LIST_COLUMNS =
  'id, job_id, user_id, status, applied_at, email_sent, email_sent_at, created_at, updated_at';

export const APPLICATION_JOB_COLUMNS = 'id, title, company, location, url, salary';

export const APPLICATION_LIST_SELECT = `${APPLICATION_LIST_COLUMNS}, job:jobs(${APPLICATION_JOB_COLUMNS})`;

export interface ApplicationDocuments {
  tailored_resume: string | null;
  tailored_cover_letter: string | null;
  /** The job ad, so an exported CV keeps the soft skills and spellings it names. */
  job_description?: string | null;
}

/** Mark each listed application with whether a CV and a letter are saved for it. */
export function withDocumentFlags<T extends { id: string }>(
  rows: T[],
  cvIds: Iterable<string>,
  letterIds: Iterable<string>,
): Array<T & { has_resume: boolean; has_letter: boolean }> {
  const cv = new Set(cvIds);
  const letter = new Set(letterIds);
  return rows.map((row) => ({ ...row, has_resume: cv.has(row.id), has_letter: letter.has(row.id) }));
}

const PAGE = 1000;

/** Read every row of a query, a page at a time, so a long list is never cut short. */
export async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await page(all.length, all.length + PAGE - 1);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length === 0 || rows.length < PAGE) return all;
  }
}

const cache = new Map<string, Promise<ApplicationDocuments>>();

/** The saved CV and letter text of one application, read once and then remembered. */
export function loadApplicationDocuments(client: any, applicationId: string, userId: string): Promise<ApplicationDocuments> {
  const key = `${userId}:${applicationId}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = (async () => {
    const { data, error } = await client
      .from('applications')
      .select('tailored_resume, tailored_cover_letter, job:jobs(description)')
      .eq('id', applicationId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) throw new Error('This document could not be loaded. Please try again.');
    return {
      tailored_resume: data.tailored_resume ?? null,
      tailored_cover_letter: data.tailored_cover_letter ?? null,
      job_description: (Array.isArray(data.job) ? data.job[0] : data.job)?.description ?? null,
    };
  })();
  cache.set(key, pending);
  pending.catch(() => cache.delete(key));
  return pending;
}

/** After documents are replaced, keep the new text so the next open is current. */
export function rememberApplicationDocuments(applicationId: string, userId: string, docs: ApplicationDocuments) {
  cache.set(`${userId}:${applicationId}`, Promise.resolve(docs));
}
