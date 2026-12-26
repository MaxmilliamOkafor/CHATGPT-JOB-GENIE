import { describe, expect, test } from 'bun:test';
import { normaliseCvHeader } from '../supabase/functions/_shared/decemberRules';

// Jump Trading, 19 Dec 2026: "Mumbai, Hong Kong or London" printed as one place.
const reloc = (jobLocation: string) => {
  const out = normaliseCvHeader('Maxmilliam Okafor\nSUMMARY\nx', { candidateName: 'Maxmilliam Okafor', targetTitle: 'Lead Data Analyst', city: 'Dublin', country: 'Ireland', jobLocation } as any);
  return ((out.split('\n')[2] || '').match(/Relocating[^·]*/) || [''])[0].trim();
};

describe('a posting with several cities names one real place', () => {
  test('Jump Trading: London, the one closest to home', () => expect(reloc('Mumbai, Hong Kong or London')).toBe('Relocating to London, United Kingdom'));
  test('a US state code is not a country', () => expect(reloc('New York, NY or London')).toBe('Relocating to London, United Kingdom'));
  test('an EU city comes first', () => expect(reloc('London, UK or Berlin')).toBe('Relocating to Berlin, Germany'));
  test('a city-state is named once', () => expect(reloc('Singapore or Hong Kong')).toBe('Relocating to Singapore'));
  test('an offer at home means no move', () => expect(reloc('Dublin, Ireland or London')).toBe(''));
  test('cities listed with commas are two places', () => {
    expect(reloc('Munich, Dublin')).toBe('');
    expect(reloc('Munich, Germany, Dublin, Ireland')).toBe('');
    expect(reloc('London, Munich')).toBe('Relocating to Munich, Germany');
  });
  test('one place is unchanged', () => expect(reloc('Pune, India')).toBe('Relocating to Pune, India'));
});
