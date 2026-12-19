// THE REST OF THE FIVE-JOB FAULTS (19 Dec 2026, 3.13.57).
//
// Left open after 3.13.56: "Excel" on the Tripadvisor CV from "excels at
// rapid prototyping"; "International" in Carta's Skills from its
// "International Fund Administration team"; summaries "working with backend"
// (Scale AI) and "working with AWS" (Carta, whose "About You" section with
// Python, Django, React, Postgres and Kafka was skipped as a company pitch);
// Zscaler's opener "Customer-facing Solutions Architect and Software
// Engineer" for a Sales Engineer job; "Have you worked for Carta at any other
// time previously?" left blank; and on Rubrik's careers site, which draws
// Greenhouse's form in its own page, nothing started, the form's "Location *
// Locate Me" was read as the job's location and the live headline lost
// "- Cloud".
global.window = global; global.self = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); try { require(R + '/aiapply-engine.js'); } catch (e) {}
require(R + '/cv-polish.js');
const C = require(R + '/autofill-core.js');
const fs = require('fs'); const path = require('path');
const T = global.KeywordTaxonomy; const P = global.CvPolish;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const F = path.join(__dirname, 'fixtures');
const jd = (f) => fs.readFileSync(path.join(F, 'jds', f + '.txt'), 'utf8');
const base = fs.readFileSync(path.join(F, 'max-tailor-base-cv.txt'), 'utf8');
function tailor(jdFile, title, co) {
  const ad = jd(jdFile);
  let cv = base.split('\n'); cv[1] = title; cv = cv.join('\n').replace('Dublin, Ireland', 'Lucan, Co. Dublin, Ireland');
  const o = { posting: ad, jobDescription: ad, jobTitle: title, company: co };
  cv = P.adPhrases(cv, o).text; cv = P.jobscanFit(cv, o).text;
  return P.lastWordFacts(cv, '', { posting: ad }).cv;
}
const summary = (cv) => { const l = cv.split('\n'); const i = l.findIndex((x) => /^PROFESSIONAL SUMMARY/.test(x.trim())); return l[i + 1] || ''; };
const labels = (text) => T.sweep(text, 80).map((x) => x.label);

// 1. Excel the product, never the verb.
ok(!labels(jd('tripadvisor-senior-ml-scientist')).includes('Excel'), 'Tripadvisor ad: "excels at" is not Excel');
ok(!labels('You excel in fast teams and excels at prototyping.').includes('Excel'), 'excel in / excels at');
ok(labels('Advanced Excel and SQL skills.').includes('Excel'), 'Advanced Excel is still Excel');
ok(labels('Experience in Excel in a finance team.').includes('Excel'), 'Experience in Excel is still Excel');

// 2. "International" is a team name, not Multi-country.
ok(!labels('You will join our International Fund Administration team.').includes('Multi-country'), 'International team name');
ok(labels('Experience running multi-country rollouts.').includes('Multi-country'), 'multi-country still read');

// 3. "About You" is the requirements, not the pitch.
{
  const L = labels(jd('carta-senior-software-engineer-ii'));
  ['Python', 'Django', 'React', 'PostgreSQL', 'Kafka', 'Java', 'AWS'].forEach((t) => ok(L.includes(t), 'Carta About You: ' + t));
  ok(!/\bInternational\b/.test(tailor('carta-senior-software-engineer-ii', 'Senior Software Engineer II', 'Carta').split(/\nSKILLS|\nTECHNICAL SKILLS/)[1] || ''), 'Carta Skills: no International');
}

// 4. Openers.
{
  const sa = summary(tailor('scaleai-senior-applied-ai-engineer', 'Senior Applied AI Engineer', 'Scale AI'));
  ok(!/working with backend/i.test(sa), 'Scale AI: no "working with backend": ' + sa.slice(0, 160));
  const ca = summary(tailor('carta-senior-software-engineer-ii', 'Senior Software Engineer II', 'Carta'));
  ok(/working with [^.]*Python/.test(ca) && /working with [^.]*(?:,| and )/.test(ca), 'Carta: the ad\'s tools at work: ' + ca.slice(0, 200));
  const zs = summary(tailor('zscaler-sales-engineer-uk', 'Sales Engineer', 'Zscaler'));
  ok(/^Sales Engineer with \d+\+ years/.test(zs), 'Zscaler opener names the job: ' + zs.slice(0, 120));
  ok(!/Customer-facing Solutions Architect and Software Engineer/.test(zs), 'Zscaler: not the fallback opener');
}

// 5. "Have you worked for <employer> ... previously?"
{
  const Pf = { professional_experience: [{ company: 'Meta' }, { company: 'Accenture' }, { company: 'Citi' }], _company: 'Carta' };
  ok(C.yesNoFor('Have you worked for Carta at any other time previously?', Pf) === 'No', 'Carta question answered No');
  ok(C.yesNoFor('Have you worked for Meta at any other time previously?', Pf) === 'Yes', 'an employer he had: Yes');
  ok(C.yesNoFor('Have you worked for us in the past?', Pf) === 'No', '"for us" read as this employer');
  ok(C.yesNoFor('Have you worked in a startup before?', Pf) === '', 'not an employer question');
}

// 6. The live headline lost "- Cloud": the last step gives the whole title back.
{
  const live = fs.readFileSync(path.join(F, 'live-19dec', 'rubrik-live-cv-short-headline.txt'), 'utf8');
  const out = P.jobscanFit(live, { posting: jd('rubrik-global-solutions-architect-cloud'), jobTitle: 'Global Solutions Architect - Cloud', company: 'Rubrik' }).text;
  ok(out.split('\n')[1].trim() === 'Global Solutions Architect - Cloud', 'Rubrik headline: ' + out.split('\n')[1]);
}

// 7. A Greenhouse form drawn in a careers site's own page starts Job Genie.
{
  const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
  const m = JSON.parse(read('manifest.json'));
  const all = (m.content_scripts || []).find((c) => (c.matches || []).includes('<all_urls>') && (c.js || []).includes('careers-site-form.js'));
  ok(!!all && all.all_frames !== true, 'careers-site-form.js runs on every page, top frame');
  ok(/JG_CAREERS_SITE_FORM/.test(read('background.js')) && /content_scripts[\s\S]{0,200}content\.js/.test(read('background.js')), 'service worker loads the page script on request');
  ok(/if \(window\.__JG_CONTENT__\) return;/.test(read('content.js')), 'page script loads once');
  ok(/JGCareersSiteForm[\s\S]{0,80}formOf\(document\)/.test(read('content.js')), 'page script accepts a careers-site form');
  let JSDOM = null; try { JSDOM = require('/tmp/testdeps/node_modules/jsdom').JSDOM; } catch (e) { try { JSDOM = require('jsdom').JSDOM; } catch (e2) {} }
  if (JSDOM) {
    const src = read('careers-site-form.js');
    const run = (html) => { const d = new JSDOM(html, { runScripts: 'outside-only' }); d.window.chrome = { runtime: { sendMessage: (msg) => { d.window.__sent = msg; } } }; d.window.eval(src); return d.window; };
    const rubrik = run('<h1>Global Solutions Architect - Cloud</h1><form id="job_application_form" action="/bin/greenhouse/submitForm"><div class="job_application_form_question location_q">Location * Locate Me<input id="loc"></div><input type="file" name="resume"></form>');
    ok(rubrik.__sent && rubrik.__sent.action === 'JG_CAREERS_SITE_FORM', 'Rubrik-style form found');
    const news = run('<form action="/newsletter"><input type="email"></form>');
    ok(!news.__sent, 'a newsletter form is not a job');
    const noCv = run('<form action="https://boards.greenhouse.io/x/jobs/1"><input name="q"></form>');
    ok(!noCv.__sent, 'no CV upload: not an application');
  } else ok(true, 'jsdom unavailable');
}

// 8. Location readers skip a form's own location question.
{
  const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
  ok(/const locText = [\s\S]{0,400}closest\('form, fieldset, \[role="form"\]'\)/.test(read('popup.js')) && !/result\.location = (?:result\.location \|\| )?getText\(/.test(read('popup.js')), 'popup location reader skips form fields');
  ok(/getLocText\(selectors\.location\)/.test(read('content.js')), 'page location reader skips form fields');
}

console.log(pass + '/' + (pass + fail));
process.exitCode = fail ? 1 : 0;
