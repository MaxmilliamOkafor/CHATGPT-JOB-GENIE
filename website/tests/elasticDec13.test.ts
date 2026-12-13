import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fallbackKeywords, postingInput, restorePostingLines } from '../supabase/functions/_shared/postingText';
import { rolePostingText } from '../supabase/functions/_shared/postingRequirements';

// Elastic, Software Engineer II - Platform Observability & Analytics
// (Greenhouse 8477762, 13 Dec 2026). extract-keywords-ai answered
// source "fallback" with 0 keywords: "Why join us" sits between the role and
// "What You Will Be Doing" / "What You Bring", neither of which reopened the
// text, and "the responsibilities and complexity associated with each role"
// in the pay paragraph was made a heading, so the pay text was all that was
// left of the role.
const jd = readFileSync(join(import.meta.dir, 'fixtures', 'elastic-8477762-jd.txt'), 'utf8');
const flat = jd.replace(/\s+/g, ' ');

describe('13 December: Elastic posting sections', () => {
  for (const [name, text] of [['with paragraphs', jd], ['flattened', flat]] as const) {
    test(`the role is the duties and requirements, not the pay paragraph (${name})`, () => {
      const role = rolePostingText(postingInput(text).text);
      expect(role).not.toMatch(/complexity associated with each role/);
      expect(role).toMatch(/OpenTelemetry/);
    });
    test(`the literal tools are found (${name})`, () => {
      const all = fallbackKeywords(rolePostingText(postingInput(text).text)).all;
      for (const tool of ['Kubernetes', 'Go', 'Python', 'Terraform', 'OpenTelemetry']) expect(all).toContain(tool);
    });
  }
  test('a word inside a sentence is not a heading', () => {
    expect(restorePostingLines('Ranges reflect the responsibilities and complexity of each role.')).not.toMatch(/\nresponsibilities:\n/i);
  });
  test('a real heading still is', () => {
    expect(restorePostingLines('We build tools. Responsibilities Build services.')).toMatch(/\nResponsibilities:\n/);
  });
});
