// MCKESSON, 13 DEC 2026. The CV sent with a Senior Data Platform Engineer
// application at McKesson Cork had two lines a recruiter reads first:
//
//   "Relocating to Cork, Irl - 3300 Cork Airport Business Pk"
//      Workday's location "Cork, IRL - 3300 Cork Airport Business Pk (C210)"
//      was not read as Ireland (a three-letter code, then the office's
//      street address), so an Irish job got a relocation line made of the
//      employer's own address.
//
//   "Data analyst with 9+ years of experience ..."
//      the summary took its opening noun from the written text, an old
//      Citi role, while the current role is Software Engineer at Meta.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'); const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

console.log('THE HEADER: A WORKDAY OFFICE ADDRESS IS NOT A PLACE TO MOVE TO');
const CV = ['Maxmilliam Okafor', 'Senior Data Platform Engineer',
  'Dublin, Ireland  |  +353 87 426 1508  |  max@example.invalid', '', 'PROFESSIONAL SUMMARY', 'Engineer.'].join('\n');
const line = (job) => { const r = RA.ensureTruthfulLocation(CV, 'Dublin, Ireland', job, 'EU Citizen'); return (r.changed ? r.text : CV).split('\n')[2]; };
t('Cork, IRL - 3300 Cork Airport Business Pk (C210) -> no relocation line',
  !/Relocating/.test(line('Cork, IRL - 3300 Cork Airport Business Pk (C210)')), line('Cork, IRL - 3300 Cork Airport Business Pk (C210)'));
t('the street address never reaches the header', !/Airport|3300/.test(line('Cork, IRL - 3300 Cork Airport Business Pk (C210)')), line('Cork, IRL - 3300 Cork Airport Business Pk (C210)'));
t('London, GBR - 1 Canada Square -> Relocating to London, United Kingdom',
  /Relocating to London, United Kingdom(\s|$)/.test(line('London, GBR - 1 Canada Square')) && !/Canada Square/.test(line('London, GBR - 1 Canada Square')), line('London, GBR - 1 Canada Square'));
t('Berlin, DEU -> Relocating to Berlin, Germany (EU citizen)', /Relocating to Berlin, Germany \(EU citizen\)/.test(line('Berlin, DEU')), line('Berlin, DEU'));
t('Cork, Ireland stays plain', !/Relocating/.test(line('Cork, Ireland')), line('Cork, Ireland'));

console.log('\nTHE SUMMARY OPENS WITH THE JOB YOU HOLD NOW');
global.KeywordTaxonomy = require('../keyword-taxonomy.js');
const E = require('../aiapply-engine.js');
const R = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const base = R('fixtures/mckesson-cv.txt').replace(/PROFESSIONAL SUMMARY\n[^\n]+/,
  'PROFESSIONAL SUMMARY\nData analyst with 9+ years of experience across platform engineering and data platform. Rebuilt the PySpark and Presto pipeline behind impression reporting.');
const r = E.tailor(base, R('fixtures/mckesson-jd.txt'), { title: 'Senior Data Platform Engineer', company: 'McKesson', profile: JSON.parse(R('fixtures-profile-experience.json')) });
const sum = ((/PROFESSIONAL SUMMARY\n([^\n]+)/.exec(r.text) || [])[1] || '');
t('opens "Software engineer", the current role at Meta', /^Software engineer\b/i.test(sum), sum.slice(0, 120));
t('never "Data analyst"', !/^Data analyst/i.test(sum), sum.slice(0, 120));

console.log('\nTHE FOLLOW-UP CARRIES THE WORKDAY JOB ID');
require(path.join(__dirname, '..', 'ats-platforms.js'));
require(path.join(__dirname, '..', 'jd-contact-extractor.js'));
const MCK = 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers/job/Cork/Senior-Data-Platform-Engineer_JR0156682/apply/applyManually';
const ids = [[MCK, 'JR0156682'],
  ['https://x.wd5.myworkdayjobs.com/Careers/job/Dublin/Engineer_R12345-1', 'R12345'],
  ['https://x.wd1.myworkdaysite.com/recruiting/x/Ext/job/London/Dev_REQ-2024', 'REQ-2024'],
  ['https://x.wd1.myworkdayjobs.com/en-US/X/job/Paris/Dev_R-0012345/apply', 'R-0012345']];
for (const [u, want] of ids) t('  ' + want.padEnd(10) + ' read from ' + u.split('/job/')[1], global.ATSPlatforms.jobIdFromUrl(u) === want, global.ATSPlatforms.jobIdFromUrl(u));
const det = global.JDContactExtractor.extract({ jdText: 'We build the data platform.', url: MCK, title: 'Senior Data Platform Engineer', company: 'McKesson' });
t('the reference block names Job ID JR0156682', /Job ID: JR0156682/.test(det.referenceBlock || ''), det.referenceBlock);
t('the posting link is the job, not the apply form', /Posting: https:\/\/mckesson\.wd3\.myworkdayjobs\.com\/en-US\/External_Careers\/job\/Cork\/Senior-Data-Platform-Engineer_JR0156682$/m.test(det.referenceBlock || ''), det.referenceBlock);

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
