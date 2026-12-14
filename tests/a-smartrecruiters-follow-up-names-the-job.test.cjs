// PRIMARK, SMARTRECRUITERS EASY APPLY, 13-14 DEC 2026. The automatic
// follow-up for a one-click application had no company and no job ID: the
// form's address (.../oneclick-ui/company/Primark/publication/<uuid>) holds
// only a uuid, and only Oracle pages asked the job site's feed. The feed
// names the employer, the posting ID the recruiter searches by
// (744000166603390), the requisition reference (JR-17355) and the ad.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
global.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const AP = require(path.join(DIR, 'ats-platforms.js'));
global.ATSPlatforms = AP;
const X = require(path.join(DIR, 'jd-contact-extractor.js'));
const F = require(path.join(DIR, 'followup-email.js'));

const FORM = 'https://jobs.smartrecruiters.com/oneclick-ui/company/Primark/publication/e99a2b7b-8592-41e3-9107-f4274e74ef17?dcr_ci=Primark';
const AD = 'https://jobs.smartrecruiters.com/Primark/744000166603390-solution-architect';
// The live answer's identifying fields (api.smartrecruiters.com, 14 Dec 2026).
const json = Object.assign(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures-sr-primark.json'), 'utf8')), {
  refNumber: 'JR-17355', postingUrl: AD, applyUrl: AD + '?oga=true',
});

(async () => {
  const req = AP.apiRequestFor('smartrecruiters', FORM);
  const got = AP.fromApiResponse(json, req.map);
  t('the feed gives the posting ID', got.jobId === '744000166603390', got.jobId);
  t('...the requisition reference', got.reference === 'JR-17355', got.reference);
  t('...and the ad, not the one-click form', got.postingUrl === AD, got.postingUrl);
  t('a reference equal to the ID is not repeated', AP.fromApiResponse(Object.assign({}, json, { refNumber: '744000166603390' }), req.map).reference === '');
  t('a link that is not https is not kept', AP.fromApiResponse(Object.assign({}, json, { postingUrl: 'javascript:alert(1)' }), req.map).postingUrl === '');
  t('another platform without these fields still maps', AP.fromApiResponse({ id: '1', name: 'X', jobAd: json.jobAd, company: { name: 'Y' } }, req.map).reference === '');

  // Before: the one-click address alone gives no job ID.
  const before = X.extract({ jdText: got.description, url: FORM, title: 'Solution Architect', company: 'Primark' });
  t('(the address alone has no job ID: the bug)', !before.jobId, before.jobId);
  const d = X.extract({ jdText: got.description, url: FORM, title: 'Solution Architect', company: 'Primark',
    jobId: got.jobId, reference: got.reference, postingUrl: got.postingUrl });
  t('the follow-up names the posting ID', d.jobId === '744000166603390', d.jobId);
  t('the details block has the ID', /^Job ID: 744000166603390$/m.test(d.referenceBlock), d.referenceBlock);
  t('...the reference', /^Reference: JR-17355$/m.test(d.referenceBlock), d.referenceBlock);
  t('...and links the ad, not the one-click form', /^Posting: https:\/\/jobs\.smartrecruiters\.com\/Primark\/744000166603390-solution-architect$/m.test(d.referenceBlock) && !/oneclick/.test(d.referenceBlock), d.referenceBlock);
  const g = X.extract({ jdText: 'We are hiring. Job ID: 12345', url: 'https://boards.greenhouse.io/acme/jobs/12345' });
  t('other sites unchanged: ID read off the page', g.jobId === '12345' && !/Reference:/.test(g.referenceBlock), g.referenceBlock);

  const m = await F.compose({ email: 'john.petrella@caraffi.co.uk', contactEmail: 'john.petrella@caraffi.co.uk', contactName: 'John Petrella',
    title: 'Solution Architect', company: 'Primark', jobId: d.jobId, referenceBlock: d.referenceBlock, attachmentNames: ['cv.pdf', 'cl.pdf'] });
  t('the email subject carries the job ID', /744000166603390/.test(m.subject), m.subject);
  t('the email names Primark', /Primark/.test(m.body) && !/your team/i.test(m.body), m.body.slice(0, 400));
  t('the email says where to find the application', /Job ID: 744000166603390\nReference: JR-17355/.test(m.body), m.body);

  // The popup keeps the feed's identifiers on the job, and passes them on.
  const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const i = P.indexOf('static keepSiteIds(job, a) {');
  const body = P.slice(i + 'static '.length, P.indexOf('\n  }\n', i) + 4);
  const keepSiteIds = i < 0 ? ((j) => j) : eval('({' + body + '})').keepSiteIds;
  const job = keepSiteIds({ url: FORM, title: 'Solution Architect', company: '' },
    { company: 'Primark', siteJobId: '744000166603390', siteReference: 'JR-17355', sitePostingUrl: AD });
  t('the job gets the company', job.company === 'Primark', job.company);
  t('...the ID, reference and ad', job.jobId === '744000166603390' && job.siteJobId === '744000166603390' && job.siteReference === 'JR-17355' && job.sitePostingUrl === AD, JSON.stringify(job));
  t('a company already read is kept', keepSiteIds({ company: 'Penneys' }, { company: 'Primark' }).company === 'Penneys');
  t('SmartRecruiters pages ask the feed', /const isSR = \/\(\?:\^\|\\\.\)smartrecruiters\\\.com\$\/i\.test\(url\.hostname\);\s*\n\s*if \(fresh && \(isSR \|\|/.test(P), 'no SmartRecruiters branch');
  t('the contact finder is given the feed\'s ID', /jobId: this\.currentJob\?\.siteJobId \|\| '',\s*\n\s*reference: this\.currentJob\?\.siteReference/.test(P), 'not passed');
  t('the email falls back to the feed\'s ID', /jobId: detected\.jobId \|\| job\.siteJobId \|\| ''/.test(P), 'no fallback');
  const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  t('auto-tailoring keeps the feed\'s IDs too', /siteJobId: viaApi\.jobId \|\| ''/.test(C) && /sitePostingUrl: viaApi\.postingUrl \|\| ''/.test(C), 'content.js');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error('FAIL', e && e.stack); process.exit(1); });
