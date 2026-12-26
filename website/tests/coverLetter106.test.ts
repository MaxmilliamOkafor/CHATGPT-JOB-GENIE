import { describe, it, expect } from 'bun:test';
import { buildEvidenceLetter, letterTargetNames, normaliseLetterClosing, EVIDENCE_LETTER_CLOSING } from '../supabase/functions/_shared/coverLetter.ts';
import { finalLetterChecks } from '../supabase/functions/tailor-application/letterSlots.ts';
import { coverLetterBodyParagraphs } from '../supabase/functions/generate-pdf/templateRules.ts';
const base = { role: 'Data Engineer', company: 'Acme', candidateName: 'Sam', posting: 'Acme needs data pipelines, reporting and testing.', requirements: ['data pipelines', 'reporting', 'testing'], profileText: '' };
describe('cover letter 3.13.106', () => {
  it('names one current employer, omits unsupported duties and avoids repeating its name', () => {
    const text = buildEvidenceLetter({ ...base, roles: [{ company: 'Meta', endDate: 'Present', bullets: ['Built data pipelines and reporting for clients.', 'Reviewed reporting outputs for engineering teams.'] }] });
    expect(text).toContain('I am applying for the Data Engineer role at Acme. It centres on data pipelines and reporting, the work I do at Meta.');
    expect(text).toContain('In my current role, I built');
    expect(text).toContain('I also reviewed');
    expect(text).not.toContain('testing');
    expect(text).not.toContain('With hands-on experience');
  });
  it('uses past wording for one past employer, never labels it current', () => {
    const text = buildEvidenceLetter({ ...base, roles: [{ company: 'Citi', endDate: '12-2021', bullets: ['Built data pipelines and reporting for clients.'] }] });
    expect(text).toContain('the work I did at Citi');
    expect(text).not.toContain('my current role');
  });
  it('uses the fewest employers covering duties and keeps work-history order', () => {
    const text = buildEvidenceLetter({ ...base, roles: [
      { company: 'Meta', endDate: 'Present', bullets: ['Built data pipelines for clients.'] },
      { company: 'Accenture', endDate: '12-2022', bullets: ['Delivered reporting for clients.'] },
      { company: 'Citi', endDate: '12-2021', bullets: ['Reviewed testing for services.'] },
    ] });
    expect(text).toContain('work I have done at Meta, Accenture and Citi.');
    expect(text).toContain('In my current role at Meta, I');
    expect(text.match(/Previously, at/g)?.length).toBe(1);
    expect(text).not.toContain('I also delivered reporting');
  });
  it('selects one covering employer instead of two partial ones', () => {
    const text = buildEvidenceLetter({ ...base, roles: [
      { company: 'Meta', endDate: 'Present', bullets: ['Built data pipelines.'] },
      { company: 'Accenture', endDate: '12-2022', bullets: ['Built data pipelines, reporting and testing.'] },
    ] });
    expect(text).toContain('the work I did at Accenture.');
  });
  it('claims nothing in the opening when no duty has saved bullet evidence', () => {
    const text = buildEvidenceLetter({ ...base, roles: [{ company: 'Meta', endDate: 'Present', bullets: ['Built useful services for clients.'] }] });
    expect(text).not.toContain('It centres on');
    expect(text).toContain('I am applying for the Data Engineer role at Acme.\n\nIn my current role at Meta, I built useful services');
    expect(text).not.toContain('because it builds on');
  });
  it('replaces both old closings and keeps notice and right to work', () => {
    const letter = 'Dear Acme team,\n\nI built useful services.\n\nMy notice period is one month. I have the right to work in Ireland. I would welcome the opportunity to discuss how I can contribute. I am available for a call whenever suits you.\n\nKind regards,\nSam';
    for (const text of [normaliseLetterClosing(letter), finalLetterChecks(letter, '', [], '')]) {
      expect(text.split(EVIDENCE_LETTER_CLOSING).length - 1).toBe(1);
      expect(text).not.toContain('available for a call');
      expect(text).not.toContain('welcome the opportunity');
      expect(text).toContain('My notice period is one month.');
      expect(text).toContain('I have the right to work in Ireland.');
    }
    expect(coverLetterBodyParagraphs(letter.split('\n\n'), 'Sam').join(' ')).not.toContain('welcome');
  });
  it('uses Salesforce only when the advertisement states the brand', () => {
    expect(letterTargetNames('Software Engineer', '441 SFDC Ireland Limited', 'Join Salesforce as a Software Engineer.').company).toBe('Salesforce');
    expect(letterTargetNames('Software Engineer', '441 SFDC Ireland Limited', 'Join our engineering team.').company).not.toBe('Salesforce');
  });
  it('removes the first two or more title words from company suffixes', () => {
    expect(letterTargetNames('Senior Software Engineer', 'Experian Senior Software Engineer', 'Experian is hiring.').company).toBe('Experian');
    expect(letterTargetNames('Senior Software Engineer', 'Experian Senior Software', 'Experian is hiring.').company).toBe('Experian');
  });
  it('uses a comma before Finance in the letter title only', () => {
    expect(letterTargetNames('Data Engineering Senior Associate- Finance', 'Acme', '').role).toBe('Data Engineering Senior Associate, Finance');
  });
});
