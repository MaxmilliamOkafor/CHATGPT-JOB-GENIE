// VIRTU, FINISHED (4 Dec 2026, Max: "fix everything"). The 16:04 Virtu CV
// went out on 3 pages with "across Python, at Meta", a summary cut inside a
// list, an internship with no bullets, Windows under Technical, AWS
// Transcribe next to AWS, a row of one, and a letter that led with
// mentoring. This is that exact CV, put through the last passes.
global.window = global; global.self = global;
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..') + '/';
try { require(R + 'keyword-taxonomy.js'); } catch (e) {}
try { require(R + 'jd-requirements.js'); } catch (e) {}
require(R + 'cv-polish.js'); require(R + 'aiapply-format.js'); require(R + 'docx-generator.js');
const P = global.CvPolish, F = global.AiApplyFormat;
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const cv = fs.readFileSync(R + 'tests/fixtures-virtu-cv.txt', 'utf8');
const jd = fs.readFileSync(R + 'tests/fixtures-virtu-jd.txt', 'utf8');
const exp = JSON.parse(fs.readFileSync(R + 'tests/fixtures-virtu-experience.json', 'utf8'));
const asked = ['Vulnerability Management', 'IDS/IPS', 'SIEM', 'Security Automation', 'Dependency Management', 'CI/CD', 'PowerShell', 'Python', 'Windows', 'Unix', 'Incident Management', 'Prioritization', 'Self-Motivation'];
const out = P.recruiterFinish(cv, { keep: asked, jobDescription: jd, experience: exp, jobTitle: 'Information Security Engineer' });
const sum = out.split('\n')[out.split('\n').findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1];
t('no list of one in the summary', !/across Python, at/.test(sum), sum);
t('the summary does not stop inside a list', !/covering [a-z ]+\.$/i.test(sum) && /\.$/.test(sum), sum);
const ja = out.indexOf('Junior Analyst');
const after = out.slice(ja, out.indexOf('TECHNICAL SKILLS'));
t('the internship keeps its own bullets', /^\s*[-•]/m.test(after) && /40.tab Excel/.test(after), after.slice(0, 200));
t('each piece of work appears once', (out.match(/40.tab Excel/g) || []).length === 1);
const roles = out.split(/\n(?=\S[^\n]*\t)/);
t('the current role has at most five bullets', (roles.find((r) => /^Meta/.test(r)) || '').split('\n').filter((l) => /^\s*[-•]/.test(l)).length <= 5);
t('mentoring is not chosen over the job on a security CV', !/Mentor two junior/.test(out));
t('operating systems on their own row', /^Operating Systems: .*Windows/m.test(out) && !/^Technical: .*Windows/m.test(out));
t('no sub-service beside its platform', !/AWS Transcribe/.test(out.slice(out.indexOf('TECHNICAL SKILLS'))));
t('no skills row of one', !out.slice(out.indexOf('TECHNICAL SKILLS'), out.indexOf('PROJECTS')).split('\n').some((l) => /^[^:]{2,40}: [^,]+$/.test(l) && !/Languages/.test(l)));
for (const k of asked) t('still on the CV: ' + k, new RegExp(k.replace(/[/]/g, '.'), 'i').test(out));
const pdf = F.buildCv(out);
t('the CV is two pages', (String(pdf).match(/\/Type\s*\/Page\b/g) || []).length === 2, (String(pdf).match(/\/Type\s*\/Page\b/g) || []).length + ' pages');
const L = F.letter('Maxmilliam Okafor\n\nDear Virtu Financial team,\n\nAs an EU citizen, I have the right to work in Ireland without visa sponsorship.\n', { cv: out, jobTitle: 'Information Security Engineer', company: 'Virtu Financial', jobDescription: jd }).text;
t('the letter leads with incident response, not mentoring', /In my current role at Meta, I held primary on-call/.test(L), L.slice(0, 400));
t('the letter lists names, not practices', !/Monitoring,|and Monitoring/.test(L));
t('the letter is at least 180 words', L.split(/\s+/).length >= 180, L.split(/\s+/).length + ' words');
const D = global.DocxGenerator;
const r = D.fromCvText(out, { name: 'cv', filename: 'cv.docx' });
t('Word and text copies: +353 87 426 1508', /\+353 87 426 1508/.test(r.text) && !/\+353 087/.test(r.text), (r.text.match(/\+353[\d ]+/) || [''])[0]);
t('no "Email:" label', !/Email: /.test(r.text));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
