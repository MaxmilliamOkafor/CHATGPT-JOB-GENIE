// "Do you have experience with X?" was Yes for any X (BlueVoyant on JazzHR,
// 26 Dec 2026: SIEM/EDR, Microsoft security, five years as a Sales Engineer).
// Yes now needs the profile to show it; otherwise the question is left open.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const P = { first_name: 'Sam', last_name: 'Lee', country: 'Ireland', skills: [{ name: 'Python' }, { name: 'Azure' }, 'CI/CD', 'C++'],
  _docText: 'Sales Engineer with Salesforce, SIEM and Sentinel',   // the tailored CV carries the ad's words
  professional_experience: [
    { company: 'Acme', title: 'Solutions Architect', startDate: '2016-01', endDate: 'Present', bullets: ['Acted as technical lead on five pre-sales bids for client CTOs.', 'Moved a client to AWS microservices on EKS with Terraform.', 'Mentored four engineers.', 'Built an internal tool that sales engineers use daily.'] },
    { company: 'Bank', title: 'Data Analyst', startDate: '2012-01', endDate: '2015-12', bullets: ['Automated the daily feed using Airflow and SQL Server.', 'Built Power BI and Tableau reports.'] }] };
function page(html) {
  const w = new JSDOM('<body>' + html + '</body>', { url: 'https://acme.applytojob.com/apply/1', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.HTMLElement.prototype.getClientRects = function () { return [1]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentElement; } });
  w.CSS = w.CSS || { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  for (const f of ['ats-platforms.js', 'autofill-core.js']) w.eval(read(f));
  return w;
}
const YES = ['Do you have experience with Python?', 'Do you have experience with C++?', 'Do you have hands-on experience with Kubernetes?', 'Are you proficient in SQL Server or Oracle?',
  'Do you have experience with cloud platforms (AWS, Azure or GCP)?', 'Do you have experience with Infrastructure as Code?', 'Do you have pre-sales experience?',
  'Do you have experience mentoring engineers?', 'Do you have experience as a Solutions Architect?', 'Do you have 5+ years of experience with Python?', 'Do you have experience with BI tools such as Tableau or Looker?'];
const OPEN = ['Do you have hands-on experience with SIEM and EDR/XDR technologies in production environments?',
  'Do you have hands-on experience with Microsoft security products (such as Sentinel, Defender or Purview) in a technical or pre-sales capacity?',
  'Do you have at least 5 years of experience as a Sales Engineer?', 'Do you have experience with Salesforce?', 'Do you have experience with C#?',
  'Do you have experience with Python and Salesforce?', 'Do you have 5+ years of experience with Salesforce?', 'Do you have experience with Welding robots?'];
test('Yes for what the profile shows, open for what it does not', () => {
  const w = page(''), C = w.AutofillCore;
  for (const q of YES) assert.equal(C.yesNoFor(q, P), 'Yes', q);
  for (const q of OPEN) assert.equal(C.yesNoFor(q, P), '', q);
  // Never a No on your behalf below the years you have; the years box always gets a number.
  assert.equal(C.answerFor('How many years of experience do you have with Salesforce?', Object.assign({}, P, { _docText: '' })), '7');
  w.close();
});
test('the form: a list and a pair of buttons stay open, the backed ones are answered', async () => {
  const sel = (id, q) => `<div><label for="${id}">${q}</label><select id="${id}"><option value="">Select</option><option>Yes</option><option>No</option></select></div>`;
  const rad = (n, q) => `<fieldset><legend>${q}</legend><label><input type="radio" name="${n}" id="${n}y" value="Yes">Yes</label><label><input type="radio" name="${n}" id="${n}n" value="No">No</label></fieldset>`;
  const w = page('<form>' + sel('a', 'Do you have experience with Salesforce?') + sel('b', 'Do you have experience with Terraform?') + rad('c', 'Do you have experience with SIEM technologies?') + rad('d', 'Do you have experience with Python?') + '</form>');
  await w.AutofillCore.fillContainer(w.document, P, {});
  const g = (i) => w.document.getElementById(i);
  assert.deepEqual([g('a').value, g('b').value, g('cy').checked, g('cn').checked, g('dy').checked], ['', 'Yes', false, false, true]);
  w.close();
});
test('an answer saved for one tool is not given for another', () => {
  const w = page(''), C = w.AutofillCore;
  const saved = { application_answers: { 'Do you have experience with Kafka in a production environment?': 'Yes' } };
  assert.notEqual(C.answerFor('Do you have experience with Salesforce in a production environment?', Object.assign({}, P, saved)), 'Yes');
  assert.equal(C.sameClaim('Do you have experience with Kafka?', 'Do you have hands-on experience with Kafka?'), true);
  assert.equal(C.sameClaim('Do you have experience with Kafka?', 'Do you have experience with Salesforce?'), false);
  assert.equal(C.sameClaim('Are you willing to relocate?', 'Would you relocate?'), true);
  w.close();
});
