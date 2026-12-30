import { describe, expect, it } from 'bun:test';
import { profileAnswer } from '../supabase/functions/_shared/applicationAnswers.ts';

// 30 Dec 2026: "Will you require visa sponsorship?" stayed blank for a Zurich
// job, because only a dozen country names were known.
const me = { country: 'Ireland', citizenship: 'EU Citizen', learned_preferences: { citizenships: ['Ireland', 'United States', 'United Kingdom'] }, authorized_countries: ['Ireland', 'United Kingdom', 'United States'] };
const ask = (label: string, country = '', p: Record<string, unknown> = me) => profileAnswer({ id: 'q', label, type: 'select', options: ['Yes', 'No'] }, p, { country });
const EUROPE = ['Austria', 'Belgium', 'Czech Republic', 'Denmark', 'Finland', 'Italy', 'Luxembourg', 'the Netherlands', 'Norway', 'Poland', 'Portugal', 'Spain', 'Sweden', 'Switzerland', 'Germany', 'Ireland', 'the United Kingdom', 'Northern Ireland', 'the US'];

describe('sponsorship is answered for the country of the job', () => {
  for (const c of EUROPE) it(c, () => {
    expect(ask(`Will you require visa sponsorship to work in ${c}?`)).toBe('No');
    expect(ask(`Do you need a work permit for ${c}?`)).toBe('No');
    expect(ask(`Are you legally authorised to work in ${c}?`)).toBe('Yes');
    expect(ask(`Can you work in ${c} without sponsorship?`)).toBe('Yes');
  });
  it('takes the country from the job when the question names none', () => {
    expect(ask('Will you require visa sponsorship?', 'Switzerland')).toBe('No');
    expect(ask('Will you now or in the future require sponsorship to work with us?', 'Netherlands')).toBe('No');
    expect(ask('Please confirm you do not require sponsorship', 'Spain')).toBe('Yes');
  });
  it('still says sponsorship is needed where it is, and nothing when unknown', () => {
    expect(ask('Will you require sponsorship to work with us?', 'India')).toBe('Yes');
    expect(ask('Will you require visa sponsorship?')).toBeNull();
    const american = { country: 'United States', citizenship: 'US Citizen', authorized_countries: ['United States'] };
    expect(ask('Will you require visa sponsorship?', 'Switzerland', american)).toBe('Yes');
    expect(ask('Will you require visa sponsorship?', 'Switzerland', { ...american, authorized_countries: [] })).toBeNull();
  });
  it('does not claim a citizenship that is not held', () => {
    expect(ask('Are you a Swiss citizen?')).toBe('No');
    expect(ask('Are you an Irish citizen?')).toBe('Yes');
  });
});
