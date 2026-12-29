// 19 Dec 2026 (Max, on his Terzo Senior/Staff Software Engineer, Agent
// Platform CV and letter: "Fix all of these"). The letter opener claimed
// "backend, Azure and Kafka, the work I have been doing in my recent roles"
// (no job of his shows Azure or Kafka); the summary said "working with Kafka"
// from a side project; Skills held both "Data modelling" and "Data modeling",
// "Performance Optimisation" for the ad's "optimization", "Committed" (from
// the equal opportunity line), "Human-in-the-loop Review" (from "without
// waiting on a human in the loop"), the product words "Financial/Enterprise
// intelligence" and "Procurement", and lacked the ad's distributed systems,
// cloud native, event-driven, workflow engines, agent orchestration, data
// stores and Azure Service Bus; the PDF squeezed the title onto the contact line.
global.window = global; global.self = global; global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'jd-skill-extractor.js', 'aiapply-engine.js', 'cv-polish.js', 'text-pdf.js', 'aiapply-format.js']) { try { require(R + '/' + f); } catch (e) {} }
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, 'fixtures');
const P = global.CvPolish, A = global.AiApplyFormat;
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + String(info).slice(0, 400) : '')); } };
const jd = fs.readFileSync(path.join(F, 'jds/terzo-senior-staff-software-engineer-agent-platform.txt'), 'utf8');
const title = 'Senior/Staff Software Engineer, Agent Platform';
const ex = [{ term: 'Hiring', covers: ['Recruiting', 'Recruitment', 'Talent Acquisition'] }];
const o = { posting: jd, jobDescription: jd, jobTitle: title, company: 'Terzo', address: '21 Mount Andrew Crescent, Lucan', excluded: ex };
// Fresh tailoring from the base CV, the way the extension runs it.
let cv = fs.readFileSync(path.join(F, 'max-tailor-base-cv.txt'), 'utf8').split('\n'); cv[1] = title; cv = cv.join('\n');
for (const st of ['adPhrases', 'jobscanFit']) { const r = P[st](cv, o); cv = r.text || r; }
cv = (P.lastWordFacts(cv, '', { posting: jd }).cv) || cv;
const L = cv.split('\n');
const sk = L.findIndex((l) => /SKILLS$/.test(l.trim()));
let skills = ''; for (let n = sk + 1; n < L.length && !/^[A-Z &]{6,}$/.test(L[n].trim()); n++) skills += L[n] + '\n';
const summary = L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '';
t('the summary names no tool only a side project shows ("working with ... Kafka")', !/working with [^.]*\bKafka\b/.test(summary), summary);
t('one spelling of data modelling, the ad\'s', /Data modeling/i.test(skills) && !/Data modelling/i.test(skills), skills);
t('the ad\'s "optimization" spelling', !/Optimisation/i.test(skills), skills);
t('no "Committed" from the equal opportunity lines', !/\bCommitted\b/.test(skills));
t('no "Human-in-the-loop" from "without waiting on a human in the loop"', !/Human-in-the-loop/i.test(skills));
t('no "Financial/Enterprise intelligence"', !/(?:Financial|Enterprise) intelligence/i.test(skills));
t('no "Procurement" from the employer\'s pitch', !/Procurement/i.test(skills));
for (const k of ['Distributed systems', 'Cloud native', 'Event driven', 'Workflow engines', 'Agent orchestration', 'data stores', 'Azure Service Bus'])
  t('Skills has the ad\'s ' + k, new RegExp(k.replace(/ /g, '[ -]'), 'i').test(skills));
// The live letter on his stored CV, with the needs the engine passed (Azure
// and Kafka on Skills/projects only).
const live = P.jobscanFit(fs.readFileSync(path.join(F, 'live-19dec/tz-live-cv-3.13.58.txt'), 'utf8'), o).text;
const let0 = A.letter('', { cv: live, jobTitle: title + ' (Remote)', company: 'Terzo', jobDescription: jd, name: 'Maxmilliam Okafor', needs: ['backend', 'Azure', 'Kafka', 'Python'] });
const letter = P.lastWordFacts(live, let0.text, { jobTitle: title, posting: jd }).letter;
const open = (/centres on ([^,]+(?:, [^,]+)*?), the work/.exec(letter) || [])[1] || '';
t('the opener names no Azure or Kafka', open && !/Azure|Kafka/.test(open), open || letter.slice(0, 300));
t('the opener names only work his jobs show (backend systems)', /backend systems/.test(open), open);
t('the letter shows his AI work', /\bAI\b/.test(letter.split('\n').slice(2).join('\n')), letter);
t('no "The role also calls for Python" paragraph repeating Meta', !/also calls for Python/.test(letter), letter);
// The PDF: the title opens the line under the name, in bold, the city after it
// (three-line header, Max, 29 Dec 2026).
const pdf = Buffer.from(A.buildCv(cv, { posting: jd }).bytes || A.buildCv(cv, { posting: jd }), 'binary').toString('latin1');
const yOf = (s) => { const m = new RegExp('([0-9.]+) Td \\(' + s.replace(/[/()]/g, '\\$&') + '\\) Tj').exec(pdf); return m ? m[1] : null; };
const yT = yOf(title);
const sameLine = yT ? (pdf.match(new RegExp(' ' + yT.replace('.', '\\.') + ' Td \\(', 'g')) || []).length : 0;
t('the title opens its line, above how to reach you', yT && sameLine <= 3 && yT !== yOf('maxokafordev@gmail.com') && yT !== yOf('Maxmilliam Okafor'), 'y=' + yT + ' items on that line=' + sameLine);
t('a second run changes nothing', P.jobscanFit(cv, o).text === cv);
// With no engine list, the posting's own needs lead, and a bare "backend"
// after "and" still reads as the ad's noun (3.13.59 follow-up).
{
  const L0 = A.letter('', { cv: live, jobTitle: title, company: 'Terzo', jobDescription: jd, name: 'Maxmilliam Okafor' }).text;
  const op = L0.split('\n\n').find((p) => /applying/.test(p)) || '';
  t('no-needs opener names the work, not "the work I do best"', /centres on /.test(op) && !/work I do best/.test(op), op);
  t('no-needs opener never ends on a bare "backend"', !/\bbackend(?:,| the work)/.test(op), op);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
