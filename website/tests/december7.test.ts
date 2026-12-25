import { readFileSync } from 'fs';
import { describe, expect, test } from 'bun:test';
import { buildSummary, enforceSummaryShape, findViolations, yearsFromRoleDates, type SummaryContext } from '../supabase/functions/_shared/summaryShape';
import { keywordEvidence, stripUnevidencedKeywords } from '../supabase/functions/_shared/keywordEvidence';
import { normaliseCvHeader } from '../supabase/functions/_shared/decemberRules';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { checkSync } from '../scripts/syncGuard';

const posting = readFileSync('tests/fixtures/abbyy-treasury-jd.txt', 'utf8');
const ketch = readFileSync('tests/fixtures/ketch-cx-cv.txt', 'utf8');
const credit = 'Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing four conflicting sources with a single agreed set of exposure figures used daily by risk and finance.';
const ifrs = 'Led the analysis behind the IFRS 9 staging criteria review, testing it across four years of loan performance data, and presented the recommendation the risk committee adopted into policy.';
const regulatory = 'Automated the daily regulatory data feed using Airflow and SQL Server after three late submissions in a single year, and it met every deadline thereafter.';
const meta = 'Build and own Python and C++ backend services for Meta ads delivery, serving billions of requests daily, and cut response times by running downstream calls in parallel.';
const eks = "Built a UK retail client's move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months and cutting annual infrastructure cost through right-sizing and reserved instances.";
const roleDates = [
  { title: 'Software Engineer', startDate: '2023-01', endDate: 'Present', employmentType: 'Full-time' },
  { title: 'Data Analyst', startDate: '2019-05', endDate: '2021-03', employmentType: 'Internship' },
  { title: 'Junior Analyst', startDate: '2017-08', endDate: '2019-04', employmentType: 'Internship' },
];
const evidence = [meta, eks, credit, ifrs, regulatory].join('\n');
const ctx: SummaryContext = {
  jobAppliedFor: true,
  heldTitles: ['Software Engineer', 'Solutions Architect', 'Data Analyst', 'Junior Analyst'],
  currentTitle: 'Software Engineer',
  targetTitle: 'Sr. Manager, Treasury',
  posting,
  requirements: ['Cash Management', 'Covenant Reporting', 'Payment Authorization', 'Treasury'],
  // What the hosted model returned: the figures were reworded away.
  experienceBullets: [meta, 'Rebuilt the credit risk reporting suite in SQL and Python, cutting reporting errors.', 'Rebuilt credit risk reporting suite in SQL and Python, consolidating data sources for improved accuracy.', ifrs, 'Automated regulatory data feeds, ensuring compliance and timely submissions.'],
  outcomeBullets: [meta, eks, credit, ifrs, regulatory],
  outcomeRoles: [{title:"Software Engineer",company:"Meta",bullets:[meta]}, {title:"Solutions Architect",company:"Accenture",bullets:[eks]}, {title:"Data Analyst",company:"Citi",bullets:[credit,ifrs,regulatory]}],
  roleDates, asOf: '2026-12', employers: ['Meta', 'Solim Health', 'Accenture', 'Citi'],
};

describe('7 Dec ABBYY', () => {
  const summary = buildSummary(ctx);
  test('summary passes its own checks and keeps figures', () => {
    expect(findViolations(summary, ctx)).toEqual([]);
    expect(enforceSummaryShape('Software Engineer with 9+ years of experience across credit risk reporting, regulatory reporting and IFRS 9. Rebuilt credit risk reporting suite, for improved accuracy. Automated regulatory data feeds, ensuring compliance.', ctx).violations).toEqual([]);
    const words = summary.split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(30);
    expect(words).toBeLessThanOrEqual(90);
    const proof = / At [^,]+, (.+?)(?= Aiming )/.exec(summary)?.[1] || '';
    const original = [credit, ifrs, regulatory].find((b) => b.toLowerCase().startsWith(proof.slice(0, 35).toLowerCase()));
    expect(original).toBeDefined();
    for (const figure of original!.match(/\b(?:four|three|single|\d+)\b/g) || []) expect(proof).toContain(figure);
    expect(summary).toContain('7+ years');
    expect(summary).toContain('At Citi,');
    expect(summary).not.toMatch(/for improved accuracy|ensuring compliance/);
  });
  test('years start at the first role; only a title that says intern is an internship (11 Dec)', () => {
    expect(yearsFromRoleDates(roleDates, '2026-12')).toBe(9);
    const withIntern = [...roleDates, { title: 'Software Engineering Intern', startDate: '2015-06', endDate: '2015-09' }];
    expect(yearsFromRoleDates(withIntern, '2026-12')).toBe(9);
    expect(yearsFromRoleDates(withIntern, '2026-12', 'Internship experience is a plus.')).toBe(11);
  });
  test('posting keywords the profile lacks are flagged and kept out of the CV', () => {
    const flags = keywordEvidence(['Cash Management', 'Covenant Reporting', 'Payment Authorization', 'Treasury', 'SQL'], evidence);
    for (const t of ['Cash Management', 'Covenant Reporting', 'Payment Authorization', 'Treasury']) expect(flags.missing).toContain(t);
    expect(flags.backed).toEqual(['SQL']);
    const cv = `PROFESSIONAL EXPERIENCE\n- ${credit.replace(/\.$/, '')} (Payment Authorization, Treasury).\nTECHNICAL SKILLS\nFinance: Cash Management, Covenant Reporting, SQL`;
    const out = stripUnevidencedKeywords(cv, flags.evidence.map((e) => e.term), evidence).cv;
    for (const t of ['Cash Management', 'Covenant Reporting', 'Payment Authorization', 'Treasury']) expect(out).not.toContain(t);
    expect(out).toContain('Finance: SQL');
    expect(stripUnevidencedKeywords(out, flags.evidence.map((e) => e.term), evidence).cv).toBe(out);
  });
  test('header uses middots and EU work authorised; letter has no job title or client names', () => {
    const header = normaliseCvHeader('X\n\nPROFESSIONAL SUMMARY\nY', { candidateName: 'Maxmilliam Okafor', targetTitle: 'Sr. Manager, Treasury', city: 'Dublin', country: 'Ireland', jobLocation: 'Budapest, Hungary', phone: '+353 87 426 1508', email: 'maxokafordev@gmail.com', linkedin: 'www.linkedin.com/in/maxokafor', rightToWork: 'EU citizen, no visa sponsorship needed' }).split('\n');
    expect(header[2]).toBe('Dublin, Ireland · Relocating to Budapest, Hungary · EU work authorised');
    expect(header.join('\n')).not.toContain('|');
    const letter = buildEvidenceLetter({ role: 'Sr. Manager, Treasury', company: 'ABBYY', candidateName: 'Maxmilliam Okafor', posting, requirements: ['H&R BLOCK', 'SZÉP Card', 'DHL', 'PwC', 'Cash Management'], roles: [{ company: 'Citi', title: 'Data Analyst', bullets: [credit, ifrs, regulatory] }], profileText: evidence, rightToWork: '' });
    expect(letter.split('\n\n')[0]).not.toMatch(/Sr\. Manager|Treasury/);
    for (const t of ['BLOCK', 'SZ', 'DHL', 'PwC']) expect(letter).not.toContain(t);
  });
});

describe('7 Dec Ketch CX Engineer', () => {
  const bullets = ketch.split('\n').filter((l) => /^- /.test(l));
  const kctx: SummaryContext = { ...ctx, targetTitle: 'CX Engineer', posting: 'CX Engineer. Kubernetes, JavaScript, APIs, stakeholder management.', requirements: ['Kubernetes', 'JavaScript', 'APIs', 'stakeholder management'], experienceBullets: bullets, outcomeBullets: bullets, outcomeRoles: [{title:'Software Engineer',company:'Meta',bullets}] };
  test('summary names only evidenced areas', () => {
    const s = buildSummary(kctx);
    expect(s).not.toMatch(/JavaScript/i);
    expect(s).toContain('Skilled in REST APIs');
    const reworded = buildSummary({ ...kctx, experienceBullets: ['- Rebuilt internal tools using React and TypeScript, significantly improving performance and user satisfaction.', ...bullets.slice(1)] });
    expect(reworded).not.toMatch(/significantly improving|user satisfaction/);
    expect(findViolations(ketch.split('\n')[5], kctx)).toContain('no recruiter opener');
  });
});

describe('GitHub sync guard', () => {
  test('a sync that would delete unintended files fails', () => {
    const head = ['extension/a.js', '.github/workflows/validate.yml', 'website/x.ts'];
    expect(() => checkSync(head, ['website/x.ts', 'website/y.ts'])).toThrow();
    expect(checkSync(head, [...head, 'website/y.ts']).added).toEqual(['website/y.ts']);
    expect(checkSync(head, ['extension/a.js', '.github/workflows/validate.yml'], ['website/x.ts']).deleted).toEqual(['website/x.ts']);
  });
});
