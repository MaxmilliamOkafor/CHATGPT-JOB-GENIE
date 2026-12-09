// THE RIGHT PERSON FOR THE ROLE BEING APPLIED FOR.
//
// One realistic company, many kinds of job. Each job must go to the
// recruiter who owns it: the field they hire for (or the teams beside
// it), the level (early careers, executive), the country and city. With
// no recruiter, the hiring manager: the role's own field, a people
// manager above the role, the same specialism. Misses found here and
// fixed: "Financial" was not finance; "Product Designer" read as product;
// a Product Manager colleague counted as the hiring manager; graduate,
// intern and director jobs ignored the early-careers and executive
// recruiters; "Recruitment Lead" was not seen as a recruiter; a Technical
// Recruiter was dropped for product and design jobs; the CTO had no field.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'contact-enrichment.js'), 'utf8'));
const B = require('../apollo-browser.js');
{
const D = 'Dublin, County Dublin, Ireland', LON = 'London, England, United Kingdom', AUS = 'Austin, Texas, United States', SF = 'San Francisco, California, United States';
const people = [
  ['Technical Recruiter', D], ['Senior Technical Recruiter', AUS], ['Sales Recruiter', D], ['Talent Acquisition Partner', LON],
  ['Talent Acquisition Partner - GTM', D], ['University Recruiter', D], ['Recruiting Coordinator', D], ['Engineering Manager', D],
  ['Director of Engineering', D], ['VP Engineering', SF], ['Head of Data Science', D], ['Data Engineering Manager', D],
  ['Product Manager', D], ['Head of Product', D], ['Marketing Recruiter', LON], ['Finance Business Partner', D],
  ['Clinical Recruiter', D], ['Executive Recruiter', D], ['Head of Talent Acquisition, EMEA', D], ['HR Business Partner', D],
  ['Account Executive', D], ['Customer Success Manager', D], ['Head of Customer Success', D], ['Security Engineering Manager', D],
  ['Talent Sourcer', D], ['Recruiter (Contract)', D], ['Technical Recruiter - EMEA', 'Ireland'], ['Engineering Recruiter, Infrastructure', D],
  ['Senior Recruiter, Data & AI', D], ['Recruitment Lead - Finance', D], ['Design Manager', D], ['Senior Product Designer', D],
  ['Head of Design', D], ['Nurse Manager', D], ['Marketing Director', LON], ['Director of Finance', D], ['Talent Acquisition Coordinator', D],
  ['Early Careers Recruiter', LON], ['Senior Technical Recruiter', LON], ['Technical Sourcer', D], ['Chief Technology Officer', D],
  ['Head of Risk', D], ['Risk Manager', D], ['Senior Risk Analyst', D], ['Legal Counsel', D], ['People Partner', D],
].map(([title, location], i) => ({ id: '#/people/' + i, name: 'Person ' + i, title, company: 'Acme', location, email: 'p' + i + '@acme.com', verified: true }));
const jobs = [
  ['Senior Software Engineer', D, /^(Technical Recruiter|Engineering Recruiter, Infrastructure|Technical Recruiter - EMEA)$/],
  ['Senior Software Engineer', AUS, /^Senior Technical Recruiter$/, AUS],
  ['Data Scientist', D, /^Senior Recruiter, Data & AI$/],
  ['Machine Learning Engineer', D, /^Senior Recruiter, Data & AI$/],
  ['Account Executive', D, /^(Sales Recruiter|Talent Acquisition Partner - GTM)$/],
  ['Financial Analyst', D, /^Recruitment Lead - Finance$/],
  ['Product Designer', D, /^(Technical Recruiter|Head of Talent Acquisition, EMEA|Technical Recruiter - EMEA)$/],
  ['Marketing Manager', LON, /^Marketing Recruiter$/],
  ['Registered Nurse', D, /^Clinical Recruiter$/],
  ['Director of Engineering', D, /^(Executive Recruiter|Head of Talent Acquisition, EMEA)$/],
  ['Graduate Software Engineer', D, /^University Recruiter$/],
  ['Software Engineering Intern', LON, /^Early Careers Recruiter$/],
  ['Security Engineer', D, /^(Technical Recruiter|Engineering Recruiter, Infrastructure|Technical Recruiter - EMEA)$/],
  ['Site Reliability Engineer', D, /^(Engineering Recruiter, Infrastructure|Technical Recruiter|Technical Recruiter - EMEA)$/],
  ['Customer Success Manager', D, /^Talent Acquisition Partner - GTM$/],
  ['Product Manager', D, /^(Technical Recruiter|Head of Talent Acquisition, EMEA|Technical Recruiter - EMEA)$/],
  ['Risk Analyst', D, /^(Recruitment Lead - Finance|Head of Talent Acquisition, EMEA|People Partner|Recruiter \(Contract\))$/],
  ['Senior Software Engineer', LON, /^Senior Technical Recruiter$/, LON],
  ['Engineering Manager', D, /^(Technical Recruiter|Engineering Recruiter, Infrastructure|Technical Recruiter - EMEA|Executive Recruiter)$/],
];
const misses = [];
for (const [title, location, want, wantLoc] of jobs) {
  const ctx = { company: 'Acme', title, location, domain: 'acme.com' };
  const ranked = B.rank(people, ctx);
  const top = ranked[0];
  const ok = top && want.test(top.title) && (!wantLoc || top.location === wantLoc);
  if (!ok) misses.push(title + ' @ ' + location.split(',')[0] + ' -> ' + (top ? top.title + ' (' + top.location + ')' : 'nobody'));
}
test('every job goes to the recruiter who owns it', () => assert.deepEqual(misses, []));
}
{
const D = 'Dublin, County Dublin, Ireland', SF = 'San Francisco, California, United States', LON = 'London, England, United Kingdom';
const people = [
  ['Engineering Manager', D], ['Senior Software Engineer', D], ['VP Engineering', SF], ['Chief Technology Officer', D], ['Head of Data Science', D],
  ['Data Engineering Manager', D], ['Data Analyst', D], ['Product Manager', D], ['Head of Product', D], ['Design Manager', D], ['Senior Product Designer', D],
  ['Head of Design', D], ['Finance Business Partner', D], ['Director of Finance', D], ['Head of Risk', D], ['Senior Risk Analyst', D], ['Risk Manager', D],
  ['Sales Director', LON], ['Account Executive', D], ['Head of Sales, EMEA', D], ['Head of Customer Success', D], ['Customer Success Manager', D],
  ['Marketing Director', LON], ['Head of Marketing', D], ['Security Engineering Manager', D], ['Head of Infrastructure', D], ['Engineering Manager', SF],
  ['Office Manager', D], ['Head of People', D], ['CEO & Co-Founder', D],
].map(([title, location], i) => ({ id: '#/people/' + i, name: 'Person ' + i, title, company: 'Acme', location, email: 'p' + i + '@acme.com', verified: true }));
const jobs = [
  ['Senior Software Engineer', D, /^Engineering Manager$/, D], ['Backend Engineer', D, /^Engineering Manager$/, D],
  ['Data Scientist', D, /^Head of Data Science$/], ['Data Engineer', D, /^(Data Engineering Manager|Head of Data Science)$/],
  ['Product Designer', D, /^(Design Manager|Head of Design)$/], ['Product Manager', D, /^Head of Product$/],
  ['Financial Analyst', D, /^Director of Finance$/], ['Risk Analyst', D, /^(Risk Manager|Head of Risk)$/],
  ['Account Executive', D, /^Head of Sales, EMEA$/], ['Customer Success Manager', D, /^Head of Customer Success$/],
  ['Marketing Manager', D, /^Head of Marketing$/], ['Security Engineer', D, /^Security Engineering Manager$/],
  ['Site Reliability Engineer', D, /^(Head of Infrastructure|Engineering Manager)$/], ['Engineering Manager', D, /^(Chief Technology Officer|VP Engineering|Head of Infrastructure)$/],
];
const misses = [];
for (const [title, location, want, wantLoc] of jobs) {
  const ctx = { company: 'Acme', title, location, domain: 'acme.com' };
  const ranked = B.rank(people, ctx); const top = ranked[0];
  const ok = top && want.test(top.title) && (!wantLoc || top.location === wantLoc);
  if (!ok) misses.push(title + ' @ ' + location.split(',')[0] + ' -> ' + (top ? top.title + ' (' + top.location + ')' : 'nobody'));
}
test('with no recruiters, the hiring manager above the role in its own field', () => assert.deepEqual(misses, []));
}
