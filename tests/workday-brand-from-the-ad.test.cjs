// Salesforce, 24 Dec 2026: the feed's employer is "441 SFDC Ireland Limited",
// which would have gone in the cover letter.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const a = src.indexOf('  cleanJobNames() {'), b = src.indexOf('\n  }\n', a);
const clean = new Function('return function ' + src.slice(a, b + 4).trim().replace(/\r/g, ''))();
const brand = (host, company, description) => { const o = { currentJob: { url: 'https://' + host + '/en-US/x/job/y_R1', company, description, title: 'Engineer', location: '' } }; clean.call(o); return o.currentJob.company; };
const AD = '<p>Salesforce is the #1 AI CRM.</p><p>Join Salesforce, where Salesforce\u2019s values lead.</p>';
test('the brand comes from the ad when the legal entity never says it', () => assert.equal(brand('salesforce.wd12.myworkdayjobs.com', '441 SFDC Ireland Limited', AD), 'Salesforce'));
test('a brand of several words is kept as written', () => assert.equal(brand('generalmotors.wd5.myworkdayjobs.com', 'GM Ireland Ltd', 'General Motors builds. General Motors hires. At General Motors, you grow.'), 'General Motors'));
test('one passing mention changes nothing', () => assert.equal(brand('initech.wd3.myworkdayjobs.com', 'Globex Services Ltd', 'Globex works with Initech.'), 'Globex Services Ltd'));
test('a brand inside the entity still wins', () => assert.equal(brand('mckesson.wd3.myworkdayjobs.com', 'MIR McKesson Cork Business Solutions Unlimited Company', ''), 'McKesson'));
