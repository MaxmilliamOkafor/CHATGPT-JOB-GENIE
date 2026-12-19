// Flow AI (chooseflow.ai) is named as such everywhere the user reads it, and the
// lookup order the text describes is the one the code runs: posting, LeadOcean,
// Flow AI, then Apollo (19 Dec 2026).
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = R('popup.html'), flow = R('flow-linkedin.js'), pop = R('popup.js'), nav = R('popup-navigation.js');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok', name); } catch (e) { fail++; console.log('FAIL', name, e.message); } };
t('the card is titled Flow AI and says it is chooseflow.ai, not flow.ai', () => {
  assert.ok(html.includes('LinkedIn through Flow AI <span'));
  assert.ok(/chooseflow\.ai, not the flow\.ai/.test(html));
  assert.ok(html.includes('Flow AI API key'));
});
t('the LeadOcean card is not labelled as Flow in the markup', () => {
  assert.ok(!html.includes('<!-- 2c. Flow:'));
});
t('no user-facing Flow string without AI in flow-linkedin.js', () => {
  const bad = flow.split('\n').filter((l) => !l.trim().startsWith('//') && l.includes("'") && /\bFlow\b(?!LinkedIn| AI)/.test(l));
  assert.deepStrictEqual(bad, []);
});
t('the status line puts LeadOcean first and Flow AI before Apollo', () => {
  assert.ok(!flow.includes('On, ahead of Apollo'));
  assert.ok(/when the posting and LeadOcean give no address, Flow AI finds the recruiter/.test(flow));
  assert.ok(!/only when the posting and Apollo found/.test(flow));
});
t('the code really runs LeadOcean before Flow AI and both before Apollo', () => {
  const body = pop.slice(pop.indexOf('async followupFlowEmail(ctx)'));
  assert.ok(body.indexOf('LeadOcean.findEmail(') < body.indexOf('FlowLinkedIn.findEmail('));
  const pre = pop.slice(pop.indexOf('// LeadOcean, then Flow AI, after the checks above'));
  assert.ok(pre.indexOf('followupFlowEmail(ctx)') < pre.indexOf('await this.followupEnrich()'));
});
t('the Connections chip and the missing-key notice say Flow AI', () => {
  assert.ok(nav.includes("['flow', 'Flow AI', 'Sends a LinkedIn note']"));
  assert.ok(pop.includes('add your Flow AI key in Settings, Connections'));
});
console.log(pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
