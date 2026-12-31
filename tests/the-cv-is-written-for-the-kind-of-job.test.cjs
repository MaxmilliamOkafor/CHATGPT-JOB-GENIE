// Max, 31 Dec 2026: "add this version C to job genie CV generation", with a
// professional summary "tailored to every possible job".
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
const A = require(path.join(R, 'aiapply-format.js')), C = require(path.join(R, 'role-cv.js')), PR = require(path.join(R, 'pdf-readback.js'));
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/version-c-base-cv.txt'), 'utf8');
const AD = 'We are hiring. You bring strong communication, documentation and stakeholder management. Requirements: Python, SQL, Kubernetes, Terraform, Tableau, Qlik, AWS IAM, SaaS and Looker experience.\n'.repeat(3);
const make = (title, posting) => C.finish(BASE, { title, posting: posting || AD, facts: BASE });
const part = (t, h) => { const m = new RegExp('^' + h + '\\n([\\s\\S]*?)(?=\\n\\n[A-Z][A-Z &/-]{3,}\\n|$(?![\\s\\S]))', 'm').exec(t); return m ? m[1].trim() : ''; };
const KINDS = {
  'Customer Success Manager - Tableau': 'csm', 'AWS Solutions Architect': 'cloudarch', 'Senior Solutions Engineer - EMEA': 'presales', 'Forward Deployed Engineer': 'fde', 'Technical Account Manager': 'tam',
  'Senior Product Manager, Applied AI': 'aipm', 'Product Manager II': 'pm', 'Technical Product Manager': 'datapm', 'Technical Program Manager, AI': 'tpm', 'Scrum Master': 'project', 'Data Engineer III': 'dataeng', 'Senior Data Analyst': 'dataanalyst',
  'Machine Learning Engineer': 'mleng', 'MLOps Engineer': 'mlops', 'Senior AI Engineer (m/f/d)': 'aieng', 'AI Solutions Architect': 'aiarch', 'Data Scientist': 'datasci', 'AI Research Engineer': 'research', 'Site Reliability Engineer': 'sre', 'Senior DevOps Engineer': 'devops',
  'Platform Engineer': 'platform', 'Cloud Engineer': 'cloudeng', 'Network Engineer': 'infra', 'Security Engineer': 'security', 'Security Architect': 'secarch', 'GRC Consultant': 'grc', 'Fraud Data Analyst': 'fincrime', 'Credit Risk Analyst': 'credit', 'Data Governance Manager': 'datagov',
  'Engineering Manager - Infrastructure': 'engmgr', 'Director of Data Engineering': 'dataleader', 'Head of AI': 'aileader', 'Software Engineer II': 'swe', 'Senior Backend Engineer': 'backend', 'Frontend Engineer': 'frontend', 'Full Stack Engineer': 'fullstack', 'QA Engineer': 'qa', 'iOS Developer': 'mobile',
  'Business Analyst': 'ba', 'Enterprise Architect': 'entarch', 'Data Architect': 'dataarch', 'Solution Architect': 'solarch', 'Cloud Account Executive - Tableau': 'sales', 'Business Development Manager': 'sales', 'Implementation Specialist': 'implement', 'AI Consultant': 'aiconsult', 'Technical Support Engineer': 'support',
  'Technical Writer': 'writer', 'Product Designer': 'design', 'Developer Advocate': 'devrel', 'Technical Trainer': 'training', 'FP&A Specialist': 'finance', 'Technical Recruiter': 'people', 'Supply Chain Manager': 'ops', 'Legal Counsel': 'legal', 'Trust and Safety Agent - Dublin 4': 'trust', 'Data Center Technician': 'datacentre', 'Product Marketing Manager': 'pmm', 'AI Tutor, Maths': 'aitutor',
};
test('every kind of job is told apart by its title', () => {
  for (const [t, id] of Object.entries(KINDS)) assert.equal(C.familyOf(t, '').id, id, t);
  assert.equal(C.familyOf('Director', 'You own the product roadmap, the backlog and product strategy. User stories. Product vision. '.repeat(5)).id, 'pm');
  assert.equal(C.familyOf('Head of Studio', '').id, 'general');
});
test('each kind gets its own summary, and nothing in it is made up', () => {
  const seen = new Map(), own = BASE.replace(/\s+/g, ' ');
  for (const t of Object.keys(KINDS)) {
    const r = make(t); assert.ok(r.changed, t + ' ' + r.why);
    const s = part(r.text, 'PROFESSIONAL SUMMARY');
    assert.match(s, / with \d+\+ years at Meta, Accenture, Citi and Solim Health\./, t);
    assert.match(s, /MSc in AI and Machine Learning, Imperial College London\.$/, t);
    const w = s.split(/\s+/).length; assert.ok(w >= 40 && w <= 85, t + ' ' + w + ' words');
    assert.doesNotMatch(s, /undefined|\{|\*|\bat Meta with\b/, t);
    (s.replace(/\d+\+ years/, '').match(/\d+/g) || []).forEach((n) => assert.ok(own.includes(n), t + ': the figure ' + n));
    seen.set(s, t);
  }
  assert.ok(seen.size >= 48, seen.size + ' different summaries for ' + Object.keys(KINDS).length + ' titles');
});
test('one line per bullet, all five jobs on page one, two pages, read back whole', () => {
  for (const t of Object.keys(KINDS)) {
    const r = make(t), exp = part(r.text, 'PROFESSIONAL EXPERIENCE'), b = exp.split('\n').filter((l) => /^- /.test(l)).map((l) => l.slice(2));
    assert.ok(b.length >= 19 && b.length <= 21, t + ' ' + b.length);
    assert.equal(new Set(b).size, b.length, t);
    b.forEach((x) => { const s = C.strong(x); assert.ok((s ? s.reduce((a, q, n) => a + A.width(q, 10.5, n === 1), 0) : A.width(x, 10.5, false)) <= 494, t + ': ' + x); (x.match(/\d+/g) || []).forEach((n) => assert.ok(BASE.includes(n), x)); });
    const pdf = A.buildCv(r.text, { posting: AD }), p = PR.read(pdf);
    assert.equal(p.pages.length, 2, t);
    assert.ok(p.pages[0].lines.some((l) => /Junior Analyst/.test(l)) && !/Citigroup/.test(p.pages[1].lines.join(' ')), t);
    assert.deepEqual(PR.check(pdf, { kind: 'cv', source: r.text, name: 'Maxmilliam Okafor', email: 'maxokafordev@gmail.com', phone: '+353 87 426 1508' }).problems, [], t);
  }
});
test('the ad\'s skills come first; a tool that is not yours never appears', () => {
  const s = part(make('Customer Success Manager').text, 'TECHNICAL SKILLS');
  ['Tableau', 'Looker', 'AWS IAM', 'Documentation', 'Stakeholder management', 'Communication'].forEach((k) => assert.ok(s.toLowerCase().includes(k.toLowerCase()), k));
  const q = C.finish(BASE.replace('Job skills: ', 'Job skills: Qlik, SaaS, Customer success, VPC, '), { title: 'Customer Success Manager', posting: AD, facts: BASE });
  assert.doesNotMatch(q.text, /Qlik|SaaS|Customer success,|VPC/);
  assert.doesNotMatch(part(make('Data Engineer', 'Python and SQL pipelines. '.repeat(20)).text, 'TECHNICAL SKILLS'), /Looker|IAM|ECS/);
});
test('the years come from your job dates, never from an old line in the profile', () => {
  const from2017 = Math.floor((new Date().getFullYear() * 12 + new Date().getMonth() - (2017 * 12 + 7)) / 12);
  const r = C.finish(BASE.replace('9+ years', '7+ years'), { title: 'Data Engineer', posting: AD, facts: 'Seven roles. 7+ years of experience.\n' + BASE });
  assert.ok(r.text.includes('with ' + from2017 + '+ years at Meta'));
});
test('every skill chosen is printed, in whole rows of three', () => {
  for (const t of ['Customer Success Manager', 'Data Engineer', 'Account Manager', 'AWS Solutions Architect']) {
    const r = make(t), want = /^Job skills: (.*)$/m.exec(r.text)[1].split(/, /);
    const lines = PR.read(A.buildCv(r.text, { posting: AD })).pages.flatMap((p) => p.lines), i = lines.indexOf('SKILLS');
    const got = lines.slice(i + 1, lines.indexOf('LANGUAGES')).flatMap((l) => l.split('  '));
    assert.deepEqual(got.slice().sort(), want.slice().sort(), t);
    assert.equal(want.length % 3, 0, t + ' ' + want.length);
  }
});
test('certificates only when the ad asks', () => {
  assert.doesNotMatch(make('Cloud Engineer').text, /CERTIFICATIONS/);
  const t = part(make('Cloud Engineer', AD + ' AWS certification strongly preferred.').text, 'CERTIFICATIONS');
  assert.match(t, /AWS Certified Solutions Architect/); assert.doesNotMatch(t, /CISSP/);
});
test('a line whose fact is not in the profile is never written; another person\'s CV is left alone', () => {
  const less = BASE.replace(/^- Trained 24 analysts.*\n/m, '');
  assert.doesNotMatch(C.finish(less, { title: 'Technical Trainer', posting: AD, facts: less }).text, /24 analysts/);
  const other = 'Jane Doe\nNurse\n\nPROFESSIONAL SUMMARY\nNurse.\n\nPROFESSIONAL EXPERIENCE\nMercy Hospital\nNurse\nJan 2020 - Present\n- Cared for patients.\n\nSKILLS\nCare\n';
  assert.equal(C.finish(other, { title: 'Nurse', posting: AD, facts: other }).text, other);
});
test('a line you added yourself stays, and a second run changes no job line', () => {
  const mine = BASE.replace('- Trained 24 analysts', '- Ran the office quiz for charity every quarter.\n- Trained 24 analysts');
  const a = C.finish(mine, { title: 'Data Analyst', posting: AD, facts: BASE }).text;
  assert.match(a, /office quiz/);
  assert.equal(part(C.finish(a, { title: 'Data Analyst', posting: AD, facts: BASE }).text, 'PROFESSIONAL EXPERIENCE'), part(a, 'PROFESSIONAL EXPERIENCE'));
});
test('the page and the popup both run it last, on every site that tailors', () => {
  const m = JSON.parse(fs.readFileSync(path.join(R, 'manifest.json'), 'utf8')).content_scripts.find((x) => x.js.includes('aiapply-format.js'));
  assert.ok(m.js.includes('role-cv.js') && m.js.indexOf('role-cv.js') < m.js.indexOf('content.js'));
  assert.match(fs.readFileSync(path.join(R, 'popup.html'), 'utf8'), /role-cv\.js/);
  for (const f of ['content.js', 'popup.js']) { const s = fs.readFileSync(path.join(R, f), 'utf8'); assert.ok(s.indexOf('RoleCv.finish(') > s.lastIndexOf('CvPolish.lastChecks('), f); }
});
