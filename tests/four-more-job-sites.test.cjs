// FOUR MORE JOB SITES: UKG, PHENOM, EIGHTFOLD, CLEARCOMPANY.
//
// Each read from a live page on 9 Nov 2026:
//   - Eightfold (paypal.eightfold.ai): the only h1 is a screen-reader
//     heading, "Single Position", which became the job title; job links
//     are now /careers/job/<id>, which the ID pattern did not know.
//   - Phenom (careers.mastercard.com): on the employer's own domain, so no
//     host matched; every live job's HTML carries a hidden "this position
//     is no longer available" block, which read as text closed the job.
//   - UKG (recruiting.ultipro.com): data-automation nodes; "Apply now"
//     goes to a sign-in page first.
//   - ClearCompany (apply.clearcompany.com, <tenant>.clearcompany.com):
//     the label sits beside the input in .form-group, so Email read as
//     unlabelled and Mobile Phone as "Optional".
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }

const AP = require('../ats-platforms.js');

test('each of the four is recognised from its address', () => {
  for (const [host, key] of [['paypal.eightfold.ai', 'eightfold'], ['recruiting.ultipro.com', 'ultipro'],
    ['acme.rec.pro.ukg.net', 'ultipro'], ['apply.clearcompany.com', 'clearcompany'], ['hias.clearcompany.com', 'clearcompany'],
    ['hias.hrmdirect.com', 'clearcompany']]) assert.equal(AP.detect(host, 'https://' + host + '/'), key, host);
  // A look-alike is not the platform.
  assert.equal(AP.detect('clearcompany.com.evil.example', 'https://clearcompany.com.evil.example/'), '');
});

test('Phenom on the employer\'s own domain is recognised by what the page loads', { skip: !JSDOM }, () => {
  const dom = new JSDOM('<html><head><script src="https://cdn.phenompeople.com/CareerConnectResources/MASRUS/x.js"></script></head><body></body></html>',
    { url: 'https://careers.mastercard.com/us/en/job/R-290832/Senior-Software-Engineer' });
  assert.equal(AP.detect('careers.mastercard.com', dom.window.location.href, dom.window.document), 'phenom');
  // A careers page without Phenom stays unknown.
  const plain = new JSDOM('<html><body><h1>Careers</h1></body></html>', { url: 'https://careers.example.com/' });
  assert.equal(AP.detect('careers.example.com', plain.window.location.href, plain.window.document), '');
});

test('the requisition ID is read from each site\'s links', () => {
  for (const [url, id] of [
    ['https://paypal.eightfold.ai/careers/job/274923216263', '274923216263'],
    ['https://paypal.eightfold.ai/careers/apply?pid=274923216263', '274923216263'],
    ['https://paypal.eightfold.ai/careers?query=engineer&pid=274923216263&sort_by=relevance', '274923216263'],
    ['https://recruiting.ultipro.com/UNI1076UNFI/JobBoard/86df2700-c124-49b9-b096-7cacea55e9dd/OpportunityDetail?opportunityId=6495b552-0556-4213-9bb6-5adc30007ece', '6495b552-0556-4213-9bb6-5adc30007ece'],
    ['https://apply.clearcompany.com/hias?noheader=False&jobId=394280ff-8e99-7c14-4844-5cc48ee6f7a9', '394280ff-8e99-7c14-4844-5cc48ee6f7a9'],
    ['https://hias.clearcompany.com/careers/jobs/394280ff-8e99-7c14-4844-5cc48ee6f7a9/apply?source=CJB-0', '394280ff-8e99-7c14-4844-5cc48ee6f7a9'],
    ['https://careers.mastercard.com/us/en/job/R-290832/Senior-Software-Engineer', 'R-290832'],
  ]) assert.equal(AP.jobIdFromUrl(url), id, url);
});

test('UKG says it needs a sign-in rather than seeming to hang', () => {
  const cap = AP.autofillCapability('ultipro');
  assert.equal(cap.blocked, true);
  assert.equal(cap.gate, 'account-creation');
});

test('a live Phenom job is not read as closed from its hidden block', async () => {
  const PC = require('../posting-check.js');
  const html = `<html><body><h2>Senior Software Engineer</h2>
    <div class="expire-job-view" data-ph-at-id="job-expire-block"><div class="container">
      <h2><ppc-content key="ph-html-v1-job-expire-view-x" data-ph-at-id="job-completion-info"><div><span>We're sorry, this specific position is no longer available.</span></div></ppc-content></h2>
      <p><ppc-content key="ph-html-v1-job-expire-view-y" data-ph-at-id="job-completion-suggestion-info">You may browse all jobs here.</ppc-content></p>
    </div></div>
    <div class="job-description"><div class="jd-info">Build payment services in Java and Kubernetes.</div></div></body></html>`;
  const fetchStub = async () => ({ ok: true, status: 200, text: async () => html });
  const r = await PC.check('https://careers.mastercard.com/us/en/job/R-290832/Senior-Software-Engineer', fetchStub, {});
  assert.notEqual(r.live, false, JSON.stringify(r));
  // A page that does SAY so, in view, still closes.
  const shut = async () => ({ ok: true, status: 200, text: async () => '<html><body><h2>This position has been filled.</h2></body></html>' });
  assert.equal((await PC.check('https://careers.example.com/job/1', shut, {})).live, false);
});

test('ClearCompany: each field takes the label beside it, not "Optional"', { skip: !JSDOM }, () => {
  const dom = new JSDOM(`<form>
    <div class="form-group"><label class="col-sm-3 control-label">Email</label>
      <div class="col-sm-9 form-field"><input type="email" class="form-control email" required></div></div>
    <div class="form-group"><label class="col-sm-3 control-label">Mobile Phone</label>
      <div class="col-sm-9 form-field"><input type="text" class="form-control mobile-number" placeholder="Mobile Phone">
        <div class="common-option-label">Optional</div></div></div>
    <div class="form-group"><label class="control-label">First Name</label><label class="control-label">Last Name</label>
      <div class="form-field"><input type="text" class="a"><input type="text" class="b" placeholder="Last name"></div></div>
  </form>`, { url: 'https://hias.clearcompany.com/careers/jobs/x/apply' });
  global.window = dom.window; global.document = dom.window.document;
  delete require.cache[require.resolve('../autofill-core.js')];
  const C = require('../autofill-core.js');
  const d = dom.window.document;
  assert.equal(C.labelFor(d.querySelector('.email')), 'Email');
  assert.equal(C.labelFor(d.querySelector('.mobile-number')), 'Mobile Phone');
  // A wrapper of two fields never lends the first one's label to the second.
  assert.notEqual(C.labelFor(d.querySelector('.b')), 'First Name');
});

test('a text-message opt-in is never answered Yes', { skip: !JSDOM }, () => {
  const C = require('../autofill-core.js');
  assert.equal(C.answerFor('I consent to receive text messages (SMS) about my application', { email: 'a@b.c' }), '');
});

// The popup reads the job with its own injected function.
const popupSrc = read('popup.js');
const fnStart = popupSrc.indexOf('function extractJobInfoFromPageInjected');
const extractSrc = popupSrc.slice(fnStart, popupSrc.indexOf('\n}', fnStart) + 2);
const extract = (html, url) => {
  const dom = new JSDOM(html, { url });
  return new Function('document', 'window', 'location', extractSrc + '\nreturn extractJobInfoFromPageInjected();')(dom.window.document, dom.window, dom.window.location);
};
const DESC = 'The Company PayPal has been revolutionizing commerce globally for more than 25 years. '.repeat(8);

test('Eightfold: the title is the position, not the screen-reader heading', { skip: !JSDOM }, () => {
  const r = extract(`<html><head><title>Sr Manager, System Analysis | PayPal</title></head><body>
    <h1 class="screenReaderOnly-sHi4G">Single Position</h1>
    <h2 class="position-title-3TPtN">Sr Manager, System Analysis and Technical Delivery</h2>
    <div class="position-location-12ZUO">Scottsdale, Arizona, United States of America</div>
    <div id="job-description-container"><p>${DESC}</p></div></body></html>`, 'https://paypal.eightfold.ai/careers/job/274923216263');
  assert.equal(r.title, 'Sr Manager, System Analysis and Technical Delivery');
  assert.equal(r.company, 'PayPal');
  assert.match(r.location, /Scottsdale/);
  assert.match(r.description, /revolutionizing commerce/);
});

test('Phenom: the posting and its JSON-LD, never a similar job or the hidden closed block', { skip: !JSDOM }, () => {
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Senior Software Engineer',
    hiringOrganization: { '@type': 'Organization', name: 'Acme Payments' },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Dublin 18', addressCountry: 'Ireland' } }, description: '<p>' + DESC + '</p>' });
  const r = extract(`<html><head><title>Senior Software Engineer in Dublin 18, Ireland at Acme Payments</title>
    <script src="https://cdn.phenompeople.com/CareerConnectResources/ACME/x.js"></script>
    <script type="application/ld+json">${ld}</script></head><body><main>
    <div class="expire-job-view" data-ph-at-id="job-expire-block" style="display:none">We're sorry, this specific position is no longer available.</div>
    <div class="job-description"><div class="jd-info" data-ph-at-id="jobdescription-text"><p>${DESC}</p></div></div>
    <a data-ph-at-id="job-link"><div class="job-title">Principal Software Engineer</div><p class="job-description">Exciting opportunity for a Principal Software Engineer.</p>
      <div class="job-location">Atlanta, United States of America</div></a>
    </main></body></html>`, 'https://careers.acmepay.example/us/en/job/R-290832/Senior-Software-Engineer');
  assert.equal(r.title, 'Senior Software Engineer');
  assert.match(r.location, /Dublin 18/);
  assert.match(r.description, /revolutionizing commerce/);
  assert.doesNotMatch(r.description, /no longer available|Principal Software Engineer/);
});

test('UKG and ClearCompany pages read as the posting', { skip: !JSDOM }, () => {
  const u = extract(`<html><body><h1><span data-automation="opportunity-title">Manager, Agriculture Policy</span></h1>
    <span data-automation="city-state-zip-country-label">United States</span>
    <span data-automation="job-description"><p>${DESC}</p></span></body></html>`,
    'https://recruiting.ultipro.com/UNI1076UNFI/JobBoard/86df2700/OpportunityDetail?opportunityId=6495b552-0556-4213-9bb6-5adc30007ece');
  assert.equal(u.title, 'Manager, Agriculture Policy');
  assert.match(u.description, /revolutionizing commerce/);
  const c = extract(`<html><head><title>Asylee Outreach Project Intern at HIAS Inc</title></head><body>
    <h1 class="ccs-job-description-title">Asylee Outreach Project Intern</h1>
    <dd class="ccs-job-description-meta-field-value ccs-job-description-meta-field-value-custom">Hybrid - Silver Spring, MD, United States</dd>
    <div class="ccs-job-description-text"><p>${DESC}</p></div></body></html>`, 'https://apply.clearcompany.com/hias?jobId=394280ff-8e99-7c14-4844-5cc48ee6f7a9');
  assert.equal(c.title, 'Asylee Outreach Project Intern');
  assert.match(c.location, /Silver Spring/);
  assert.match(c.description, /revolutionizing commerce/);
});

test('the new hosts load Job Genie\'s page scripts', () => {
  const m = JSON.parse(read('manifest.json'));
  const matches = [].concat(...m.content_scripts.filter((c) => c.js.includes('content.js')).map((c) => c.matches));
  for (const h of ['ukg.net', 'clearcompany.com', 'hrmdirect.com', 'ultipro.com', 'eightfold.ai']) assert.ok(matches.includes('https://*.' + h + '/*'), h);
  const bg = read('background.js');
  for (const h of ['ultipro.com', 'ukg.net', 'eightfold.ai', 'clearcompany.com', 'hrmdirect.com']) assert.ok(bg.includes("'https://*." + h + "/*'"), h);
});
