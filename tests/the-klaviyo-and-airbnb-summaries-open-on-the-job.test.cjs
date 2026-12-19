// 19 Dec 2026 (Max: "Fix the Klaviyo and Airbnb openers"). Klaviyo's summary
// opened "Software Engineer II and Fullstack Software Engineer ..., working
// with React, LLM and Go": two titles, and Python (first in the ad's
// "- Python, Django, Go, React" stack line) was missed while a side-project
// LLM got in. Airbnb's "Staff Software Engineer - Hosting Services" ad names
// no tools, so the opener said only "Software Engineer with 9+ years of
// experience at Meta, ..." and nothing of the job.
global.window = global; global.self = global; global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'jd-skill-extractor.js', 'aiapply-engine.js', 'cv-polish.js', 'text-pdf.js', 'aiapply-format.js']) { try { require(R + '/' + f); } catch (e) {} }
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, 'fixtures');
const P = global.CvPolish;
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + String(info).slice(0, 400) : '')); } };
const ex = [{ term: 'Hiring', covers: ['Recruiting', 'Recruitment', 'Talent Acquisition'] }];
const summaryOf = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };
const bulletsOf = (cv) => cv.split('\n').filter((l) => /^- /.test(l)).join('\n');
const run = (input, jdFile, title, company) => {
  const jd = fs.readFileSync(path.join(F, 'jds', jdFile), 'utf8');
  const o = { posting: jd, jobDescription: jd, jobTitle: title, company, address: '21 Mount Andrew Crescent, Lucan', excluded: ex };
  const live = P.jobscanFit(fs.readFileSync(path.join(F, 'live-19dec', input), 'utf8'), o).text;
  let cv = fs.readFileSync(path.join(F, 'max-tailor-base-cv.txt'), 'utf8').split('\n'); cv[1] = title; cv = cv.join('\n');
  for (const st of ['adPhrases', 'jobscanFit']) { const r = P[st](cv, o); cv = r.text || r; }
  return { live, fresh: cv, o };
};
const kl = run('klaviyo-input-3.13.57.txt', 'klaviyo-software-engineer-ii-sms-international.txt', 'Software Engineer II - SMS International', 'Klaviyo');
for (const [k, cv] of [['live', kl.live], ['fresh', kl.fresh]]) {
  const s = summaryOf(cv);
  t('Klaviyo ' + k + ': one title in the opener', !/^[^,]*Engineer[^,]* and [^,]*Engineer/.test(s), s);
  t('Klaviyo ' + k + ': the opener names Python from the ad\'s stack line', /working with [^.]*\bPython\b/.test(s), s);
  t('Klaviyo ' + k + ': no LLM from a side project', !/working with [^.]*\bLLMs?\b/.test(s), s);
  const tl = ((/working with ([^.]+)\./.exec(s) || [])[1] || '').split(/, | and /).filter(Boolean);
  const b = bulletsOf(cv);
  t('Klaviyo ' + k + ': every tool named is in his job bullets', tl.length && tl.every((x) => new RegExp('\\b' + x.replace(/[+#.]/g, '\\$&') + '\\b').test(b)), tl.join('|'));
  t('Klaviyo ' + k + ': a second run changes nothing', P.jobscanFit(cv, kl.o).text === cv);
}
const ab = run('airbnb-input-3.13.57.txt', 'airbnb-staff-software-engineer-hosting-services.txt', 'Staff Software Engineer - Hosting Services', 'Airbnb');
for (const [k, cv] of [['live', ab.live], ['fresh', ab.fresh]]) {
  const s = summaryOf(cv);
  t('Airbnb ' + k + ': the opener names the job\'s work', /Citi, building [^.]*\b(backend systems|APIs|distributed systems)\b/.test(s), s);
  t('Airbnb ' + k + ': no "working with" list beside it', !/building [^.]*working with/.test(s), s);
  t('Airbnb ' + k + ': backend work is in his bullets', /back[- ]?end/i.test(bulletsOf(cv)));
  t('Airbnb ' + k + ': a second run changes nothing', P.jobscanFit(cv, ab.o).text === cv);
}
// Reference outputs shared with the website (identical on both sides).
const W = path.join(__dirname, '..', 'website', 'tests', 'fixtures', 'live-19dec');
if (fs.existsSync(W)) {
  t('Klaviyo matches the website reference', kl.live === fs.readFileSync(path.join(W, 'klaviyo-expected-3.13.60.txt'), 'utf8').replace(/\n$/, '') || kl.live + '\n' === fs.readFileSync(path.join(W, 'klaviyo-expected-3.13.60.txt'), 'utf8'));
  t('Airbnb matches the website reference', ab.live === fs.readFileSync(path.join(W, 'airbnb-expected-3.13.60.txt'), 'utf8').replace(/\n$/, '') || ab.live + '\n' === fs.readFileSync(path.join(W, 'airbnb-expected-3.13.60.txt'), 'utf8'));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
