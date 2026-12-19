// 19 December 2026: hosted tailoring in line with extension 3.13.57 (the
// 3.13.54-3.13.57 fixes: GoCardless, ConnectWise and the five Greenhouse ads
// Scale AI, Rubrik, Carta, Zscaler and Tripadvisor). Expected files were
// written by the extension's own cv-polish.js 3.13.57 on the same inputs.
import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, test } from 'bun:test';
import { fitToJobscan, provenAdTools, summaryOpenerFor } from '../supabase/functions/_shared/jobscanFit';
import { KeywordTaxonomy } from '../supabase/functions/_shared/jobscanTaxonomy';
import { cleanSkillLines } from '../supabase/functions/_shared/december11';
import { december18Cv } from '../supabase/functions/_shared/december18';
import { cleanJobTitle } from '../supabase/functions/_shared/headlineTitle';

const FX = join(import.meta.dir, 'fixtures');
const ADDRESS = '21 Mount Andrew Crescent, Lucan';
const raw = (dir: string, file: string) => readFileSync(join(FX, dir, file), 'utf8');
const jd = (name: string) => raw('jds', `${name}.txt`);
type Case = { input: string; jd: string; jobTitle: string; company: string; expected: string; excluded?: unknown[] };
const summaryOf = (cv: string) => { const l = cv.split('\n'); return l[l.findIndex((x) => /^PROFESSIONAL SUMMARY$/.test(x.trim())) + 1] || ''; };
const skillsOf = (cv: string) => { const l = cv.split('\n'); const i = l.findIndex((x) => /^(?:TECHNICAL )?SKILLS$/.test(x.trim())); const out: string[] = []; for (let n = i + 1; i >= 0 && n < l.length && !/^[A-Z][A-Z &]{3,}$/.test(l[n].trim()); n++) out.push(l[n]); return out.join('\n'); };

describe('19 December: whole CVs equal extension 3.13.57', () => {
  const cases: Case[] = JSON.parse(raw('live-19dec', 'cases-3.13.57.json'));
  for (const c of cases) {
    const opts = { posting: jd(c.jd.replace(/\.txt$/, '')), jobTitle: c.jobTitle, company: c.company, address: ADDRESS, excluded: c.excluded } as any;
    test(`${c.input} -> ${c.expected}: word for word`, () => {
      expect(fitToJobscan(raw('live-19dec', c.input), opts).text.trim()).toBe(raw('live-19dec', c.expected).trim());
    });
    test(`${c.expected}: a second run changes nothing`, () => {
      const once = fitToJobscan(raw('live-19dec', c.input), opts).text;
      expect(fitToJobscan(once, opts).text).toBe(once);
    });
    test(`${c.expected}: the full hosted step is stable and keeps the CV under 1,000 words`, () => {
      const once = december18Cv(raw('live-19dec', c.input), opts).cv;
      expect(december18Cv(once, opts).cv).toBe(once);
      expect(once.split(/\s+/).filter(Boolean).length).toBeLessThan(1000);
    });
  }
});

describe('19 December: the 3.13.54-3.13.57 rules on the server', () => {
  const fitted = (name: string) => raw('live-19dec', `${name}-expected-3.13.57.txt`);
  test('Excel is never read from "excels at" (Tripadvisor)', () => {
    expect(KeywordTaxonomy.sweep('You excels at rapid prototyping and excel in ambiguity.', 40).map((h: any) => h.label)).not.toContain('Excel');
    expect(KeywordTaxonomy.sweep('Advanced Excel in a finance team.', 40).map((h: any) => h.label)).toContain('Excel');
  });
  test('"International" in a team name is not Multi-country (Carta)', () => {
    expect(skillsOf(fitted('carta'))).not.toMatch(/\bInternational\b|Multi-country/);
  });
  test('the "About You" section is read: Carta names Python, React and AWS', () => {
    expect(summaryOf(fitted('carta'))).toMatch(/working with Python, React and AWS\./);
  });
  test('"working with" names tools only, never a kind of work (Scale AI)', () => {
    expect(summaryOf(fitted('scaleai'))).not.toMatch(/working with [^.]*\b(?:backend|cloud|automation|APIs?)\b/i);
    const sum = 'Software Engineer with 9+ years of experience at Meta, working with backend and Python.';
    expect(provenAdTools(jd('scaleai-senior-applied-ai-engineer'), 'Scale AI', sum.split('\n')).map((t) => t.toLowerCase())).not.toContain('backend');
  });
  test('a Sales Engineer ad opens "Sales Engineer" (Accenture pre-sales backs it)', () => {
    expect(summaryOpenerFor('Sales Engineer - UK')).toBe('Sales Engineer');
    expect(summaryOf(fitted('zscaler'))).toMatch(/^Sales Engineer with 9\+ years/);
  });
  test('a headline cut after a dash gets the whole title back (Rubrik live)', () => {
    expect(raw('live-19dec', 'rubrik-live-input-3.13.57.txt').split('\n')[1].trim()).toBe('Global Solutions Architect');
    expect(fitted('rubrik-live').split('\n')[1].trim()).toBe('Global Solutions Architect - Cloud');
    expect(cleanJobTitle('Global Solutions Architect - Cloud')).toBe('Global Solutions Architect - Cloud');
  });
  test('a Jobscan name the ad repeats is in Skills, not only in the headline (ConnectWise)', () => {
    expect(skillsOf(fitted('connectwise'))).toMatch(/Technical support/i);
    for (const n of ['Technical documentation', 'Knowledge base', 'Computer systems', 'Systems analysis', 'Coach']) expect(skillsOf(fitted('connectwise'))).toContain(n);
  });
  test('the ad\'s own hyphenation (Scale AI "root-cause analysis")', () => {
    expect(fitted('scaleai')).toMatch(/Root-cause analysis/);
    expect(fitted('scaleai')).not.toMatch(/Root cause analysis/);
  });
  test('the soft skills the ad asks for stay (GoCardless leadership and mentoring)', () => {
    expect(skillsOf(fitted('gocardless'))).toMatch(/\bLeadership\b/);
    expect(skillsOf(fitted('gocardless'))).toMatch(/\bMentoring\b/);
  });
  test('the PDF keeps a soft skill the ad names and both spellings the ad uses', () => {
    const lines = ['Tools: Python, GCP, Google Cloud Platform', 'Methods: Leadership, Teamwork'];
    const withAd = cleanSkillLines(lines, [], 'You bring leadership and run models on Google Cloud Platform.').skills;
    expect(withAd).toContain('Leadership');
    expect(withAd).toContain('GCP');
    expect(withAd).toContain('Google Cloud Platform');
    expect(withAd).not.toContain('Teamwork');
    const noAd = cleanSkillLines(lines).skills;
    expect(noAd).not.toContain('Leadership');
    expect(noAd).not.toContain('Google Cloud Platform');
  });
});
