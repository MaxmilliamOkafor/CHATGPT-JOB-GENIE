// WORKDAY: THE JOB TITLE AND THE EMPLOYER'S BRAND.
//
// From a real application (Corpay, 18 Oct 2026):
//   corpay.wd103.myworkdayjobs.com/de-CH/Ext_001/job/Application-Support-Specialist_R09504
// The CV and letter came out for a job called "Corpay Careers" (the career
// site's banner heading) at "Fleetcor Europe LTD" (the legal entity in the
// posting's data, Corpay's former name). On Workday the title is the
// jobPostingHeader element itself, and the brand is the career site's
// name when it matches the Workday address.
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP workday-title: jsdom not installed'); process.exit(0); }
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const popupSrc = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const fnStart = popupSrc.indexOf('function extractJobInfoFromPageInjected');
const extractSrc = popupSrc.slice(fnStart, popupSrc.indexOf('\n}', fnStart) + 2);
const run = (html, url) => {
  const dom = new JSDOM(html, { url });
  try {
    return new Function('document', 'window', 'location', extractSrc + '\nreturn extractJobInfoFromPageInjected();')(dom.window.document, dom.window, dom.window.location);
  } catch (e) { return { error: e.message }; }
};
const URL1 = 'https://corpay.wd103.myworkdayjobs.com/de-CH/Ext_001/job/Application-Support-Specialist_R09504';
const ld = (org) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'JobPosting', title: 'Application Support Specialist', hiringOrganization: { '@type': 'Organization', name: org }, jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Sheffield', addressCountry: 'United Kingdom' } }, description: 'Corpay is currently looking to hire an Application Support Specialist on a permanent basis within the UK Product Support division. This position falls under our r2c line of business and is based in our Sheffield office.' })}</script>`;
const page = (head, body) => `<!doctype html><html><head><title>Application Support Specialist</title>${head}</head><body>
<header><a href="/de-CH/Ext_001"><img alt="Corpay" src="logo.png"></a><h1>Corpay Careers</h1><button>Stellen suchen</button></header>
<main>${body}
<div data-automation-id="jobPostingDescription"><h3>Your role</h3><p>What you'll be doing</p><h3>What We Need</h3><p>Corpay is currently looking to hire an Application Support Specialist on a permanent basis within the UK Product Support division. This position falls under our r2c line of business and is based in our Sheffield office. In this role, you will support r2c Online customers, manage service cases, and contribute to customer success.</p></div>
</main></body></html>`;
const HEADER = '<h2 data-automation-id="jobPostingHeader">Application Support Specialist</h2><div data-automation-id="locations">Sheffield</div>';

console.log('THE PAGE AS WORKDAY BUILDS IT');
{
  const r = run(page(ld('Fleetcor Europe LTD'), HEADER), URL1);
  t('the title is the posting header, not the banner', r.title === 'Application Support Specialist', JSON.stringify(r.title) + (r.error ? ' ' + r.error : ''));
  t('the employer is the brand, not the legal entity', r.company === 'Corpay', JSON.stringify(r.company));
}
console.log('NO HEADER ON THE PAGE YET');
{
  const r = run(page(ld('Fleetcor Europe LTD'), ''), URL1);
  t('the title comes from the posting\'s data, not the banner', r.title === 'Application Support Specialist', JSON.stringify(r.title));
  t('the employer is still the brand', r.company === 'Corpay', JSON.stringify(r.company));
}
console.log('A BANNER THAT IS NOT THE EMPLOYER\'S NAME');
{
  const html = page(ld('Acme Holdings Ltd'), HEADER).replace('<h1>Corpay Careers</h1>', '<h1>Join our team</h1>');
  const r = run(html, 'https://acme.wd3.myworkdayjobs.com/en-US/External/job/Analyst_R1');
  t('the brand inside the posting\'s own employer is kept', r.company === 'Acme', JSON.stringify(r.company));
}
console.log('AMADEUS: A NUMBER AND A LEGAL ENTITY');
{
  const html = page(ld('1091 Amadeus North America, Inc.'), '<h2 data-automation-id="jobPostingHeader">Technical Business Analyst</h2><div data-automation-id="locations"><dl><dt>locations</dt><dd>Irving, Texas</dd></dl></div>')
    .replace('<h1>Corpay Careers</h1>', '<h1>Bring the world closer.</h1>');
  const r = run(html, 'https://amadeus.wd502.myworkdayjobs.com/en-US/jobs/job/Irving%2C-Texas/Technical-Business-Analyst_R37719');
  t('the employer is Amadeus', r.company === 'Amadeus', JSON.stringify(r.company));
  t('the place is "Irving, Texas", without the screen-reader label', r.location === 'Irving, Texas', JSON.stringify(r.location));
}
console.log('A NUMBER CODE IN FRONT OF AN EMPLOYER THAT IS NOT THE ADDRESS');
{
  const html = page(ld('2044 Globex Services Ltd'), '<h2 data-automation-id="jobPostingHeader">Analyst</h2><div data-automation-id="locations">locationsDublin</div>').replace('<h1>Corpay Careers</h1>', '<h1>Careers</h1>');
  const r = run(html, 'https://initech.wd3.myworkdayjobs.com/en-US/External/job/Analyst_R1');
  t('the code goes', r.company === 'Globex Services Ltd', JSON.stringify(r.company));
  t('a label run into the place goes', r.location === 'Dublin', JSON.stringify(r.location));
}
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
