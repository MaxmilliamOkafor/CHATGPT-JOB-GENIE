import { describe, expect, test } from 'bun:test';
import { heldCitizenships, profileAnswer, rightToWorkCountries } from '../supabase/functions/_shared/applicationAnswers';

// Citizenships come from the saved profile only: the citizenship field plus
// learned_preferences.citizenships. Nothing personal is hard-coded here.
const three = { country: 'Ireland', citizenship: 'EU Citizen', work_authorized_countries: ['IE'], learned_preferences: { citizenships: ['Ireland', 'United States', 'United Kingdom'] } };
const one = { country: 'Ireland', citizenship: 'Nigerian', work_authorized_countries: ['Ireland'] };
const YN = ['Yes', 'No'];
const STATUS = ['British citizen', 'Irish citizen', 'U.S. Citizen/Permanent Resident', 'Visa holder'];
const ask = (p: Record<string, unknown>, label: string, options?: string[], country = 'Ireland') => profileAnswer({ id: 'q', label, options }, p, { country });

describe('28 Dec: every saved citizenship counts', () => {
  test('the profile lists are merged', () => {
    expect(heldCitizenships(three)).toEqual(['Ireland', 'United States', 'United Kingdom']);
    expect(heldCitizenships(one)).toEqual(['Nigeria']);
  });
  test('held countries answer Yes, UK and GB being one country', () => {
    for (const label of ['Are you a British citizen?', 'Are you a UK citizen?', 'Are you a U.K. national?', 'Do you hold a British passport?', 'Are you a US citizen?', 'Are you a U.S. citizen?', 'Are you an Irish citizen?', 'Are you a UK or Irish citizen?', 'Are you a citizen or permanent resident of the United States?'])
      expect(ask(three, label, YN)).toBe('Yes');
    expect(ask(three, 'Are you an EU citizen?', YN, 'Germany')).toBe('Yes');
  });
  test('countries not held answer No', () => {
    expect(ask(three, 'Are you a French citizen?', YN)).toBe('No');
    expect(ask(three, 'Are you a German citizen?', YN)).toBe('No');
    expect(ask(one, 'Are you a British citizen?', YN)).toBe('No');
    expect(ask(three, 'Citizen or resident of Cuba, Iran, North Korea, Syria, Crimea?', YN)).toBe('No');
  });
  test('dual, more than one and additional citizenship', () => {
    expect(ask(three, 'Do you hold dual citizenship?', YN)).toBe('Yes');
    expect(ask(three, 'Do you hold more than one citizenship?', YN)).toBe('Yes');
    expect(ask(one, 'Do you hold dual citizenship?', YN)).toBe('No');
    expect(ask(three, 'If you have ADDITIONAL citizenship(s) not listed above, please list them', ['Yes', 'No', 'N/A'])).toBe('N/A');
    expect(ask(three, 'If you have ADDITIONAL citizenship(s), are any of them other countries?', YN)).toBe('Yes');
  });
  test("status lists pick the job's country, else the EU one", () => {
    expect(ask(three, 'What is your work authorization status?', STATUS, 'United Kingdom')).toBe('British citizen');
    expect(ask(three, 'What is your work authorization status?', STATUS, 'United States')).toBe('U.S. Citizen/Permanent Resident');
    expect(ask(three, 'What is your work authorization status?', STATUS, 'Ireland')).toBe('Irish citizen');
    expect(ask(three, 'What is your work authorization status?', STATUS, 'Germany')).toBe('Irish citizen');
    expect(ask(three, 'Citizenship status', ['EU Citizen', 'Non EU Citizen'], 'Germany')).toBe('EU Citizen');
    expect(ask(one, 'Citizenship status', ['EU Citizen', 'Non EU Citizen', 'EU Citizen (Ireland)'])).toBe('Non EU Citizen');
  });
  test('free text names every country', () => {
    expect(ask(three, 'What is your nationality?')).toBe('Irish, British and US citizen');
    expect(ask(three, 'In what countries do you have the unrestricted right to work?')).toBe('Ireland and all EU/EEA member states, the United Kingdom and the United States (Irish, British and US citizen)');
    expect(rightToWorkCountries([])).toBeNull();
    expect(ask(one, 'What is your citizenship?')).toBe('Citizen (Nigeria)');
  });
  test('right to work and sponsorship follow every citizenship', () => {
    expect(ask(three, 'Are you legally authorised to work in the United States?', YN, 'United States')).toBe('Yes');
    expect(ask(three, 'Are you legally authorised to work in Germany?', YN, 'Germany')).toBe('Yes');
    expect(ask(three, 'Will you require visa sponsorship?', YN, 'United Kingdom')).toBe('No');
    expect(ask(three, 'Do you require sponsorship to work in the United States?', YN, 'United States')).toBe('No');
    expect(ask(one, 'Legally authorised to work in the United States?', YN, 'United States')).toBe('No');
  });
});
