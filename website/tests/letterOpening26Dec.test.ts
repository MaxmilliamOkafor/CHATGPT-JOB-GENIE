import { describe, test, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { LETTER_THEMES, sharedThemes } from '../supabase/functions/_shared/letterThemes';

// 26 Dec 2026: Toast's and DOCOsoft's hosted letters opened "because it builds
// on the work I did at Meta", a line that fits any job.
const ad = (name: string) => readFileSync(join(import.meta.dir, 'fixtures/ads-26dec', `${name}.txt`), 'utf8');
const roles = [
  { company: 'Meta', endDate: 'Present', bullets: [
    "Build and own Python and C++ backend services for Meta's ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel.",
    'Rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL.',
    'Deliver ranking model improvements in Python and PyTorch, which produced a revenue increase that held across a four week live test.',
    'Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one.',
    'Hold primary on-call responsibility for two critical services and wrote the incident response documentation the team uses.',
  ] },
  { company: 'Accenture', endDate: '2022-07', bullets: [
    "Built a UK retail client's move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months.",
    'Authored the Terraform modules and Helm charts the client continues to operate, reducing environment provisioning to a single automated pipeline run.',
    'Replaced Jenkins with GitHub Actions and ArgoCD across four delivery teams, taking the client from a release every two weeks to daily deployment.',
    'Set up monitoring and alerting in Prometheus, Grafana and Datadog with formal reliability targets.',
    'Acted as technical lead on five pre-sales bids, authoring the architecture sections.',
  ] },
  { company: 'Citi', endDate: '2021-03', bullets: [
    'Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing four conflicting sources.',
    'Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite, cutting the month end cycle from nine working days to three.',
    'Trained 24 analysts across the London and Belfast offices in SQL and Power BI.',
  ] },
];
const write = (role: string, company: string, posting: string, requirements: string[]) => buildEvidenceLetter({ role, company, candidateName: 'Maxmilliam Okafor', posting, requirements, roles, profileText: '', rightToWork: '' });
const CASES: Array<[string, string, string, string[], string]> = [
  ['toast', 'Toast', 'Staff Software Engineer', ['Kotlin', 'Java', 'Spark'], 'It centres on data pipelines, machine learning and backend services, the work I do at Meta.'],
  ['bamboo', 'DOCOsoft', 'Platform Engineer (Azure SaaS)', ['Azure', 'Infrastructure as Code', 'CI/CD'], 'It centres on CI/CD, production monitoring and infrastructure as code, the work I did at Accenture.'],
  ['jazz', 'BlueVoyant', 'Sales Engineer', ['SIEM', 'Splunk'], 'It centres on pre-sales, the work I did at Accenture.'],
  ['orn', 'Ornua', 'Data Analyst', ['Power BI', 'SQL', 'Python'], 'It centres on Power BI, SQL and Python, the work I did at Citi.'],
];

describe('26 Dec: the opening names the work', () => {
  for (const [file, company, role, requirements, opening] of CASES) {
    const letter = write(role, company, ad(file), requirements);
    const [, first, ...rest] = letter.split('\n\n');
    test(`${company}: names shared work, never "the work I did at Meta" alone`, () => {
      expect(first).toBe(`I am applying for the ${role} role at ${company}. ${opening}`);
      expect(letter).not.toContain('because it builds on');
    });
    test(`${company}: the letter tells every kind of work and every employer the opening names`, () => {
      const body = rest.join(' ');
      const [, needs, where] = /It centres on (.+?), (?:the work I (?:do|did) at|work I have done at) (.+)\.$/.exec(first)!;
      for (const need of needs.split(/, | and /)) {
        const theme = LETTER_THEMES.find((t) => t.label === need);
        expect({ need, told: theme ? theme.shown.test(body) : body.includes(need) }).toEqual({ need, told: true });
      }
      for (const name of where.split(/, | and /)) expect(`${body} ${/In my current role,/.test(body) ? 'Meta' : ''}`).toContain(name);
    });
  }
  test('Toast: the pipeline story is told first, as the opening promises', () => {
    expect(write('Staff Software Engineer', 'Toast', ad('toast'), ['Kotlin']).split('\n\n')[2]).toStartWith('In my current role, I rebuilt the PySpark');
  });
  test('Ornua: work done comes before training others in it', () => {
    expect(write('Data Analyst', 'Ornua', ad('orn'), ['Power BI', 'SQL', 'Python'])).toContain('Previously, at Citi, I rebuilt the credit risk reporting suite in SQL and Python');
  });
  test('a need no bullet shows is never named, nor one the ad says once in passing', () => {
    const posting = 'Requirements\nFraud models. Fraud rules. Fraud teams. Some CI/CD.';
    expect(sharedThemes('Engineer', posting, roles.flatMap((r) => r.bullets)).map((t) => t.label)).toEqual([]);
    expect(write('Engineer', 'Acme', posting, ['Rust']).split('\n\n')[1]).toBe('I am applying for the Engineer role at Acme.');
  });
});
