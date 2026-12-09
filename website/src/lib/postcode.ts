/** The stored postcode is shared by the website and application forms. */
export function normalisePostcode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}