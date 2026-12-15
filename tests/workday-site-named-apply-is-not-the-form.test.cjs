// 15 DEC 2026, EBAY CAPACITY PLANNING ENGINEER (Workday, LazyApply run):
// eBay's Workday site is itself named "apply" (/en-US/apply/job/Dublin/…).
// Job Genie took the job ad for the application form, so it never tailored
// on the ad, and two different eBay jobs looked like one posting.
const assert = require('assert');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('PASS  ' + m); };

const src = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
const m = /function inWorkdayApplication\(\)[\s\S]*?if \((\/.*?\/i)\.test\(window\.location\.pathname\)\)/.exec(src);
ok(!!m, 'the form test is found in content.js');
const inForm = eval(m[1]);
ok(!inForm.test('/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026'), 'eBay ad (site named apply) is not the form');
ok(inForm.test('/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026/apply/applyManually'), 'eBay form is the form');
ok(inForm.test('/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026/apply'), 'eBay Apply choice page is the form');
ok(!inForm.test('/en-US/External/job/London/Engineer_R-1'), 'an ordinary ad is not the form');
ok(inForm.test('/en-US/External/job/London/Engineer_R-1/apply/applyManually'), 'an ordinary form is the form');
ok(inForm.test('/en-US/External/login'), 'the sign-in is part of the application');

const BQ = require(path.join(root, 'bulk-queue.js'));
const A = 'https://ebay.wd5.myworkdayjobs.com/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026';
const B = 'https://ebay.wd5.myworkdayjobs.com/en-US/apply/job/Dublin/Software-Engineer_R0077999';
ok(!BQ.samePosting(A, B), 'two eBay jobs are two postings');
ok(BQ.samePosting(A, A + '/apply/applyManually'), 'the eBay ad and its form are one posting');
console.log(n + ' passed');
