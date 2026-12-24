// The popup and the background saving at the same moment lost one of the two
// entries, a different one each time (24 Dec 2026). Same for follow-ups sent.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
const code = fs.readFileSync(path.join(R, 'audit-log.js'), 'utf8');
function storage() {
  const store = {}; const copy = (x) => JSON.parse(JSON.stringify(x));
  const later = (f) => setTimeout(f, 5 + Math.random() * 15);
  return { store, local: {
    get: (k, cb) => { later(() => { const o = {}; [].concat(k).forEach((x) => { if (x in store) o[x] = copy(store[x]); }); cb(o); }); },
    set: (o, cb) => { later(() => { Object.assign(store, copy(o)); if (cb) cb(); }); },
  } };
}
test('five writers at once: every line is kept, once, in order', async () => {
  const st = storage();
  const parts = [0, 1, 2, 3, 4].map(() => { const g = { chrome: { storage: st, runtime: { getManifest: () => ({ version: 'x' }) } }, console: { warn() {}, error() {} }, setTimeout, clearTimeout }; g.globalThis = g; vm.createContext(g); vm.runInContext(code, g); return g.JGAudit; });
  parts.forEach((p, i) => { p.event('t', 'entry ' + i); p.flush(); });
  await new Promise((r) => setTimeout(r, 2800));
  const got = st.store.jg_audit.filter((x) => /^entry/.test(x.what));
  assert.deepEqual(got.map((x) => x.what).sort(), [0, 1, 2, 3, 4].map((i) => 'entry ' + i));
  const all = st.store.jg_audit.map((x) => x.at);
  assert.deepEqual(all, all.slice().sort((a, b) => a - b));
});
test('two follow-ups logged at once are both kept', async () => {
  const st = storage(); global.chrome = { storage: st, runtime: {} }; global.window = global;
  const F = require(path.join(R, 'followup-email.js'));
  await Promise.all([F.markSent('a|a@x.com', { to: 'a@x.com' }), F.markSent('b|b@y.com', { to: 'b@y.com' })]);
  assert.deepEqual(Object.keys(st.store.followup_sent_log).sort(), ['a|a@x.com', 'b|b@y.com']);
});
