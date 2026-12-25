/** Only globally routed HTTP destinations, checked before every redirect hop. */
export function isPublicAddress(ip: string): boolean {
  let host = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (host.includes(':')) {
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice(7);
      if (mapped.includes('.')) return isPublicAddress(mapped);
      const p = mapped.split(':');
      if (p.length !== 2) return false;
      const a = parseInt(p[0], 16), b = parseInt(p[1], 16);
      return isPublicAddress(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`);
    }
    // Global unicast only; refuse local, multicast, documentation, transition and metadata ranges.
    return /^[23][0-9a-f]{3}:/.test(host) && !/^(?:2001:(?:db8|0|10|20):|2002:)/.test(host);
  }
  const p = host.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b,c] = p;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0 || (b === 2))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
export type ResolvePublic = (host: string) => Promise<string[]>;
async function resolveAddresses(host: string): Promise<string[]> {
  const records = await Promise.allSettled([Deno.resolveDns(host, 'A'), Deno.resolveDns(host, 'AAAA')]);
  return records.flatMap((r) => r.status === 'fulfilled' ? r.value : []);
}
export async function assertPublicUrl(input: string, resolve: ResolvePublic = resolveAddresses): Promise<URL> {
  const url = new URL(input);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Only public HTTP and HTTPS addresses are allowed.');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(host) || host === 'metadata.google.internal') throw new Error('Private destinations are not allowed.');
  const numeric = host.includes(':') || /^\d+(?:\.\d+){3}$/.test(host);
  const ips = numeric ? [host] : await resolve(host);
  if (!ips.length || ips.some((ip) => !isPublicAddress(ip))) throw new Error('The destination is not on the public internet.');
  return url;
}
export async function fetchPublic(input: string, init: RequestInit = {}, deps: { resolve?: ResolvePublic; fetch?: typeof fetch } = {}): Promise<Response> {
  let next = input;
  for (let hop = 0; hop <= 5; hop++) {
    const url = await assertPublicUrl(next, deps.resolve);
    const response = await (deps.fetch || fetch)(url, { ...init, redirect: 'manual', signal: init.signal || AbortSignal.timeout(12_000) });
    if (![301,302,303,307,308].includes(response.status)) return response;
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) throw new Error('Redirect has no destination.');
    next = new URL(location, url).href;
  }
  throw new Error('Too many redirects.');
}
