// 26 December 2026 (extension 3.13.116-117): the website's CV keeps every job
// bullet (Toast printed 19 of 27), hides certificates the profile hides, and
// ends as the extension's does.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as finish from '../supabase/functions/_shared/finishCv';
import { limitCvBullets } from '../supabase/functions/_shared/decemberRules';
import { december18Cv } from '../supabase/functions/_shared/december18';

const FX = join(import.meta.dir, 'fixtures');
const base = readFileSync(join(FX, 'max-tailor-base-cv.txt'), 'utf8');
const words = (t: string) => t.split(/\s+/).filter((x) => /[A-Za-z0-9]/.test(x)).length;
const jobs = (t: string) => (t.split(/\nPROJECTS/)[0].match(/^- /gm) || []).length;
const PROJECTS = [
  { name: 'SignalDesk', bullets: ['Streams live financial news and filings through an LLM that extracts ticker level sentiment, citing the source line behind every signal and testing itself for hallucination.'] },
  { name: 'DriftGuard', bullets: ['Open source framework that detects data and concept drift in a deployed model, then retrains, validates and canary deploys the replacement without human intervention.'] },
];
const ADS: Array<[string, string, string]> = [['bamboo', 'DOCOsoft', 'Platform Engineer (Azure SaaS)'], ['jazz', 'BlueVoyant', 'Sales Engineer'], ['pin', 'Zinc', 'AI Harness Engineer'],
  ['pay', 'Post Acute Analytics', 'Senior Software Engineer, Applied AI'], ['orn', 'Ornua Co-operative', 'Data Analyst'], ['toast', 'Toast', 'Staff Software Engineer - Data Platform']];

describe('six real ads, through the steps the function runs', () => {
  for (const [file, company, jobTitle] of ADS) test(`${company}: 27 of 27 bullets, under 1,000 words, on the first and a second pass`, () => {
    const posting = readFileSync(join(FX, 'ads-26dec', `${file}.txt`), 'utf8');
    const run = (cv: string) => { const before = finish.withoutCertifications(limitCvBullets(cv, [], jobTitle, [], true).cv);
      return finish.finishCv(december18Cv(before, { posting, company, jobTitle, address: '21 Main Street, Lucan', profileText: base, keepBullets: true }).cv, { posting, jobTitle, before, projects: PROJECTS, skills: ['Python', 'Azure'] }).cv; };
    const one = run(base), two = run(one);
    for (const cv of [one, two]) { expect(jobs(cv)).toBe(27); expect(words(cv)).toBeLessThanOrEqual(999); expect(cv).not.toMatch(/^CERTIFICATIONS$/m); expect(cv).toMatch(/^EDUCATION$/m); expect(cv).toMatch(/^LANGUAGES$/m); }
  }, 30000);
});

const cv = (o: { fill?: number; title?: string } = {}) => `Sam Lee
${o.title || 'Data Analyst'}

PROFESSIONAL EXPERIENCE
Acme\tDublin
Engineer
2020 - Present
- Mentored 2 junior engineers.
- Built the billing service in Python.
- Ran the nightly reports in SQL.

TECHNICAL SKILLS
Tools: Python, SQL, Docker

PROJECTS

DriftGuard
Python
• Framework that detects data and concept drift in a deployed model, then retrains.

EDUCATION
MSc Artificial Intelligence and ML
Imperial College London 2021`;

test('a cut project line gets your ending back, or stops at the clause before', () => {
  expect(finish.projectLinesWhole(cv(), PROJECTS)).toMatch(/then retrains, validates and canary deploys the replacement without human intervention\./);
  expect(finish.projectLinesWhole(cv(), [])).toMatch(/drift in a deployed model\.\n/);
});
test('the degree keeps its name', () => expect(finish.degreeNamesWhole(cv())).toMatch(/MSc Artificial Intelligence and Machine Learning/));
test('a tool both the ad and the profile name is in Skills; no other', () => {
  const ctx = { posting: 'We run Azure and Pulumi. Kafka too. Team Building.', skills: ['Azure', 'Snowflake', 'Kafka', { name: 'Team Building', category: 'soft' }], excluded: (t: string) => t === 'Kafka' };
  const out = finish.toolsBothName(cv(), ctx);
  expect(out).toMatch(/^Tools: Python, SQL, Docker, Azure$/m);
});
test('mentoring follows the work, unless the job leads people', () => {
  expect(finish.workBeforeMentoring(cv(), 'Data Analyst')).toMatch(/SQL\.\n- Mentored/);
  expect(finish.workBeforeMentoring(cv(), 'Lead Data Analyst')).toBe(cv());
});
const LETTER = `Dear Acme team,

I am applying for the AI Engineer role at Acme.

In my current role, I build Python services. I also wrote the pipeline.

Previously, at Bank, I rebuilt the reports. I also ran the audit.

I have the right to work in Ireland. I would welcome a conversation.

Sincerely,

Sam Lee`;
test('a language-model job is told about yours, in your words; another job is not', () => {
  const l = finish.modelWorkInLetter(LETTER, 'Build LLM agents. You know RAG and prompt engineering.', PROJECTS);
  expect(l).toMatch(/My own project SignalDesk streams live financial news and filings through an LLM/);
  expect(l).toMatch(/at Bank, I rebuilt the reports\./);
  expect(finish.modelWorkInLetter(LETTER, 'Data Analyst with SQL.', PROJECTS)).toBe(LETTER);
  expect(finish.modelWorkInLetter(LETTER, 'LLM agents, RAG, OpenAI.', [])).toBe(LETTER);
});
test('the function runs these steps and follows the certificates switch', () => {
  const src = readFileSync(join(import.meta.dir, '../supabase/functions/tailor-application/index.ts'), 'utf8');
  expect(src).toMatch(/proofBullet \? \[proofBullet\] : \[\], true\)/);
  expect(src).toMatch(/before: beforeLimit/);
  expect(src).toMatch(/certificationsHidden: Boolean\(profile\.certificationsHidden \|\| profile\.certifications_hidden\)/);
  expect(src).toMatch(/certificationsHidden \? withoutCertifications\(dec11\.cv\)/);
});
