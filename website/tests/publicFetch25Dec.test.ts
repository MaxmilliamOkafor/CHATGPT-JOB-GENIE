import { test, expect } from 'bun:test';
import { isPublicAddress, assertPublicUrl, fetchPublic } from '../supabase/functions/_shared/publicFetch';
for (const ip of ['127.0.0.1','10.0.0.1','172.16.1.1','192.168.0.1','169.254.169.254','100.100.100.200','::1','fe80::1','fc00::1','::ffff:7f00:1','::ffff:127.0.0.1']) test(`refuses ${ip}`, () => expect(isPublicAddress(ip)).toBe(false));
test('public IPv4 and IPv6 are accepted', () => { expect(isPublicAddress('8.8.8.8')).toBe(true); expect(isPublicAddress('2606:4700:4700::1111')).toBe(true); });
for (const url of ['file:///etc/passwd','http://localhost','http://127.1','http://2130706433','http://169.254.169.254/latest/meta-data','http://[::1]']) test(`refuses URL ${url}`, async () => { await expect(assertPublicUrl(url, async () => ['127.0.0.1'])).rejects.toThrow(); });
test('refuses a public name resolving to any private address', async () => { await expect(assertPublicUrl('https://example.org', async () => ['8.8.8.8','10.0.0.1'])).rejects.toThrow(); });
test('rechecks redirect before fetching private destination', async () => { let calls=0; await expect(fetchPublic('https://example.org', {}, { resolve: async () => ['8.8.8.8'], fetch: (async () => { calls++; return new Response(null,{status:302,headers:{location:'http://169.254.169.254/latest'}}); }) as typeof fetch })).rejects.toThrow(); expect(calls).toBe(1); });
