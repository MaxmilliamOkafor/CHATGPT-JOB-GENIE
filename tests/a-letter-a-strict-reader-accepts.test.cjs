// "Have 50 highly strict recruiters review it ... make it perfect to all"
// (Max, 25 Dec 2026). The facts stay; the stock phrases go.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
global.window = global; require(path.join(R, 'plain-wording.js')); const C = require(path.join(R, 'cv-polish.js'));
const test = require('node:test'), assert = require('node:assert');
const cv = ['Jane Doe', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present', '- Built Python backend services.', '- Rebuilt the PySpark pipeline.', '',
  'Accenture\tLondon', 'Solutions Architect', 'April 2021 - July 2022', '- Led 5 pre-sales bids.', '- Wrote the Terraform modules.', '- Moved a client to AWS microservices.', '',
  'Citi\tLondon', 'Data Analyst', 'May 2019 - March 2021', '- Automated the data feed using Airflow and Python.', '', 'SKILLS', 'Python'].join('\n');
const letter = (needs, more) => 'Jane Doe\n\nDear Fin team,\n\nI am applying for the Data Engineer role at Fin because it centres on ' + needs + ', the work I have been doing in my recent roles.\n\n' + (more || 'At Meta, I built Python backend services.') + '\n\nI would welcome the opportunity to discuss how I can contribute.\n\nKind regards,\nJane Doe';
const read = (n, m) => C.letterRead(letter(n, m), cv).letter;
test('the opener names the employer whose bullets show the work', () => {
  assert.match(read('technical pre-sales'), /role at Fin\. It centres on technical pre-sales, the work I did at Accenture\./);
  assert.match(read('Python'), /the work I do at Meta\./);
  assert.match(read('data pipelines, infrastructure as code and Airflow'), /It centres on data pipelines, infrastructure as code and Airflow, work I have done at Accenture and Citi\./);
});
test('a need no bullet shows is not named; with none shown the opener is left alone', () => {
  const l = read('Rust and Python'); assert.match(l, /It centres on Python, /); assert.doesNotMatch(l, /Rust/);
  assert.match(read('Rust'), /because it centres on Rust/);
});
test('stock phrases go and the facts stay', () => {
  const l = read('Python', 'At Meta, I built Python backend services so data is ready before the deadline rather than after it.\n\nThe role also calls for AWS: at Accenture, I moved a client to AWS microservices.');
  assert.match(l, /the work I do at Meta\.\n\nIn my current role, I built/); assert.match(l, /before the deadline\./);
  assert.match(l, /I also bring experience in AWS: at Accenture, I moved a client/);
  assert.match(l, /I would welcome a conversation about how I can help\./);
});
test('reading it twice changes nothing more', () => { const a = read('Python'); assert.equal(C.letterRead(a, cv).letter, a); });
test('the job title is never part of the employer', () => {
  assert.equal(C.employerNotTitle('Experian Senior Software Engineer', 'Senior Software Engineer - Python'), 'Experian');
  assert.equal(C.employerNotTitle('Octopus Energy Group', 'Data Engineer'), 'Octopus Energy Group');
  assert.equal(C.employerNotTitle('Senior Software', 'Senior Software Engineer'), 'Senior Software');
});
test('a page read again while tailoring runs keeps the clean names', () => {
  const P = fs.readFileSync(path.join(R, 'popup.js'), 'utf8').replace(/\r/g, '');
  const at = P.indexOf('this.currentJob = reconciled;'); assert.ok(at > 0);
  assert.match(P.slice(at, at + 420), /this\.cleanJobNames\(\);/);
});
