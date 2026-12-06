// A TREASURY POSTING TAILORED FOR A SOFTWARE ENGINEER (ABBYY, 6 Dec 2026).
//
// "Sr. Manager, Treasury" (Greenhouse EU) came back with a summary saying
// "7+ years of experience across Machine Learning and Cash Management"
// (Cash Management had only been put in Skills to match the posting), a
// letter saying the job "centres on audit and BLOCK" (BLOCK from "H&R
// BLOCK" in the client list, Audit from "the last control"), Windows taken
// from "a certification window", a proof paragraph about an ads pipeline
// while Citi's credit risk and IFRS 9 work sat unused, and a header saying
// "Relocating to Budapest, Hu".
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs'), path = require('path');
global.window = global;
['keyword-taxonomy.js', 'jd-requirements.js'].forEach((f) => { try { require(path.join(__dirname, '..', f)); } catch (e) {} });
const ENG = require('../aiapply-engine.js');
const F = require('../aiapply-format.js');
const jd = fs.readFileSync(path.join(__dirname, 'fixtures', 'abbyy-treasury-jd.txt'), 'utf8');
const cv = fs.readFileSync(path.join(__dirname, 'fixtures', 'ptc-cv.txt'), 'utf8');
const T = 'Sr. Manager, Treasury', C = 'ABBYY';

const kw = ENG.keywords(jd, { title: T, company: C }).map((k) => String(k.term || k));
t('a certification window is not Windows', !kw.some((k) => /windows/i.test(k)), kw);
t('a client list is not an ask (H&R BLOCK)', !kw.some((k) => /^block$/i.test(k)), kw);
t('a payment control is not Audit', !kw.some((k) => /^audit$/i.test(k)), kw);

const L = F.letter('', { cv, jobTitle: T, company: C, jobDescription: jd, needs: kw }).text;
t('the letter names no need the CV does not show', !/centres on/i.test(L) || !/audit|block|windows|\bai\b/i.test(L.split('\n').find((l) => /centres on/.test(l)) || ''), L.slice(0, 300));
t('...and names the closest real work instead', /builds on the credit risk and regulatory reporting work I did at Citi/.test(L), L.slice(0, 300));
t('the earlier proof is the finance work', /at Citi, I/.test(L) && /credit risk|IFRS 9|regulatory/.test(L), L);
t('no company pitch offered as hands-on experience', !/hands-on experience in (?:machine learning|access control|ai)\b/i.test(L), L);
t('at least 180 words', L.split(/\s+/).length >= 180, L.split(/\s+/).length);

// The summary claims only what the CV shows outside Skills.
const withClaim = cv.replace(/PROFESSIONAL SUMMARY\n[^\n]*/, 'PROFESSIONAL SUMMARY\nBackground in software engineering.').replace(/SKILLS\n/, 'SKILLS\nCash Management, Covenant Reporting, Treasury, ');
const S = F.summary(withClaim, { jobDescription: jd }).text;
const line = (S.split('PROFESSIONAL SUMMARY\n')[1] || '').split('\n')[0];
t('a Skills-line term is never "experience across" in the summary', !/cash management|covenant|treasury/i.test(line), line);

// The header: "Budapest, HU" is Hungary.
const RA = require('../recruiter-audit.js');
const R = RA.ensureTruthfulLocation ? RA : (globalThis.RecruiterAudit || RA);
const head = R.ensureTruthfulLocation('Max Okafor\nVP\nDublin, Ireland  |  +353 87 426 1508  |  max@gmail.com\n', 'Dublin, Ireland', 'Budapest, HU', 'EU citizen', {}).text.split('\n')[2];
t('"Budapest, HU" is Budapest, Hungary', /Relocating to Budapest, Hungary/.test(head) && !/, Hu\b/.test(head), head);

// THE HEADER (ABBYY CV, 6 Dec 2026): "MAXMILLIAM OKAFOR, Master of Science",
// "(+353 87 ...", "Budapest, Hu", and "EU work authorised" alone on a line.
{
  const F2 = require('../aiapply-format.js');
  const bad = 'MAXMILLIAM OKAFOR, Master of Science\nSr. Manager, Treasury\nDublin, Ireland | Relocating to Budapest, Hu | (+353 87 426 1508 │ maxokafordev@gmail.com │ https://www.linkedin.com/in/maxokafor/ | EU work authorised\n\nPROFESSIONAL SUMMARY\nSoftware engineer.\n';
  const p = F2.parseCv(bad);
  t('name line is only the name', p.name === 'MAXMILLIAM OKAFOR', p.name);
  t('no stray bracket before the phone', p.contact.includes('+353 87 426 1508'), p.contact);
  t('country written out', p.contact.includes('Relocating to Budapest, Hungary'), p.contact);
  const dotted = F2.parseCv('Max Okafor\nDublin, Ireland · Relocating to Budapest, Hu · (+353 87 426 1508  max@gmail.com  linkedin.com/in/max\nEU work authorised\n\nPROFILE\nx\n');
  t('dots and double spaces split into items', dotted.contact.length === 6, dotted.contact);
  t('a real name with a hyphen stays', F2.parseCv('Mary-Ann Smith-Jones\nx@y.com\n\nPROFILE\nx\n').name === 'Mary-Ann Smith-Jones');
}
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
