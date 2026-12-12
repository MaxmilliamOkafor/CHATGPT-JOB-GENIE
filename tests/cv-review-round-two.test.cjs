// Max's Appian CV, second pass (8 Dec 2026): the points the first review left
// open. A tense mixed within the Meta role, an "Associate" headline over 9+
// years, page 2 a third empty, "Trained analysts ..., enhancing team
// capabilities and efficiency" where his CV says "Trained 24 analysts across
// the London and Belfast offices ...", a project stack his CV never lists,
// "continued" skill lines in the text, an IFRS 9 highlight in a pre-sales
// summary, plain links, and a letter line claiming "hands-on experience in
// Python and SQL" without showing it.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const JD = rd('fixtures-appian-asc-jd.txt'), CV = rd('fixtures-appian-tailored-cv.txt'), BASE = rd('fixtures-appian-base-cv-excerpt.txt');
const S = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8), baseCv: BASE }).text;
const section = (name) => { const a = S.indexOf('\n' + name + '\n'); if (a < 0) return ''; const r = S.slice(a + name.length + 2); const b = r.search(/\n[A-Z][A-Z &/-]{3,}\n/); return b < 0 ? r : r.slice(0, b); };
const meta = S.slice(S.indexOf('January 2023 - Present'), S.indexOf('Solim Health\t'));
const firsts = meta.split('\n').filter((l) => /^- /.test(l)).map((l) => l.slice(2).split(' ')[0]);

t('the headline drops "Associate" over 9+ years', /\nSolutions Consultant\n/.test(S) && !/Associate Solutions Consultant/.test(S.split('PROFESSIONAL SUMMARY')[0]), S.split('\n')[1]);
t('the Meta role: what Max still does in the present, what he finished in the past', firsts.length === 5 && firsts[0] === 'Build' && firsts.slice(1).every((w) => /ed$|^(?:Built|Rebuilt|Rewrote|Held|Led|Wrote|Ran)$/.test(w)), firsts.join(' '));
t('"Build and own" stays present in the current role (ongoing duty)', /^- Build and own Python and C\+\+ backend services/m.test(S));
t('a past role keeps its own past tense untouched', /^- Acted as technical lead on five pre-sales bids/m.test(S));
t('his own figures come back from his CV', /Trained 24 analysts across the London and Belfast offices in SQL and Power BI/.test(S));
t('no filler tail left', !/enhancing team capabilities|and efficiency\./.test(S));
t('LedgerLens lists the stack his CV gives it', /LedgerLens\nPython, XGBoost, SHAP, FastAPI, Fairlearn, Docker\n/.test(S) && !/OpenAPI\/Swagger/.test(S));
t('a project stack his CV holds stays as tailored', /SignalDesk\nPython, LLMs \(RAG\), Kafka, FastAPI, React, AWS\n/.test(S));
t('no "continued" skill lines in the text', !/continued:/i.test(S) && /Programming languages: Python, SQL/.test(section('TECHNICAL SKILLS')), section('TECHNICAL SKILLS'));
t('the pre-sales summary leaves IFRS 9 out', !/IFRS/.test(section('PROFESSIONAL SUMMARY')) && /pre-sales/.test(section('PROFESSIONAL SUMMARY')), section('PROFESSIONAL SUMMARY'));
t('no invented number: every figure is in the CV or his base CV', (S.match(/£[\d.]+[a-z]*|\b\d+\b/g) || []).every((n) => CV.includes(n) || BASE.includes(n) || /^(?:9|2026|20\d\d)$/.test(n)));

// Without his base CV nothing is restored, the rest still applies.
const S0 = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8) }).text;
t('without the base CV, no bullet is rewritten from it', /^- Trained analysts in SQL and Power BI\.$/m.test(S0) && /REST API documentation/.test(S0));

// The PDF: roomier when it is short, links that open, one contact style.
const pdf = Buffer.from(A.buildCv(S, { style: 'blue' })).toString('binary');
const pages = (pdf.match(/\/Type \/Page /g) || []).length;
t('still two pages', pages === 2, pages);
t('page 2 is set roomier than the tightest fit', /\/F1 10(?:\.0+)? Tf|\/F1 9\.[68]0* Tf/.test(pdf), '');
const uris = (pdf.match(/\/URI \(([^)]+)\)/g) || []).map((u) => u.slice(6, -1));
t('phone, email, LinkedIn, GitHub and site are clickable', ['tel:+353874261508', 'mailto:maxokafordev@gmail.com', 'https://linkedin.com/in/maxokafor', 'https://github.com/MaxmilliamOkafor', 'https://maxmilliamlabs-ai.web.app'].every((u) => uris.includes(u)), uris.join(' '));
t('each project demo and code link is clickable', uris.filter((u) => /github\.io|github\.com\/MaxmilliamOkafor\/(?:ledgerlens|signaldesk|driftguard)/.test(u)).length === 6, uris.join(' '));
t('links written one way: no "www."', !/\(www\./.test(pdf) && /linkedin\.com\/in\/maxokafor/.test(pdf));
t('project links use the header\'s separator', /Code: github\.com\/MaxmilliamOkafor\/ledgerlens/.test(pdf) && !/ledgerlens \| Code/.test(pdf));

// The letter.
const LET = 'Maxmilliam Okafor\nP: +353 87 426 1508\nE: maxokafordev@gmail.com\nDecember 8, 2026\n\nDear Hiring Team,\n\nx.\n\nAs an EU citizen, I have the right to work in Spain without visa sponsorship.\n';
const L = A.letter(LET, { cv: S, jobTitle: 'Associate Solutions Consultant', company: 'Appian Corporation', jobDescription: JD, name: 'Maxmilliam Okafor', needs: ['AI', 'Python', 'SQL', 'REST APIs'] }).text;
t('no claim of tools without proof', !/With hands-on experience in/.test(L), L);
t('the tools the role asks for are shown at work', /The role also calls for [^.:]+(?:: at [A-Z][\w ]+, I [a-z]|, (?:both|all) of which I have used at [A-Z]|, which I have used at [A-Z])/.test(L), L);
t('the letter text carries the date as the PDF prints it', /\n8 December 2026\n/.test(L) && !/December 8, 2026/.test(L));
t('the letter keeps at least 180 words', L.split(/\s+/).length >= 180, L.split(/\s+/).length);
t('no bullet told twice in the letter', (() => { const ps = L.split('\n\n'); const keys = ps.map((p) => p.toLowerCase().replace(/^.*?, i /, '').slice(0, 50)); return new Set(keys).size === keys.length; })());

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
