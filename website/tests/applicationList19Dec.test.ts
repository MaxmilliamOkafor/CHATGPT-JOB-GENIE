import { describe, expect, it } from 'bun:test';
import {
  APPLICATION_LIST_SELECT,
  loadApplicationDocuments,
  readAllPages,
  withDocumentFlags,
} from '../src/lib/applicationList';
import { countSubmitted, groupDocumentsByJob } from '../src/lib/documentGroups';

// Fixtures only: no network, no saved account data.

describe('application lists load no document text', () => {
  it('the list never selects the CV or letter text', () => {
    expect(APPLICATION_LIST_SELECT).not.toContain('tailored_resume');
    expect(APPLICATION_LIST_SELECT).not.toContain('tailored_cover_letter');
    expect(APPLICATION_LIST_SELECT).not.toContain('*');
    for (const column of ['id', 'status', 'created_at', 'applied_at', 'job_id', 'title', 'company']) {
      expect(APPLICATION_LIST_SELECT).toContain(column);
    }
  });

  it('groups and counts work from the flags alone', () => {
    const job = { title: 'Data Engineer', company: 'Stripe', url: 'https://stripe.com/jobs/1' };
    const rows = withDocumentFlags(
      [
        { id: 'a', created_at: '2026-12-02T00:00:00Z', applied_at: '2026-12-02T00:00:00Z', job },
        { id: 'b', created_at: '2026-12-01T00:00:00Z', applied_at: null, job },
        { id: 'c', created_at: '2026-12-03T00:00:00Z', applied_at: null, job: { title: 'Analyst', company: 'Citi', url: null } },
      ],
      ['a', 'b'],
      ['a'],
    );
    expect(rows.map((r) => [r.has_resume, r.has_letter])).toEqual([[true, true], [true, false], [false, false]]);
    const groups = groupDocumentsByJob(rows);
    // The row with no saved document is not a history entry.
    expect(groups).toHaveLength(1);
    expect(groups[0].latest.id).toBe('a');
    expect(groups[0].earlier.map((v) => v.id)).toEqual(['b']);
    expect(countSubmitted(rows)).toBe(1);
  });

  it('reads past the 1,000-row page limit', async () => {
    const calls: number[] = [];
    const all = await readAllPages(async (from, to) => {
      calls.push(from);
      const size = from === 0 ? 1000 : 3;
      expect(to).toBe(from + 999);
      return { data: Array.from({ length: size }, (_, i) => ({ id: String(from + i) })), error: null };
    });
    expect(all).toHaveLength(1003);
    expect(calls).toEqual([0, 1000]);
  });

  it('fetches one application\'s text, scoped to its owner, and only once', async () => {
    const seen: Array<[string, string]> = [];
    let selected = '';
    let reads = 0;
    const client = {
      from: () => ({
        select: (columns: string) => {
          selected = columns;
          const q: any = {
            eq: (k: string, v: string) => (seen.push([k, v]), q),
            maybeSingle: async () => (reads++, { data: { tailored_resume: 'CV text', tailored_cover_letter: null }, error: null }),
          };
          return q;
        },
      }),
    };
    const first = await loadApplicationDocuments(client, 'app-1', 'user-1');
    const again = await loadApplicationDocuments(client, 'app-1', 'user-1');
    expect(first).toEqual({ tailored_resume: 'CV text', tailored_cover_letter: null, job_description: null });
    expect(again).toEqual(first);
    expect(reads).toBe(1);
    expect(selected).toBe('tailored_resume, tailored_cover_letter, job:jobs(description)');
    expect(seen).toEqual([['id', 'app-1'], ['user_id', 'user-1']]);
  });
});
