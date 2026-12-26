// FIVE LIVE ADS ON 3.13.80, THEIR FAULTS FIXED ON EVERY ROUTE (24 Dec 2026).
//
// Max: "Fix all of these and push", after five real ads (Fin on Greenhouse,
// Cohere, ElevenLabs and WRITER on Ashby, JumpCloud on Lever) and Vanta,
// which never tailored. The CVs and letters below are the files the
// extension produced; each check fails on 3.13.80.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + String(x).slice(0, 400))); };
const fs = require('fs'), path = require('path');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const FX = path.join(__dirname, 'fixtures', 'live-24dec');
const rd = (f) => fs.readFileSync(path.join(FX, f), 'utf8');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'aiapply-engine.js', 'cv-polish.js', 'autofill-core.js', 'docx-generator.js']) {
  try { require(path.join(DIR, f)); } catch (e) { console.log('load ' + f + ': ' + e.message); }
}
const CP = global.CvPolish, JDR = global.JDRequirements, AC = global.AutofillCore, DG = global.DocxGenerator;
const P = JSON.parse(rd('profile.json'));
const PROF = JSON.stringify(P) + '\n' + rd('base-cv.txt');
const CO = { ic: 'Fin', co: 'Cohere', el: 'ElevenLabs', jc: 'JumpCloud', wr: 'WRITER' };
const run = (tag) => {
  if (!CP || typeof CP.lastChecks !== 'function') return { cv: rd(tag + '-cv.txt'), letter: rd(tag + '-letter.txt'), changes: [] };
  return CP.lastChecks(rd(tag + '-cv.txt'), rd(tag + '-letter.txt'), { posting: rd(tag + '-jd.txt'), company: CO[tag], profileText: PROF,
    showCertifications: CP.certificationsShown ? CP.certificationsShown(P) : false, signOff: CP.ownSignOff ? CP.ownSignOff(P.cover_letter) : '' });
};
const skillsOf = (cv) => { const i = cv.search(/\n(?:TECHNICAL )?SKILLS\n/); const j = cv.slice(i + 2).search(/\n[A-Z][A-Z &]{3,}\n/); return cv.slice(i, i + 2 + (j < 0 ? 9999 : j)); };

console.log('FIN (GREENHOUSE, TAILORED BY THE PAGE ITSELF)');
{
  const r = run('ic');
  t('  Salesforce, the employer\'s owner, is not a skill', !/Salesforce/.test(skillsOf(r.cv)), skillsOf(r.cv));
  t('  CRM, from "Salesforce, the #1 AI CRM", is not a skill', !/\bCRM\b/.test(skillsOf(r.cv)), skillsOf(r.cv));
  t('  the summary does not claim Go from "go above and beyond"', !/working with Go\b/.test(r.cv), r.cv.split('\n')[5]);
  t('  nor does the letter', !/experience in Go\b/.test(r.letter), r.letter);
  t('  the ranking-model bullet is there once', (r.cv.match(/^- Deliver(?:ed)? AI ranking model/mg) || []).length === 1, r.cv.match(/^- Deliver.*$/mg));
  t('  one problem-solving skill, in the ad\'s words', (skillsOf(r.cv).match(/problem-solving/gi) || []).length === 1 && /Strong problem-solving skills/.test(skillsOf(r.cv)), skillsOf(r.cv));
  t('  Certifications left out, as the profile switch says', !/\nCERTIFICATIONS\n/.test(r.cv), 'section still there');
  t('  the letter closes "Warm regards,", as your own letters do', /\nWarm regards,\n/.test(r.letter) && !/Kind regards/.test(r.letter), r.letter.slice(-80));
  const f = JDR && JDR.filterAgainstPosting ? (JDR.setEmployer('Fin'), JDR.filterAgainstPosting(['Salesforce', 'CRM', 'Strong problem-solving skills'], rd('ic-jd.txt'))) : { kept: ['Salesforce'] };
  t('  the posting check drops Salesforce and CRM, keeps the ad\'s skill', !f.kept.includes('Salesforce') && !f.kept.includes('CRM') && f.kept.includes('Strong problem-solving skills'), JSON.stringify(f.kept));
}

console.log('COHERE AND WRITER (ASHBY)');
{
  t('  "Solutions Architect (SA), UK" is "Solutions Architect"', CP.cleanJobTitle('Solutions Architect (SA), UK', 'United Kingdom') === 'Solutions Architect', CP.cleanJobTitle('Solutions Architect (SA), UK', 'United Kingdom'));
  t('  "Senior solutions architect (UK)" is "Senior Solutions Architect"', CP.cleanJobTitle('Senior solutions architect (UK)', '') === 'Senior Solutions Architect', CP.cleanJobTitle('Senior solutions architect (UK)', ''));
  t('  a title that is not a place keeps its words ("Business Analyst I")', CP.cleanJobTitle('Business Analyst I', '') === 'Business Analyst I', CP.cleanJobTitle('Business Analyst I', ''));
  const r = run('co');
  t('  Cohere\'s CV headline has no ", UK"', r.cv.split('\n')[1].trim() === 'Solutions Architect', r.cv.split('\n')[1]);
  const np = AC.normaliseProfile ? AC.normaliseProfile(P) : P;
  const af = (s) => AC.authorisedForQuestion(s, np);
  const L = CP.availabilityLine(rd('co-letter.txt'), { city: 'Dublin', jobCountry: 'United Kingdom', notice: '1 month', authorisedFor: af });
  t('  a UK letter says the right to work in the UK, not only Ireland', /right to work in the UK/.test(L) && !/right to work in Ireland/.test(L), L.split('\n').filter((x) => /right to work/.test(x)).join(' '));
  t('  and does not give EU citizenship as the reason for the UK', !/EU citizen, I have the right to work in the UK/.test(L), L);
  const w = run('wr');
  t('  WRITER\'s CV drops Salesforce, read from "Salesforce Ventures" in its investor list', !/Salesforce/.test(skillsOf(w.cv)), skillsOf(w.cv));
}

console.log('ELEVENLABS (ASHBY)');
{
  const r = run('el');
  t('  "airflow" in the letter is Airflow', /\bAirflow\b/.test(r.letter) && !/\bairflow\b/.test(r.letter), r.letter.split('\n')[7]);
  t('  Dagster goes: the ad asks "Airflow, Dagster, or similar" and Airflow is yours', !/Dagster/.test(skillsOf(r.cv)), skillsOf(r.cv));
  t('  dbt stays, written as the ad writes it (not "Dbt")', /\bdbt\b/.test(r.cv) && !/\bDbt\b/.test(r.cv), (r.cv.match(/.{20}\b[Dd]bt\b.{10}/) || [''])[0]);
}

console.log('JUMPCLOUD (LEVER)');
{
  const r = run('jc');
  const head = r.letter.split('\n').slice(0, 4);
  t('  the letter names the job once, without "- United Kingdom"', head.filter((x) => /Sales Engineering/.test(x)).length === 1 && !/United Kingdom/.test(head.join(' ')), head.join(' / '));
  t('  the opener names nothing the ad never asks for ("Kubernetes and AWS")', !/centres on Kubernetes and AWS/.test(r.letter), r.letter.split('\n').find((x) => /^I am applying/.test(x)));
  t('  the summary drops "working with AWS" (not in the ad)', !/working with AWS/.test(r.cv), r.cv.split('\n')[5]);
  const name = DG && DG.buildFileBase ? DG.buildFileBase('Maxmilliam', 'Okafor', 'Manager, Sales Engineering - United Kingdom') : '';
  t('  the file is named for the job, not "…_United"', name === 'Maxmilliam_Okafor_Manager_Sales_Engineering', name);
  const np = AC.normaliseProfile ? AC.normaliseProfile(P) : P;
  const L = CP.availabilityLine(rd('jc-letter.txt'), { city: 'Dublin', jobCountry: 'United Kingdom', notice: '1 month', authorisedFor: (s) => AC.authorisedForQuestion(s, np) });
  t('  a UK letter gets its right-to-work line', /no sponsorship to work in the UK/.test(L), L.slice(-260));
  t('  the job\'s country is read from "Manchester, England - Remote"', AC.jobCountry && AC.jobCountry('Manchester, England - Remote') === 'GB', AC.jobCountry && AC.jobCountry('Manchester, England - Remote'));
  const ask = (q) => (AC.answerFor(q, P, {}) || AC.yesNoFor(q, P) || '');
  t('  "Do you have consistent internet access?" is Yes', ask('Do you have consistent internet access?✱') === 'Yes', ask('Do you have consistent internet access?✱'));
  t('  "…access to power/electricity?" is Yes', ask('Do you have consistent access to power/electricity?✱') === 'Yes', ask('Do you have consistent access to power/electricity?✱'));
  t('  "…phone/mobile/cellular access" is Yes', ask('Do you have consistent phone/mobile/cellular access✱') === 'Yes', ask('Do you have consistent phone/mobile/cellular access✱'));
  const live = 'Do you currently live in the United Kingdom (England, Wales, Northern Ireland, and/or Scotland)?';
  t('  "live in the UK (… Northern Ireland …)" is No for a Dublin address', ask(live) === 'No', ask(live));
}

console.log('LEVER QUESTIONS ARE LISTED BY THEIR WORDS');
{
  let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }
  if (JSDOM) {
    const html = '<form><ul><li class="application-question custom-question"><div class="application-label"><div class="text">Which location do you currently live in the United Kingdom?<span class="required">✱</span></div></div>'
      + '<div class="application-field"><select name="cards[7a3724c7-26cc-426d-bcf2-d4bca0a6a3c6][field1]" required><option value="">Select...</option><option>England</option><option>North Ireland</option></select></div></li></ul></form>';
    const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { url: 'https://jobs.lever.co/jumpcloud/x/apply', runScripts: 'outside-only' });
    dom.window.eval(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8'));
    dom.window.eval(fs.readFileSync(path.join(DIR, 'application-validator.js'), 'utf8'));
    let label = '';
    try {
      const V = dom.window.ApplicationValidator;
      label = V.labelOf ? V.labelOf(dom.window.document.querySelector('select')) : 'no labelOf';
    } catch (e) { label = 'ERR ' + e.message; }
    t('  the question reads as its words, not "cards[…][field1]"', /^Which location do you currently live in the United Kingdom\?/.test(String(label).trim()) && !/cards\[/.test(label), label);
  } else console.log('  skip: jsdom missing');
}

console.log('VANTA: A LONG AD STILL TAILORS');
{
  const jd = rd('va-jd.txt');
  JDR.setEmployer('Vanta');
  const c = JDR.compactPosting ? JDR.compactPosting(jd, 6000) : jd;
  t('  the second try sends at most 6,000 characters (the service stopped on 11,870)', c.length <= 6000 && jd.length > 11000, c.length);
  t('  and keeps what the job asks', /AI/.test(c) && c.length > 3000, c.slice(0, 200));
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8'), con = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  t('  the panel resends a long ad as its requirements after a 546 or an empty answer', /compactAd = true;/.test(pop) && /compactPosting\(adFull, 6000\)/.test(pop), 'missing in popup.js');
  t('  so does the page when it tailors on its own', /compactAd = true;/.test(con) && /_compactAd = true;/.test(con) && /JDRequirements\.compactPosting\(clean, 6000\)/.test(con), 'missing in content.js');
}

console.log('THE PAGE ROUTE ENDS WITH THE SAME CHECKS');
{
  // Lever and Ashby stay off the page script, as Max asked (7 Dec 2026).
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const main = m.content_scripts.find((cs) => cs.js.includes('content.js'));
  t('  Lever and Ashby stay off the page script, as asked', main && !main.matches.some((x) => /lever\.co|ashbyhq\.com/.test(x)), 'registered');
  const con = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  t('  the page runs the same last checks before its PDFs', /CvPolish\.lastChecks\(cvTextOut/.test(con), 'missing');
  t('  a remote workplace travels with the place ("Relocating to Manchester")', /rawLocation: rawLocationOut/.test(con) && /CvPolish\.jobPlaceFor\(jobInfo, p\)/.test(con) && /j\.rawLocation \|\| j\.location/.test(fs.readFileSync(path.join(DIR, 'cv-polish.js'), 'utf8')), 'missing');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
