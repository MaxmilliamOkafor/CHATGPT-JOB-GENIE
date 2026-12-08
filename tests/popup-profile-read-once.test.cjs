// The popup reads the saved profile once per opening, not 4 times (8 Dec 2026).
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const a = src.indexOf('// ============ ONE PROFILE READ PER OPENING');
const b = src.indexOf('// ============ GLOBAL ERROR HANDLER');
assert(a > 0 && b > a, 'block present');
let calls = [];
class R { constructor(body, ok = true) { this.body = body; this.ok = ok; } clone() { return new R(this.body, this.ok); } async json() { return JSON.parse(this.body); } }
const window = { fetch: async (u, i) => { calls.push([u, (i && i.method) || 'GET']); await new Promise((r) => setTimeout(r, 5)); return new R('[{"user_id":"u1","first_name":"Max"}]'); } };
global.DOMException = global.DOMException || class extends Error { constructor(m, n) { super(m); this.name = n; } };
new Function('window', 'SUPABASE_URL', src.slice(a, b))(window, 'https://x.supabase.co');
(async () => {
  const U = 'https://x.supabase.co/rest/v1/profiles?user_id=eq.u1';
  const rs = await Promise.all([window.fetch(U + '&select=*'), window.fetch(U + '&select=*', {}), window.fetch(U + '&select=*', { signal: new AbortController().signal })]);
  assert.strictEqual(calls.length, 1, 'three reads, one request');
  for (const r of rs) assert.strictEqual((await r.json())[0].first_name, 'Max');
  await window.fetch(U + '&select=preferred_ai_provider,openai_enabled');
  assert.strictEqual(calls.length, 1, 'column subset served by the full read');
  await window.fetch(U, { method: 'PATCH', body: '{}' });
  assert.strictEqual(calls.length, 2, 'write goes through');
  await window.fetch(U + '&select=*');
  assert.strictEqual(calls.length, 3, 'read after a write is fresh');
  await window.fetch('https://x.supabase.co/rest/v1/applications?x=1');
  await window.fetch('https://x.supabase.co/rest/v1/applications?x=1');
  assert.strictEqual(calls.length, 5, 'other tables untouched');
  console.log('popup-profile-read-once: 7 passed');
})().catch((e) => { console.error(e); process.exit(1); });
