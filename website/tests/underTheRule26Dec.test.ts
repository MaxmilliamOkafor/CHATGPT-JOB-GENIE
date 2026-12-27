// 26 December 2026: the website keeps every job bullet as extension 3.13.113 does.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { alsoOnce, underTheRule } from '../supabase/functions/_shared/underTheRule';
import { cleanJobTitle } from '../supabase/functions/_shared/headlineTitle';

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
const bullet = (n: number) => `- Built service ${n} in Python and Terraform for the payments team so releases shipped every week`;
const cv = (bullets: number) => ['Max Example', 'Senior Engineer', '', 'PROFESSIONAL SUMMARY',
  'Senior Engineer with 9+ years of experience. Aiming to apply this expertise to the Senior Engineer role at Acme.', '',
  'PROFESSIONAL EXPERIENCE', 'Meta\tDublin', 'Engineer', '2023 – Present', ...Array.from({ length: bullets }, (_, n) => bullet(n)), '',
  'TECHNICAL SKILLS', 'Tools: Python, Terraform, Kafka, Jenkins, Ansible, Grafana, Splunk, Redis, MySQL, Tableau',
  'Methods: Agile, Scrum, Kanban, Mentoring, Teamwork, Leadership, Planning, Budgeting, Reporting, Roadmaps, Hiring plans, Risk reviews'].join('\n');
const ad = 'We need Python, Kafka and Agile.';

describe('under the limit without losing a bullet', () => {
  const src = cv(20), max = words(src) - 6, out = underTheRule(src, ad, max);
  test('fits, with every bullet', () => {
    expect(words(out)).toBeLessThanOrEqual(max);
    expect(out.split('\n').filter((l) => l.startsWith('- ')).length).toBe(20);
  });
  test('what the ad asks for stays in Skills', () => { for (const s of ['Python', 'Kafka', 'Agile']) expect(out).toMatch(new RegExp(`(Tools|Methods):.*${s}`)); });
  test('nothing is cut when that cannot be enough', () => { expect(underTheRule(src, ad, 100)).toBe(src); });
  test('a CV already under the limit is left alone, and a second pass changes nothing', () => {
    expect(underTheRule(src, ad, 5000)).toBe(src); expect(underTheRule(out, ad, max)).toBe(out);
  });
});

test('the title is the job alone', () => {
  expect(cleanJobTitle('2026 - Senior Agentic AI Researcher/Engineer - Permanent')).toBe('Senior Agentic AI Researcher/Engineer');
  expect(cleanJobTitle('Senior Software Engineer - Payroll m/w/d')).toBe('Senior Software Engineer - Payroll');
  expect(cleanJobTitle('Customer Success Manager II - EMEA')).toBe('Customer Success Manager II - EMEA');
  expect(cleanJobTitle('Contract Manager')).toBe('Contract Manager');
});

test('"I also" once in the whole letter', () => {
  expect(alsoOnce('At Meta, I built X. I also led Y. I also also ran Z. At Citi, I also wrote Q.')).toBe('At Meta, I built X. I also led Y. I ran Z. At Citi, I wrote Q.');
});
test('the DOCOsoft letter of 27 Dec 2026 said it three times', () => {
  const l = 'In my current role at Meta, I hold on-call. I also build Python services.\n\nPreviously, at Accenture, I replaced Jenkins. I also set up alerting. I also authored the Terraform modules.\n\nI would welcome a conversation.';
  const want = 'In my current role at Meta, I hold on-call. I also build Python services.\n\nPreviously, at Accenture, I replaced Jenkins. While there, I set up alerting. I authored the Terraform modules.\n\nI would welcome a conversation.';
  expect(alsoOnce(l)).toBe(want);
  expect(alsoOnce(want)).toBe(want);
});
test('"While there" never follows the current job', () => {
  expect(alsoOnce('Previously, at Citi, I built A. I also ran B.\n\nIn my current role, I own C. I also lead D.')).toBe('Previously, at Citi, I built A. I also ran B.\n\nIn my current role, I own C. I lead D.');
});
test('the letter that ships gets the rule, not only the draft before it', () => {
  const src = readFileSync(join(import.meta.dir, '../supabase/functions/tailor-application/index.ts'), 'utf8');
  expect(src).toMatch(/result\.tailoredCoverLetter = alsoOnce\(modelWorkInLetter\(/);
});

test('a long quote from the ad never stops the run', () => {
  const src = readFileSync(join(import.meta.dir, '../supabase/functions/tailor-application/index.ts'), 'utf8');
  expect(src).toMatch(/adSays\.trim\(\)\.slice\(0, MAX_STRING_MEDIUM\)/);
});

// The real CVs of the earlier rounds, through the step the function runs.
import { december18Cv } from '../supabase/functions/_shared/december18';
import { readdirSync } from 'fs';
test('the live step never prints fewer bullets than before, and stays under 1,000 words', () => {
  const dir = join(import.meta.dir, 'fixtures');
  const jds = readdirSync(join(dir, 'jds')).filter((f) => /^(?:scaleai|tines|stripe_backend|samsara-senior|databricks|gitlab)/.test(f));
  const src = readFileSync(join(dir, 'max-tailor-base-cv.txt'), 'utf8');
  const count = (t: string) => t.split('\n').filter((l) => /^\s*[-•]\s/.test(l)).length;
  let more = 0;
  for (const f of jds) {
    const ctx = { posting: readFileSync(join(dir, 'jds', f), 'utf8'), jobTitle: 'Solutions Architect', company: 'Acme', profileText: src } as any;
    const old = december18Cv(src, ctx), now = december18Cv(src, { ...ctx, keepBullets: true });
    expect(count(now.cv)).toBeGreaterThanOrEqual(count(old.cv));
    expect(now.words).toBeLessThan(1000);
    if (count(now.cv) > count(old.cv)) more++;
  }
  expect(more).toBe(jds.length);
}, 30000);
