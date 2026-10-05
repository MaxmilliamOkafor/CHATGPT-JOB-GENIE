// Apollo and tailoring start only when you asked for them: Apollo when a
// follow-up is about to be sent, tailoring when you press a button (or
// switched "Auto-trigger on ATS detection" on yourself).
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

(async () => {
  // ---- Apollo: a search that found nobody is not run again for a day
  const store = {};
  let tabs = 0, runs = 0;   // runs: an Apollo search started
  global.chrome = {
    storage: { local: { get: async (k) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); return o; }, set: async (o) => { const v = o.jg_apollo_browser_jobs; if (v && Object.values(v).some((e) => e.state === 'running')) runs++; Object.assign(store, JSON.parse(JSON.stringify(o))); } } },
    tabs: { create: async () => { tabs++; throw new Error('apollo-ui-changed'); }, get: async () => ({}), remove: async () => {} },
  };
  globalThis.ContactEnrichment = { loadConfig: async () => ({ enabled: true, provider: 'apollo-browser' }) };
  const AB = require(path.join(DIR, 'apollo-browser.js'));
  const ctx = { company: 'Acme', title: 'Risk Analyst', location: 'Dublin, Ireland', domain: 'acme.com' };
  const key = AB.jobKey(ctx);
  store.jg_apollo_browser_jobs = { [key]: { state: 'complete', at: Date.now() - 3600000, revealed: [], result: { ok: true, results: [], reason: 'no-match', source: 'apollo-browser' } } };
  const r = await AB.lookup(ctx);
  t('a job Apollo found nobody for today is not searched again', runs === 0 && tabs === 0 && r.cached === true && r.reason === 'no-match', JSON.stringify(r) + ' runs ' + runs);
  store.jg_apollo_browser_jobs = { [key]: { state: 'attention', at: Date.now() - 3600000, revealed: [], result: { ok: false, results: [], reason: 'apollo-timeout' } } };
  await AB.lookup(ctx);
  t('a timeout is tried again', runs === 1, runs);
  store.jg_apollo_browser_jobs = { [key]: { state: 'complete', at: Date.now() - 25 * 3600000, revealed: [], result: { ok: true, results: [], reason: 'no-match' } } };
  await AB.lookup(ctx);
  t('and a day later the search runs again', runs === 2, runs);

  // ---- Apollo opens from one place: the follow-up about to be sent
  const pop = read('popup.js');
  const enrich = pop.slice(pop.indexOf('  async followupEnrich() {'), pop.indexOf('  async followupEnrich() {') + 3000);
  t('contact detection does not open Apollo by itself', /if \(cfg\.provider === 'apollo-browser' && !this\._apolloNow\) \{[\s\S]{0,400}return '';/.test(enrich));
  const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(pop)[0];
  t('the follow-up asks Apollo only once it is going out', /const held = await this\.followupApolloNow\(ctx\);/.test(auto)
    && auto.indexOf("cfg.followup_enabled === false") < auto.indexOf('followupApolloNow') && auto.indexOf('isNotAJobTitle') < auto.indexOf('followupApolloNow'));
  const now = pop.slice(pop.indexOf('  async followupApolloNow(ctx) {'), pop.indexOf('  async followupApolloNow(ctx) {') + 2000);
  t('not for a note without documents', /if \(!this\.followupAttachments\(\)\.length\)/.test(now));
  t('not for an employer the spam guard is holding', /checkSendPolicy\(/.test(now) && /policy\.skip/.test(now) && now.indexOf('policy.skip') < now.indexOf('this._apolloNow = true'));

  // ---- Tailoring: a job page opening does not start it
  const bg = read('background.js');
  t('the worker ignores a page asking to be tailored unless you switched it on',
    /return data\.jg_auto_trigger_on === true;/.test(bg) && /if \(!on\) \{ sendResponse\(\{ status: 'off' \}\); return; \}\s*forwardTailorTrigger\(message\);/.test(bg));
  t('only the toggle switches it on', /jg_auto_trigger_on: message\.enabled === true/.test(bg) && !/jg_auto_trigger_on: true/.test(bg));
  t('the popup ignores it too, and an old pending one', /this\.autoTriggerAllowed\(\)\.then\(\(on\) => \{\s*if \(!on\)/.test(pop)
    && /if \(!\(await this\.autoTriggerAllowed\(\)\)\) \{ try \{ await chrome\.storage\.local\.remove\(\['pending_extract_apply'\]\)/.test(pop));
  t('the job page itself does not ask unless switched on', /const on = await new Promise[\s\S]{0,200}jg_auto_trigger_on === true[\s\S]{0,200}if \(!on\) \{/.test(read('content.js')));
  t('the toggle starts unticked', /<input type="checkbox" id="autoTriggerToggle" \/>/.test(read('popup.html')));
  t('a run a page started waits for the site to confirm before its follow-up', /waitForSubmit: o\.waitForSubmit === true \|\| !!this\._autoTriggered/.test(pop) && /this\._autoTriggered = true;/.test(pop) && /this\._autoTriggered = false;   \/\/ you pressed it/.test(pop));

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
