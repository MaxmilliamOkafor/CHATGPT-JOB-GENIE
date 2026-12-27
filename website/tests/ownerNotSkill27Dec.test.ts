// 27 December 2026 (extension 3.13.122): "Fin, now part of Salesforce" does not
// make Salesforce a skill or a keyword to match, unless the ad asks for it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { skillsForThisAd } from '../supabase/functions/_shared/adFit';
import { filterJobKeywords } from '../supabase/functions/_shared/keywordChecks';

const ad = readFileSync(join(import.meta.dir, 'fixtures', 'ads-27dec', 'icsec.txt'), 'utf8');
const asks = `${ad}\nWhat you bring\nExperience with Salesforce and AWS.`;
const cv = 'Sam\nEngineer\n\nTECHNICAL SKILLS\nTools: Python, SQL, AWS, Docker\nJob skills: SaaS, Salesforce, Automation\n\nEDUCATION\nMSc';
test('not in Skills', () => expect(skillsForThisAd(cv, ad, '')).not.toMatch(/Salesforce/));
test('not a keyword of the job', () => {
  const kept = filterJobKeywords(['Salesforce', 'AWS'], ad, 'Intercom');
  expect(kept).toContain('AWS'); expect(kept).not.toContain('Salesforce');
});
test('kept when the ad asks, or the profile has it', () => {
  expect(skillsForThisAd(cv, asks, '')).toMatch(/Salesforce/); expect(skillsForThisAd(cv, ad, '["Salesforce"]')).toMatch(/Salesforce/);
  expect(filterJobKeywords(['Salesforce', 'AWS'], asks, 'Intercom')).toContain('Salesforce');
});
