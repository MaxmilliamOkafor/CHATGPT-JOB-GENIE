import { readFileSync } from 'fs';
import { describe, expect, test } from 'bun:test';
import {
  applySummaryEmail, cleanSkillLines, december11Cv, december11Prose, grammarFixes, keepEveryRole, linkedInDates,
  oneTensePerBullet, SOFT_SKILL, skillKey, tailoringComplete, ukSpelling, yearsAtEmployers, YEARS_IN_TOOL,
} from '../supabase/functions/_shared/december11';
import { buildSummary, findViolations, isInternshipRole, yearsFromRoleDates, type SummaryContext } from '../supabase/functions/_shared/summaryShape';
import { formatExperienceDates, certificateParts } from '../supabase/functions/generate-pdf/templateRules';

// A copy of the base CV in a fixture; no profile row is read.
const base = JSON.parse(readFileSync('tests/fixtures/base-cv-11dec.json', 'utf8'));
// What the hosted function returned for Ketch: Junior Analyst dropped, Data Analyst relabelled.
const hosted = readFileSync('tests/fixtures/ketch-cx-cv.txt', 'utf8');
const ctx = { roles: base.roles, base: { projects: base.projects, certifications: base.certifications, languages: base.languages }, skills: base.skills };
const out = december11Cv(hosted, ctx).cv;
const section = (cv: string, head: RegExp) => {
  const lines = cv.split('\n');
  const s = lines.findIndex((l) => head.test(l.trim()));
  let e = lines.findIndex((l, i) => i > s && /^[A-Z][A-Z &/-]{3,}$/.test(l.trim()) && !/\t/.test(l));
  if (e < 0) e = lines.length;
  return s < 0 ? [] : lines.slice(s + 1, e);
};

describe('11 Dec roles', () => {
  const experience = section(out, /^PROFESSIONAL EXPERIENCE$/);
  const expected = [
    ['Software Engineer', 'Meta', 'Jan 2023 - Present'],
    ['AI Product Manager', 'Solim Health', 'Aug 2022 - Dec 2022'],
    ['Solutions Architect', 'Accenture', 'Apr 2021 - Jul 2022'],
    ['Data Analyst', 'Citi', 'May 2019 - Mar 2021'],
    ['Junior Analyst', 'Citi', 'Aug 2017 - Apr 2019'],
  ];
  test('all five roles, in order, each with its own title and dates', () => {
    let at = -1;
    for (const [title, company, dates] of expected) {
      const i = experience.findIndex((l, n) => n > at && l.trim() === title);
      expect(i).toBeGreaterThan(at);
      expect(experience[i - 1].split('\t')[0]).toBe(company);
      expect(experience[i + 1]).toBe(dates);
      at = i;
    }
    expect(experience.filter((l) => /^(?:[A-Z][a-z]{2} )?\d{4} - /.test(l)).length).toBe(5);
  });
  test('no label the base CV does not write, and two Citi entries', () => {
    expect(out).not.toMatch(/\((?:Internship|Contract)\)/i);
    expect(experience.filter((l) => l.split('\t')[0] === 'Citi').length).toBe(2);
    expect(experience.some((l) => l.includes('Trained 24 analysts across the London and Belfast offices'))).toBe(true);
  });
  test('a merged or relabelled draft is repaired and the pass is idempotent', () => {
    const kept = keepEveryRole(hosted, base.roles);
    expect(kept.restored).toEqual(['Junior Analyst at Citi']);
    expect(kept.relabelled).toEqual(['Data Analyst at Citi']);
    expect(december11Cv(out, ctx).cv).toBe(out);
  });
  test('dates are written as LinkedIn writes them', () => {
    expect(linkedInDates('2023-01', 'Present')).toBe('Jan 2023 \u2013 Present');
    expect(linkedInDates('2017-08', '2019-04')).toBe('Aug 2017 \u2013 Apr 2019');
    expect(formatExperienceDates('January 2023 - Present')).toBe('Jan 2023 \u2013 Present');
    expect(formatExperienceDates('Aug 2022 - Dec 2022')).toBe('Aug 2022 \u2013 Dec 2022');
  });
});

describe('11 Dec years', () => {
  const roleDates = base.roles.map((r: any) => ({ title: r.title, startDate: r.startDate, endDate: r.endDate, employmentType: r.employment_type }));
  test('only a title that says intern is an internship', () => {
    expect(isInternshipRole({ title: 'Junior Analyst', employmentType: 'internship' })).toBe(false);
    expect(isInternshipRole({ title: 'Software Engineering Intern' })).toBe(true);
    expect(yearsFromRoleDates(roleDates, '2026-12')).toBe(9);
  });
  test('the summary says 9+ years at the employers, never in or with a tool', () => {
    const bullets = base.roles.flatMap((r: any) => r.bullets);
    const summaryContext: SummaryContext = {
      jobAppliedFor: true, heldTitles: base.roles.map((r: any) => r.title), currentTitle: 'Software Engineer', targetTitle: 'CX Engineer',
      requirements: ['Kubernetes', 'TypeScript', 'React', 'APIs'], experienceBullets: bullets, outcomeBullets: bullets, roleDates, asOf: '2026-12',
      employers: ['Meta', 'Solim Health', 'Accenture', 'Citi'],
      supportingEvidence: [JSON.stringify(base.projects)],
    };
    const summary = buildSummary(summaryContext);
    expect(summary).toContain('9+ years of experience at Meta, Solim Health, Accenture and Citi, working with');
    expect(summary).not.toMatch(/years of experience (?:in|with) /);
    expect(YEARS_IN_TOOL.test(summary)).toBe(false);
    expect(findViolations('Software Engineer with 9+ years of experience in Kubernetes, JavaScript and APIs, at Meta and Citi. Built 47 services in 11 months. Cut the overnight run from six hours to one.', summaryContext)).toContain('years claimed in a tool or area');
    // The hosted Ketch summary is rewritten the same way.
    const shipped = section(out, /^PROFESSIONAL SUMMARY$/).join(' ');
    expect(shipped).toContain('9+ years of experience at Meta, Solim Health, Accenture and Citi, working with');
    expect(shipped).not.toMatch(/years of experience (?:in|with) /);
    expect(yearsAtEmployers('Engineer with 9+ years of experience in Kubernetes and APIs, at Meta and Citi.')).toBe('Engineer with 9+ years of experience at Meta and Citi, working with Kubernetes and APIs.');
  });
});

describe('11 Dec UK English, grammar and tense', () => {
  test('US spellings become UK; product names, size and URLs stay', () => {
    expect(ukSpelling('Optimized the color pipeline, prioritize modeling work.')).toBe('Optimised the colour pipeline, prioritise modelling work.');
    expect(ukSpelling('organize, behavior, center, labeled, traveled, canceled, fulfill, defense')).toBe('organise, behaviour, centre, labelled, travelled, cancelled, fulfil, defence');
    expect(ukSpelling('Holds a license and a valid driving license.')).toBe('Holds a licence and a valid driving licence.');
    const kept = 'Optimizely, Salesforce Optimization Cloud, size, resize, prize, seize, https://example.com/optimize/color max@organize.com OPTIMIZE';
    expect(ukSpelling(kept)).toBe(kept);
    expect(ukSpelling('Used Salesforce Optimization Cloud to optimize spend.')).toBe('Used Salesforce Optimization Cloud to optimise spend.');
    expect(ukSpelling('Optimizely size https://example.com/optimize')).toBe('Optimizely size https://example.com/optimize');
  });
  test('no "an" before a consonant sound and no doubled words', () => {
    expect(grammarFixes('Streams filings through an large language models that extracts sentiment.')).toBe('Streams filings through a large language model that extracts sentiment.');
    expect(grammarFixes('Built a API and an Kubernetes cluster for an user, an LLM and a hour.')).toBe('Built an API and a Kubernetes cluster for a user, an LLM and an hour.');
    expect(grammarFixes('Led the the review of of a service.')).toBe('Led the review of a service.');
    expect(out).not.toMatch(/\ban (?:large|[bcdfgjkpqtvwz])/i);
    expect(december11Prose('I optimized the the model.')).toBe('I optimised the model.');
  });
  test('one tense per bullet: ongoing duties present for the current role, everything else past', () => {
    const cv = ['PROFESSIONAL EXPERIENCE', 'Meta', 'Software Engineer', 'Jan 2023 - Present',
      '- Build and own Python services for ads delivery, serving billions of requests daily.',
      '- Mentor two junior engineers, and author the design documents for cross-team changes.',
      '- Hold primary on-call responsibility for two services, wrote the runbook, and led the review.',
      '', 'Citi', 'Data Analyst', 'May 2019 - Mar 2021', '- Build the reporting suite in SQL.', ''].join('\n');
    const fixed = oneTensePerBullet(cv);
    expect(fixed).toContain('- Build and own Python services');
    expect(fixed).toContain('- Mentored two junior engineers, and authored the design documents');
    expect(fixed).toContain('- Held primary on-call responsibility for two services, wrote the runbook, and led the review.');
    expect(fixed).toContain('- Built the reporting suite in SQL.');
    expect(oneTensePerBullet(fixed)).toBe(fixed);
  });
});

describe('11 Dec skills and base sections', () => {
  const skills = section(out, /^SKILLS$/);
  const cells = cleanSkillLines(skills).skills;
  test('one name per skill and no soft words', () => {
    expect(new Set(cells.map(skillKey)).size).toBe(cells.length);
    expect(cells.filter((c) => /google cloud/i.test(c))).toEqual(['Google Cloud Platform']);
    expect(cells.some((c) => SOFT_SKILL.test(c))).toBe(false);
    for (const soft of ['Communication', 'Prioritizing', 'Operational Efficiency', 'Team Building', 'Stakeholder Management']) expect(cells).not.toContain(soft);
    const both = cleanSkillLines(['Cloud: Google Cloud, Google Cloud Platform, LLMs, large language models, Teamwork, Leadership, Problem solving']);
    expect(both.skills).toEqual(['Google Cloud', 'LLMs']);
  });
  test('a code Languages line stays in Skills; spoken languages are languages', () => {
    expect(cleanSkillLines(['Languages: Python, SQL']).skills).toEqual(['Python', 'SQL']);
    const spoken = cleanSkillLines(['Languages: English (Fluent), French (Fluent)']);
    expect(spoken.skills).toEqual([]);
    expect(spoken.spoken).toEqual(['English (Fluent)', 'French (Fluent)']);
  });
  test('certificates and projects come over word for word, whatever the job', () => {
    expect(section(out, /^CERTIFICATIONS$/).filter(Boolean)).toEqual(base.certifications);
    const projects = section(out, /^PROJECTS$/).join('\n');
    for (const p of base.projects) {
      expect(projects).toContain(p.name);
      expect(projects).toContain(p.techStack);
      expect(projects).toContain(p.bullets[0]);
    }
    expect(out).toMatch(/Languages: English \(Fluent\), French \(Fluent\), Spanish \(Advanced\), German \(Advanced\)/);
    expect(certificateParts('AWS Certified Machine Learning - Specialty')).toEqual(['AWS Certified Machine Learning - Specialty', 'AWS']);
    expect(certificateParts('Certified Kubernetes Administrator (CKA)')).toEqual(['Certified Kubernetes Administrator (CKA)', 'CNCF']);
    expect(certificateParts('Chartered Wizard | Guild of Wizards')).toEqual(['Chartered Wizard', 'Guild of Wizards']);
    expect(certificateParts('Chartered Wizard')).toEqual(['Chartered Wizard', '']);
  });
  test('nothing is invented when the base has none', () => {
    const bare = december11Cv(hosted, { roles: base.roles, base: {} }).cv;
    expect(bare).not.toContain('CERTIFICATIONS');
  });
});

describe('11 Dec complete flag', () => {
  const pdf = 'JVBER' + 'A'.repeat(2000);
  const letter = Array.from({ length: 180 }, () => 'word').join(' ');
  const good = { tailoredResume: out, tailoredCoverLetter: letter, resumePdf: pdf, coverLetterPdf: pdf, resumeGenerationStatus: 'success', coverLetterGenerationStatus: 'success' };
  test('complete only with the tailored CV, the letter and both PDFs', () => {
    expect(tailoringComplete(good)).toEqual({ complete: true, reason: '' });
    expect(tailoringComplete({ ...good, coverLetterPdf: null }).complete).toBe(false);
    expect(tailoringComplete({ ...good, resumePdf: null }).reason).toBe('The CV PDF was not created.');
    expect(tailoringComplete({ ...good, tailoredCoverLetter: '' }).complete).toBe(false);
    expect(tailoringComplete({ ...good, baseCv: out }).reason).toBe('The CV came back untailored.');
    expect(tailoringComplete(null).complete).toBe(false);
  });
  test('background apply counts only complete, stored jobs; the email lists the rest as not sent', () => {
    const email = applySummaryEmail([
      { title: 'CX Engineer', company: 'Ketch', complete: true, stored: true, matchScore: 91 },
      { title: 'Sr. Manager, Treasury', company: 'ABBYY', complete: false, reason: 'The cover letter PDF was not created.' },
      { title: 'Staff Engineer', company: 'n8n', complete: true, stored: false, reason: 'The PDFs could not be stored.' },
    ]);
    expect(email.subject).toBe('AutoApply AI: 1 Applications Submitted');
    expect(email.submitted.map((o) => o.company)).toEqual(['Ketch']);
    expect(email.needsYou.map((o) => o.company)).toEqual(['ABBYY', 'n8n']);
    expect(email.body).toContain('Not sent - needs you (2)');
    expect(email.body).toContain('The cover letter PDF was not created.');
    expect(email.body.indexOf('Ketch')).toBeLessThan(email.body.indexOf('Not sent'));
    const source = readFileSync('supabase/functions/background-apply/index.ts', 'utf8');
    // 14 Dec: the same gate now lives in jobOutcomeUpdate, which also saves the held job.
    expect(source).toContain('const outcome = jobOutcomeUpdate(tailoredData);');
    expect(source).toContain('if (!outcome.applied) return hold(');
    expect(source).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY[^\n]*\n[^\n]*tailor-application/);
  });
});
