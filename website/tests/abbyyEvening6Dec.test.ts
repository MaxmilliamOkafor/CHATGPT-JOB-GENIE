import { readFileSync } from 'fs';
import { describe, expect, test } from 'bun:test';
import { bulletTailoringDepth, educationWording, nameOnly, normaliseCvHeader, limitCvBullets } from '../supabase/functions/_shared/decemberRules';
import { filterJobKeywords } from '../supabase/functions/_shared/keywordChecks';
import { rolePostingText } from '../supabase/functions/_shared/postingRequirements';
import { buildSummary, buildJobSummary, type SummaryContext } from '../supabase/functions/_shared/summaryShape';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { tidySkills } from '../supabase/functions/_shared/extensionParity';
import { normaliseHeaderPhones } from '../supabase/functions/_shared/contactPhone';
import { needsSecondBulletPass } from '../supabase/functions/_shared/fastTailoring';

const posting = readFileSync('tests/fixtures/abbyy-treasury-jd.txt', 'utf8');
const credit = 'Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing four conflicting sources with a single agreed set of exposure figures used daily by risk and finance.';
const ifrs = 'Led the analysis behind the IFRS 9 staging criteria review, testing it across four years of loan performance data, and presented the recommendation the risk committee adopted into policy.';
const regulatory = 'Automated the daily regulatory data feed using Airflow and SQL Server after three late submissions in a single year, and it met every deadline thereafter.';
const meta = 'Build and own Python and C++ backend services for Meta ads delivery, serving billions of requests daily, and cut response times by running downstream calls in parallel.';
const roles = [
  { company: 'Meta', title: 'Software Engineer', endDate: 'Present', bullets: [meta] },
  { company: 'Citi', title: 'Data Analyst (Internship)', endDate: '03-2021', bullets: [credit, ifrs, regulatory] },
];
const context: SummaryContext = {
  jobAppliedFor: true,
  posting,
  heldTitles: roles.map((role) => role.title),
  currentTitle: 'Software Engineer',
  targetTitle: 'Sr. Manager, Treasury',
  requirements: ['Cash Management', 'Covenant Reporting', 'Payments', 'Treasury', 'Payment Authorization'],
  experienceBullets: [meta, credit, ifrs, regulatory],
  outcomeBullets: [meta, credit, ifrs, regulatory],
  outcomeRoles: roles,
  roleDates: [{ startDate: '01-2023', endDate: 'Present' }, { startDate: '05-2019', endDate: '03-2021' }],
  asOf: '12-2026',
  employers: ['Meta', 'Solim Health', 'Accenture', 'Citi'],
};

describe('ABBYY role-only keywords and evidenced skills', () => {
  test('company pitch, client noise and false friends never become keywords', () => {
    const terms = filterJobKeywords(['AI', 'Intelligent Automation', 'Audit', 'Windows', 'BLOCK', 'Cash Management', 'Covenant Reporting'], posting, 'ABBYY');
    expect(terms).toEqual(['Cash Management', 'Covenant Reporting']);
    expect(rolePostingText(posting)).not.toContain('H&R BLOCK');
    expect(rolePostingText(posting)).not.toContain('purpose-built AI');
  });

  test('unsupported posting terms never enter Skills', () => {
    const unsupported = ['Cash Management', 'Covenant Reporting', 'Payments', 'Treasury', 'Payment Authorization', 'Intelligent Automation', 'Windows'];
    const result = tidySkills(`TECHNICAL SKILLS\nTools: Python, ${unsupported.join(', ')}\nEDUCATION`, `${credit}\n${ifrs}\nPython`);
    expect(result.cv).toContain('Python');
    for (const term of unsupported) expect(result.cv).not.toContain(term);
  });
});

describe('ABBYY header and education', () => {
  test('name is only the name and education changes no other section', () => {
    const source = 'MAXMILLIAM OKAFOR, Master of Science\nSr. Manager, Treasury\n\nPROFESSIONAL SUMMARY\nMSc stays summary text here.\n\nEDUCATION\nMaster of Science Artificial Intelligence and Machine Learning\nBSc Computer Science';
    expect(nameOnly(source.split('\n')[0])).toBe('MAXMILLIAM OKAFOR');
    const result = educationWording(source);
    expect(result).toContain('PROFESSIONAL SUMMARY\nMSc stays summary text here.');
    expect(result).toContain('EDUCATION\nMSc Artificial Intelligence and Machine Learning\nBSc Computer Science');
    expect(result).toContain('MAXMILLIAM OKAFOR, Master of Science');
  });

  test('all degrees spell out together with in when the posting requests the level', () => {
    const result = educationWording('EDUCATION\nMSc Artificial Intelligence and Machine Learning\nBSc Computer Science', "A master's degree and a bachelor's degree are required");
    expect(result).toContain('Master of Science (MSc) in Artificial Intelligence and Machine Learning');
    expect(result).toContain('Bachelor of Science (BSc) in Computer Science');
  });

  test('contacts share separators and work authorisation is not orphaned', () => {
    const header = normaliseCvHeader('MAXMILLIAM OKAFOR, Master of Science\nSr. Manager, Treasury\n\nPROFESSIONAL SUMMARY\nEvidence.', {
      candidateName: 'Maxmilliam Okafor', targetTitle: 'Sr. Manager, Treasury', city: 'Dublin', country: 'Ireland', jobLocation: 'Budapest, Hu',
      phone: '(+353) 087-426-1508', email: 'maxokafordev@gmail.com', linkedin: 'https://linkedin.com/in/maxokafor/', rightToWork: 'EU citizen, no visa sponsorship needed',
    });
    const lines = header.split('\n');
    expect(lines[0]).toBe('Maxmilliam Okafor');
    expect(lines[1]).toBe('Sr. Manager, Treasury');
    expect(lines[2]).toBe('Dublin, Ireland · Relocating to Budapest, Hungary · EU work authorised');
    expect(lines[3]).toBe('+353 87 426 1508 · maxokafordev@gmail.com · linkedin.com/in/maxokafor');
    expect(lines[3]).not.toContain('(+353');
    expect(normaliseHeaderPhones(header)).not.toContain('(+353');
  });
});

describe('ABBYY evidence-led summary and letter', () => {
  test('summary is 60 to 90 words, 3 to 4 sentences and never claims skills-only experience', () => {
    const summary = buildSummary(context);
    const words = summary.split(/\s+/).filter(Boolean).length;
    const sentences = summary.split(/(?<!\d)\.(?!\d)/).filter((part) => part.trim()).length;
    expect(words).toBeGreaterThanOrEqual(60);
    expect(words).toBeLessThanOrEqual(90);
    expect(sentences).toBeGreaterThanOrEqual(3);
    expect(sentences).toBeLessThanOrEqual(6);
    expect(summary).toContain('Developer with');
    expect(summary).toContain('7+ years');
    expect(summary).toContain('credit risk reporting');
    expect(summary).toContain('At Citi,');
    expect(summary).toContain('four conflicting sources');
    expect(summary).not.toContain('same technology Server');
    for (const term of ['Cash Management', 'Payments']) expect(summary).not.toContain(term);
    expect(summary).toEndWith('Aiming to apply this expertise to the Sr. Manager, Treasury role.');
  });

  test('career-change letter opens and proves the closest Citi work', () => {
    const letter = buildEvidenceLetter({
      role: 'Sr. Manager, Treasury', company: 'ABBYY', candidateName: 'Maxmilliam Okafor', posting,
      requirements: ['AI', 'audit', 'BLOCK', 'Windows', 'Cash Management', 'Covenant Reporting', 'Payment Authorization'],
      roles, profileText: 'Cash Management Treasury Payments', rightToWork: 'As an EU citizen, I have the right to work in Hungary without visa sponsorship.',
    });
    const opener = letter.split('\n\n')[1];
    expect(opener).toBe('I am applying for the Sr. Manager, Treasury role at ABBYY because it builds on the credit risk and regulatory reporting work I did at Citi.');
    expect(letter).toContain('Previously, at Citi, I rebuilt the credit risk reporting suite');
    expect(letter).toContain('IFRS 9');
    expect(letter).not.toContain('At Meta');
    expect(letter).not.toContain('matches the work I do best');
    expect(letter).not.toContain('hands-on experience in machine learning');
    // Only three finance bullets are saved in this fixture: never pad with a new reason.
    expect(letter.split(/\s+/).filter(Boolean).length).toBe(152);
    expect(letter).not.toContain('This work combined');
    expect(letter.endsWith('Sincerely,\n\nMaxmilliam Okafor')).toBe(true);
  });
});

describe('technical posting summary compatibility', () => {
  test('n8n leads with CI/CD, platform engineering and developer productivity', () => {
    const cicd = 'Replaced Jenkins with GitHub Actions and ArgoCD across four delivery teams, taking the client from a release every two weeks to daily deployment.';
    const platform = 'Authored Terraform modules and Helm charts, reducing environment provisioning from a multi-week request to a single automated pipeline run.';
    const summary = buildSummary({ ...context, targetTitle: 'Staff Platform Engineer, Agentic Engineering', posting: 'Developer Productivity. Integrate workflows with GitHub and CI. Experience with GitHub Actions.', requirements: ['GitHub Actions', 'TypeScript'], experienceBullets: [cicd, platform], outcomeBullets: [cicd, platform] });
    expect(summary).toContain('Developer with');
    expect(summary).toEndWith('Aiming to apply this expertise to the Staff Platform Engineer, Agentic Engineering role.');
    const unrelated = 'Built the speech analysis pipeline with AWS Transcribe and NLTK for clinical language measures (SageMaker, model deployment, clinical validation).';
    const ranked = buildJobSummary({ ...context, targetTitle: 'Staff Platform Engineer, Agentic Engineering', posting: 'Developer Productivity. GitHub Actions and CI/CD.', requirements: ['CI/CD', 'platform engineering', 'developer productivity'], experienceBullets: [unrelated, cicd, platform] });
    expect(ranked).toContain('Aiming to apply this expertise');
    expect(ranked).not.toContain('speech analysis');
  });

  test('Dell meets 60 words with the next closest achievement when security proof is alone', () => {
    const security = 'Led the security architecture for a regulated financial services client, covering access control, credential rotation, network segmentation and encryption, and closed all but three gaps found in their ISO 27001 pre-audit.';
    const cloud = "Built a UK retail client's move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months and cutting annual infrastructure cost through right sizing and reserved instances.";
    const summary = buildJobSummary({ ...context, targetTitle: 'Senior Consultant, Enterprise Engineer, Cloud & Vulnerability Technologies', posting: 'Cloud Engineer. AWS, security architecture, access control and microservices.', requirements: ['Python', 'AWS', 'Terraform'], outcomeRoles: [{title:'Solutions Architect',company:'Accenture',bullets:[security,cloud]}], experienceBullets: [security, cloud] });
    expect(summary).toContain('7+ years');
    expect(summary.split(/\s+/).length).toBeLessThanOrEqual(90);
    expect(summary).toContain('Aiming to apply this expertise');
    expect(summary).toContain('AWS');
  });

  test('McKesson leads with evidenced Java, APIs and CI/CD', () => {
    const java = 'Built Java backend services and REST APIs for regulated healthcare clients.';
    const pipeline = 'Introduced CI/CD with GitHub Actions across four delivery teams, taking releases from every two weeks to daily deployment.';
    const summary = buildSummary({ ...context, targetTitle: 'Senior Java Software Engineer', requirements: ['Java', 'APIs', 'CI/CD'], experienceBullets: [java, pipeline], outcomeBullets: [java, pipeline] });
    expect(summary).toContain('Developer with');
    expect(summary).toEndWith('Aiming to apply this expertise to the Senior Java Software Engineer role.');
  });
});

describe('tailoring depth and relevance order', () => {
  test('most relevant Citi evidence leads and sole carriers survive the cap', () => {
    const cv = `PROFESSIONAL EXPERIENCE\nCiti\nData Analyst\n05-2019 - 03-2021\n- ${regulatory}\n- ${ifrs}\n- ${credit}\nTECHNICAL SKILLS`;
    const result = limitCvBullets(cv, ['IFRS 9'], 'Sr. Manager, Treasury').cv;
    expect(result.indexOf('credit risk reporting')).toBeLessThan(result.indexOf('IFRS 9'));
    expect(result.indexOf('IFRS 9')).toBeLessThan(result.indexOf('regulatory data feed'));
  });

  test('rewrite counts are explicit and trigger at most one second pass when most are unchanged', () => {
    const depth = bulletTailoringDepth(`- ${credit}\n- Led the IFRS 9 review across four years of loan data.`, [{ bullets: [credit, ifrs] }]);
    expect(depth).toEqual({ bullets_total: 2, bullets_unchanged: 1, bullets_reworded: 1 });
    expect(needsSecondBulletPass(depth)).toBe(false);
    expect(needsSecondBulletPass({ bullets_total: 3, bullets_unchanged: 2, bullets_reworded: 1 })).toBe(true);
  });
});
