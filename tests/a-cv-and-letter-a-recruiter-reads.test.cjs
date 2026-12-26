// THE PDFS A RECRUITER OPENED (Lumos, 25 Nov).
//
// The CV: employer in italics and the title plain, dates on a line of
// their own, "+353 08 742 61508", one Citi bullet under two roles, and
// "FSA, HSA, T-Mobile" plus "Core Competencies: Employee Assistance Program
// (EAP)" in Skills. The letter: one 180-word paragraph that told each fact
// twice and put Accenture's Jenkins work under Meta.
//
// Also here: the "fields need you" list takes your answer and saves it,
// and a Greenhouse dropdown pick is remembered as a Workday one is.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
globalThis.KeywordTaxonomy = require(path.join(DIR, 'keyword-taxonomy.js'));
globalThis.JDRequirements = require(path.join(DIR, 'jd-requirements.js'));
const quiet = console.log; console.log = () => {};
globalThis.DocxGenerator = require(path.join(DIR, 'docx-generator.js'));
console.log = quiet;
if (!globalThis.DocxGenerator.normalizePhone && globalThis.window && globalThis.window.DocxGenerator) globalThis.DocxGenerator = globalThis.window.DocxGenerator;
const TextPdf = require(path.join(DIR, 'text-pdf.js'));
const P = require(path.join(DIR, 'cv-polish.js'));
const POSTING = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-posting.txt'), 'utf8');
const FIXTURE_CV = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-cv.txt'), 'utf8');

const CV = [
  'Maxmilliam Okafor', 'IT Security Analyst',
  'Dublin, Ireland | +353 08 742 61508 | max@example.com | EU work authorised',
  'https://www.linkedin.com/in/maxokafor/ | https://github.com/MaxmilliamOkafor', '',
  'PROFESSIONAL SUMMARY', 'Background in IT security.', '',
  'PROFESSIONAL EXPERIENCE',
  'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present',
  '• Cut response times by running downstream calls in parallel.',
  'Citi\tLondon, United Kingdom', 'Data Analyst (Internship)', 'May 2019 - March 2021',
  '• Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, reducing the month end reporting cycle from nine working days to three.',
  '• Trained 24 analysts across the London and Belfast offices in SQL and Power BI.',
  'Citi\tLondon, United Kingdom', 'Junior Analyst (Internship)', 'August 2017 - April 2019',
  '• Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, reducing the month end reporting cycle from nine working days to three.', '',
  'TECHNICAL SKILLS',
  'Programming: Python, SQL, PowerShell',
  'Professional: Runbooks, Splunk, T-Mobile, Freshservice, FSA, HSA, Secret Server',
  'Core Competencies: Employee Assistance Program (EAP)',
  'Languages: English (fluent), French (fluent)', '',
  'PROJECTS', 'DriftGuard', 'Python, MLflow, Docker',
  '• Framework that detects data and concept drift in a deployed model.',
  'Live demo: https://maxmilliamokafor.github.io/driftguard/ | Code: https://github.com/MaxmilliamOkafor/driftguard', '',
  'EDUCATION', 'MSc Artificial Intelligence and Machine Learning', 'Imperial College London', '2021',
  'BSc Computer Science', 'University of Derby', '2020',
].join('\n');

// ── The CV's layout ──
const items = TextPdf.layoutCv(CV).flat().filter((i) => i.text);
const find = (re) => items.find((i) => re.test(i.text));
const right = 595.28 - 56;
t('the employer is bold', find(/^Meta\s*$/) && find(/^Meta\s*$/).font === 'F2', JSON.stringify(find(/^Meta/)));
t('...with its place on the right', find(/^Dublin, Ireland$/) && find(/^Dublin, Ireland$/).x > 400, JSON.stringify(find(/^Dublin, Ireland$/)));
const title = find(/^Software Engineer\s*$/);
const dates = find(/^January 2023 - Present$/);
t('the title is in italics', title && title.font === 'F3', JSON.stringify(title));
t('...and its dates sit on the same line, on the right', title && dates && dates.y === title.y && dates.x > 400 && dates.x < right, JSON.stringify([title, dates]));
t('the phone reads as a phone', !!find(/\+353 87 426 1508/) && !find(/08 742 61508/), JSON.stringify(items[2]));
t('a project name is bold, its stack in italics', find(/^DriftGuard$/).font === 'F2' && find(/^Python, MLflow, Docker$/).font === 'F3', JSON.stringify(find(/^DriftGuard$/)));
t('links break between links, never inside one', !!find(/^Live demo: https:\/\/maxmilliamokafor\.github\.io\/driftguard\/$/) && !!find(/^Code: https:\/\/github\.com\/MaxmilliamOkafor\/driftguard$/), items.filter((i) => /demo|Code/.test(i.text)).map((i) => i.text).join(' / '));
const degree = find(/^MSc Artificial Intelligence/);
const year = items.find((i) => i.text === '2021');
t('a degree is bold with its year on the right', degree && degree.font === 'F2' && year && year.y === degree.y && year.x > 480, JSON.stringify([degree, year]));
t('...and the school sits under it', find(/^Imperial College London$/).font === 'F3' && find(/^Imperial College London$/).y < degree.y, JSON.stringify(find(/^Imperial College London$/)));
t('every line of the CV is still in the file', ['Trained 24 analysts', 'University of Derby', '2020', 'Languages: '].every((x) => items.some((i) => i.text.indexOf(x) !== -1)), 'missing');
const older = ['Maxmilliam Okafor', 'Engineer', '', 'EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin, Ireland', '• Built things for people.'].join('\n');
const o2 = TextPdf.layoutCv(older).flat().filter((i) => i.text);
t('"Employer<TAB>dates" then "Title<TAB>place" still reads bold, then italics', o2.find((i) => /^Meta/.test(i.text)).font === 'F2' && o2.find((i) => /^Software Engineer/.test(i.text)).font === 'F3', JSON.stringify(o2.slice(2, 6)));

// ── The CV's words ──
const polished = P.polishCv(CV, { posting: POSTING, asked: ['Splunk', 'Runbooks', 'Secret Server', 'Freshservice', 'PowerShell'], profileText: '' }).text;
const skills = polished.slice(polished.indexOf('TECHNICAL SKILLS'), polished.indexOf('PROJECTS'));
t('a benefit is never a skill', !/\bFSA\b|\bHSA\b|Employee Assistance|\bEAP\b/.test(skills), skills);
t('a word the posting uses only in its perks and blurb goes', !/T-Mobile/.test(skills), skills);
t('a line left empty comes off', !/Core Competencies:\s*$/m.test(skills) && !/Core Competencies/.test(skills), skills);
t('what the job asks for stays', /Splunk/.test(skills) && /Secret Server/.test(skills) && /Freshservice/.test(skills), skills);
t('spoken languages are left alone', /Languages: English \(fluent\), French \(fluent\)/.test(skills), skills);
const noPosting = P.noPerksInSkills(CV.split('\n'), '', '', []).join('\n');
t('with no posting to hand, a perk still goes', !/\bFSA\b|\bHSA\b/.test(noPosting) && /T-Mobile/.test(noPosting), noPosting.slice(noPosting.indexOf('Professional')));
const yours = P.noPerksInSkills(CV.split('\n'), POSTING, 'I ran the T-Mobile account migration.', []).join('\n');
t('a word your own profile shows stays', /T-Mobile/.test(yours), yours.slice(yours.indexOf('Professional')));
const count = (s, x) => s.split(x).length - 1;
t('no bullet is taken away, even a copy', count(polished, 'Replaced a 40 tab Excel reporting pack') === count(CV, 'Replaced a 40 tab Excel reporting pack'),String(count(polished, 'Replaced a 40 tab Excel reporting pack')));
t('...and the role it was copied into keeps its title and dates', /Junior Analyst \(Internship\)/.test(polished) && /August 2017 - April 2019/.test(polished), polished);
const profile = 'Citi\nJunior Analyst\nAugust 2017 - April 2019\n• Reconciled daily trade breaks across four ledgers, clearing the backlog within a quarter.\n• Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite.';
const restored = P.polishCv(CV, { profileText: profile + ' '.repeat(10) }).text;
t('where your profile has that role\'s own bullet, it comes back', /Junior Analyst \(Internship\)\nAugust 2017 - April 2019\n• Reconciled daily trade breaks/.test(restored), restored.slice(restored.indexOf('Junior Analyst')).slice(0, 200));

// ── The letter ──
const LETTER = ['Maxmilliam Okafor', 'IT Security Analyst', 'Dublin, Ireland | +353 08 742 61508 | max@example.com', '', '25 November 2026', '', 'Dear Hiring Team,', '',
  'I am applying for the IT Security Analyst role at Lumos.', '',
  'At Citi, 24 analysts were trained in SQL and Power BI. The analysts struggled with slow data requests. I trained 24 analysts across the London and Belfast offices in SQL and Power BI, reducing turnaround on routine data requests to same day. At Accenture, a regulated financial services client faced security gaps in their ISO 27001 pre-audit. I led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, closing all but three gaps found in their ISO 27001 pre-audit. At Meta, I deliver ranking model improvements in Python and PyTorch, including new inputs derived from advertiser bid history, which produced a revenue increase that held across a four week live test (feature engineering, A/B testing, experimentation). I also replaced Jenkins with GitHub Actions and ArgoCD across four delivery teams, taking the client from a release every two weeks to daily deployment.', '',
  'I am available for a call whenever suits you.', '', 'Kind regards,', '', 'Maxmilliam Okafor'].join('\n');
const L = P.letterReadsOnce(LETTER, { cvText: FIXTURE_CV, jobTitle: 'IT Security Analyst' });
const body = L.slice(L.indexOf('Dear'), L.indexOf('Kind regards'));
const paras = body.split(/\n\n+/).map((x) => x.trim()).filter(Boolean);
t('no fact is told twice', count(body, '24 analysts') === 1 && count(body, 'ISO 27001 pre-audit') === 1, body);
t('a set-up line nothing backs goes', !/struggled with slow data requests/.test(body) && !/were trained/.test(body), body);
t('...and its employer moves to the sentence that stays', /At Citi, I trained 24 analysts/.test(body) && /At Accenture, I led the security architecture/.test(body), body);
t('work goes under the employer the CV gives it', !/At Meta,[^\n]*Jenkins/.test(body) && /At Accenture, I led[^\n]*I also replaced Jenkins/.test(body), body);
t('CV shorthand in brackets is not letter prose', !/\(feature engineering/.test(body), body);
t('one wall of text becomes paragraphs', paras.length >= 5 && paras.every((p) => p.split(/\s+/).length <= 90), String(paras.length));
t('the story nearest the job\'s field comes first', /^At Accenture, I led the security architecture/.test(paras[2]), paras[2]);
t('nothing else in the letter moves', /^Dear Hiring Team,$/.test(paras[0]) && /I am available for a call/.test(paras[paras.length - 1]) && /Kind regards,\n\nMaxmilliam Okafor$/.test(L), L.slice(-120));
const short = 'Dear Hiring Team,\n\nAt Meta, I cut response times by running calls in parallel.\n\nKind regards,\n\nMax';
t('a letter with nothing wrong is left as it is', P.letterReadsOnce(short, { cvText: FIXTURE_CV }) === short, P.letterReadsOnce(short, { cvText: FIXTURE_CV }));
const opened = P.needThenProof(L, { asked: ['testing', 'GitHub', 'security architecture', 'Python'], jobTitle: 'IT Security Analyst' });
t('the opening names what the job\'s title is about', /asks for security architecture/.test(opened) && !/asks for testing and GitHub/.test(opened), (opened.split('\n').find((l) => /asks for/.test(l)) || 'no opener'));

// ── The letter's PDF ──
const lp = TextPdf.build(L);
t('the letter\'s name is bold', /\/Helvetica-Bold/.test(lp) && /\/F2 \d+(?:\.\d+)? Tf\n\(Maxmilliam Okafor\) Tj\n\/F1/.test(lp), lp.slice(lp.indexOf('BT'), lp.indexOf('BT') + 200));
t('...and its phone reads as the CV\'s does', /\+353 87 426 1508/.test(lp) && !/08 742 61508/.test(lp), 'phone');
const plain = TextPdf.build('A plain note.\nSecond line.');
t('a plain text PDF is as it was', !/Helvetica-Bold/.test(plain) && /\(A plain note\.\) Tj/.test(plain), plain.slice(0, 300));

// ── "Fields need you" takes your answer ──
const G = src('field-guide.js');
t('each field in the list has an answer box and Fill', /function answerRow\(it\)/.test(G) && /fill\.textContent = 'Fill'/.test(G) && /li\.appendChild\(answerRow\(it\)\)/.test(G), 'missing');
t('...with "Save to my answers" ticked', /'Save to my answers'/.test(G) && /tick\.checked = !once/.test(G), 'missing');
t('...kept where the other saved answers are', /application_answers/.test(G) && /ua_profile/.test(G), 'missing');
t('personal details are never saved', /!onceOnly\(question\)/.test(G) && /onceOnly = \(q\) => \{[^\n]*NEVER_SAVE\.test\(q\) \|\|/.test(G) && /tick\.disabled = once/.test(G) && /password\|ssn\|social security/.test(G), 'missing');
t('an answer that does not fit is not saved', /if \(!ok\) return 'That did not fit this field/.test(G) && G.indexOf("if (!ok) return") < G.indexOf('await saveAnswer(question, a)'), 'order');
t('it fills only on your click', !/fillWith\([^)]*\)/.test(G.slice(G.indexOf('function refresh()'), G.indexOf('function show()'))), 'fills on refresh');
const E = src('apply-engine.js');
t('a Greenhouse or Lever dropdown pick is remembered', /GREENHOUSE, LEVER, ASHBY/.test(E) && /\[role="combobox"\]\[aria-expanded="true"\]/.test(E) && /remember\(q, picked\)/.test(E), 'missing');
t('...only your own click, never a personal detail', /if \(!e\.isTrusted\) return;\s*\n\s*const D = global\.JGWorkdayDom;/.test(E) && /NEVER_SAVE\.test\(q\)\) return;/.test(E), 'missing');
t('Workday\'s own learning is unchanged', /const question = field \? norm\(D\.labelOf\(field\)\) : '';/.test(E), 'changed');

(async () => {
  let chromium = null;
  try { chromium = require('playwright-core').chromium; } catch (e) {}
  if (chromium && process.env.CHROMIUM_PATH) {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    const page = await browser.newPage();
    await page.setContent('<html><body><form>'
      + '<label for="pay">What is your ideal annual pay range? *</label><input id="pay" name="pay" required>'
      + '<label for="cert">I certify the information I have provided is true and complete. *</label><select id="cert" name="cert" required><option value="">Select...</option><option value="1">Yes</option><option value="0">No</option></select>'
      + '<label for="em">Email address *</label><input id="em" name="email" type="email" required>'
      + '</form></body></html>');
    await page.evaluate(() => {
      const store = {};
      window.__store = store;
      window.chrome = { storage: { local: {
        get: (keys, cb) => cb(Object.fromEntries(keys.map((k) => [k, store[k]]))),
        set: (obj, cb) => { Object.assign(store, obj); if (cb) cb(); },
      } } };
    });
    for (const f of ['autofill-core.js', 'application-validator.js', 'field-guide.js']) await page.addScriptTag({ content: src(f) });
    const r = await page.evaluate(async () => {
      const out = { n: window.JGFieldGuide.show() };
      const root = document.querySelector('[data-jg-field-guide]').shadowRoot;
      const rows = Array.from(root.querySelectorAll('li'));
      const row = (re) => rows.find((li) => re.test(li.textContent));
      const wait = () => new Promise((res) => setTimeout(res, 60));
      const pay = row(/pay range/);
      out.payIsText = pay.querySelector('.r input') && pay.querySelector('.r input').type === 'text';
      const cert = row(/certify/);
      out.certChoices = Array.from(cert.querySelectorAll('.r select option')).map((o) => o.textContent);
      const em = row(/Email/);
      out.emailTick = [em.querySelector('.s input').checked, em.querySelector('.s input').disabled, em.querySelector('.s').textContent];
      pay.querySelector('.r button').click(); await wait();
      out.empty = pay.querySelector('.m').textContent;
      pay.querySelector('.r input').value = '$90,000 - $110,000';
      pay.querySelector('.r button').click(); await wait();
      out.payValue = document.getElementById('pay').value;
      out.payMsg = pay.querySelector('.m').textContent;
      cert.querySelector('.s input').checked = false;
      cert.querySelector('.r select').value = 'Yes';
      cert.querySelector('.r button').click(); await wait();
      out.certValue = document.getElementById('cert').value;
      out.certMsg = cert.querySelector('.m').textContent;
      out.saved = (window.__store.ua_profile || {}).application_answers || {};
      out.left = window.JGFieldGuide.refresh();
      return out;
    });
    t('the list shows all three fields', r.n === 3, JSON.stringify(r.n));
    t('a text question gets a text box', r.payIsText === true, JSON.stringify(r.payIsText));
    t('a dropdown gets its own choices', r.certChoices.length === 3 && r.certChoices.slice(1).join('|') === 'Yes|No', r.certChoices.join('|'));
    t('an email is never offered for saving', r.emailTick[0] === false && r.emailTick[1] === true && /not saved/.test(r.emailTick[2]), JSON.stringify(r.emailTick));
    t('Fill with nothing typed asks for an answer', /Type your answer first/.test(r.empty), r.empty);
    t('Fill puts your answer in the field', r.payValue === '$90,000 - $110,000', r.payValue);
    t('...and saves it under the whole question', Object.keys(r.saved).some((q) => /ideal annual pay range/.test(q) && r.saved[q] === '$90,000 - $110,000') && /saved to your answers/.test(r.payMsg), JSON.stringify(r.saved) + r.payMsg);
    t('a choice is picked on the form', r.certValue === '1' && /^Filled\.$/.test(r.certMsg), r.certValue + ' ' + r.certMsg);
    t('...and not saved when the box is unticked', !Object.keys(r.saved).some((q) => /certify/.test(q)), JSON.stringify(r.saved));
    t('only the field you have not answered is left', r.left === 1, String(r.left));
    await browser.close();
  } else {
    console.log('  SKIP  the answer box in a browser (playwright not installed)');
  }
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
