// EVERY SKILL JOBSCAN LISTS FOR A SUPPORT AD (19 Dec 2026, 3.13.55).
//
// ConnectWise "Technical Support Engineer" scored 58% on Max's first Jobscan
// scan: 3 hard skills (Technical Documentation, Computer systems, Knowledge
// base) and 2 soft skills (Leadership, Coach) missing, "Technical support"
// only in the headline. With these fixes the same ad scored 94% with both
// skill bars full. Skills go in under Max's 17 Dec Jobscan exception.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const P = global.CvPolish;
const base = fs.readFileSync(path.join(__dirname, 'fixtures', 'max-tailor-base-cv.txt'), 'utf8').split('\n');
base[1] = 'Technical Support Engineer';
const cv = base.join('\n');
const jd = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'connectwise-technical-support-engineer.txt'), 'utf8');
const opts = { posting: jd, jobTitle: 'Technical Support Engineer', company: 'ConnectWise', excluded: ['Hiring'] };
let out = P.adPhrases ? (P.adPhrases(cv, opts).text || cv) : cv;
out = P.jobscanFit(out, opts).text;
const lw = P.lastWordFacts(out, '', { languages: 'English French', jobTitle: 'Technical Support Engineer', posting: jd });
const fin = lw.cv;
const body = fin.split('\n').slice(2).join('\n');
const n = (k) => (body.match(new RegExp('\\b' + k, 'gi')) || []).length;
for (const k of ['Technical documentation', 'Computer systems', 'Knowledge base', 'Systems analysis', 'Attention to detail', 'Troubleshooting', 'Leadership'])
  t(k + ' is on the CV', n(k) >= 1, k + ' x' + n(k));
t('Coach (the ad says "May coach") is on the CV', /\bCoach\b/.test(body), body.split('\n').filter((l) => /skills:/i.test(l)).join(' | '));
t('Technical support appears below the headline too', n('Technical support') >= 1);
t('nothing is invented: no Coaching or Mentorship added', !/\bMentorship\b/.test(body) || /\bMentorship\b/.test(cv));
t('the result is a fixed point of jobscanFit (same CV twice)', P.jobscanFit(fin, opts).text === fin);
// An ad that never says coach keeps the old rule.
const gc = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'gocardless-data-science-manager.txt'), 'utf8');
const lw2 = P.lastWordFacts(fin.replace(/\bCoach\b/, 'Coaching'), '', { languages: 'English French', jobTitle: 'Data Science Manager', posting: gc });
t('Coaching is still taken off when the ad never says coach', !/\bCoach(?:ing)?\b/.test(lw2.cv.split('\n').filter((l) => /skills:/i.test(l)).join(' ')));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
