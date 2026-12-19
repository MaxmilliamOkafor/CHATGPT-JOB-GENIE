// 19 Dec 2026 (Max: "Fix the generic 'Brings...' summaries"). Live 3.13.57 CVs
// for Braze, Airbnb and Jump Trading ended "Brings research to the Lead Data
// Analyst role." The sentence now names the employers whose bullets show each
// word, and drops a word no role shows.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const rd = (p) => fs.readFileSync(path.join(F, p), 'utf8');
const summary = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };
const fit = (cv, jd, title, co) => global.CvPolish.jobscanFit(cv, { posting: rd('jds/' + jd + '.txt'), jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan' }).text;
const cases = [
  ['bz', 'braze-technical-solutions-engineer-security-privacy', 'Technical Solutions Engineer, Security & Privacy', 'Braze', 'Brings pre-sales experience from Accenture to the Technical Solutions Engineer, Security & Privacy role.'],
  ['ab', 'airbnb-staff-software-engineer-hosting', 'Staff Software Engineer - Hosting Services', 'Airbnb', 'Brings leadership and collaboration experience from Accenture to the Staff Software Engineer role.'],
  ['jt', 'jump-trading-lead-data-analyst', 'Lead Data Analyst', 'Jump Trading', 'Brings research experience from Meta and Citi to the Lead Data Analyst role.'],
];
for (const [tag, jd, title, co, want] of cases) {
  const cv = fit(rd('live-19dec/' + tag + '-live-cv-3.13.57.txt'), jd, title, co);
  const s = summary(cv);
  t(co + ': the summary ends "' + want + '"', s.endsWith(want), s);
  t(co + ': no bare "Brings <word> to the" sentence', !/Brings [a-z -]+(?: and [a-z -]+)? to the /.test(s), s);
  t(co + ': a second run changes nothing', fit(cv, jd, title, co) === cv);
}
// Every employer the sentence names shows each word in its own bullets in the
// final CV, so the sentence never claims what the roles do not show.
const WAYS = { leadership: /\bled\b|\blead(?:s|ing)?\b|\bleadership\b/i, collaboration: /collaborat|\bpartner(?:ed|ing)\b|cross[- ](?:team|functional)/i };
for (const [tag, jd, title, co] of cases) {
  const cv = fit(rd('live-19dec/' + tag + '-live-cv-3.13.57.txt'), jd, title, co);
  const m = /Brings (.+?) experience from (.+?) to the /.exec(summary(cv));
  if (!m) { t(co + ': the sentence names where he did it', false, summary(cv)); continue; }
  const words = m[1].split(/, | and /); const emps = m[2].split(/, | and /);
  const block = (e) => { const L = cv.split('\n'); const i = L.findIndex((l) => l.split('\t')[0].trim() === e); let out = ''; for (let n = i + 1; n < L.length && !(/\t/.test(L[n]) && !/^- /.test(L[n])) && !/^[A-Z ]{6,}$/.test(L[n].trim()); n++) if (/^- /.test(L[n])) out += L[n] + ' '; return out; };
  const ok = emps.every((e) => words.some((w) => (WAYS[w] || new RegExp('\\b' + w.replace(/-/g, '[- ]?'), 'i')).test(block(e))));
  t(co + ': each employer named (' + emps.join(', ') + ') shows the words in its bullets', ok, m[0]);
}
// No role shows the word: a CV with the Accenture bids taken out names no
// pre-sales for Braze.
{
  const base = rd('live-19dec/bz-live-cv-3.13.57.txt').split('\n').filter((l) => !/pre-sales bids/.test(l)).join('\n');
  const s = summary(fit(base, 'braze-technical-solutions-engineer-security-privacy', 'Technical Solutions Engineer, Security & Privacy', 'Braze'));
  t('Braze without the bids: no "pre-sales experience from" claim', !/pre-sales experience from/.test(s), s);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
