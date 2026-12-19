// THE AD'S OWN SOFT SKILLS SURVIVE THE LAST WORD (19 Dec 2026, 3.13.54).
//
// GoCardless "Data Science Manager" scored 83 on Jobscan with 3.13.52 and 79
// live with 3.13.53. jobscanFit put "Leadership" and "Mentoring" on Skills
// (the ad asks for both: Max's 17 Dec Jobscan exception), then the popup's
// lastWordFacts took every soft word back off. A soft word the ad itself
// names now stays; one it never uses still goes.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const P = global.CvPolish;
const cv = fs.readFileSync(path.join(__dirname, 'fixtures', 'live-19dec', 'gocardless-dsm-cv-3.13.53.txt'), 'utf8');
const jd = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'gocardless-data-science-manager.txt'), 'utf8');
const opts = { posting: jd, jobTitle: 'Data Science Manager', company: 'GoCardless', excluded: ['Hiring'] };
const fit = P.jobscanFit(cv, opts).text;
const skills = (x) => x.split('\n').filter((l) => /^Methods & professional skills:/.test(l)).join('\n');
t('jobscanFit puts Leadership on Skills', /\bLeadership\b/.test(skills(fit)), skills(fit));
const lw = P.lastWordFacts(fit, '', { languages: 'English French Spanish German', jobTitle: 'Data Science Manager', posting: jd });
t('Leadership survives the last word', /\bLeadership\b/.test(skills(lw.cv)), skills(lw.cv));
t('Mentoring survives the last word', /\bMentoring\b/.test(skills(lw.cv)), skills(lw.cv));
t('the result is a fixed point of jobscanFit (same CV twice)', P.jobscanFit(lw.cv, opts).text === lw.cv);
// A soft word the ad never uses still goes.
const extra = fit.replace(/^(Methods & professional skills:.*)$/m, '$1, Coaching');
const lw2 = P.lastWordFacts(extra, '', { languages: 'English French Spanish German', jobTitle: 'Data Science Manager', posting: jd });
t('Coaching (not in the ad) is still taken off', !/\bCoaching\b/.test(skills(lw2.cv)), skills(lw2.cv));
// Without the ad, the old rule holds.
const lw3 = P.lastWordFacts(fit, '', { languages: 'English French Spanish German', jobTitle: 'Data Science Manager' });
t('with no ad given, soft words are still taken off', !/\bLeadership\b/.test(skills(lw3.cv)), skills(lw3.cv));
// "Technical Leadership" (not in the ad) leaves "Leadership" (in the ad) behind.
const tl = fit.replace(/^(Methods & professional skills:.*)$/m, (l) => l.replace(/, Leadership\b/, '') + ', Technical Leadership');
const lw4 = P.lastWordFacts(tl, '', { languages: 'English French Spanish German', jobTitle: 'Data Science Manager', posting: jd });
t('"Technical Leadership" becomes the ad\'s "Leadership"', /, Leadership\b/.test(skills(lw4.cv)) && !/Technical Leadership/.test(skills(lw4.cv)), skills(lw4.cv));
// The popup hands the ad to the last word.
const popup = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
t('popup passes the posting to lastWordFacts', /lastWordFacts\(g\.cv, g\.coverLetter \|\| '', \{[^}]*posting:/.test(popup));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
