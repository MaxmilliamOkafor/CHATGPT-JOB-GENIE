import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'fs';
import { inOwnVoice, noAdjacentClaimsInCv, noCutOffBullets, unbackedAdjacent, GAP_ADMISSION } from '../supabase/functions/_shared/truthfulClaims.ts';
import { finalLetterRules } from '../supabase/functions/tailor-application/letterRules.ts';

const PROFILE = ('Software Engineer at Meta: built Kafka and Airflow pipelines into Snowflake and dashboards for QA teams, using Jira and Confluence. '
  + 'Data Analyst at Citi: requirements gathering, data validation, SQL, Python, Power BI. Solutions Architect at Accenture: Azure, Google Cloud, Azure DevOps. ').repeat(2);

describe('a related skill is not the same skill', () => {
  it('needs the profile to name Scrum Master, UAT, backlog ownership and executive leadership', () => {
    const names = (s: string) => unbackedAdjacent(s, PROFILE).map((a) => a.name);
    expect(names('Served as Scrum Master for two teams')).toContain('Scrum Master');
    expect(names('Coordinated UAT with business users')).toContain('UAT');
    expect(names('Owned the product backlog in Jira')).toContain('backlog ownership');
    expect(names('Presented to the C-suite')).toContain('executive leadership');
    expect(unbackedAdjacent('Served as Scrum Master', `${PROFILE} Scrum Master for the payments squad.`)).toEqual([]);
    expect(unbackedAdjacent('Served as Scrum Master', '')).toEqual([]);
  });

  it('takes the unproved claim out of the summary, a bullet tail and the skills, and nothing else', () => {
    const cv = ['PROFESSIONAL SUMMARY', 'Software engineer with Agile delivery, Scrum Master, Jira and stakeholder management experience.', '',
      'PROFESSIONAL EXPERIENCE', 'Meta', '- Built dashboards for six QA teams, supporting UAT and release readiness.',
      '- Built pipelines into Snowflake for the reporting team.', '', 'TECHNICAL SKILLS', 'Delivery: UAT, Jira, Confluence', 'Testing: UAT', 'Data: SQL'].join('\n');
    const out = noAdjacentClaimsInCv(cv, PROFILE).cv;
    expect(out).toContain('Software engineer with Agile delivery, Jira and stakeholder management experience.');
    expect(out).toContain('- Built dashboards for six QA teams.');
    expect(out).toContain('Delivery: Jira, Confluence');
    expect(out).not.toContain('Testing:');
    expect(out).toContain('Delivery: Jira, Confluence\nData: SQL');
    expect(out).toContain('- Built pipelines into Snowflake for the reporting team.');
    expect(noAdjacentClaimsInCv(out, PROFILE).cv).toBe(out);
  });
});

describe('a bullet ends as a sentence', () => {
  it('ends a cut-off bullet on what it said and drops an empty bullet', () => {
    const cv = ['- Rebuilt QA reporting with Kafka and Airflow, automating the workflow by', '- ', '- Shipped it by', '- Led the team.'].join('\n');
    const out = noCutOffBullets(cv).cv.split('\n');
    expect(out).toEqual(['- Rebuilt QA reporting with Kafka and Airflow, automating the workflow.', '- Shipped it by', '- Led the team.']);
    expect(noCutOffBullets(out.join('\n')).cv).toBe(out.join('\n'));
  });
});

describe('the letter is in your voice and never points at a gap', () => {
  it('says I, never the name in the third person', () => {
    expect(inOwnVoice('Maxmilliam can help improve delivery. Maxmilliam\'s background fits.', 'Maxmilliam Okafor'))
      .toBe('I can help improve delivery. My background fits.');
  });
  it('knows a sentence that points at what the CV lacks', () => {
    for (const s of ['My current IT-II/Tier 3 clearance status is not listed on my resume.', 'My resume does not show my Python work.', 'I do not yet hold the AWS certification.'])
      expect(GAP_ADMISSION.test(s)).toBe(true);
    expect(GAP_ADMISSION.test('I hold the AWS Solutions Architect certification.')).toBe(false);
  });
  it('runs inside the final letter rules', () => {
    const letter = ['Maxmilliam Okafor', '', 'Dear Hiring Manager,', '',
      'At Meta, I built Kafka and Airflow pipelines into Snowflake and dashboards for six global quality-assurance teams, and I partnered with engineers and operations teams on every release.', '',
      'This background would enable me to contribute to Scrum ceremonies, backlog refinement and UAT as required. I bring hands-on familiarity with Jira and Confluence. My current clearance status is not listed on my resume, and I would be pleased to discuss eligibility.', '',
      'Maxmilliam can help improve delivery transparency through disciplined analysis.', '', 'Kind regards', 'Maxmilliam Okafor'].join('\n');
    const out = finalLetterRules(letter, { role: 'Scrum Master', company: 'Acme', cv: PROFILE, candidateName: 'Maxmilliam Okafor', profileText: PROFILE }).letter;
    expect(out).toContain('I can help improve delivery transparency');
    expect(out).not.toMatch(/Maxmilliam can/);
    expect(out).not.toMatch(/not listed on my resume/);
    expect(out).not.toMatch(/Scrum ceremonies|UAT/);
    expect(out).toContain('I bring hands-on familiarity with Jira and Confluence.');
    expect(out).toMatch(/Kind regards\nMaxmilliam Okafor\s*$/);
  });
});

describe('wired into the tailoring', () => {
  const src = readFileSync('supabase/functions/tailor-application/index.ts', 'utf8');
  it('runs on the CV after the skills tidy and before monetary exclusion', () => {
    const at = src.indexOf('noAdjacentClaimsInCv(whole.cv');
    expect(at).toBeGreaterThan(src.indexOf('const skillsTidy = tidySkills('));
    expect(src.indexOf('removeMonetaryClaims(tidyHeader(truthful.cv))')).toBeGreaterThan(at);
  });
  it('gives the letter rules the name and the profile', () => {
    expect(src).toMatch(/jobCountry: jobCountry\(location \|\| extractedCity \|\| ""\),\n\s+candidateName,\n\s+profileText: profileTextOf\(userProfile\),/);
  });
});
