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
  'I submitted my application through the careers page using the email ID: (maxokafordev@gmail.com).',
  '',
  'I have attached my CV and cover letter for convenience.',
  '',
  'I am an engineering leader, and I would be glad to walk through how that maps to what the team needs. Happy to send anything further that would be useful.',
  '',
  'Kind regards,',
  '',
  'Maxmilliam',
  '+353 874 261 508',
  'Maxokafordev@gmail.com',
  'https://www.linkedin.com/in/maxokafor/',
].join('\n');
t('  renders to the owner\'s text exactly', out === WANT, '\n' + out);
t('  and never claims an attachment that is not there',
  !/attached my CV/.test(F.renderBlock(std.body, Object.assign({}, tokens, { attachment_note: '' }))), '');
(async () => {
  const r = await F.listTemplates();
  // The owner asked for the better note: Smart is the default now, and
  // Standard (their own wording) stays one click away.
  t('  Smart is the default', r.activeId === 'smart', r.activeId);
  t('  ...and Standard is still there', r.templates.some((x) => x.id === 'standard'), '');
  store = { followup_active_template: 'concise', followup_default_standard_v3: true };
  const r2 = await F.listTemplates();
  t('  ...once: a template chosen afterwards is kept', r2.activeId === 'concise', r2.activeId);
  store = { followup_templates: [{ id: 'standard', builtIn: true, name: 'old', subject: 's', body: 'old body' }] };
  const r3 = await F.listTemplates();
  t('  an unedited saved preset takes the new wording', r3.templates.find((x) => x.id === 'standard').body === std.body, r3.active.body);
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
