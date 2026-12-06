export const VERIFICATION_WINDOW_MS = 15 * 60 * 1000;
export function verificationSince(since: string, now = Date.now()): number {
  const parsed = Date.parse(since);
  if (!Number.isFinite(parsed) || parsed > now) throw new Error('since must be a valid past timestamp.');
  return Math.max(parsed, now - VERIFICATION_WINDOW_MS);
}
export function verificationCode(text: string): string | null {
  const plain = text.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ');
  if (!/verif|security code|one.time|confirmation code|authentication code|sign.in code/i.test(plain)) return null;
  return plain.match(/(?:code|pin)\s*(?:is|:|-)?\s*(\d{6})(?!\d)/i)?.[1]
    || plain.match(/(?<!\d)(\d{6})(?!\d)(?=[\s\S]{0,100}(?:verif|code))/i)?.[1] || null;
}
export function senderMatches(from: string, hint: string): boolean {
  const address = from.match(/<([^>]+)>/)?.[1] || from;
  return address.toLowerCase().includes(hint.toLowerCase().trim());
}