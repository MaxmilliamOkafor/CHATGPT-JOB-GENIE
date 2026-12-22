// THE DEFAULT FOLLOW-UP IS THE OWNER'S OWN WORDING.
//
// The owner supplied the note they want sent by default, so it does not
// have to be re-chosen or re-edited on every application. It renders to
// exactly that text, with the phone and LinkedIn in the owner's format.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
let store = {};
global.chrome = { storage: { local: { get(k, cb) { cb(Object.assign({}, store)); }, set(o, cb) { Object.assign(store, o); cb && cb(); } } } };
require(require('path').join(__dirname, '..', 'followup-email.js'));
const F = global.FollowupEmail;
const std = F.BUILT_IN_TEMPLATES.find((x) => x.id === 'standard');
const tokens = F.buildTokens({
  contactName: '', email: 'careers@grafana.com', title: 'Engineering Manager', company: 'Grafana Labs',
  referenceBlock: 'Job title: Engineering Manager', attachmentNames: ['cv.docx', 'cl.docx'],
  myName: 'Maxmilliam Okafor', myEmail: 'maxokafordev@gmail.com', myPhone: '+353 087 426 1508',
  myLinkedin: 'https://linkedin.com/in/maxokafor', headline: 'an engineering leader',
});
const out = F.renderBlock(std.body, tokens);
const WANT = [
  'Dear Hiring Manager,',
  '',
  'I applied for the Engineering Manager role at Grafana Labs today and wanted to flag it in case it helps to have it on your radar.',
  '',
  'Details to locate my application:',
  'Job title: Engineering Manager',
  '',
  'I submitted my application through the careers page with the email address maxokafordev@gmail.com.',
  '',
  'I have attached my CV and cover letter for convenience.',
  '',
  'I am an engineering leader, and I would be glad to walk through how that maps to what the team needs. Happy to send anything further that would be useful.',
  '',
  'Kind regards,',
  '',
  'Maxmilliam Okafor',
  '+353 87 426 1508',
  'maxokafordev@gmail.com',
  'https://www.linkedin.com/in/maxokafor/',
].join('\n');
t('  renders to the owner\'s text exactly', out === WANT, '\n' + out);
// No one's address is written into the template: it comes from the profile.
t('  the template holds no email address of its own', !/@/.test(std.body.replace(/\{\{[a-z_]+\}\}/g, '')), std.body);
const smartT = F.BUILT_IN_TEMPLATES.find((x) => x.id === 'smart');
t('  ...nor does Smart', !/@|maxokafor|426 1508/i.test(smartT.body), smartT.body);
const other = F.renderBlock(std.body, Object.assign({}, F.buildTokens({ contactName: '', email: 'c@x.com', title: 'EM', company: 'G', referenceBlock: 'Job title: EM', attachmentNames: [],
  myName: 'Alex Example', myEmail: 'alex@example.com', myPhone: '+44 7700 900123', myLinkedin: 'https://www.linkedin.com/in/alex-example', headline: 'an engineer' })));
t('  another profile gets its own address and sign-off', /email address alex@example\.com\./.test(other) && /Alex Example\n\+44 7700 900123\nalex@example\.com/.test(other) && !/maxokafor/i.test(other), other);
t('  and never claims an attachment that is not there',
  !/attached my CV/.test(F.renderBlock(std.body, Object.assign({}, tokens, { attachment_note: '' }))), '');
(async () => {
  const r = await F.listTemplates();
  // The owner prefers their own wording: Standard is the default, named
  // "Standard follow-up (recommended)", and Smart stays one click away.
  t('  Standard is the default', r.activeId === 'standard', r.activeId);
  t('  ...named "Standard follow-up (recommended)"', r.active.name === 'Standard follow-up (recommended)', r.active.name);
  t('  ...and Smart is still there, without a second "(recommended)"', r.templates.some((x) => x.id === 'smart' && !/recommended/i.test(x.name)), JSON.stringify(r.templates.map((x) => x.name)));
  store = { followup_active_template: 'smart', followup_default_standard_v3: true, followup_default_smart_v1: true,
    followup_templates: [{ id: 'smart', builtIn: true, name: 'Smart: written for recruiter or hiring manager (recommended)', subject: 's', body: 'b' }, { id: 'standard', builtIn: true, name: 'Standard', subject: 's', body: 'b' }] };
  const rb = await F.listTemplates();
  t('  someone on the old Smart default goes back to Standard once', rb.activeId === 'standard', rb.activeId);
  t('  ...and saved built-ins show their current names', rb.templates.find((x) => x.id === 'smart').name === 'Smart (recruiter or hiring manager)', rb.templates.find((x) => x.id === 'smart').name);
  store.followup_active_template = 'smart';
  const rc = await F.listTemplates();
  t('  Smart picked again afterwards is kept', rc.activeId === 'smart', rc.activeId);
  store = { followup_active_template: 'concise', followup_default_standard_v3: true };
  const r2 = await F.listTemplates();
  t('  ...once: a template chosen afterwards is kept', r2.activeId === 'concise', r2.activeId);
  store = { followup_templates: [{ id: 'standard', builtIn: true, name: 'old', subject: 's', body: 'old body' }] };
  const r3 = await F.listTemplates();
  t('  an unedited saved preset takes the new wording', r3.templates.find((x) => x.id === 'standard').body === std.body, r3.active.body);
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
