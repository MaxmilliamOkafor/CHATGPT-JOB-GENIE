// AI Apply's tailoring engine (Max, 5 Dec 2026): the right keywords from the
// role, written into the bullets that prove them, nothing stuffed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
global.KeywordTaxonomy = require('../keyword-taxonomy.js');
const E = require('../aiapply-engine.js');
const jd = R('tests/fixtures-n8n-jd.txt');
const before = R('tests/fixtures-n8n-before-cv.txt');
const profile = JSON.parse(R('tests/fixtures-profile-experience.json'));
const opts = { title: 'Staff Platform Engineer, Agentic Engineering', company: 'n8n', profile };

const kw = E.keywords(jd, opts);
t('the role\'s own keywords lead, as AI Apply picked them', ['Platform Engineering', 'Developer Productivity', 'CI/CD'].every((k) => kw.slice(0, 6).includes(k)), kw.join(', '));
t('never the company, its pitch, its benefits or its footer', !kw.some((k) => /^(n8n|sap|notion|english|billing|invoicing|make|remote-first|languages)$/i.test(k)), kw.join(', '));
t('the strap-line under the title counts ("AI Coding Agents")', kw.includes('AI Coding Agents'), kw.join(', '));

const t0 = Date.now();
const r = E.tailor(before, jd, opts);
const ms = Date.now() - t0;
const cv = r.text;
const bullets = cv.split('\n').filter((l) => /^\s*[-•]\s/.test(l));
const exp = cv.slice(cv.indexOf('PROFESSIONAL EXPERIENCE'), cv.indexOf('PROJECTS'));
const expBullets = exp.split('\n').filter((l) => /^\s*[-•]\s/.test(l));
const base = profile.professional_experience.reduce((a, e) => a + e.bullets.length, 0);
t('every bullet of every job stays (' + base + ')', expBullets.length === base, expBullets.length + ' of ' + base);
{
  const wovenLines = cv.split('\n').filter((l) => /^- (?:Drove|Strengthened|Advanced|Led|Drive|Strengthen|Advance|Lead) [^,]{2,80}? by [a-z]+ing\b/.test(l));
  t('the keyword is written into the bullet that proves it', wovenLines.length >= 2 && wovenLines.some((l) => /CI\/CD|platform engineering/.test(l)), wovenLines.join('\n'));
  t('woven sparingly: at most 4 bullets, each keyword once', wovenLines.length <= 4 && !/developer productivity[\s\S]*by[\s\S]*\n- \w+ developer productivity by/.test(cv), wovenLines.join('\n'));
  t('compound words take their hyphen', !/\b(?:multi week|cross team|role based|Go based|month end)\b/.test(cv));
  t('the summary never copies a bullet word for word', (() => { const sum = cv.split('PROFESSIONAL EXPERIENCE')[0]; return !cv.split('\n').filter((l) => /^- /.test(l)).some((l) => l.length > 60 && sum.includes(l.slice(2, 80))); })());
  t('a woven bullet reads plainly in the letter', E.unweave('Drove CI/CD by replacing Jenkins with GitHub Actions and introducing Go-based tooling.') === 'Replaced Jenkins with GitHub Actions and introduced Go-based tooling.');
}
t('a woven bullet stays grammatical ("by raising ... and adding")', !/by raising[^,]* and added\b/.test(cv));
t('the bullets that prove the keywords come first', /- Drove developer productivity and CI\/CD by raising automated test coverage/.test(exp.split('\n').filter((l) => /^\s*-/.test(l))[0] || ''), exp.split('\n')[4]);
t('no bracketed keyword lists left in a bullet', !bullets.some((b) => /\((?:MLOps|distributed systems|feature engineering|Tradeoffs|internal tools)/i.test(b)));
t('no word repeated ("the the the")', !/\b(\w+)\s+\1\b/i.test(cv.replace(/https?:\S+/g, '')), (/\b(\w+)\s+\1\b/i.exec(cv) || [''])[0]);
const skills = cv.slice(cv.indexOf('\nSKILLS\n'));
t('Skills lead with the job\'s backed keywords', /\nSKILLS\nPlatform Engineering, Developer Productivity, CI\/CD, /.test(skills), skills.split('\n')[1]);
t('Skills hold nothing the profile lacks', !/\b(Linear|Notion|SAP|Invoicing|Model Context Protocol|Feature Flags|Tradeoffs|B2B|Monorepos)\b/.test(skills), skills);
t('the summary leads with the job\'s keywords', /years of experience in platform engineering, developer productivity and CI\/CD/.test(cv));
t('the score is honest: what the CV cannot back is missing', r.missing.includes('AI Coding Agents') && r.missing.includes('Monorepos') && r.score < 100 && r.score >= 70, r.score + ' ' + r.missing);
t('real job titles kept, none raised', /\nSoftware Engineer\n/.test(cv) && /\nSolutions Architect\n/.test(cv) && !/Senior Software Engineer/.test(cv));
t('fast: under 3 seconds', ms < 3000, ms + 'ms');

// Another posting: the Virtu fixture
const vjd = R('tests/fixtures-virtu-jd.txt');
const vk = E.keywords(vjd, { title: 'Software Engineer', company: 'Virtu' });
t('Virtu: keywords found, none of them Virtu', vk.length >= 5 && !vk.some((k) => /virtu/i.test(k)), vk.join(', '));

// Wiring
const P = R('popup.js'), H = R('popup.html');
t('the popup runs it last, before the PDF', P.indexOf('window.AiApplyEngine.tailor(') > 0 && P.indexOf('window.AiApplyEngine.tailor(') < P.indexOf('this.sanitizeStructuredCV();\n\n      // Regenerate PDF'));
t('popup.html loads it after the keyword dictionary', H.indexOf('aiapply-engine.js') > H.indexOf('keyword-taxonomy.js') && H.indexOf('aiapply-engine.js') < H.indexOf('src="popup.js"'));
const POP = R('popup.js');
t('the engine\'s CV is not polished over before the files are built', /const engineCv = g\.engineCv && g\.cv === g\.engineCv/.test(POP) && /if \(engineCv\) \{ g\.cv = engineCv;/.test(POP));
t('the PDF package never replaces the engine\'s honest score', /const engineScored = /.test(POP) && /if \(!engineScored && atsPackage\.coverage/.test(POP));
t('the panel shows the role\'s keywords', /source: 'aiapply-engine'/.test(POP));
{
  const raw = R('tests/fixtures-n8n-merged-skills-cv.txt');
  const rr = E.tailor(raw, R('tests/fixtures-n8n-jd-flat.txt'), { title: 'Staff Platform Engineer, Agentic Engineering', company: 'n8n', profile: JSON.parse(R('tests/fixtures-profile-experience.json')) });
  const sk = rr.text.slice(rr.text.indexOf('\nSKILLS\n'));
  t('an unlabelled Skills row is filtered too: nothing the profile lacks', !/\b(?:Linear|Notion|SAP|Invoicing|Monorepos|Model Context Protocol|B2B)\b/.test(sk), sk);
  t('spoken languages get their own row, never inside Skills', /\nLanguages: English/.test(sk) && !/Programming:[^\n]*English/.test(sk), sk);
  t('AI Apply\'s Skills: one plain list, no labels, no duplicates', !/^(?:Core|Programming|Cloud & DevOps|Data & ML|Tools|Professional|Other): /m.test(sk) && sk.split('\n')[2].split(', ').length === new Set(sk.split('\n')[2].split(', ').map((x) => x.toLowerCase())).size, sk);
  t('Skills sit after Education, as AI Apply orders them', rr.text.indexOf('EDUCATION') < rr.text.indexOf('\nSKILLS\n'), '');
  t('languages keep the level the CV gives', /\nLanguages: English \(Fluent\), French \(Fluent\)/.test(sk), sk);
  t('after the job\'s terms, ways of working come last', /Agile\/Scrum|Mentoring|Team Building/.test(sk.split('\n')[2].split(', ').slice(-4).join(',')), sk);
  t('product names written properly ("GitHub Actions")', !/GitHub Action\b(?!s)/.test(rr.text));
}
{
  const A = require('../aiapply-format.js');
  const pages = (pdf) => (String(pdf).match(/\/Type \/Page\b/g) || []).length;
  t('the CV fits on 2 pages with every bullet kept', pages(A.buildCv(R('tests/fixtures-n8n-merged-skills-cv.txt'))) === 2 && pages(A.buildCv(R('tests/fixtures-virtu-cv.txt'))) === 2);
  const L = A.letter('Dear n8n team,\n\nOld.\n\nSincerely,\nMaxmilliam Okafor', { cv: R('tests/fixtures-n8n-merged-skills-cv.txt'), jobTitle: 'Staff Platform Engineer, Agentic Engineering', company: 'n8n', jobDescription: R('tests/fixtures-n8n-jd.txt'), name: 'Maxmilliam Okafor', needs: ['Platform Engineering', 'CI/CD', 'Technical Direction', 'Developer Productivity'] });
  t('the letter opens with the role\'s keywords, written properly', /centres on platform engineering, CI\/CD and developer productivity/.test(L.text), L.text.slice(0, 300));
  t('the popup hands the engine\'s keywords to the letter', /needs: engineCv && Array\.isArray\(g\.engineCovered\)/.test(POP));
}
console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0);
