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
  assert.match(read('Rust'), /It centres on data pipelines, the work I do at Meta\./);
});
test('stock phrases go and the facts stay', () => {
  const l = read('Python', 'At Meta, I built Python backend services so data is ready before the deadline rather than after it.\n\nThe role also calls for AWS: at Accenture, I moved a client to AWS microservices.');
  assert.match(l, /the work I do at Meta\.\n\nIn my current role, I built/); assert.match(l, /before the deadline\./);
  assert.match(l, /At Accenture, I also moved a client/);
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

// "Improve to maximise the 50-reviewer count" (Max, 25 Dec 2026).
const LS = require(path.join(R, 'letter-story.js')) && (global.LetterStory || window.LetterStory);
test('the opener names the languages and tools the ad asks for most, when a bullet shows them', () => {
  const ad = 'Build monitoring with Airflow. Python and Python and SQL. Rust, Rust, Rust.';
  assert.match(C.letterRead(letter('Airflow'), cv, ad).letter, /It centres on data pipelines, Airflow and Python, /);
  assert.doesNotMatch(C.letterRead(letter('Airflow'), cv, ad).letter, /Rust|SQL/);
});
test('your own reason goes in, only for that employer or topic, and only once', () => {
  const raw = 'Octopus Energy: I use your chargers every week\nhealth, patients: I want my work to help patients.';
  assert.equal(LS.whyFor(raw, { company: 'Octopus Energy Group', description: '' }), 'I use your chargers every week.');
  assert.equal(LS.whyFor(raw, { company: 'Acme', description: 'patients patients health' }), 'I want my work to help patients.');
  assert.equal(LS.whyFor(raw, { company: 'Acme', description: 'patients once' }), '');
  assert.equal(LS.whyFor('', { company: 'Acme' }), '');
  const l = LS.addWhy('Dear X team,\n\nI am applying for the Y role at X. It fits.\n\nMore.', 'I like it.');
  assert.match(l, /It fits\. I like it\.\n\nMore\./); assert.equal(LS.addWhy(l, 'I like it.'), l);
  const r = C.lastChecks(cv, letter('Python'), { posting: 'Python', company: 'Fin', why: 'Fin: I read your engineering blog.' });
  assert.match(r.letter, /I read your engineering blog\./);
});
test('a paragraph that opens "I also" names its employer', () => {
  assert.match(read('Python', 'Previously, at Accenture, I led bids. At Citi, I built the feed.\n\nI also redesigned the alerts.'), /\n\nAt Citi, I also redesigned/);
});
test('a failing keyword service is waited for once per retry', () => {
  const P = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
  assert.doesNotMatch(P, /backoffDelay/); assert.match(P, /Retrying AI extraction in/);
});
test('the Skills keep skills: no subject word nothing shows, no bare adjective', () => {
  const c = cv.replace('SKILLS\nPython', 'SKILLS\nTools: Python, Git\nMethods & professional skills: Ownership, Pricing, Creative, Billing\n\nLANGUAGES\nEnglish');
  const go = (profileText) => C.lastChecks(c, '', { posting: 'Python pricing billing creative ownership', company: 'X', profileText }).cv;
  assert.match(go(''), /Tools: Python, Git/); assert.match(go(''), /Creativity/); assert.doesNotMatch(go(''), /Pricing|Billing|Creative\b/);
  assert.match(go('I ran billing for two years'), /Billing/);
});

// Fifteen live ads (25 Dec 2026).
test('"it matches the work I do best" becomes the work the title names, only when bullets show it', () => {
  const vague = (t) => 'Jane\n\nDear X team,\n\nI am applying for the ' + t + ' role at X because it matches the work I do best.\n\nMore.\n\nSincerely,\nJane';
  assert.match(C.letterRead(vague('Partner Solutions Architect'), cv, 'ad').letter, /It centres on (?:solution architecture and )?technical pre-sales, the work I did at Accenture\./);
  assert.match(C.letterRead(vague('Head Chef'), cv, 'ad').letter, /matches the work I do best/);
});
test('the popup reads the country, keeps an ad\'s lines, and finds SmartRecruiters\' hidden place', () => {
  const P = fs.readFileSync(path.join(R, 'popup.js'), 'utf8'), N = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
  assert.match(P, /loc\.address\.addressCountry/); assert.match(P, /String\(data\.description\)\.replace\(/);
  assert.match(P, /mk\('addressLocality'\), mk\('addressCountry'\)/); assert.match(N, /ld\.location \|\| marked \|\|/);
});
test('every skill the opener names is shown by an employer it names', () => {
  const roles = {}; let co = '';
  cv.split('\n').forEach((x, i, a) => { if (/^[-•]/.test(x.trim())) roles[co] = (roles[co] || '') + ' ' + x; else { const m = /^(Meta|Solim Health|Accenture|Citi)\b/.exec(x); if (m) co = m[1]; } });
  for (const need of ['Kubernetes', 'CI/CD', 'Airflow', 'Terraform']) {
    const out = C.letterRead('Jane\n\nDear X team,\n\nI am applying for the Full Stack Engineer role at X because it centres on ' + need + ', the work I have been doing in my recent roles.\n\nMore.\n\nSincerely,\nJane', cv, 'Python Python Python SQL SQL React').letter;
    const m = /It centres on (.+?), (?:the )?work I (?:do|did|have done) at ([^.]+)\./.exec(out);
    if (!m) continue;
    for (const t of ['Python', 'SQL', 'React', 'Airflow', 'Terraform']) if (new RegExp('\\b' + t + '\\b').test(m[1])) {
      const named = Object.keys(roles).filter((c) => m[2].includes(c));
      assert.ok(named.some((c) => new RegExp('\\b' + t + '\\b').test(roles[c])), t + ' is not shown at ' + m[2]);
    }
  }
});

// Three letters read before sending (25 Dec 2026).
test('a two-sentence story leaves whole: no sentence is stuck onto another story', () => {
  const long = 'I built things that worked for many people in many places over a long time. '.repeat(16);
  const l = 'Jane\n\nDear X team,\n\nI am applying for the Engineer role at X.\n\n' + long + '\n\nThe role is built around AI: at Meta, I delivered ranking models. It also calls for React: at Meta, I rewrote the tool in React and GraphQL. It had been slow enough that people raised tickets.\n\nSincerely,\nJane';
  const out = C.letterRead(l, cv, 'ad').letter;
  assert.doesNotMatch(out, /ranking models\. It had been slow/);
});
test('both tailoring paths write the letter from the CV, and React or Spark ads hear about that work', () => {
  assert.match(fs.readFileSync(path.join(R, 'content.js'), 'utf8'), /AiApplyFormat\.letter\(coverTextOut/);
  const F = fs.readFileSync(path.join(R, 'aiapply-format.js'), 'utf8');
  assert.match(F, /webAd && /); assert.match(F, /sparkAd && /); assert.match(F, /adsAd && /); assert.match(F, /fraudAd && /);
});

test('a deployment pipeline is not offered as data pipeline work', () => {
  const out = C.letterRead('Jane\n\nDear X team,\n\nI am applying for the Data Engineer role at X because it centres on AWS and CI/CD, the work I have been doing in my recent roles.\n\nMore.\n\nSincerely,\nJane', cv, 'Airflow Airflow Python').letter;
  const m = /It centres on (.+?), .*? at ([^.]+)\./.exec(out);
  assert.ok(m && /data pipelines/.test(m[1]) && /Citi|Meta/.test(m[2]), out.slice(0, 260));
});
test('the CV leads each role with the work the letter tells, and keeps every bullet', () => {
  const a = '- Ran the billing service for many teams across three regions.', b = '- Rewrote the internal campaign diagnostics tool in React and GraphQL.', c = '- Mentored two junior engineers through their first year at work.';
  const doc = ['Jane Doe', '', 'PROFESSIONAL EXPERIENCE', 'Engineer | Meta 01/2023 – Present', a, c, b, '', 'EDUCATION', 'BSc | Uni 2020'].join('\n');
  const out = C.storiesFirst(doc, 'At Meta, I rewrote the internal campaign diagnostics tool in React and GraphQL.');
  assert.ok(out.indexOf(b) < out.indexOf(a) && out.indexOf(a) < out.indexOf(c), out);
  assert.deepEqual(out.split('\n').sort(), doc.split('\n').sort());
  assert.equal(C.storiesFirst(doc, ''), doc);
});
test('the job title decides the topic, and both tailoring paths pass it', () => {
  const W = require(path.join(R, 'letter-story.js')).whyFor;
  const raw = 'security engineer, threat: I like security work.\ndata engineer, analytics: I like figures people can trust.';
  assert.match(W(raw, { company: 'B', title: 'Data Engineer', description: 'threat threat threat threat' }), /figures/);
  for (const f of ['content.js', 'popup.js']) assert.match(fs.readFileSync(path.join(R, f), 'utf8'), /whyTitle: /);
});
test('an "Every job" reason is used only when no company or topic line fits', () => {
  const W = require(path.join(R, 'letter-story.js')).whyFor;
  const raw = 'Every job: I like owning work from design to live use.\nhealth, patients: I want my work to help patients.\nAcme: I use your product every day.';
  assert.match(W(raw, { company: 'Beta', description: 'We sell shoes.' }), /owning work/);
  assert.match(W(raw, { company: 'Beta', description: 'patients and patients and health' }), /help patients/);
  assert.match(W(raw, { company: 'Acme', description: 'patients patients patients' }), /your product/);
  assert.equal(W('health: I want my work to help patients.', { company: 'Beta', description: 'shoes' }), '');
});
test("an ad's capital does not stay in the middle of your sentence", () => {
  const doc = 'Jane\n\nPROFESSIONAL EXPERIENCE\nEngineer | Meta 01/2023 – Present\n- Wrote the Terraform modules, reducing environment Provisioning from weeks to a single run.\n\nEDUCATION\nBSc | Uni 2020';
  assert.match(C.lastChecks(doc, '', { posting: 'x' }).cv, /environment provisioning from/);
});
