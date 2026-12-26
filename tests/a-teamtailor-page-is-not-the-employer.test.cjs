// Huawei Ireland on Teamtailor, live, 26 Dec 2026: the popup read the employer
// as "Skip to main content This website uses cookies to ensure you get the
// best experience. Huawei Ireland", because Teamtailor's <body> has "company"
// in its class. The place read "Dublin, Dublin, Ireland, IE".
const fs = require('fs'), path = require('path'), test = require('node:test'), assert = require('node:assert');
const { JSDOM } = require('jsdom');
const S = fs.readFileSync(path.join(process.env.JG_DIR || path.join(__dirname, '..'), 'popup.js'), 'utf8');
const i = S.indexOf('function extractJobInfoFromPageInjected() {');
const src = S.slice(i, S.indexOf('\n}\n', i) + 2);
function read(html, url) {
  const w = new JSDOM(html, { url, runScripts: 'outside-only' }).window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  const r = w.eval('(' + src + ')()'); w.close(); return r;
}
const ld = (o) => '<script type="application/ld+json">' + JSON.stringify(Object.assign({ '@type': 'JobPosting', title: 'Senior Engineer', description: 'You will build services in Python. '.repeat(20), hiringOrganization: { name: 'Acme Research Centre' },
  jobLocation: [{ address: { addressLocality: 'Dublin', addressRegion: 'Dublin, Ireland', addressCountry: 'IE' } }] }, o)) + '</script>';
const page = (head) => '<html><head>' + head + '</head><body class="font-company-body text-company-primary"><a>Skip to main content</a><dialog>This website uses cookies to ensure you get the best experience.</dialog><h1>Senior Engineer</h1><main>' + 'You will build services in Python. '.repeat(20) + '</main></body></html>';
const URL_ = 'https://acme.teamtailor.com/jobs/8181244-senior-engineer';
test('the employer is the one the posting names', () => {
  assert.equal(read(page(ld()), URL_).company, 'Acme Research Centre');
});
test('without posting data, the site name', () => {
  assert.equal(read(page('<meta property="og:site_name" content="Acme Ireland">'), URL_).company, 'Acme Ireland');
});
test('each part of the place once', () => {
  assert.equal(read(page(ld()), URL_).location, 'Dublin, Ireland');
});
test('a plain locality still gets its country', () => {
  const r = read(page(ld({ jobLocation: { address: { addressLocality: 'Dublin', addressRegion: 'Leinster', addressCountry: 'IE' } } })), URL_);
  assert.equal(r.location, 'Dublin, Leinster, IE');
});

// The same form's questions, and what the letter claimed.
global.window = global;
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const C = require(path.join(DIR, 'autofill-core.js'));
const P = { first_name: 'Jane', citizenship: 'EU Citizen', city: 'Dublin', country: 'Ireland', _company: 'Acme Research Centre', professional_experience: [{ company: 'Globex', title: 'Engineer' }] };
test('a visa or work authorisation status in a text box is a sentence, never "No"', () => {
  assert.match(C.answerFor('What is your current visa or work authorisation status?*Required', P, {}), /^EU citizen: free to work in the EU/);
  assert.equal(C.answerFor('Do you require visa sponsorship to work in Ireland?', P, {}), 'No');
  const q = 'What is your visa status?';
  assert.match(C.answerFor(q, Object.assign({}, P, { citizenship: 'Ireland' }), {}), /^EU citizen:/);
  assert.match(C.answerFor(q, Object.assign({}, P, { citizenship: 'Irish' }), {}), /^Irish citizen:/);
});
test('"held a position within <employer>" is answered from your jobs', () => {
  assert.equal(C.yesNoFor('Have you previously held a position within Acme or any of its subsidiaries?', P), 'No');
  assert.equal(C.yesNoFor('Have you previously held a position at Globex?', P), 'Yes');
  assert.equal(C.yesNoFor('Have you ever held a role in Marketing?', P), '');
});
test('work with LLMs is tied to an employer only when its bullets show it', () => {
  for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(DIR, f));
  const cv = ['Jane Doe', 'AI Engineer', '', 'PROFESSIONAL EXPERIENCE', 'Globex\tDublin', 'Software Engineer', 'January 2023 - Present', '- Delivered AI ranking model improvements in Python and PyTorch that held in a live test.', '- Built Python backend services serving billions of requests daily.', '', 'PROJECTS', 'NewsDesk', '- Streams news through an AI language model (LLM).'].join('\n');
  const l = 'Dear Acme team,\n\nI am applying for the AI Engineer role at Acme because it centres on LLM, backend engineering and Python, the work I have been doing in my recent roles.\n\nAt Globex, I built Python backend services.\n\nWarm regards,\nJane';
  const r = globalThis.CvPolish.letterRead(l, cv, 'We use LLM and Python for backend engineering. '.repeat(8)).letter;
  assert.match(r, /at Globex/); assert.ok(!/LLM/.test(r), r);
});
