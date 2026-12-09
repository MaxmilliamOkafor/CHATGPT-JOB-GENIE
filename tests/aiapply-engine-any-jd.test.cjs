// The keyword step on any posting (Max, 5 Dec 2026: "the keywords recruiters,
// hiring managers and every ATS are actually looking for"). Real postings
// from the job board: a lab, legal, sales and a posting whose line breaks
// were lost on the way.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const F = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
global.KeywordTaxonomy = require('../keyword-taxonomy.js');
const E = require('../aiapply-engine.js');

const flat = E.keywords(F('fixtures-n8n-jd-flat.txt'), { title: 'Staff Platform Engineer, Agentic Engineering', company: 'n8n' });
t('a posting with its line breaks lost still gives the role\'s keywords', ['Platform Engineering', 'Developer Productivity', 'CI/CD', 'Monorepos', 'Design Reviews'].every((k) => flat.includes(k)), flat.join(', '));
t('... and none of its benefits or footer', !flat.some((k) => /compensation|pension|benefit|english|notion/i.test(k)), flat.join(', '));

const qc = E.keywords(F('fixtures-jd-qc-lab.txt'), { title: 'QC Analytical Data Reviewer', company: 'CLS - Complete Laboratory Solutions' });
t('a lab posting: its own specialist terms (HPLC, cGMP, GLP, ALCOA+)', ['HPLC', 'cGMP', 'GLP', 'ALCOA+'].every((k) => qc.includes(k)), qc.join(', '));
t('the discipline from the title', qc.includes('QC Analytical Data Review'), qc.join(', '));

const sc = E.keywords(F('fixtures-jd-sales-consultant.txt'), { title: 'Solutions Consultant, Enterprise, Nordics', company: 'Notion' });
t('a SALES pipeline is not CI/CD or a data pipeline', !sc.includes('CI/CD') && !sc.includes('Data Pipelines'), sc.join(', '));
t('the discipline from the title (Solutions Consulting)', sc.includes('Solutions Consulting'), sc.join(', '));

const ae = E.keywords(F('fixtures-jd-account-exec.txt'), { title: 'Register your interest: Account Executive - Talent Solutions (Nordic)', company: 'LinkedIn' });
t('board metadata is never a keyword ("HybridCareer", "GBO")', !ae.some((k) => /HybridCareer|GBO/.test(k)), ae.join(', '));
t('a sales posting keeps its sales skills', ['Forecasting', 'Negotiation'].every((k) => ae.includes(k)), ae.join(', '));

const lo = E.keywords(F('fixtures-jd-legal-ops.txt'), { title: 'Senior Legal Operations Analyst, Product', company: 'Indeed' });
t('legal: the discipline from the title', lo.includes('Legal Operations'), lo.join(', '));
t('no acronym plurals, words in capitals or the company\'s initials', [flat, qc, sc, ae, lo].every((l) => !l.some((k) => /^[A-Z]{2,}s$|^(?:MUST|CORE|STEM)$/.test(k))));
console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0);
