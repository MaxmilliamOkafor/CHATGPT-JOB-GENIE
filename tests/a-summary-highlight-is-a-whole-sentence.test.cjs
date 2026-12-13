// Fenergo on Workable, 13 Dec 2026 (live): the tailored CV's summary read
// "Rewrote the internal campaign diagnostics tool in React, TypeScript and
// GraphQL. It had been slow enough that sales." -- a two-sentence bullet cut
// at 18 words. The same text went into Workable's Summary box.
global.window = global;
const fs = require('fs'), path = require('path');
require('../aiapply-format.js');
const F = global.AiApplyFormat;
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const CV = `MAXMILLIAM OKAFOR
Dublin, Ireland | maxokafordev@gmail.com

PROFESSIONAL SUMMARY
Software engineer with 9+ years of experience at Meta, Solim Health, Accenture and Citi.

PROFESSIONAL EXPERIENCE
Software Engineer | Meta
01/2023 – Present
•  Rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL. It had been slow enough
that sales engineers raised tickets rather than use it, and the rewrite cleared most of that queue.
•  Build and own Python and C++ backend services for Meta’s ads delivery platform, serving billions of requests
daily, and cut response times by running downstream calls in parallel.
Solutions Architect | Accenture
04/2021 – 07/2022
•  Led a UK retail client's move from a legacy monolith to AWS microservices on EKS with Terraform, which cut release time for the client teams that depended on the platform every single week across the whole programme of work.

EDUCATION
MSc Computer Science
`;
const JD = 'Technical Solution Consultant. You will work with clients and sales engineers on solution design, React, TypeScript, GraphQL APIs, AWS, Terraform and backend services for financial institutions. Requirements: client facing consulting, integration, APIs.';
const r = F.summary(CV, { jobTitle: 'Technical Solution Consultant', jobDescription: JD, now: new Date('2026-12-13') });
const sec = (/PROFESSIONAL SUMMARY\n([^\n]+)/.exec(r.text) || [])[1] || '';
console.log('  summary: ' + sec);
t('no highlight is cut mid-sentence', !/slow enough that sales\./.test(sec), sec);
const sents = sec.split(/(?<=[.!?])\s+(?=[A-Z])/);
t('no sentence ends on a dangling word', sents.every((s) => !/\b(?:and|or|with|to|of|in|on|for|the|a|an|by|from|that|than|enough)\.$/i.test(s)), sents.find((s) => /\b(?:and|or|with|to|of|in|on|for|the|a|an|by|from|that|than|enough)\.$/i.test(s)));
t('the diagnostics highlight, when used, is its first sentence whole', !/diagnostics tool/.test(sec) || /GraphQL\.(?:\s|$)/.test(sec), sec);
t('the summary still gains a highlight', sents.length >= 2, sec);
const base = fs.readFileSync(path.join(__dirname, 'fixtures', 'max-base-cv.txt'), 'utf8');
const jd2 = fs.readFileSync(path.join(__dirname, 'fixtures', 'fenergo-tsc-jd.txt'), 'utf8');
const r2 = F.summary(base, { jobTitle: 'Technical Solution Consultant', jobDescription: jd2, now: new Date('2026-12-13') });
const sec2 = ((/(?:PROFESSIONAL SUMMARY|SUMMARY)\n([^\n]+)/.exec(r2.text) || [])[1] || '');
console.log('  real CV: ' + sec2);
t('Max\'s CV for Fenergo: no sentence ends on a dangling word', sec2.split(/(?<=[.!?])\s+(?=[A-Z])/).every((s) => !/\b(?:and|or|with|to|of|in|on|for|the|a|an|by|from|that|than|enough)\.$/i.test(s)), sec2);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
