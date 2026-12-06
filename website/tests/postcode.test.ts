import { describe, expect, test } from 'bun:test';
import { normalisePostcode } from '../src/lib/postcode';

describe('stored application postcode', () => {
  test('trims and capitalises the user postcode without removing its space', () => {
    expect(normalisePostcode('  k78 y940  ')).toBe('K78 Y940');
  });
  test('allows clearing a postcode', () => {
    expect(normalisePostcode(null)).toBe('');
  });
});