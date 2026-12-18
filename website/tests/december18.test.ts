// 18 December 2026: hosted tailoring in line with extension 3.13.44.
// Max's base CV and real job ads; every helper tested is the deployed one.
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, test } from 'bun:test';
import {
  adWithoutBenefits, bulletAsLetterSentence, companyOfPosting, december18Cv, fullAddressLine, fullEmployerName, jobscanNamesFor, letterEmployerSentences,
  letterFloor18, letterRolesFromCv, pdfRoleLines, rolesOf, skillsOf, toolCasing, wordCount,
} from '../supabase/functions/_shared/december18';
import { cleanSkillLines } from '../supabase/functions/_shared/december11';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { groundLetter } from '../supabase/functions/_shared/december14';
import { isCvSectionHeader } from '../supabase/functions/generate-pdf/templateRules';
import { JOBSCAN_VOCAB } from '../supabase/functions/_shared/jobscanVocab';

const FX = join(import.meta.dir, 'fixtures');
const baseCv = readFileSync(join(FX, 'max-tailor-base-cv.txt'), 'utf8');
const jd = (name: string) => readFileSync(join(FX, 'jds', `${name}.txt`), 'utf8');
const ADDRESS = '21 Mount Andrew Crescent, Lucan';
const fit = (ad: string, jobTitle: string, company: string) => december18Cv(baseCv, { posting: ad, jobTitle, company, address: ADDRESS, profileText: baseCv });
const has = (items: string[], name: string) => items.some((item) => item.toLowerCase() === name.toLowerCase() || new RegExp(`(?:^|[^A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![A-Za-z0-9])`, 'i').test(item));
const summaryOf = (cv: string) => { const lines = cv.split('\n'); return lines[lines.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };

// [fixture, the ad's title, employer, skill phrases the ad's Skills must hold]
const ADS: Array<[string, string, string, string[]]> = [
  ['mongodb-associate-solutions-architect', 'Associate Solutions Architect', 'MongoDB', ['Demand generation', 'Design patterns', 'Account-based marketing', 'Sales techniques', 'Effective communication']],
  ['figma-swe-ai-product', 'Software Engineer - AI Product (London, United Kingdom)', 'Figma', ['MCP', 'Brainstorming', 'Shipping features']],
  ['squarespace-senior-swe-business-systems', 'Senior Software Engineer, Business Systems', 'Squarespace', ['Risk assessment', 'Ability to lead']],
  ['airtable-senior-solutions-consultant', 'Senior Solutions Consultant', 'Airtable', ['Relational database', 'Customer-centric', 'Effective communication']],
  ['okta-senior-solutions-engineer', 'Senior Solutions Engineer, UK&I', 'Okta', ['LDAP', 'SSL', 'Product demonstrations', 'Educate customers']],
  ['databricks-delivery-solutions-architect', 'Delivery Solutions Architect', 'Databricks', ['Professional services', 'Leadership skills']],
  ['robinhood-swe-trust-safety', 'Software Engineer, Trust & Safety', 'Robinhood', ['Production environment', 'Technical specs', 'Audit trails']],
  ['reddit-full-stack-swe-signals', 'Full-Stack Software Engineer, Signals', 'Reddit', ['Troubleshoot issues', 'Web applications', 'Instrumentation']],
  ['affirm-ml-engineer-ii', 'Machine Learning Engineer II (ROA + LTV ML)', 'Affirm', ['Data manipulation', 'Domain knowledge', 'Decision making']],
  ['datadog-enterprise-csm', 'Enterprise Customer Success Manager - Dublin', 'Datadog', ['Build relationships', 'Advocacy']],
  ['gitlab-backend-engineer-python-ai', 'Backend Engineer (Python),AI Engineering: Agent Foundations', 'GitLab', ['Competitive landscape', 'Operational support', 'Ruby on Rails']],
  ['stripe-csm-french', 'Customer Success Manager (French-speaking)', 'Stripe', ['Business reviews', 'Relationship management', 'Bilingual']],
  ['samsara-ai-engineer-cs', 'AI Engineer, Customer Success', 'Samsara', ['Technical experience', 'Failure modes']],
  ['intercom-director-ml-science', 'Director of ML Science', 'Intercom', ['Manage a team', 'Recruitment']],
  ['coinbase-data-analytics-engineer', 'Data Analytics Engineer', 'Coinbase', []],
  // Earlier ads.
  ['cloudflare-data-analyst', 'Data Analyst', 'Cloudflare', []],
  ['bosch-senior-data-analyst', 'Senior Data Analyst', 'Bosch', []],
  ['notion-solutions-consultant', 'Solutions Consultant', 'Notion', []],
  ['openai-applied-ai-architect', 'Applied AI Architect', 'OpenAI', []],
  ['palantir-backend-infrastructure', 'Backend Software Engineer - Infrastructure', 'Palantir', []],
];

describe('18 Dec: every ad, first scan', () => {
  for (const [file, title, company, phrases] of ADS) {
    const ad = jd(file);
    const out = fit(ad, title, company);
    const roles = rolesOf(out.cv);
    const skills = skillsOf(out.cv);
    const lines = out.cv.split('\n');

    test(`${company}: under 1,000 words, every role has bullets, the newest has the most`, () => {
      expect(wordCount(out.cv)).toBeLessThan(1000);
      expect(roles.length).toBe(5);
      for (const role of roles) expect(role.bullets.length).toBeGreaterThanOrEqual(2);
      expect(roles[0].bullets.length).toBeGreaterThanOrEqual(4);
      expect(roles[0].bullets.length).toBe(Math.max(...roles.map((r) => r.bullets.length)));
    });

    test(`${company}: headline has no place, the summary names the ad's tools, no doubled title`, () => {
      const headline = lines[1];
      expect(headline).not.toMatch(/\((?:[^)]*,[^)]*|[^)]*\b(?:remote|hybrid|london|dublin|ireland|united kingdom|uk|emea)\b[^)]*)\)/i);
      expect(headline).not.toMatch(/\s[-–—]\s(?:Dublin|London|Remote|Ireland|UK|EMEA)$/i);
      const summary = summaryOf(out.cv);
      expect(summary).toMatch(/with 9\+ years of experience at Meta, Solim Health, Accenture and Citi/);
      const tools = (/working with ([^.]+)\./.exec(summary)?.[1] || '').split(/,\s*|\s+and\s+/).filter(Boolean);
      expect(tools.length).toBeGreaterThanOrEqual(2);
      // Every tool is on the CV's own work; when the ad names two or more of his tools they are the ad's.
      const adNamed = tools.filter((tool) => new RegExp(`(?:^|[^A-Za-z0-9])${tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9+#])`, 'i').test(ad));
      if (adNamed.length !== tools.length) expect(tools).toEqual(['Python', 'SQL', 'Tableau']);
      expect(summary).not.toMatch(/\b([A-Z][\w-]+ (?:Engineer|Architect|Analyst|Consultant|Manager)) and (?:\w+ )\1\b/);
      expect(summary.split(/(?<=\.)\s+/).length).toBeGreaterThanOrEqual(2);
    });

    test(`${company}: Skills hold the ad's phrases, nothing unheld, one spelling each`, () => {
      for (const phrase of phrases) expect({ phrase, found: has(skills, phrase) }).toEqual({ phrase, found: true });
      const joined = skills.join(' | ');
      expect(joined).not.toMatch(/comptia|clearance|mindfulness|\bgym\b/i);
      expect(skills.some((s) => /^data modeling$/i.test(s)) && skills.some((s) => /^data modelling$/i.test(s))).toBe(false);
      expect(skills.some((s) => /^azure$/i.test(s))).toBe(false);
      expect(has(skills, 'Microsoft Azure')).toBe(true);
      const keys = skills.map((s) => s.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
      expect(skills.some((s) => /^troubleshoot$/i.test(s)) && skills.some((s) => /^troubleshooting$/i.test(s))).toBe(false);
      expect(skills.some((s) => /^storyteller$/i.test(s)) && skills.some((s) => /^storytelling$/i.test(s))).toBe(false);
      if (!/^(?:Databricks|Okta|GitLab)$/.test(company)) expect(keys).not.toContain(company.toLowerCase());
    });

    test(`${company}: role lines carry the full employer name, bullets the short one`, () => {
      const roleLines = pdfRoleLines(out.cv);
      expect(roleLines[0]).toBe('Software Engineer | Meta Platforms, Inc.');
      expect(roleLines).toContain('Solutions Architect | Accenture plc');
      expect(roleLines.filter((l) => l.endsWith('| Citigroup (Citi)')).map((l) => l.split(' | ')[0])).toEqual(['Data Analyst', 'Junior Analyst']);
      expect(roleLines).toContain('AI Product Manager | Solim Health');
      expect(roleLines.join(' ')).not.toMatch(/internship/i);
      const bullets = roles.flatMap((r) => r.bullets).join(' ');
      expect(bullets).toMatch(/\bMeta's\b/);
      expect(bullets + summaryOf(out.cv)).not.toMatch(/Meta Platforms|Accenture plc|Citigroup/);
    });

    test(`${company}: numerals, one tense, full address, tools in their own casing, no date of birth`, () => {
      expect(out.cv).toMatch(/Mentored 2 junior engineers|Built and owned/);
      expect(out.cv).not.toMatch(/\bBuilt and own\b(?!ed)/);
      expect(out.cv).not.toMatch(/\ba two year\b|\btwo junior engineers\b/);
      expect(lines[2].startsWith('Lucan, Co. Dublin, Ireland')).toBe(true);
      expect(out.cv).not.toMatch(/power bi|pytorch|github actions/);
      expect(out.cv).not.toMatch(/date of birth|\bDOB\b|born on/i);
    });

    test(`${company}: the letter is 180+ words and every "At <employer>, I" sentence quotes a CV bullet`, () => {
      const cvRoles = letterRolesFromCv(rolesOf(baseCv), out.cv);
      const draft = buildEvidenceLetter({ role: title, company, candidateName: 'Maxmilliam Okafor', posting: ad, requirements: ['Python', 'SQL', 'AWS'], roles: cvRoles as never, profileText: baseCv, rightToWork: '' });
      const grounded = groundLetter(draft, { company, role: title, postingTerms: ['Python', 'SQL', 'AWS'], roles: cvRoles as never });
      const letter = toolCasing(letterFloor18(grounded.letter, out.cv, ad).letter);
      expect(wordCount(letter)).toBeGreaterThanOrEqual(180);
      expect(wordCount(letter)).toBeLessThanOrEqual(300);
      const sentences = letterEmployerSentences(letter, out.cv);
      expect(sentences.length).toBeGreaterThanOrEqual(1);
      for (const s of sentences) expect({ sentence: s.sentence, quoted: s.quoted }).toEqual({ sentence: s.sentence, quoted: true });
      expect(letter).not.toMatch(/\bAt [A-Z][A-Za-z ]+, I also\b/);
      expect(letter).not.toMatch(/power bi/);
    });

    test(`${company}: a second pass changes nothing`, () => {
      expect(december18Cv(out.cv, { posting: ad, jobTitle: title, company, address: ADDRESS, profileText: baseCv }).cv).toBe(out.cv);
    });
  }
});

describe('18 Dec: named cases from the brief', () => {
  test('Figma: the headline drops "(London, United Kingdom)" and the summary works with React and LLM', () => {
    const out = fit(jd('figma-swe-ai-product'), 'Software Engineer - AI Product (London, United Kingdom)', 'Figma');
    expect(out.cv.split('\n')[1]).toBe('Software Engineer - AI Product');
    expect(summaryOf(out.cv)).toContain('working with React and LLM.');
  });
  test('Datadog: "Enterprise Customer Success Manager - Dublin" loses the city', () => {
    expect(fit(jd('datadog-enterprise-csm'), 'Enterprise Customer Success Manager - Dublin', 'Datadog').cv.split('\n')[1]).toBe('Enterprise Customer Success Manager');
  });
  test('Coinbase: the tools are Airflow, Python and Tableau and the proof is the Citi data feed', () => {
    const summary = summaryOf(fit(jd('coinbase-data-analytics-engineer'), 'Data Analytics Engineer', 'Coinbase').cv);
    expect(summary).toContain('working with Airflow, Python and Tableau.');
    expect(summary).toContain('At Citi, automated the daily regulatory data feed using Airflow and SQL Server');
  });
  test('Robinhood: "Backend Engineer" joins with "and"; GitLab never reads "Backend Engineer and Intermediate Backend Engineer"', () => {
    expect(summaryOf(fit(jd('robinhood-swe-trust-safety'), 'Software Engineer, Trust & Safety', 'Robinhood').cv)).toMatch(/^Software Engineer and Backend Engineer with 9\+/);
    expect(summaryOf(fit(jd('gitlab-backend-engineer-python-ai'), 'Backend Engineer (Python),AI Engineering: Agent Foundations', 'GitLab').cv)).toMatch(/^Backend Engineer with 9\+/);
  });
  test('AI and machine learning ads keep the dementia AI and NLP achievement', () => {
    for (const [file, title, company] of [['affirm-ml-engineer-ii', 'Machine Learning Engineer II (ROA + LTV ML)', 'Affirm'], ['samsara-ai-engineer-cs', 'AI Engineer, Customer Success', 'Samsara']]) {
      expect(summaryOf(fit(jd(file), title, company).cv)).toMatch(/AI and NLP systems for early dementia detection/);
    }
  });
  test('the closing "Brings" line has at most 4 nouns, no tools and no traits', () => {
    for (const [file, title, company] of ADS) {
      const line = /Brings (.+) to the .+ role\./.exec(summaryOf(fit(jd(file), title, company).cv))?.[1];
      if (!line) continue;
      const nouns = line.split(/,\s*|\s+and\s+/);
      expect(nouns.length).toBeLessThanOrEqual(4);
      expect(line).not.toMatch(/mindset|passion|growth|snowflake|dbt|dagster/);
    }
  });
  test('the employer is a skill only when the ad is built on its product (Databricks, never Notion)', () => {
    expect(skillsOf(fit(jd('databricks-delivery-solutions-architect'), 'Delivery Solutions Architect', 'Databricks').cv)).toContain('Databricks');
    expect(skillsOf(fit(jd('notion-solutions-consultant'), 'Solutions Consultant', 'Notion').cv).map((s) => s.toLowerCase())).not.toContain('notion');
  });
  test('Squarespace: one passing "marketing" does not put Marketing on Skills', () => {
    expect(skillsOf(fit(jd('squarespace-senior-swe-business-systems'), 'Senior Software Engineer, Business Systems', 'Squarespace').cv)).not.toContain('Marketing');
  });
});

describe('18 Dec: skills the ad may and may not add', () => {
  const AD = [
    'Solutions Architect', 'We are hiring a Solutions Architect to work with customers on integrations across the region and with product and engineering on every deal that needs technical depth.',
    'What you will do:', 'Lead Generation: run outreach to new accounts and partners.', 'Risk Assessment: review deals with finance and legal.',
    'Commercial Acumen: understand how customers buy and what a deal is worth.', 'You are an independent thinker and a strategic thinker with an ability to delegate, building teams around technical projects.',
    'Experience with iPaaS tools, CRM systems, cloud hosting, work management and revenue operations.', 'CompTIA Security+ certification and an active security clearance are required. A driving licence is needed.',
    'Benefits', 'Mindfulness app subscription, gym membership and wellness days.',
  ].join('\n');
  const out = december18Cv(baseCv, { posting: AD, jobTitle: 'Solutions Architect', company: 'Asana', address: ADDRESS, profileText: baseCv });
  const skills = skillsOf(out.cv);
  test('bold lead-ins and Jobscan names go in under Jobscan spelling, in sentence case', () => {
    for (const name of ['Lead generation', 'Risk assessment', 'Commercial acumen', 'Work management', 'Cloud hosting', 'Independent thinker', 'Ability to delegate', 'Strategic thinker', 'Building teams', 'Technical projects', 'Revenue operations', 'CRM', 'iPaaS']) {
      expect({ name, listed: skills.includes(name) }).toEqual({ name, listed: true });
    }
    expect(skills).not.toContain('Commercial Acumen');
  });
  test('never a certificate, clearance or licence not held, a Benefits word or the employer', () => {
    expect(skills.join(' | ')).not.toMatch(/comptia|security\+|clearance|licen[cs]e|mindfulness|gym|wellness|asana/i);
  });
  test('"Microsoft Azure" is skipped when the CV already says Azure, and Azure alone is written out', () => {
    expect(jobscanNamesFor('We use Microsoft Azure and GitHub every day in this role.', 'Skills: Azure, GitHub')).toEqual([]);
    expect(skills).toContain('Microsoft Azure');
    expect(skills).not.toContain('Azure');
  });
  test('Benefits and equal-opportunity text is not read for skills', () => {
    expect(adWithoutBenefits(AD)).not.toMatch(/Mindfulness/);
    expect(jobscanNamesFor('Role text here.\nBenefits\nCRM discounts and cloud hosting credits.', '')).toEqual([]);
  });
  test('the Job skills row keeps soft words that every other row drops', () => {
    const cleaned = cleanSkillLines(['Tools: Python, Leadership', 'Job skills: Effective communication, Leadership, Problem-solving skills']);
    expect(cleaned.lines).toEqual(['Tools: Python', 'Job skills: Effective communication, Leadership, Problem-solving skills']);
    expect(cleanSkillLines(['Tools: Google Cloud Platform, GCP', 'Job skills: GCP, GCP']).lines).toEqual(['Tools: Google Cloud Platform', 'Job skills: GCP']);
  });
  test('the vocabulary names are sentence case with acronyms and product names kept', () => {
    for (const name of JOBSCAN_VOCAB) expect(name).toMatch(/^(?:[A-Z][a-z-]+|[A-Z]{2,}|iPaaS|GitHub|Microsoft Azure|Ruby on Rails)(?: [a-z-]+)*$/);
  });
  const asana = join(FX, 'jds', 'asana-solutions-architect.txt');
  test.skipIf(!existsSync(asana))('Asana: the eight missing Jobscan names are on Skills, never "Asana"', () => {
    const cv = fit(readFileSync(asana, 'utf8'), 'Solutions Architect', 'Asana').cv;
    const listed = skillsOf(cv);
    for (const name of ['Commercial acumen', 'Work management', 'Cloud hosting', 'Independent thinker', 'Ability to delegate', 'Strategic thinker', 'Building teams', 'Technical projects']) expect({ name, listed: listed.includes(name) }).toEqual({ name, listed: true });
    expect(listed.map((s) => s.toLowerCase())).not.toContain('asana');
  });
});

describe('18 Dec: letter, casing, employer and company', () => {
  const cv = fit(jd('mongodb-associate-solutions-architect'), 'Associate Solutions Architect', 'MongoDB').cv;
  const SHORT = ['Dear MongoDB team,', 'I am applying for the Associate Solutions Architect role at MongoDB because it builds on the work I did at Accenture as a Solutions Architect for enterprise clients.',
    'At Accenture, I acted as technical lead on 5 pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs.',
    'I would welcome the opportunity to discuss how I can contribute to the pre-sales team at MongoDB.', 'Sincerely,', 'Maxmilliam Okafor'].join('\n\n');
  test('a letter under 180 words gains results from CV bullets of roles not yet used', () => {
    expect(wordCount(SHORT)).toBeLessThan(180);
    const out = letterFloor18(SHORT, cv, jd('mongodb-associate-solutions-architect'));
    expect(out.added.length).toBeGreaterThanOrEqual(1);
    for (const sentence of out.added) {
      expect(sentence).toMatch(/^At (?:Meta|Solim Health|Citi), I [a-z]/);
      expect(sentence).not.toMatch(/, I also /);
    }
    expect(new Set(out.added.map((s) => /^At ([^,]+),/.exec(s)![1])).size).toBe(out.added.length);
    for (const s of letterEmployerSentences(out.letter, cv)) expect(s.quoted).toBe(true);
    expect(out.letter.split(/\n{2,}/).length).toBe(SHORT.split(/\n{2,}/).length);
    expect(wordCount(out.letter)).toBeLessThanOrEqual(290);
  });
  test('a letter already long enough is left alone', () => {
    const long = SHORT.replace('I would welcome', `${'I led the security architecture for a regulated financial services client and closed all but 3 gaps. '.repeat(9)}I would welcome`);
    expect(letterFloor18(long, cv).letter).toBe(long);
  });
  test('a bullet becomes a first-person sentence in its own words and figures', () => {
    expect(bulletAsLetterSentence('Citi', 'Automated the daily regulatory data feed using Airflow and SQL Server after 3 late submissions in a single year.'))
      .toBe('At Citi, I automated the daily regulatory data feed using Airflow and SQL Server after 3 late submissions in a single year.');
  });
  test('tools are written in their own casing, links untouched', () => {
    expect(toolCasing('Built power bi and pytorch reports with github actions. See github.com/MaxmilliamOkafor and maxokafordev@gmail.com'))
      .toBe('Built Power BI and PyTorch reports with GitHub Actions. See github.com/MaxmilliamOkafor and maxokafordev@gmail.com');
  });
  test('the server header (place on its own line) reads "Lucan, Co. Dublin, Ireland" and keeps the rest', () => {
    const header = ['Maxmilliam Okafor', 'Associate Solutions Architect', 'Dublin, Ireland \u00B7 EU work authorised', '+353 87 426 1508 \u00B7 maxokafordev@gmail.com'];
    const out = fullAddressLine(header, '21 Mount Andrew Crescent, Lucan');
    expect(out.lines[2]).toBe('Lucan, Co. Dublin, Ireland \u00B7 EU work authorised');
    expect(out.lines[3]).toBe(header[3]);
    expect(fullAddressLine(out.lines, '21 Mount Andrew Crescent, Lucan').changed).toBe(false);
    expect(fullAddressLine(header, '').changed).toBe(false);
    expect(fullAddressLine(['Max', 'Engineer', 'London, United Kingdom | +44 20'], '5 High Street, Camden').lines[2]).toBe('Camden, London, United Kingdom | +44 20');
  });
  test('a bullet with bracketed keywords at its end still gives a whole summary sentence', () => {
    const cv = baseCv.replace('identified cognitive decline early enough for clinicians to intervene.', 'identified cognitive decline early enough for clinicians to intervene (Retrieval-Augmented Generation/RAG, prompt engineering).')
      .replace(/PROFESSIONAL SUMMARY\n[^\n]+/, 'PROFESSIONAL SUMMARY\nData Analyst with 9+ years of experience at Meta, Solim Health, Accenture and Citi, working with Python, SQL and Tableau. Rebuilt credit risk reporting in SQL and Python, consolidating data sources for daily use by risk and finance teams.');
    const summary = summaryOf(december18Cv(cv, { posting: jd('affirm-ml-engineer-ii'), jobTitle: 'Machine Learning Engineer II', company: 'Affirm', address: ADDRESS, profileText: cv }).cv);
    expect(summary).toContain('dementia detection product');
    expect(summary).not.toMatch(/\((?![^()]*\))/);
  });
  test('a Skills row ending in "projects", "skills" or "experience" is not read as a new section', () => {
    const headers = ['SKILLS', 'TECHNICAL SKILLS', 'PROJECTS', 'TECHNICAL PROJECTS', 'EXPERIENCE', 'PROFESSIONAL EXPERIENCE', 'EDUCATION'];
    expect(isCvSectionHeader('Job skills: Generative AI, Design patterns, Technical projects', headers)).toBe(false);
    expect(isCvSectionHeader('Tools: Python, SQL, Leadership skills', headers)).toBe(false);
    expect(isCvSectionHeader('Python, SQL, Technical experience', headers)).toBe(false);
    for (const head of ['TECHNICAL SKILLS', 'Skills:', 'PROJECTS', 'Professional Experience', 'KEY SKILLS', 'SELECTED PROJECTS']) expect({ head, is: isCvSectionHeader(head, headers) }).toEqual({ head, is: true });
  });
  test('full employer names for role lines only', () => {
    expect(['Meta', 'Accenture', 'Citi', 'Solim Health'].map(fullEmployerName)).toEqual(['Meta Platforms, Inc.', 'Accenture plc', 'Citigroup (Citi)', 'Solim Health']);
    expect(fullEmployerName('Meta Platforms, Inc.')).toBe('Meta Platforms, Inc.');
  });
  test('the company is the posting page owner, not a recruiter or parent named in the ad', () => {
    const ad = 'About the role\nIntercom is hiring a Director of ML Science. Intercom, now part of Salesforce, builds Fin. At Intercom you will lead a team.';
    expect(companyOfPosting('Salesforce', 'https://job-boards.greenhouse.io/intercom/jobs/123', ad)).toBe('Intercom');
    expect(companyOfPosting('Hays Recruitment', 'https://jobs.lever.co/figma/abc', 'Figma is hiring. Hays Recruitment is not involved. Join Figma.')).toBe('Figma');
    expect(companyOfPosting('MongoDB', 'https://boards.greenhouse.io/mongodb/jobs/1', 'MongoDB is hiring.')).toBe('MongoDB');
    expect(companyOfPosting('Acme', 'https://boards.greenhouse.io/xyz123/jobs/1', 'Acme is hiring engineers.')).toBe('Acme');
    expect(companyOfPosting('Acme', '', 'Acme is hiring.')).toBe('Acme');
  });
});
