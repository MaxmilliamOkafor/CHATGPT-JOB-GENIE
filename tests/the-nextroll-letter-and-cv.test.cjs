// A real CV and letter that went out wrong (Sr. Strategic Account
// Executive, NextRoll), and tailoring that stopped with the button back
// at "Tailor & Review CV". Every fault is checked here.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const log = console.log; console.log = () => {};
const P = require('../cv-polish.js');
console.log = log;

// The letter
const letter = ['Maxmilliam Okafor', 'Dublin, Ireland  |  maxokafordev@gmail.com', '', '16 October 2026', '', 'Dear Hiring Team,', '',
  'The internal campaign diagnostics tool had been slow enough that sales engineers raised tickets rather than use it. At Meta, I rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL. It had been slow enough that sales engineers raised tickets rather than use it and the rewrite cleared most of that queue. That is what drew me to the Sr. Strategic Account Executive role at NextRoll Inc..',
  '', 'NextRoll Inc. Sells the AdRoll platform to sophisticated advertisers and agencies across CTV and display.', '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
const out = P.polishLetter(letter, { name: 'Maxmilliam Okafor' });
t('the sentence that only repeated the next two is gone', !/^The internal campaign diagnostics tool had been slow/m.test(out) && /At Meta, I rewrote the internal campaign diagnostics tool/.test(out), out);
t('...and the story itself stays whole', /raised tickets rather than use it and the rewrite cleared most of that queue/.test(out));
t('no "Inc.."', !/Inc\.\./.test(out));
t('no capital after "Inc." mid-sentence', /NextRoll Inc\. sells the AdRoll/.test(out), out);
t('a letter with no repetition is untouched', P.polishLetter(['Max', '', 'Dear Sarah,', '', 'I applied today. At Citi I rebuilt the risk model. I would bring the same to your team.', '', 'Kind regards,', 'Max'].join('\n'), {}).includes('I applied today. At Citi I rebuilt the risk model. I would bring the same to your team.'));
t('the employer is "NextRoll" in prose', P.cleanEmployerName('NextRoll Inc.') === 'NextRoll' && P.cleanEmployerName('Acme Ltd') === 'Acme' && P.cleanEmployerName('Stripe, LLC') === 'Stripe');
t('...but "& Co." is part of a name', P.cleanEmployerName('Johnson & Co.') === 'Johnson & Co.');

// The CV skills
const cv = ['Max', 'Analyst', '', 'TECHNICAL SKILLS', 'Programming: Python, Java, SQL', 'Cloud & DevOps: AWS, Docker',
  'Data & ML: PyTorch, Airflow', 'Professional: .NET, Ad Tech, CA, SSP, DSP, Kubernetes, AI, Negotiation Skills', 'Languages: English (fluent)', '', 'EDUCATION', 'x'].join('\n');
const L = P.polishCv(cv, {}).text.split('\n');
const row = (label) => L.find((l) => l.startsWith(label + ':')) || '';
t('.NET is a programming skill', /, \.NET$/.test(row('Programming')) && !/\.NET/.test(row('Professional')), row('Programming'));
t('Kubernetes moves to Cloud & DevOps, AI to Data & ML', /Kubernetes/.test(row('Cloud & DevOps')) && /\bAI\b/.test(row('Data & ML')));
t('"CA" names no skill and comes off', !/\bCA\b/.test(L.join('\n')));
t('real short codes and every other keyword stay', /SSP/.test(row('Professional')) && /DSP/.test(row('Professional')) && /Negotiation Skills/.test(row('Professional')) && /Ad Tech/.test(row('Professional')));

// "Pipeline (Data Pipelines) Management"
const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const src = pop.slice(pop.indexOf('  alignToPostingWording(cvText, keywords) {'), pop.indexOf('\n  }\n', pop.indexOf('  alignToPostingWording(cvText, keywords) {')) + 4);
global.window = { KeywordTaxonomy: { variantsOf: (w) => (w === 'Data Pipelines' ? ['Data Pipelines', 'Pipeline', 'Pipelines'] : [w]), appearsIn: () => true } };
const Cls = new Function('window', 'ATSTailor', 'return class {\n' + src + '\n}')(global.window, { requirementsOnly: (x) => x });
const a = new Cls().alignToPostingWording('TECHNICAL SKILLS\nProfessional: Pipeline Management, Forecasting\nData & ML: Pipeline, Airflow\n\nEDUCATION', { all: ['Data Pipelines'] });
t('a variant inside a longer skill is never paired', !/Pipeline \(Data Pipelines\) Management/.test(a.text), a.text);
t('...a whole entry still is', /Data & ML: Pipeline \(Data Pipelines\), Airflow/.test(a.text), a.text);

// The proof added to reach the length goes in the second paragraph
{
  const R = require('../recruiter-audit.js');
  const cvR = 'PROFESSIONAL EXPERIENCE\nAccenture\tApril 2021 - July 2022\nSolutions Architect\tLondon\n•  Acted as technical lead on five pre-sales bids, presenting proposed solutions to client CTOs, contributing to engagements worth £3.2m.';
  const cl = 'Max\n\nDear Hiring Team,\n\nAt Meta, I rewrote the diagnostics tool. That is what drew me to the role.\n\nAt Accenture, I chaired the architecture review board for three client accounts.\n\nNextRoll sells the AdRoll platform. That is the work I want to be part of as your Account Executive.\n\nI am available for a call whenever suits you.\n\nKind regards,\nMax';
  const body = R.repairCoverLetter(cvR, cl, { jdTitle: 'Account Executive', jobKeywords: ['pre-sales'] }).text.split('\n\n');
  t('the added proof joins the second paragraph, not after the company one', /three client accounts\. I also acted as technical lead on five pre-sales bids/.test(body[3]) && !/pre-sales/.test(body[4]), body);
}

// Tailoring that stopped
const td = pop.slice(pop.indexOf('  async tailorDocuments(options = {}) {'), pop.indexOf('  async tailorDocuments(options = {}) {') + 120000);
t('a failed run does not mark the job done', /if \(completedUrl && tailorOk\) this\._lastTailoredJobUrl = completedUrl;/.test(td) && /tailorOk = true;\s*\} catch \(error\) \{/.test(td));
t('a second click on a job already tailored says so', /this\._lastTailoredJobUrl === jobUrl && this\.generatedDocuments && this\.generatedDocuments\.cv/.test(td) && /Already tailored for this job/.test(td));
t('a run that never finished does not block new ones after 5 minutes', /this\._tailoringInProgress && Date\.now\(\) - \(this\._tailoringStartedAt \|\| 0\) < 5 \* 60000/.test(td));
t('no missing button can throw before the guard is released', /document\.getElementById\('tailorBtn'\) \|\| document\.createElement\('button'\)/.test(td));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
