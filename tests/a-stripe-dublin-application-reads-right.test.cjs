// A STRIPE APPLICATION IN DUBLIN READS RIGHT.
//
// A real CV and letter for Stripe's "Account Executive, Platforms Hunter
// (German fluency)" role in Dublin (12 Nov) came back with:
//   - "Relocating to Dublin, US" and "US work authorised" on a candidate
//     who lives in Dublin: a bare "Dublin" was looked up as the last
//     Dublin in the city table, Dublin, California;
//   - "Job Application for Account Executive" as the role and in the file
//     names: the embedded Greenhouse form has no heading, so the tab title
//     was taken as the job title;
//   - "cutting annual (operational efficiency) infrastructure cost";
//   - "Understood complex technical ecosystems by architecting...";
//   - "Segment", "Cross Functional", "Analytical Ability" in Skills;
//   - "German (advanced), German";
//   - a letter opening "asks for operational efficiency" (the ad never
//     says it), "At Accenture" twice, "I am happy to relocate to Dublin",
//     and German, the one thing the ad insists on, never mentioned.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
global.self = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'cv-polish.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const P = global.CvPolish, RA = global.RecruiterAudit;

(async () => {
  // ── The city table: a bare city name is the place people mean ──────
  const raw = fs.readFileSync(path.join(DIR, 'world-cities-raw.json'), 'utf8');
  global.chrome = { runtime: { getURL: (f) => f } };
  global.fetch = async () => ({ ok: true, json: async () => JSON.parse(raw) });
  const LX = require(path.join(DIR, 'ats-location-extractor.js'));
  await LX.loadCityDatabase();
  const db = LX.getCityDatabase();
  const want = { dublin: 'IE', london: 'GB', paris: 'FR', sydney: 'AU', barcelona: 'ES', birmingham: 'GB', cambridge: 'GB', austin: 'US' };
  for (const [city, cc] of Object.entries(want)) {
    const got = db.get(city);
    t('"' + city + '" alone is in ' + cc, got && got.country === cc, got && got.country);
  }
  const loc = await LX.extractLocation('Location: Dublin', 'Dublin, Ireland');
  const where = typeof loc === 'string' ? loc : (loc && (loc.location || loc.formatted || loc.text)) || JSON.stringify(loc);
  t('a Dublin posting is in Ireland, not the US', /\bIE\b|Ireland/.test(where) && !/\bUS\b|United States/.test(where), where);

  // ── The tab title is not the job title ────────────────────────────
  const popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const src = (popup.match(/const unwrapTabTitle = (\(raw\) => \{[\s\S]*?\n      \});/) || [])[1];
  t('popup.js unwraps "Job Application for ... at ..." tab titles', !!src, 'pattern not found');
  if (src) {
    const fn = eval('(' + src + ')');
    const un = (s) => { const r = fn(s); return r ? [r.title, r.company || undefined].filter((x) => x !== undefined) : []; };
    t('...keeping the whole role and taking the company', JSON.stringify(un('Job Application for Account Executive, Platforms Hunter (German fluency) at Stripe')) === JSON.stringify(['Account Executive, Platforms Hunter (German fluency)', 'Stripe']), JSON.stringify(un('Job Application for Account Executive, Platforms Hunter (German fluency) at Stripe')));
    t('...a hyphenated role stays whole', un('Job Application for Front-End Engineer at Acme')[0] === 'Front-End Engineer', un('Job Application for Front-End Engineer at Acme')[0]);
    t('...a site suffix is dropped', un('Job Application for Intake Specialist at The Advocates - Greenhouse')[1] === 'The Advocates', un('Job Application for Intake Specialist at The Advocates - Greenhouse')[1]);
  }

  // ── The CV ────────────────────────────────────────────────────────
  const cv = [
    'Max Okafor', 'Software Engineer', 'Dublin, Ireland  |  +353 87 000 0000  |  max@example.com', '',
    'PROFESSIONAL EXPERIENCE', 'Accenture April 2021 - July 2022', 'Solutions Architect London, United Kingdom',
    '• Understood complex technical ecosystems by architecting a UK retailer\'s migration to 47 AWS microservices on EKS, cutting annual (operational efficiency) infrastructure cost.',
    '• Served as technical lead on five pre-sales bids, presenting solutions to client CTOs.',
    'TECHNICAL SKILLS', 'Programming: Python, SQL',
    'Professional: Analytical Ability, Segment, SaaS, Cross Functional',
    'Languages: English (fluent), German (advanced), German', '',
    'EDUCATION', 'BSc Computer Science',
  ].join('\n');
  const out = P.polishCv(cv, { asked: ['Segment', 'SaaS', 'German'], profileText: 'Architected a migration to AWS microservices on EKS for a UK retailer, in Python and SQL, with strong analytical skills working cross-functionally. Technical lead on pre-sales bids. Languages: German.', company: 'Stripe' }).text;
  t('the work leads the bullet, not the ad\'s phrase', /• Architected a UK retailer's migration/.test(out) && !/Understood complex/.test(out), out.split('\n').find((l) => /retailer/.test(l)));
  t('no bracketed word inside "annual infrastructure cost"', /cutting annual infrastructure cost/.test(out), out.split('\n').find((l) => /annual/.test(l)));
  t('German once, with its level', /Languages: English \(fluent\), German \(advanced\)\s*$/m.test(out), (out.match(/Languages:.*/) || [])[0]);
  t('no "Segment" the work never used', !/\bSegment\b/.test(out), (out.match(/Professional:.*/) || [])[0]);
  t('skills written as a person lists them', /Cross-functional Collaboration/.test(out) && !/Cross Functional\b|Analytical Ability/.test(out), (out.match(/Professional:.*/) || [])[0]);

  // ── The letter ────────────────────────────────────────────────────
  const jd = 'Stripe is hiring an Account Executive. You will be prospecting to businesses. Requirements: 3+ years of client-facing closing sales experience. High professional fluency in German. Ability to understand complex technical ecosystems.';
  const letter = [
    'Max Okafor', '', 'Dear Hiring Team,', '',
    'The Account Executive, Platforms Hunter (German fluency) role at Stripe asks for operational efficiency, and I have done it. At Accenture, I served as technical lead on five pre-sales bids.', '',
    'At Accenture, the client faced lengthy environment provisioning. I also understood complex technical ecosystems by architecting a migration to 47 AWS microservices, cutting annual (operational efficiency) infrastructure cost.', '',
    'I am happy to relocate to Dublin. I am available for a call whenever suits you.', '', 'Kind regards,', '', 'Max Okafor',
  ].join('\n');
  let L = P.polishLetter(letter, { cvText: out, jobDescription: jd, company: 'Stripe', location: 'Dublin, Ireland' });
  L = P.needThenProof(L, { asked: ['operational efficiency', 'Sales'], jobDescription: jd });
  t('no need the ad never says', !/operational efficiency/.test(L), (L.match(/.*operational efficiency.*/) || [])[0]);
  t('"pre-sales" is not claimed as sales', !/asks for sales/.test(L), (L.match(/.*asks for.*/) || [])[0]);
  t('the employer is not opened on twice in a row', !/At Accenture[^\n]*\n\nAt Accenture/.test(L) && /Also at Accenture/.test(L), L);
  t('the graft is out of the letter too', /I also architected a migration/.test(L), (L.match(/I also [^.]*/) || [])[0]);
  t('no "relocate" to the city you live in', !/relocate to Dublin/.test(L), (L.match(/.*relocate.*/) || [])[0]);
  t('the language the ad insists on is said, at the CV\'s level', /I speak German at an advanced level\./.test(L), L.split('\n').filter((l) => l.trim()).slice(-4).join(' / '));
  t('...before the closing line', L.indexOf('I speak German') < L.indexOf('I am available'), 'after');

  // ── The audit's relocation line never names your own city ──────────
  const ra = RA.letterAnswersTheAd('Max Okafor\nDublin, Ireland  |  Relocating to Dublin, US  |  max@example.com\n', 'Dear Hiring Team,\n\nI built things. I am available for a call.\n\nKind regards,\nMax', { jdText: jd });
  t('the audit adds no "relocate to Dublin" for a Dublin candidate', !/relocate to Dublin/.test(ra.text), ra.text);

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
