// 27 December 2026. Eleven real CVs read as a strict recruiter reads them. Each
// role now leads with the work its ad asks about; the projects, their endings
// and Skills follow the ad too. No bullet is lost or reworded on the way.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'letter-story.js', 'cv-polish.js']) require(path.join(ROOT, f));
const P = globalThis.CvPolish;
const FX = path.join(__dirname, 'fixtures', 'ads-27dec'), ZD = path.join(__dirname, '..', 'website', 'tests', 'fixtures');
const read = (n) => fs.readFileSync(n.includes('/') ? n : path.join(FX, n + '.txt'), 'utf8');
const base = read(path.join(ZD, 'max-tailor-base-cv.txt'));
const PROJECTS = [
  { name: 'SignalDesk', techStack: 'Python, LLMs (RAG), Kafka, FastAPI, React, AWS', liveUrl: 'https://x.github.io/signaldesk/', codeUrl: 'https://github.com/x/signaldesk', bullets: ['Streams live financial news and filings through an LLM that extracts ticker level sentiment, citing the source line behind every signal and testing itself for hallucination.'] },
  { name: 'DriftGuard', techStack: 'Python, MLflow, Evidently, Docker, Kubernetes, GitHub Action', liveUrl: 'https://x.github.io/driftguard/', codeUrl: 'https://github.com/x/driftguard', bullets: ['Open source framework that detects data and concept drift in a deployed model, then retrains, validates and canary deploys the replacement without human intervention.'] },
  { name: 'LedgerLens', techStack: 'Python, Docker, REST API documentation (OpenAPI/Swagger)', liveUrl: 'https://x.github.io/ledgerlens/', codeUrl: 'https://github.com/x/ledgerlens', bullets: ['Credit risk API that returns the reasons behind every score alongside a fairness audit and a published model card, with a live demo that updates both as inputs change.'] },
];
const PROFILE = JSON.stringify(['Python', 'SQL', 'AWS', 'Azure', 'Kubernetes', 'Docker', 'Terraform']) + ' ' + base + ' ' + JSON.stringify(PROJECTS);
const titled = (t) => { const L = base.split('\n'); L[1] = t; return L.join('\n'); };
const jobs = (t) => t.split(/\n(?:TECHNICAL )?PROJECTS/)[0].split('\n').filter((x) => /^- /.test(x));
// The first bullet under an employer.
const leads = (cv, co) => { const L = cv.split('\n'); const at = L.findIndex((x) => x.startsWith(co)); return L.slice(at).find((x) => /^- /.test(x)); };
const fit = (title, ad) => P.bulletsForThisAd(titled(title), ad, '');

test('a Cloud Security job: security architecture first', () => assert.match(leads(fit('Senior Cloud Security Engineer', read('icsec')), 'Accenture'), /security architecture/));
test('a pre-sales job at MongoDB: the bids, and the MongoDB work', () => {
  const cv = fit('Solutions Architect', read('mongosa'));
  assert.match(leads(cv, 'Accenture'), /pre-sales bids/); assert.match(leads(cv, 'Solim'), /MongoDB/);
});
test('an ML job: the models, not the paperwork', () => {
  const cv = fit('Staff Machine Learning Scientist', read('icmls'));
  assert.match(leads(cv, 'Meta'), /ranking model/); assert.match(leads(cv, 'Solim'), /natural language|NLP|speech/); assert.doesNotMatch(leads(cv, 'Accenture'), /pre-sales/);
});
test('a full-stack job: the React work', () => { const cv = fit('Full-Stack Software Engineer', read('stripe')); assert.match(leads(cv, 'Meta'), /React/); assert.match(leads(cv, 'Solim'), /React/); });
test('the same bullets, word for word, and a second pass moves nothing', () => {
  for (const [t, a] of [['Senior Cloud Security Engineer', 'icsec'], ['Solutions Architect', 'mongosa'], ['Staff Machine Learning Scientist', 'icmls'], ['Full-Stack Software Engineer', 'stripe']]) {
    const ad = read(a), one = fit(t, ad);
    assert.deepEqual(jobs(one).slice().sort(), jobs(titled(t)).slice().sort()); assert.equal(P.bulletsForThisAd(one, ad, ''), one);
  }
});
const page = (skills, projects) => `Sam Lee
Platform Engineer
Dublin, Ireland | sam@example.com

PROFESSIONAL SUMMARY
Developer with 7+ years at Acme.

PROFESSIONAL EXPERIENCE
Acme	Dublin
Engineer
2020 - Present
- Built the billing service in Python on AWS.

PROJECTS

${projects.map((p) => `${p.name}\n${p.techStack}\n\u2022 ${p.bullets[0].split(',')[0]}.\nLive demo: ${p.liveUrl} | Code: ${p.codeUrl}`).join('\n\n')}

TECHNICAL SKILLS
${skills}

EDUCATION
MSc Artificial Intelligence`;
const ZINC = read(path.join(ZD, 'ads-26dec', 'pin.txt')), DOCO = read(path.join(ZD, 'ads-26dec', 'bamboo.txt'));
test('what the ad says you will not do is not in Skills (Zinc)', () => {
  const t = P.skillsForThisAd(page('Tools: Python, TypeScript, AWS, MCP, Notion\nJob skills: Procurement, Vendor management, Product engineering, Organised, Slack, Automation, Workflow tools', PROJECTS.slice(0, 2)), ZINC, PROFILE);
  assert.doesNotMatch(t, /Procurement|Vendor management|Product engineering|Organised/); assert.match(t, /MCP, Notion/); assert.match(t, /Slack, Automation, Workflow tools/);
});
test('a word misread from the ad is not in Skills ("embed security")', () => {
  const t = P.skillsForThisAd(page('Tools: Python, Terraform, AWS, Docker, CI/CD\nJob skills: Embeddings, KPI, Observability, Supportive, GCP, Google Cloud', PROJECTS.slice(0, 2)), DOCO, PROFILE);
  assert.match(t, /Job skills: Observability, GCP, Google Cloud$/m);
});
test('the project this ad would ask about is on the CV (DOCOsoft: canary releases, rollback)', () => {
  const t = P.projectsForThisAd(page('Tools: Python, AWS, Docker', [PROJECTS[0], PROJECTS[2]]), DOCO, PROFILE);
  assert.match(t, /\nDriftGuard\nPython, MLflow, Evidently, Docker, Kubernetes, GitHub Actions\n/); assert.match(t, /driftguard\/ \| Code: https:\/\/github\.com\/x\/driftguard/);
  assert.equal((t.match(/^Live demo:/gm) || []).length, 2); assert.equal(P.projectsForThisAd(t, DOCO, PROFILE), t);
  assert.equal(P.projectsForThisAd(page('Tools: Python, AWS, Docker', PROJECTS.slice(0, 2)), ZINC, PROFILE), page('Tools: Python, AWS, Docker', PROJECTS.slice(0, 2)), 'already the right two');
});
test('the ending the ad asks for stays: hallucination tests on an AI agents job', () => {
  assert.match(P.endingsThisAdWants(page('Tools: Python, AWS, Docker', PROJECTS.slice(0, 2)), ZINC, PROFILE), /testing itself for hallucination\./);
  assert.match(P.endingsThisAdWants(page('Tools: Python, AWS, Docker', PROJECTS.slice(0, 2)), DOCO, PROFILE), /canary deploys the replacement/);
});
test('whole CVs: every bullet, under 1,000 words, no mentoring as the one result, no C++ to fill a row', () => {
  for (const [title, company, ad] of [['Senior Cloud Security Engineer', 'Fin', read('icsec')], ['Full-Stack Software Engineer', 'Stripe', read('stripe')], ['Platform Engineer', 'DOCOsoft', DOCO], ['AI Harness Engineer', 'Zinc', ZINC]]) {
    // As a tailored CV comes in: two projects, no certificates.
    const cv = titled(title).replace(/\nCERTIFICATIONS\n[\s\S]*?\n(?=\n?PROJECTS)/, '\n').replace(/\nLedgerLens\n[\s\S]*?\n(?=\n?EDUCATION)/, '\n');
    const r = P.lastChecks(cv, '', { maxWords: 1080, posting: ad, company, profileText: PROFILE });
    assert.equal(jobs(r.cv).length, jobs(base).length, company); assert.ok(r.cv.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length <= 999, company);
    const sum = /SUMMARY\n(.*)/.exec(r.cv)[1];
    assert.doesNotMatch(sum, /At \w+, (?:mentored|chaired|trained)/); assert.doesNotMatch(sum, /C\+\+/);
  }
});
test('nothing is added to the end of your bullet (Fin, live: "..., including machine learning and AI")', () => {
  const own = /- Chaired the architecture review board .*AWS certification\.$/m;
  assert.match(base, own);
  const drafted = titled('Senior Cloud Security Engineer').replace(/through AWS certification\./, 'through AWS certification, including machine learning and AI.').replace(/to client CTOs\./, 'to client CTOs in close collaboration with their teams.');
  const cv = P.bulletsForThisAd(drafted, read('icsec'), '');
  assert.match(cv, own); assert.doesNotMatch(cv, /including machine learning and AI|in close collaboration with their teams/);
  for (const f of ['cv-polish.js', 'website/supabase/functions/_shared/jobscanFit.ts']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /'through AWS certification, including|CTOs in close collaboration/);
});
test('what the employer sells is not your skill (Fin: "customer service through AI")', () => {
  const t = P.skillsForThisAd(page('Tools: Python, Terraform, AWS, Docker, CI/CD\nJob skills: Customer service, Observability', PROJECTS.slice(0, 2)), read('icsec'), PROFILE);
  assert.match(t, /Job skills: Observability$/m);
});
