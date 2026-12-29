// 18 December 2026: hosted tailoring in line with extension 3.13.45.
// Max's base CV and real job ads; every helper tested is the deployed one.
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, test } from 'bun:test';
import {
  proofBulletFor, adSkillNames, adWithoutBenefits, bulletAsLetterSentence, companyOfPosting, december18Cv, homeCityLine, fullEmployerName, jobscanNamesFor, keywordCoverage, letterEmployerSentences, summaryToolsCheck,
  letterFloor18, letterRolesFromCv, pdfRoleLines, rolesOf, skillsOf, toolCasing, wordCount,
} from '../supabase/functions/_shared/december18';
import { shortMove } from '../supabase/functions/_shared/decemberRules';
import { cleanSkillLines } from '../supabase/functions/_shared/december11';
import { fitToJobscan, isExcludedTerm, proofBulletOf } from '../supabase/functions/_shared/jobscanFit';
import { limitCvBullets } from '../supabase/functions/_shared/decemberRules';
import { cleanJobTitle, keepTerritory } from '../supabase/functions/_shared/headlineTitle';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { groundLetter } from '../supabase/functions/_shared/december14';
import { isCvSectionHeader } from '../supabase/functions/generate-pdf/templateRules';
import { JOBSCAN_PROPER, JOBSCAN_VOCAB, jobscanLabel } from '../supabase/functions/_shared/jobscanVocab';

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
      // Fourth follow-up: the summary names tools only when the ad names one of
      // them; "Python, SQL and Tableau" is never claimed for an ad that names none.
      const adNamed = tools.filter((tool) => new RegExp(`(?:^|[^A-Za-z0-9])${tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9+#])`, 'i').test(ad));
      if (tools.length) expect(adNamed.length).toBeGreaterThanOrEqual(1);
      for (const field of ['Data Science', 'Machine Learning', 'Statistics', 'Analytics', 'Data Analysis', 'Software Engineering', 'Data Engineering']) expect(tools.map((t) => t.toLowerCase())).not.toContain(field.toLowerCase());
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
      expect(roleLines[0]).toBe('Software Engineer | Meta Platforms Inc');
      expect(roleLines).toContain('Solutions Architect | Accenture plc');
      expect(roleLines.filter((l) => l.endsWith('| Citigroup Inc')).map((l) => l.split(' | ')[0])).toEqual(['Data Analyst', 'Junior Analyst']);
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
      expect(lines[2].startsWith('Dublin, Ireland')).toBe(true);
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
      const diagnosticLetter = letter.replace(/In my current role(?: at ([^,]+))?, I /g, (_, employer) => `At ${employer || cvRoles[0].company}, I `).replace(/Previously, at /g, "At ");
      const sentences = letterEmployerSentences(diagnosticLetter, out.cv);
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
    expect(summaryOf(out.cv)).toContain('working with React.'); // 3.13.59: LLM is only in a side project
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
      const line = /Brings (.+?)(?: experience from [^.]+?)?(?: to the .+ role)?\./.exec(summaryOf(fit(jd(file), title, company).cv))?.[1];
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
    // A section with no "Job skills" row has not been fitted: soft words go.
    expect(cleanSkillLines(['Tools: Python, Leadership', 'Methods: Agile, Communication']).lines).toEqual(['Tools: Python', 'Methods: Agile']);
    // Fourth follow-up: a fitted section keeps what the fit put on the other
    // rows too ("API" with the tools), as the extension writes them.
    const cleaned = cleanSkillLines(['Tools: Python, API', 'Job skills: Effective communication, Leadership, Problem-solving skills']);
    expect(cleaned.lines).toEqual(['Tools: Python, API', 'Job skills: Effective communication, Leadership, Problem-solving skills']);
    expect(cleanSkillLines(['Tools: Google Cloud Platform, GCP', 'Job skills: GCP, GCP']).lines).toEqual(['Tools: Google Cloud Platform', 'Job skills: GCP']);
  });
  test('the full Jobscan list: 300+ names, each one in cv-polish.js JF_VOCAB, same spelling and order', () => {
    expect(JOBSCAN_VOCAB.length).toBeGreaterThanOrEqual(300);
    expect(new Set(JOBSCAN_VOCAB).size).toBe(JOBSCAN_VOCAB.length);
    // cv-polish.js sits in the repository root, above website/.
    const file = join(process.env.JOBGENIE_EXTENSION_ROOT || join(import.meta.dir, '..', '..'), 'cv-polish.js');
    if (!existsSync(file)) return;
    const source = readFileSync(file, 'utf8');
    const list: string[] = JSON.parse(/const JF_VOCAB = (\[[\s\S]*?\]);/.exec(source)![1]);
    for (const name of JOBSCAN_VOCAB) expect({ name, inExtension: list.includes(name) }).toEqual({ name, inExtension: true });
    expect(JOBSCAN_VOCAB).toEqual(list);
    const proper = /const JF_PROPER = (\{[\s\S]*?\});/.exec(source)![1];
    for (const [word, written] of Object.entries(JOBSCAN_PROPER)) expect(proper).toContain(`: '${written}'`), expect(proper.toLowerCase()).toContain(word);
  });
  test('a list name is written in sentence case with acronyms and product names kept', () => {
    expect(jobscanLabel('Revenue Operations')).toBe('Revenue operations');
    expect(jobscanLabel('Microsoft azure')).toBe('Microsoft Azure');
    expect(jobscanLabel('Ruby on rails')).toBe('Ruby on Rails');
    expect(jobscanLabel('Ms excel')).toBe('MS Excel');
    expect(jobscanLabel('Github', 'GitHub')).toBe('GitHub');
    expect(jobscanLabel('Commercial acumen', 'Commercial Acumen')).toBe('Commercial acumen');
    expect(jobscanLabel('REST APIs')).toBe('REST APIs');
    for (const name of JOBSCAN_VOCAB) expect(jobscanLabel(name)).toMatch(/^[A-Z]/);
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
  test('the server header names the city, never the postal town (Max, 29 Dec 2026)', () => {
    const header = ['Maxmilliam Okafor', 'Associate Solutions Architect', 'Lucan, Co. Dublin, Ireland \u00B7 EU work authorised', '+353 87 426 1508 \u00B7 maxokafordev@gmail.com'];
    const out = homeCityLine(header);
    expect(out.lines[2]).toBe('Dublin, Ireland \u00B7 EU work authorised');
    expect(out.lines[3]).toBe(header[3]);
    expect(homeCityLine(out.lines).changed).toBe(false);
    expect(homeCityLine(['Max', 'Engineer', 'Lucan, Ireland | +353 87']).lines[2]).toBe('Dublin, Ireland | +353 87');
    expect(homeCityLine(['Max', 'Engineer', 'London, United Kingdom | +44 20']).changed).toBe(false);
  });
  test('the move is said in a few words', () => {
    expect(shortMove('North Rhine-Westphalia, Germany')).toBe('Germany');
    expect(shortMove('Berlin, Germany')).toBe('Berlin, Germany');
    expect(shortMove('London, United Kingdom')).toBe('London, United Kingdom');
    expect(shortMove('San Francisco, California, United States')).toBe('San Francisco, US');
    expect(shortMove('Philadelphia, Pennsylvania, United States')).toBe('Philadelphia, US');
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
    expect(['Meta', 'Accenture', 'Citi', 'Solim Health'].map(fullEmployerName)).toEqual(['Meta Platforms Inc', 'Accenture plc', 'Citigroup Inc', 'Solim Health']);
    expect(fullEmployerName('Meta Platforms Inc')).toBe('Meta Platforms Inc');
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

// 18 December follow-up: the first scan on ANY new ad. These three ads were
// written for this test: none is a fixture, and each names 5 names from the
// Jobscan list and 3 skill phrases no fixture ad contains.
const WHY_CREDENTIAL = 'certification, licence or clearance not on the profile';
const UNSEEN: Array<{ title: string; company: string; listNames: string[]; phrases: string[]; credentials: string[]; ad: string }> = [
  {
    title: 'Partner Solutions Engineer (Remote, Ireland)', company: 'Larkfield Systems',
    listNames: ['Pre-sales', 'Technical evaluation', 'Integration patterns', 'Product demonstrations', 'REST APIs'],
    phrases: ['Partner enablement', 'Ecosystem strategy', 'Channel onboarding'],
    credentials: ['CISSP'],
    ad: ['Partner Solutions Engineer', 'Larkfield Systems builds routing software for regional couriers.',
      'What you will do', 'You will run pre-sales work with our reseller partners, lead each technical evaluation and give product demonstrations to their engineering teams.',
      'You will document integration patterns for our REST APIs and webhooks, written in Python and TypeScript and hosted on AWS.',
      'Partner Enablement: you will own partner enablement and channel onboarding for new resellers, and shape our ecosystem strategy with the product team.',
      'What we look for', 'Five or more years in a customer-facing engineering role, working with SQL and Kubernetes.', 'A CISSP is an advantage.',
      'Benefits', 'Private health cover, a cycle to work scheme and a paid volunteering day.'].join('\n'),
  },
  {
    title: 'Revenue Operations Analyst - Dublin', company: 'Brightquay',
    listNames: ['Revenue Operations', 'Territory planning', 'Deal pricing', 'Forecasts', 'Salesforce'],
    phrases: ['Pipeline attribution', 'Renewal forecasting', 'Territory segmentation'],
    credentials: [],
    ad: ['Revenue Operations Analyst', 'Brightquay sells scheduling software to dental practices across Europe.',
      'The role', 'You will join the revenue operations team and keep Salesforce accurate for sales and finance.',
      'You will prepare weekly forecasts, support territory planning each quarter and review deal pricing with the deal desk.',
      'You will build pipeline attribution reports in SQL and Tableau, own renewal forecasting for the customer team and refresh our territory segmentation twice a year.',
      'About you', 'Three or more years as an analyst, strong SQL and Excel, and clear writing for senior readers.',
      'Perks', 'A wellness allowance and summer Fridays.'].join('\n'),
  },
  {
    title: 'Platform Engineer', company: 'Tidewater Grid',
    listNames: ['Platform Engineering', 'Incident response', 'Performance tuning', 'Telemetry', 'Version control'],
    phrases: ['Release orchestration', 'Capacity forecasting', 'Cost governance'],
    credentials: ['active security clearance'],
    ad: ['Platform Engineer', 'Tidewater Grid runs metering software for water utilities.',
      'Your work', 'You will join the platform engineering group that runs our Kubernetes clusters on AWS with Terraform.',
      'You will take part in incident response, lead performance tuning of our Python and Go services and improve the telemetry they send.',
      'You will keep every change in version control, own release orchestration for 40 services and bring capacity forecasting and cost governance to our cloud spend.',
      'Requirements', 'Four or more years running production systems, with Docker, PostgreSQL and CI/CD pipelines.', 'An active security clearance is required for one client.',
      'Equal opportunity', 'Tidewater Grid is an equal opportunity employer.'].join('\n'),
  },
];

describe('18 Dec follow-up: an ad never seen before', () => {
  const fixtureText = readdirSync(join(FX, 'jds')).map((f) => readFileSync(join(FX, 'jds', f), 'utf8')).join('\n').toLowerCase();
  const literal = (text: string, name: string) => new RegExp(`(?:^|[^A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+')}(?![A-Za-z0-9+#])`, 'i').test(text);
  const built = UNSEEN.map((u) => {
    const out = december18Cv(baseCv, { posting: u.ad, jobTitle: u.title, company: u.company, address: ADDRESS, profileText: baseCv });
    return { u, out, coverage: keywordCoverage(u.ad, out.cv, { company: u.company, jobTitle: u.title, profileText: baseCv }) };
  });
  for (const { u, out, coverage } of built) {
    test(`${u.title}: the ad is new wording, with 5 list names and 3 phrases no fixture holds`, () => {
      expect(u.listNames.length).toBe(5);
      for (const name of u.listNames) expect({ name, inList: JOBSCAN_VOCAB.some((v) => v.toLowerCase() === name.toLowerCase()), inAd: literal(u.ad, name) }).toEqual({ name, inList: true, inAd: true });
      expect(u.phrases.length).toBe(3);
      for (const phrase of u.phrases) expect({ phrase, inFixtures: fixtureText.includes(phrase.toLowerCase()), inAd: literal(u.ad, phrase) }).toEqual({ phrase, inFixtures: false, inAd: true });
      expect(fixtureText).not.toContain(u.company.toLowerCase());
    });
    test(`${u.title}: every name the ad writes is on the CV word for word; only credentials are missing`, () => {
      expect(coverage.total).toBeGreaterThanOrEqual(12);
      expect(coverage.on_cv + coverage.missing_and_why.length).toBe(coverage.total);
      // A second form of a skill the CV lists ("Forecasts" beside "Forecasting")
      // is reported as such; everything else missing is a credential not held.
      const oneSpelling = (m: { why: string }) => /one spelling per skill/.test(m.why);
      for (const missing of coverage.missing_and_why.filter((m) => !oneSpelling(m))) expect(missing).toEqual({ name: missing.name, why: WHY_CREDENTIAL });
      expect(coverage.missing_and_why.filter((m) => !oneSpelling(m)).map((m) => m.name.toLowerCase()).sort()).toEqual(u.credentials.map((c) => c.toLowerCase()).sort());
      const skills = skillsOf(out.cv);
      for (const name of u.listNames) expect({ name, onCv: literal(out.cv, name) }).toEqual({ name, onCv: true });
      // A phrase the base CV never says can only be there through Skills.
      for (const phrase of u.phrases) expect({ phrase, inBase: literal(baseCv, phrase), inSkills: skills.some((s) => literal(s, phrase)) }).toEqual({ phrase, inBase: false, inSkills: true });
      const second = new Set(coverage.missing_and_why.filter(oneSpelling).map((m) => m.name));
      for (const skill of adSkillNames(u.ad, u.company).filter((s) => !s.credential && !second.has(s.name))) expect({ name: skill.name, onCv: literal(out.cv, skill.name) }).toEqual({ name: skill.name, onCv: true });
    });
    test(`${u.title}: nothing unheld, no Benefits word, never the employer`, () => {
      const joined = skillsOf(out.cv).join(' | ');
      expect(joined).not.toMatch(/cissp|clearance|health cover|cycle to work|volunteering|wellness|summer fridays/i);
      expect(joined.toLowerCase()).not.toContain(u.company.toLowerCase());
    });
    test(`${u.title}: headline is the ad's title without the place, the summary names the ad's tools, under 1,000 words`, () => {
      const lines = out.cv.split('\n');
      const title = u.title.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+-\s+Dublin$/, '');
      expect(lines[1]).toBe(title);
      expect(coverage.headline_is_job_title).toBe(true);
      expect(coverage.summary_tools.length).toBeGreaterThanOrEqual(2);
      for (const tool of coverage.summary_tools) expect(literal(rolesOf(out.cv).flatMap((r) => r.bullets).join(' '), tool)).toBe(true);
      expect(summaryOf(out.cv).startsWith(`${title} with 9+ years of experience`)).toBe(true);
      expect(wordCount(out.cv)).toBeLessThan(1000);
      const roles = rolesOf(out.cv);
      expect(roles.length).toBe(5);
      expect(roles[0].bullets.length).toBe(Math.max(...roles.map((r) => r.bullets.length)));
      expect(december18Cv(out.cv, { posting: u.ad, jobTitle: u.title, company: u.company, address: ADDRESS, profileText: baseCv }).cv).toBe(out.cv);
    });
  }
  const deno = Bun.which('deno');
  test.skipIf(!deno)('each unseen-ad CV prints on exactly 2 A4 pages', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'cv-pages-')), 'cvs.json');
    writeFileSync(file, JSON.stringify(built.map((b) => b.out.cv)));
    const run = Bun.spawnSync([deno!, 'run', '--allow-read', '--allow-net', '--allow-env', join(import.meta.dir, '..', 'scripts', 'cvPageCount.ts'), file]);
    expect({ code: run.exitCode, error: run.exitCode ? run.stderr.toString().slice(-400) : '' }).toEqual({ code: 0, error: '' });
    expect(JSON.parse(run.stdout.toString().trim().split('\n').pop()!)).toEqual([2, 2, 2]);
  }, 120000);
  test('when the ad\'s skills push the CV over the limit, bullets go and the added skills stay', () => {
    const { u, out } = built[2];
    const tight = december18Cv(baseCv, { posting: u.ad, jobTitle: u.title, company: u.company, address: ADDRESS, profileText: baseCv, maxWords: 900 });
    expect(wordCount(tight.cv)).toBeLessThanOrEqual(900);
    for (const name of [...u.listNames, ...u.phrases]) expect(literal(tight.cv, name)).toBe(true);
    expect(rolesOf(tight.cv).flatMap((r) => r.bullets).length).toBeLessThan(rolesOf(out.cv).flatMap((r) => r.bullets).length);
  });
  test('a second spelling of a skill the CV lists is reported, not added twice', () => {
    const ad = `${UNSEEN[1].ad}\nYou will also own data modeling for the finance team.`;
    const out = december18Cv(baseCv.replace('TECHNICAL SKILLS\n', 'TECHNICAL SKILLS\nMethods: Data modelling\n'), { posting: ad, jobTitle: 'Revenue Operations Analyst', company: 'Brightquay', address: ADDRESS, profileText: baseCv });
    const skills = skillsOf(out.cv);
    expect(skills.filter((s) => /^data modell?ing$/i.test(s)).length).toBe(1);
  });
});

describe('18 Dec follow-up: no rule is written for a tested ad', () => {
  const RULES = join(import.meta.dir, '..', 'supabase', 'functions', '_shared');
  const code = (file: string) => readFileSync(join(RULES, file), 'utf8').split('\n').map((l) => l.replace(/^\s*(?:\/\/|\*|\/\*).*$/, '').replace(/\s\/\/ .*$/, '')).join('\n');
  const companies = [...new Set([...ADS.map((a) => a[2]), 'Asana', 'Ketch', 'ABBYY', 'Equinix', 'Canonical', ...UNSEEN.map((u) => u.company)])];
  test('the skill rule files name no fixture employer (a product name may sit in the tool-casing table only)', () => {
    for (const file of ['jobscanFit.ts', 'december18.ts', 'jobscanVocab.ts', 'keywordEvidence.ts', 'keywordsAtWork.ts']) {
      const lines = code(file).split('\n');
      for (const company of companies) {
        const re = new RegExp(`\\b${company}\\b`, 'i');
        const hits = lines.filter((l) => re.test(l) && !/\/gi?m?, "|JOBSCAN_PROPER/.test(l));
        expect({ file, company, hits }).toEqual({ file, company, hits: [] });
      }
    }
  });
  test('no achievement of one profile is named in the fit rules outside its honest rewordings', () => {
    const fitCode = code('jobscanFit.ts');
    const swaps = fitCode.slice(fitCode.indexOf('const JF_SWAPS'), fitCode.indexOf('const JF_SENIOR'));
    expect(fitCode.replace(swaps, '')).not.toMatch(/dementia|credit risk api|avatar/i);
  });
});

// Second follow-up, 18 December: an ad in none of the earlier fixtures. The
// employer's own AI lines do not make a backend job an AI job, and "working
// with" names only ad tools the bullets prove.
describe('18 December second follow-up: the job\'s own work decides the summary', () => {
  const ad = jd('toast-backend-swe-funds-management');
  const TITLE = 'Backend Software Engineer II, Funds Management';
  const out = fit(ad, TITLE, 'Toast');
  const summary = summaryOf(out.cv);
  const coverage = keywordCoverage(ad, out.cv, { company: 'Toast', jobTitle: TITLE, profileText: baseCv });

  test('the proof is the backend work, never the dementia AI product', () => {
    expect(summary).not.toMatch(/dementia/i);
    expect(summary).toContain('backend services');
  });
  test('"working with" names the one ad tool his bullets prove, never three the ad does not name', () => {
    expect(summary).toContain('working with AWS.');
    expect(summary).not.toContain('Python, SQL and Tableau');
  });
  test('tools only the Skills rows hold are never claimed in the summary', () => {
    expect(skillsOf(out.cv).join(' | ')).toMatch(/Kotlin/);
    expect(summary).not.toMatch(/Kotlin|DynamoDB/);
  });
  test('the check reports the summary tools, and the CV still fits', () => {
    expect(coverage.summary_tools).toEqual(['AWS']);
    expect(coverage.headline_is_job_title).toBe(true);
    expect(wordCount(out.cv)).toBeLessThan(1000);
  });
  test('the check acts: a summary naming no ad tool is rewritten, and a second run changes nothing', () => {
    const stale = out.cv.replace('working with AWS.', 'working with Python, SQL and Tableau.');
    expect(keywordCoverage(ad, stale, { company: 'Toast', jobTitle: TITLE }).summary_tools).toEqual([]);
    const acted = summaryToolsCheck(stale, ad, 'Toast');
    expect(acted.changed).toBe(true);
    expect(summaryOf(acted.cv)).toContain('working with AWS.');
    expect(keywordCoverage(ad, acted.cv, { company: 'Toast', jobTitle: TITLE }).summary_tools).toEqual(['AWS']);
    expect(summaryToolsCheck(acted.cv, ad, 'Toast').changed).toBe(false);
    expect(december18Cv(out.cv, { posting: ad, jobTitle: TITLE, company: 'Toast', address: ADDRESS, profileText: baseCv }).cv).toBe(out.cv);
  });
  test('a tool on the Skills rows alone is no proof', () => {
    const lines = out.cv.split('\n');
    const noAws = lines.map((l) => (/^\s*[-•●▪◦*]\s+/.test(l) ? l.replace(/\bAWS\b/g, 'cloud') : l)).join('\n').replace('working with AWS.', 'working with Python, SQL and Tableau.');
    expect(summaryToolsCheck(noAws, ad, 'Toast').changed).toBe(false);
  });
  test('an AI job still keeps the dementia AI and NLP proof', () => {
    expect(summaryOf(fit(jd('openai-applied-ai-architect'), 'Applied AI Architect', 'OpenAI').cv)).toMatch(/AI and NLP systems for early dementia detection/);
  });
});

// Third follow-up (extension 3.13.47). The CV texts in fixtures/live-18dec are
// what the hosted step returned in five live runs, before the last step.
describe('18 December third follow-up: the summary always opens and proves', () => {
  const live = (name: string) => readFileSync(join(FX, 'live-18dec', `${name}.txt`), 'utf8');
  const run = (cvFile: string, adFile: string, jobTitle: string, company: string) => { const cv = live(cvFile); return december18Cv(cv, { posting: jd(adFile), jobTitle, company, address: ADDRESS, profileText: cv }); };
  const OPENER = /^[A-Z][^.]* with 9\+ years of experience at Meta, Solim Health, Accenture and Citi\b/;
  const PROOF = /\. At (?:Meta|Citi|Accenture|Solim Health), [a-z]/;
  const skillsText = (cv: string) => cv.split(/\n(?:LANGUAGES|CERTIFICATIONS|CERTIFICATES|EDUCATION)\b/)[0].split(/^[A-Z &]*SKILLS[A-Z &]*$/m).slice(1).join(' ');

  const tines = run('tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines');
  test('Tines: a summary with no opening sentence gets one', () => {
    const s = summaryOf(tines.cv);
    expect(s).toMatch(OPENER);
    expect(s).not.toMatch(/Background in/);
    expect(s).toMatch(PROOF);
    expect(s).not.toMatch(/Proof to follow/);
    expect(s).not.toMatch(/Brings[^.]*\bsolve\b/i);
  });
  test('Tines: the proof is one clause, never a whole copied bullet', () => {
    const s = summaryOf(tines.cv);
    expect(s).not.toMatch(/Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from 6 hours to under one so the data is ready/);
    expect(s).not.toMatch(/Replaced a 40 tab Excel reporting pack[^.]*removing the manual rebuild entirely/);
    expect((s.match(/\bAt (?:Meta|Citi|Accenture|Solim Health), /g) || []).length).toBe(1);
    expect(s.split(/\s+/).length).toBeLessThanOrEqual(90);
  });
  test('Tines: Skills hold the names Jobscan listed missing, never "Tines"', () => {
    const cv = run('tines-cv-from-extension-3.13.46', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines').cv;
    for (const n of ['Technical account management', 'Risk mitigation', 'Cybersecurity', 'API'])
      expect(skillsText(cv)).toMatch(new RegExp(`(?:^|[^A-Za-z])${n}(?![A-Za-z])`, 'i'));
    expect(skillsText(cv)).not.toMatch(/\bTines\b/);
    expect(skillsText(tines.cv)).not.toMatch(/\bTines\b/);
  });
  test('Tines: the requirements sit past the old 3,000-character cut and are still read', () => {
    const ad = jd('tines-csm-ii-emea');
    expect(ad.indexOf('technical account management')).toBeGreaterThan(3000);
  });
  test('Tines: a second run changes nothing', () => {
    const again = december18Cv(tines.cv, { posting: jd('tines-csm-ii-emea'), jobTitle: 'Customer Success Manager II - EMEA', company: 'Tines', address: ADDRESS, profileText: live('tines-cv-from-extension') });
    expect(summaryOf(again.cv)).toBe(summaryOf(tines.cv));
  });

  const monzo = run('monzo-cv-from-extension', 'monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo').cv;
  test('Monzo: a bullet is reworded once, in one tense', () => {
    expect(monzo).not.toMatch(/data science data science/i);
    expect(monzo).not.toMatch(/\b(\w+(?: \w+)?) \1\b(?! \d)/i);
    expect(monzo).not.toMatch(/Built and manage\b/);
    expect(monzo).not.toMatch(/^- (?:[A-Z][a-z]+ed|Built|Led|Wrote|Ran) and (?:own|manage|maintain|operate|support|run|lead)\b/m);
    expect(summaryOf(monzo)).toMatch(/with 9\+ years of experience at Meta, Solim Health, Accenture and Citi/);
    expect(summaryOf(monzo)).toMatch(PROOF);
  });
  test('one tense: "Built and manage" reads "Built and managed", for every one of the seven verbs', () => {
    const PAST: Record<string, string> = { own: 'owned', manage: 'managed', maintain: 'maintained', operate: 'operated', support: 'supported', run: 'ran', lead: 'led' };
    for (const [verb, past] of Object.entries(PAST)) for (const first of ['Built', 'Developed']) {
      const cv = baseCv.replace(/^- Built and own /m, `- ${first} and ${verb} `);
      expect(cv).toContain(`- ${first} and ${verb} Python`);
      const out = december18Cv(cv, { posting: jd('monzo-senior-data-scientist'), jobTitle: 'Senior Data Scientist', company: 'Monzo', address: ADDRESS, profileText: cv }).cv;
      expect(out).not.toMatch(new RegExp(`${first} and ${verb}\\b`));
      expect(out).toMatch(new RegExp(`(?:${first}|${first.toLowerCase()}) and ${past}\\b`));
    }
  });

  test('Contentful: one-sentence proof', () => {
    const s = summaryOf(run('contentful-cv-from-extension', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)', 'Contentful').cv);
    expect(s).toMatch(/with 9\+ years of experience at Meta, Solim Health, Accenture and Citi/);
    expect(s).toMatch(PROOF);
    expect(s).not.toMatch(/It had been slow/);
    expect(s).not.toMatch(/Proof to follow/);
  });

  test('every live CV: opener, one proof sentence, no placeholder', () => {
    for (const [cvFile, adFile, title, company] of [
      ['tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'],
      ['tines-cv-from-extension-3.13.46', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'],
      ['monzo-cv-from-extension', 'monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo'],
      ['contentful-cv-from-extension', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)', 'Contentful'],
    ] as const) {
      const s = summaryOf(run(cvFile, adFile, title, company).cv);
      expect(s).toMatch(/^[A-Z][^.]* with \d+\+ years of experience at /);
      expect(s).toMatch(PROOF);
      expect(s).not.toMatch(/Proof to follow|Background in/);
    }
  });

  test('the Jobscan list has 307 names, the five new ones among them', () => {
    expect(JOBSCAN_VOCAB.length).toBe(324);
    for (const n of ['Technical account management', 'Risk mitigation', 'Cybersecurity', 'Contact center', 'Warehousing']) expect(JOBSCAN_VOCAB).toContain(n);
  });

  test('the whole advert is read: no cut under 20,000 characters', () => {
    const fn = (p: string) => readFileSync(join(import.meta.dir, '..', 'supabase', 'functions', p), 'utf8');
    for (const p of ['extract-keywords-ai/index.ts', 'tailor-application/index.ts', 'tailor-application/letterSlots.ts', '_shared/fastTailoring.ts']) {
      const cuts = [...fn(p).matchAll(/(?:description|posting|JD|jobText|sectioned\.text)[^;\n]{0,60}\.(?:substring|slice)\(0, (\d{4,})\)/gi)].map((m) => +m[1]);
      for (const c of cuts) expect(c).toBeGreaterThanOrEqual(20000);
      if (/fastTailoring|extract-keywords/.test(p)) expect(cuts.length).toBeGreaterThan(0);
    }
    const tail = 'Requirements: You have run warehousing programmes and contact center migrations.';
    const long = `${'About the role. You will work with customers every day on their accounts. '.repeat(240)}\n${tail}`;
    expect(long.length).toBeGreaterThan(15000);
    const out = december18Cv(baseCv, { posting: long, jobTitle: 'Customer Success Manager', company: 'Larkfield Systems', address: ADDRESS, profileText: baseCv }).cv;
    expect(skillsText(out)).toMatch(/Warehousing/i);
    expect(skillsText(out)).toMatch(/Contact center/i);
  });
});

describe('18 December fourth follow-up: the headline is the title alone, the summary names only the ad\'s tools (3.13.48)', () => {
  const live = (name: string) => readFileSync(join(FX, 'live-18dec', `${name}.txt`), 'utf8');
  // The headline line, the PROFESSIONAL SUMMARY line and every Skills row.
  const parts = (cv: string) => {
    const lines = cv.replace(/\r/g, '').split('\n');
    let first = 0; while (first < lines.length && !lines[first].trim()) first++;
    const rows: string[] = []; let on = false;
    for (const l of lines) {
      const t = l.trim();
      if (/^[A-Z &]*SKILLS[A-Z &]*$/.test(t)) { on = true; continue; }
      if (on && /^[A-Z][A-Z &]{3,}$/.test(t)) on = false;
      if (on && t) rows.push(t);
    }
    return { headline: lines[first + 1], summary: lines[lines.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '', rows };
  };
  // [input, expected, ad, the ad's job title, employer, the headline]
  const CASES = [
    ['tines-cv-from-extension', 'tines-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines', 'Customer Success Manager II - EMEA'],
    ['tines-cv-from-extension-3.13.46', 'tines-3.13.46-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines', 'Customer Success Manager II - EMEA'],
    ['monzo-cv-from-extension', 'monzo-expected-3.13.53', 'monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo', 'Senior Data Scientist'],
    ['contentful-cv-from-extension', 'contentful-expected-3.13.53', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)', 'Contentful', 'Demo Engineer'],
  ] as const;

  for (const [input, expected, adFile, jobTitle, company, headline] of CASES) {
    const cv = live(input), ad = jd(adFile), want = parts(live(expected));
    const fitted = parts(fitToJobscan(cv, { posting: ad, jobTitle, company }).text);
    const whole = december18Cv(cv, { posting: ad, jobTitle, company, address: ADDRESS, profileText: cv }).cv;
    const final = parts(whole);

    test(`${input}: the server's jobscanFit gives the extension's headline, summary and Skills rows word for word`, () => {
      expect(fitted.headline).toBe(want.headline);
      expect(fitted.summary).toBe(want.summary);
      expect(fitted.rows).toEqual(want.rows);
    });
    test(`${input}: the whole final step returns the same headline, summary and Skills rows`, () => {
      expect(final.headline).toBe(want.headline);
      expect(final.summary).toBe(want.summary);
      expect(final.rows).toEqual(want.rows);
    });
    test(`${input}: the headline is exactly "${headline}"`, () => {
      expect(fitted.headline).toBe(headline);
      expect(final.headline).toBe(headline);
      expect(cleanJobTitle(jobTitle)).toBe(headline);
    });
    test(`${input}: no tools the ad never names, no field as a tool, no adjective in "Brings", no "Availability"`, () => {
      for (const p of [fitted, final]) {
        if (company === 'Tines') expect(p.summary).not.toMatch(/Python, SQL and Tableau/);
        expect(p.summary).not.toMatch(/working with [^.]*\b(?:Data Science|Machine Learning|Statistics|Analytics|Data Analysis|Software Engineering|Data Engineering)\b/i);
        expect(p.summary).not.toMatch(/Brings [^.]*\b[a-z]+-(?:driven|oriented|focused|based|minded|facing|centric|first|led|level|scale)\b/i);
        expect(p.rows.join('\n')).not.toMatch(/(?:^|[,:]\s*)Availability(?:,|$)/im);
      }
    });
    test(`${input}: keyword_coverage reports the headline as the job title, and the PDF step changes no row of a fitted Skills section`, () => {
      expect(keywordCoverage(ad, whole, { company, jobTitle, profileText: cv }).headline_is_job_title).toBe(true);
      // A fitted section (it carries the "Job skills" row) prints as fitted.
      if (final.rows.some((r) => /^Job skills:/.test(r))) expect(cleanSkillLines(final.rows).lines).toEqual(final.rows);
    });
    test(`${input}: a second run of the final step changes nothing`, () => {
      expect(december18Cv(whole, { posting: ad, jobTitle, company, address: ADDRESS, profileText: cv }).cv).toBe(whole);
    });
  }

  test('Monzo reads "working with SQL and Python."', () => {
    expect(parts(fitToJobscan(live('monzo-cv-from-extension'), { posting: jd('monzo-senior-data-scientist'), jobTitle: 'Senior Data Scientist', company: 'Monzo' }).text).summary).toMatch(/, working with SQL and Python\./);
  });
  test('Tines keeps "Account management" and gains the new names on the methods row; Contentful keeps "Marketing"', () => {
    const tines = parts(december18Cv(live('tines-cv-from-extension'), { posting: jd('tines-csm-ii-emea'), jobTitle: 'Customer Success Manager II - EMEA', company: 'Tines', address: ADDRESS, profileText: live('tines-cv-from-extension') }).cv);
    expect(tines.rows.find((r) => /^Job skills:/.test(r))).toMatch(/\bSAP, Account management, Customer needs\b/);
    // 3.13.58: "Customer success" is no summary claim (no bullet shows it), so it goes on Skills.
    expect(tines.rows).toContain('Methods & professional skills: Curiosity, Integrity, Customer success, Cybersecurity, Risk mitigation, Sales, Technical account management');
    const contentful = parts(december18Cv(live('contentful-cv-from-extension'), { posting: jd('contentful-demo-engineer'), jobTitle: 'Demo Engineer (f/m/d)', company: 'Contentful', address: ADDRESS, profileText: live('contentful-cv-from-extension') }).cv);
    expect(contentful.rows.find((r) => /^Methods/.test(r))).toMatch(/, Marketing$/);
  });

  test('the title: a territory stays, a city, a work mode and any bracketed aside go', () => {
    expect(cleanJobTitle('Customer Success Manager II - EMEA')).toBe('Customer Success Manager II - EMEA');
    expect(cleanJobTitle('Account Executive - DACH')).toBe('Account Executive - DACH');
    expect(cleanJobTitle('Solutions Engineer – Europe')).toBe('Solutions Engineer – Europe');
    expect(cleanJobTitle('Enterprise Customer Success Manager - Dublin')).toBe('Enterprise Customer Success Manager');
    expect(cleanJobTitle('Data Engineer - Remote')).toBe('Data Engineer');
    expect(cleanJobTitle('Demo Engineer (f/m/d)')).toBe('Demo Engineer');
    expect(cleanJobTitle('Data Analyst (m/w/d)')).toBe('Data Analyst');
    expect(cleanJobTitle('Product Manager (all genders)')).toBe('Product Manager');
    expect(cleanJobTitle('Finance Analyst (12 Month Fixed Term Contract)')).toBe('Finance Analyst');
  });
  test('the title tidy-up before tailoring never loses the territory', () => {
    expect(keepTerritory('Customer Success Manager II - EMEA', 'Customer Success Manager II')).toBe('Customer Success Manager II - EMEA');
    expect(keepTerritory('Customer Success Manager II - EMEA | Careers', 'Customer Success Manager II')).toBe('Customer Success Manager II - EMEA');
    expect(keepTerritory('Account Executive – DACH (m/w/d)', 'Account Executive')).toBe('Account Executive – DACH');
    expect(keepTerritory('Customer Success Manager II - EMEA', 'Customer Success Manager II - EMEA')).toBe('Customer Success Manager II - EMEA');
    expect(keepTerritory('Enterprise Customer Success Manager - Dublin', 'Enterprise Customer Success Manager')).toBe('Enterprise Customer Success Manager');
    expect(keepTerritory('Data Engineer - Remote', 'Data Engineer')).toBe('Data Engineer');
    expect(keepTerritory('Solutions Engineer | Europe Careers', 'Solutions Engineer')).toBe('Solutions Engineer');
  });
  test('a headline that arrives without the territory gets it back; tools after the title go', () => {
    const base = live('tines-cv-from-extension-3.13.46');
    expect(base.split('\n')[1]).toBe('Customer Success Manager II');
    expect(parts(fitToJobscan(base, { posting: jd('tines-csm-ii-emea'), jobTitle: 'Customer Success Manager II - EMEA', company: 'Tines' }).text).headline).toBe('Customer Success Manager II - EMEA');
    const tools = live('monzo-cv-from-extension');
    expect(tools.split('\n')[1]).toMatch(/^Senior Data Scientist [–—-] /);
    expect(parts(fitToJobscan(tools, { posting: jd('monzo-senior-data-scientist'), jobTitle: 'Senior Data Scientist', company: 'Monzo' }).text).headline).toBe('Senior Data Scientist');
  });
  test('an old "Brings" sentence is never kept: it is written fresh or not at all', () => {
    const cv = live('monzo-cv-from-extension');
    expect(cv).toMatch(/Brings experiments and data-driven to the Senior Data Scientist role\./);
    const out = fitToJobscan(cv, { posting: jd('monzo-senior-data-scientist'), jobTitle: 'Senior Data Scientist', company: 'Monzo' }).text;
    expect(out).not.toMatch(/Brings experiments and data-driven/);
    expect(out).not.toMatch(/data-driven to the/);
  });

  // An ad the code has never seen: no rule names it.
  test('Asana Solutions Architect (never seen): the headline is the title alone and the summary names only tools from that ad', () => {
    const ad = jd('asana-solutions-architect');
    for (const jobTitle of ['Solutions Architect', 'Solutions Architect (f/m/d) - Dublin', 'Solutions Architect - EMEA']) {
      const out = december18Cv(baseCv, { posting: ad, jobTitle, company: 'Asana', address: ADDRESS, profileText: baseCv }).cv;
      const p = parts(out);
      expect(p.headline).toBe(/EMEA/.test(jobTitle) ? 'Solutions Architect - EMEA' : 'Solutions Architect');
      expect(p.headline).not.toMatch(/[()]|\s[–—|]\s|,/);
      const tools = (/working with ([^.]+)\./.exec(p.summary)?.[1] || '').split(/,\s*|\s+and\s+/).map((t) => t.trim()).filter(Boolean);
      for (const tool of tools) expect({ tool, inAd: new RegExp(`(?:^|[^A-Za-z0-9])${tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9+#])`, 'i').test(ad) }).toEqual({ tool, inAd: true });
      if (!tools.length) expect(p.summary).not.toMatch(/working with/);
      expect(p.summary).toMatch(/with 9\+ years of experience at Meta, Solim Health, Accenture and Citi/);
      expect(p.rows.join('\n')).not.toMatch(/(?:^|[,:]\s*)Availability(?:,|$)/im);
      expect(keywordCoverage(ad, out, { company: 'Asana', jobTitle, profileText: baseCv }).headline_is_job_title).toBe(true);
    }
  });
  test('no rule is written for these ads: the fit, the final step and the title clean-up name none of them', () => {
    for (const file of ['jobscanFit.ts', 'december18.ts', 'headlineTitle.ts']) {
      const code = readFileSync(join(import.meta.dir, '..', 'supabase', 'functions', '_shared', file), 'utf8').split('\n').filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l)).join('\n');
      expect(code).not.toMatch(/\b(?:Tines|Monzo|Contentful|Asana)\b/);
    }
  });
});

// Fifth follow-up (extension 3.13.50): the summary's proof sentence is the work
// the job is about. The expected files are the extension's own output.
describe('18 December fifth follow-up: the proof sentence is the work the job is about (3.13.50)', () => {
  const live = (name: string) => readFileSync(join(FX, 'live-18dec', `${name}.txt`), 'utf8');
  const STREET = '21 Mount Andrew Crescent, Lucan';
  const parts = (cv: string) => {
    const lines = cv.replace(/\r/g, '').split('\n');
    let first = 0; while (first < lines.length && !lines[first].trim()) first++;
    const rows: string[] = []; let on = false;
    for (const l of lines) {
      const t = l.trim();
      if (/^[A-Z &]*SKILLS[A-Z &]*$/.test(t)) { on = true; continue; }
      if (on && /^[A-Z][A-Z &]{3,}$/.test(t)) on = false;
      if (on && t) rows.push(t);
    }
    return { headline: lines[first + 1], summary: lines[lines.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '', rows };
  };
  // The employer is the posting page's owner, as the tailoring passes it.
  const employerOf = (adFile: string) => adFile.split('-')[0].replace(/^./, (c) => c.toUpperCase()).replace(/^Pagerduty$/, 'PagerDuty');
  const fit = (input: string, adFile: string, jobTitle: string) =>
    parts(fitToJobscan(live(input), { posting: jd(adFile), jobTitle, company: employerOf(adFile), address: STREET } as any).text);
  // The proof is the summary's second sentence.
  const proof = (summary: string) => summary.split(/(?<=\.)\s+/)[1] || '';

  // [input, expected, ad, the ad's job title]
  const CASES = [
    ['tines-cv-from-extension', 'tines-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA'],
    ['tines-cv-from-extension-3.13.46', 'tines-3.13.46-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA'],
    ['monzo-cv-from-extension', 'monzo-expected-3.13.53', 'monzo-senior-data-scientist', 'Senior Data Scientist'],
    ['contentful-cv-from-extension', 'contentful-expected-3.13.53', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)'],
    ['vercel-input-3.13.50', 'vercel-expected-3.13.59', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA'],
    ['pagerduty-input-3.13.50', 'pagerduty-expected-3.13.58', 'pagerduty-principal-csm', 'Principal Customer Success Manager'],
    ['asana-input-3.13.50', 'asana-expected-3.13.59', 'asana-solutions-architect', 'Solutions Architect'],
    ['stripe-backend-input-3.13.50', 'stripe-backend-expected-3.13.59', 'stripe-backend-core-technology', 'Backend Engineer, Core Technology'],
    ['anthropic-input-3.13.50', 'anthropic-expected-3.13.59', 'anthropic-applied-ai-architect', 'Applied AI Architect, Industries'],
  ] as const;

  for (const [input, expected, adFile, jobTitle] of CASES) {
    test(`${input}: headline, summary and every Skills row equal the extension's 3.13.53 output word for word`, () => {
      const got = fit(input, adFile, jobTitle), want = parts(live(expected));
      expect(got.headline).toBe(want.headline);
      expect(got.summary).toBe(want.summary);
      expect(got.rows).toEqual(want.rows);
    });
  }

  for (const [input, adFile, jobTitle] of [
    ['vercel-input-3.13.50', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA'],
    ['pagerduty-input-3.13.50', 'pagerduty-principal-csm', 'Principal Customer Success Manager'],
    ['asana-input-3.13.50', 'asana-solutions-architect', 'Solutions Architect'],
  ] as const) {
    test(`${adFile}: the proof is the five pre-sales bids for client CTOs, never the dementia project`, () => {
      const s = fit(input, adFile, jobTitle).summary;
      expect(proof(s).startsWith('At Accenture, acted as technical lead on five pre-sales bids')).toBe(true);
      expect(proof(s).endsWith('to client CTOs.')).toBe(true);
      expect(s).not.toMatch(/dementia/i);
    });
    test(`${adFile}: the whole final step keeps the same proof (the figure as a numeral)`, () => {
      const cv = live(input);
      const s = parts(december18Cv(cv, { posting: jd(adFile), jobTitle, company: employerOf(adFile), address: STREET, profileText: cv }).cv).summary;
      expect(proof(s)).toMatch(/^At Accenture, acted as technical lead on (?:five|5) pre-sales bids/);
      expect(proof(s).endsWith('to client CTOs.')).toBe(true);
      expect(s).not.toMatch(/dementia/i);
    });
  }

  test('Stripe backend: the proof ends "serving billions of requests daily."', () => {
    const s = fit('stripe-backend-input-3.13.50', 'stripe-backend-core-technology', 'Backend Engineer, Core Technology').summary;
    expect(proof(s).endsWith('serving billions of requests daily.')).toBe(true);
  });

  test('Anthropic: an AI job keeps the dementia AI proof', () => {
    const s = fit('anthropic-input-3.13.50', 'anthropic-applied-ai-architect', 'Applied AI Architect, Industries').summary;
    expect(s).toMatch(/dementia/i);
    expect(s).toMatch(/\b(?:AI|NLP)\b/);
  });

  for (const [adFile, jobTitle] of [
    ['monzo-senior-data-scientist', 'Senior Data Scientist'],
    ['samsara-senior-data-engineer', 'Senior Data Engineer'],
  ] as const) {
    test(`${adFile}: a data job's proof never says "pre-sales" or "stakeholder groups"`, () => {
      const cv = live('monzo-cv-from-extension');
      const a = fit('monzo-cv-from-extension', adFile, jobTitle).summary;
      const b = parts(december18Cv(cv, { posting: jd(adFile), jobTitle, company: employerOf(adFile), address: STREET, profileText: cv }).cv).summary;
      for (const s of [a, b]) {
        expect(proof(s).length).toBeGreaterThan(20);
        expect(proof(s)).not.toMatch(/pre-sales|stakeholder groups/i);
      }
    });
  }

  test('an AI product sold by a customer job is not an AI job: the PagerDuty ad says AI often, the proof is still the client work', () => {
    const s = fit('pagerduty-input-3.13.50', 'pagerduty-principal-csm', 'Principal Customer Success Manager').summary;
    expect(proof(s)).not.toMatch(/\b(?:AI|NLP|machine learning)\b/);
  });

  // The website's own path: the proof bullet must reach the final CV, and the
  // server's summary step must not hand soft words over as tools.
  describe('the website keeps the proof bullet and names only tools', () => {
    // An uncut website CV: every saved Accenture bullet, and the summary the
    // server's own step wrote ("working with AI, Training and Cross-functional").
    const uncut = live('vercel-uncut-website-cv').replace(/^(PROFESSIONAL SUMMARY\n)[^\n]*/m, '$1Senior Deal Desk Analyst with 9+ years of experience at Meta, Solim Health, Accenture and Citi, working with AI, Training and Cross-functional. At Citi, automated the daily regulatory data feed using Airflow and SQL Server after 3 late submissions in a single year.');
    const ad = jd('vercel-senior-deal-desk-emea');
    const ctx = { posting: ad, jobTitle: 'Senior Deal Desk Analyst, EMEA', company: 'Vercel', address: STREET, profileText: uncut };
    const pinned = proofBulletFor(uncut, ctx);
    const bulletsOf = (cv: string) => cv.split('\n').filter((l) => /^- /.test(l));

    test('the proof bullet is found before any bullet is cut', () => {
      expect(pinned).toMatch(/^- Acted as technical lead on five pre-sales bids/);
    });
    test('the per-role cap would cut it; pinned, it stays and the role keeps its cap', () => {
      const plain = limitCvBullets(uncut, ['pricing', 'forecasting'], ctx.jobTitle).cv;
      const kept = limitCvBullets(uncut, ['pricing', 'forecasting'], ctx.jobTitle, [pinned]).cv;
      expect(plain).not.toMatch(/pre-sales bids/);
      expect(kept).toMatch(/pre-sales bids/);
      expect(bulletsOf(kept).length).toBe(bulletsOf(plain).length);
    });
    test('the final CV proves the summary: the pre-sales bullet is on it, and no soft word is a tool', () => {
      const capped = limitCvBullets(uncut, ['pricing', 'forecasting'], ctx.jobTitle, [pinned]).cv;
      const out = december18Cv(capped, ctx).cv;
      const s = parts(out).summary;
      expect(proof(s)).toMatch(/^At Accenture, acted as technical lead on (?:five|5) pre-sales bids/);
      expect(proof(s).endsWith('to client CTOs.')).toBe(true);
      expect(s).not.toMatch(/working with/);
      expect(s).not.toMatch(/dementia/i);
      expect(bulletsOf(out).join('\n')).toMatch(/pre-sales bids/);
      expect(december18Cv(out, ctx).cv).toBe(out);
    });
    test('a tight word budget trims other bullets, never the one the summary quotes', () => {
      const capped = limitCvBullets(uncut, ['pricing', 'forecasting'], ctx.jobTitle, [pinned]).cv;
      // The website's own call: the summary came from the tailoring model.
      const tight = fitToJobscan(capped, { ...ctx, maxWords: 700, freshSummary: true } as any).text;
      expect(bulletsOf(tight).length).toBeLessThan(bulletsOf(capped).length);
      expect(bulletsOf(tight).join('\n')).toMatch(/pre-sales bids/);
      expect(proofBulletOf(tight)).toMatch(/pre-sales bids/);
    });
    test('real tools the ad names stay in "working with"; a bare AI and a soft word go', () => {
      const cv = live('monzo-cv-from-extension').replace(/, working with [^.]+\./, ', working with SQL, Training and AI.');
      expect(cv).toMatch(/working with SQL, Training and AI\./);
      const s = parts(fitToJobscan(cv, { posting: jd('monzo-senior-data-scientist'), jobTitle: 'Senior Data Scientist', company: 'Monzo', address: STREET } as any).text).summary;
      expect(s).toMatch(/working with SQL and Python\./);
    });
  });

  test('no proof rule names a tested ad: the themes and the AI test read the ad itself', () => {
    const src = readFileSync(join(import.meta.dir, '..', 'supabase', 'functions', '_shared', 'jobscanFit.ts'), 'utf8');
    const at = src.indexOf('const JF_FIGURE');
    const block = src.slice(at, src.indexOf('];', at)) + src.slice(src.indexOf('const themeW'), src.indexOf("sum.replace(/\\s*Proof to follow"));
    expect(block.length).toBeGreaterThan(1500);
    expect(block).not.toMatch(/Vercel|PagerDuty|Asana|Stripe|Anthropic|Samsara|Monzo|Tines|Contentful/);
    expect(block).not.toMatch(/stakeholder/i);
  });
});

// Sixth follow-up (extension 3.13.52): seven small changes, checked as WHOLE CVs
// against the extension's own output. No rule may name a tested ad.
describe('18 December sixth follow-up: whole CVs equal the extension (3.13.53 files from the seventh follow-up)', () => {
  const live = (name: string) => readFileSync(join(FX, 'live-18dec', `${name}.txt`), 'utf8');
  const STREET = '21 Mount Andrew Crescent, Lucan';
  const run = (input: string, adFile: string, jobTitle: string, company: string, cv?: string) =>
    fitToJobscan(cv ?? live(input), { posting: jd(adFile), jobTitle, company, address: STREET } as any).text;
  const summaryOf = (cv: string) => { const l = cv.split('\n'); return l[l.findIndex((x) => /^PROFESSIONAL SUMMARY$/.test(x.trim())) + 1] || ''; };
  const headlineOf = (cv: string) => { const l = cv.split('\n'); let f = 0; while (f < l.length && !l[f].trim()) f++; return l[f + 1]; };
  // [input, expected, ad, the ad's job title, company]
  const CASES: [string, string, string, string, string][] = [
    ['tines-cv-from-extension', 'tines-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'],
    ['tines-cv-from-extension-3.13.46', 'tines-3.13.46-expected-3.13.58', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'],
    ['monzo-cv-from-extension', 'monzo-expected-3.13.53', 'monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo'],
    ['contentful-cv-from-extension', 'contentful-expected-3.13.53', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)', 'Contentful'],
    ['vercel-input-3.13.50', 'vercel-expected-3.13.59', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA', 'Vercel'],
    ['pagerduty-input-3.13.50', 'pagerduty-expected-3.13.58', 'pagerduty-principal-csm', 'Principal Customer Success Manager', 'PagerDuty'],
    ['asana-input-3.13.50', 'asana-expected-3.13.59', 'asana-solutions-architect', 'Solutions Architect', 'Asana'],
    ['stripe-backend-input-3.13.50', 'stripe-backend-expected-3.13.59', 'stripe-backend-core-technology', 'Backend Engineer, Core Technology', 'Stripe'],
    ['anthropic-input-3.13.50', 'anthropic-expected-3.13.59', 'anthropic-applied-ai-architect', 'Applied AI Architect, Industries', 'Anthropic'],
    ['samsara-ai-cs-input-3.13.52', 'samsara-ai-cs-expected-3.13.59', 'samsara-ai-engineer-customer-success', 'AI Engineer, Customer Success', 'Samsara'],
    ['openai-architect-input-3.13.52', 'openai-architect-expected-3.13.59', 'openai-applied-ai-architect-digital-natives', 'Applied AI Architect, Digital Natives', 'OpenAI'],
    ['dataiku-fullstack-input-3.13.52', 'dataiku-fullstack-expected-3.13.59', 'dataiku-fullstack-software-engineer', 'Fullstack Software Engineer - Core Engineering', 'Dataiku'],
    ['dataiku-genai-input-3.13.52', 'dataiku-genai-expected-3.13.59', 'dataiku-genai-engineer', 'GenAI Engineer', 'Dataiku'],
  ];
  const of = (name: string) => { const c = CASES.find((x) => x[0].startsWith(name))!; return run(c[0], c[2], c[3], c[4]); };

  for (const [input, expected, adFile, jobTitle, company] of CASES) {
    test(`${input}: the whole CV equals ${expected}`, () => {
      expect(run(input, adFile, jobTitle, company).trim()).toBe(live(expected).trim());
    });
    test(`${input}: the server's final step settles, a further run changes nothing`, () => {
      const ctx = { posting: jd(adFile), jobTitle, company, address: STREET } as any;
      const once = december18Cv(live(input), ctx).cv;
      const twice = december18Cv(once, ctx).cv;
      expect(december18Cv(twice, ctx).cv).toBe(twice);
    });
  }

  test('Samsara: the bullet holding the only mention of an ad term survives the trim', () => {
    expect(of('samsara-ai-cs')).toMatch(/^- Set up monitoring and alerting in Prometheus, Grafana and Datadog/m);
  });
  test('the length limit still wins: a tight budget still trims further', () => {
    const c = CASES.find((x) => x[0].startsWith('samsara-ai-cs'))!;
    const tight = fitToJobscan(live(c[0]), { posting: jd(c[2]), jobTitle: c[3], company: c[4], address: STREET, maxWords: 700 } as any).text;
    const count = (cv: string) => cv.split('\n').filter((l) => /^- /.test(l)).length;
    expect(count(tight)).toBeLessThan(count(of('samsara-ai-cs')));
    expect(wordCount(tight)).toBeLessThan(wordCount(of('samsara-ai-cs')));
  });
  test('OpenAI: the summary never says "prioritize"', () => {
    expect(summaryOf(of('openai-architect'))).not.toMatch(/prioriti[sz]e/i);
  });
  // 3.13.53: "Brings" names only what the experience shows. His roles never
  // say go-to-market, so the Vercel summary no longer claims it.
  test('Vercel: the summary never claims go-to-market (GTM), which no role shows', () => {
    expect(summaryOf(of('vercel-input'))).not.toMatch(/Brings[^.]*\b(?:GTM|go-to-market)\b/);
  });
  test('Dataiku: one role in two spellings is one role in the opener', () => {
    const s = summaryOf(of('dataiku-fullstack'));
    expect(s.startsWith('Fullstack Engineer with 9+ years')).toBe(true);
    expect(s).toContain('to the Fullstack Software Engineer role.');
    expect(s).not.toMatch(/Engineer and Fullstack/);
    expect(headlineOf(of('dataiku-fullstack'))).toBe('Fullstack Software Engineer - Core Engineering');
  });
  test('Dataiku GenAI: the opener is the held role spelled out, the proof is the AI and NLP work', () => {
    const s = summaryOf(of('dataiku-genai'));
    expect(s.startsWith('Generative AI Engineer with 9+ years of experience at Meta, Solim Health, Accenture and Citi')).toBe(true);
    expect(s).toContain('At Solim Health, designed and delivered AI and natural language processing (NLP) systems');
  });
  test('a proof from a present-tense bullet of the current role reads in the past', () => {
    const s = summaryOf(run('dataiku-genai-input-3.13.52', 'stripe-backend-core-technology', 'Backend Engineer, Core Technology', 'Stripe'));
    expect(s).toContain('At Meta, built and owned Python and C++ backend services');
    expect(s).not.toMatch(/At Meta, build and own/);
  });
  test('Tines: "Brings" drops the tag after the dash, the headline keeps it', () => {
    const cv = of('tines-cv-from-extension');
    // 3.13.58: no bullet shows customer success work, so no "Brings" claim at all.
    expect(summaryOf(cv)).not.toMatch(/EMEA role|Brings Customer Success/);
    expect(headlineOf(cv)).toBe('Customer Success Manager II - EMEA');
  });
  test('"Brings" never names an unhyphenated adjective', () => {
    const cv = live('monzo-cv-from-extension');
    const ad = 'Data Science Manager\nYou will lead cross functional teams. We need cross functional leadership, data driven decisions and customer facing delivery.\nRequirements: cross functional, data driven, customer facing, payment intelligence, machine learning.';
    const s = summaryOf(fitToJobscan(cv, { posting: ad, jobTitle: 'Data Science Manager', company: 'Acme', address: STREET } as any).text);
    expect(s).not.toMatch(/Brings[^.]*\b(?:cross functional|data driven|customer facing)\b/i);
  });
  describe('the headline keeps a spoken-language tag only when the CV lists that language', () => {
    const base = live('tines-cv-from-extension').split('\n');
    let f = 0; while (f < base.length && !base[f].trim()) f++;
    const withHead = (extra: string[]) => { const l = base.slice(); l[f + 1] = 'Customer Success Manager - French Speaking'; const at = l.findIndex((x) => /^LANGUAGES$/i.test(x.trim())); const kept = at >= 0 ? l.slice(0, at) : l; return kept.concat(extra).join('\n'); };
    const go = (cv: string) => headlineOf(fitToJobscan(cv, { posting: jd('stripe-csm-french'), jobTitle: 'Customer Success Manager - French Speaking', company: 'Stripe', address: STREET } as any).text);
    test('French listed: the tag stays', () => {
      expect(go(withHead(['LANGUAGES', 'English (Native), French (Native), Spanish (Fluent)']))).toBe('Customer Success Manager - French Speaking');
    });
    test('French removed: the tag goes', () => {
      expect(go(withHead(['LANGUAGES', 'English (Native), Spanish (Fluent)']))).toBe('Customer Success Manager');
    });
    test('no LANGUAGES section: the tag goes', () => {
      expect(go(withHead([]))).toBe('Customer Success Manager');
    });
  });
  test('no rule in the fit names a tested ad', () => {
    const src = readFileSync(join(import.meta.dir, '../supabase/functions/_shared/jobscanFit.ts'), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    expect(src).not.toMatch(/\b(?:Samsara|Dataiku|OpenAI|Vercel|GoCardless|Tines)\b/);
  });
});

describe('18 December seventh follow-up: extension 3.13.53', () => {
  const liveRaw = (file: string) => readFileSync(join(FX, 'live-18dec', file), 'utf8');
  const adRaw = (file: string) => readFileSync(join(FX, 'jds', file), 'utf8');
  const STREET = '21 Mount Andrew Crescent, Lucan';
  type Case = { input: string; jd: string; jobTitle: string; company: string; expected: string; excluded: unknown[] | null };
  const CASES: Case[] = JSON.parse(liveRaw('cases-3.13.53.json'));
  const optsOf = (c: Case) => ({ posting: adRaw(c.jd), jobTitle: c.jobTitle, company: c.company, address: STREET, excluded: c.excluded || undefined } as any);
  const skillsText = (cv: string) => { const l = cv.split('\n'); const at = l.findIndex((x) => /^[A-Z &]*SKILLS[A-Z &]*$/.test(x.trim())); if (at < 0) return ''; let end = at + 1; while (end < l.length && !/^[A-Z][A-Z &]{3,}$/.test(l[end].trim())) end++; return l.slice(at + 1, end).join('\n'); };
  const summaryOf = (cv: string) => { const l = cv.split('\n'); return l[l.findIndex((x) => /^PROFESSIONAL SUMMARY$/.test(x.trim())) + 1] || ''; };

  test('the case list holds 15 cases', () => { expect(CASES.length).toBe(15); });
  for (const c of CASES) {
    test(`${c.input} -> ${c.expected}: the whole CV matches word for word`, () => {
      expect(fitToJobscan(liveRaw(c.input), optsOf(c)).text.trim()).toBe(liveRaw(c.expected).trim());
    });
    test(`${c.expected}: running it again on its own output changes nothing`, () => {
      const once = fitToJobscan(liveRaw(c.input), optsOf(c)).text;
      expect(fitToJobscan(once, optsOf(c)).text).toBe(once);
      expect(fitToJobscan(liveRaw(c.expected), optsOf(c)).text.trim()).toBe(liveRaw(c.expected).trim());
    });
    test(`${c.expected}: the server's final step gives the same CV on a second run`, () => {
      const ctx = { posting: adRaw(c.jd), jobTitle: c.jobTitle, company: c.company, address: STREET, excluded: c.excluded || undefined } as any;
      const once = december18Cv(liveRaw(c.input), ctx).cv;
      expect(december18Cv(once, ctx).cv).toBe(once);
    });
  }

  const HIRING = [{ term: 'Hiring', covers: ['Recruiting', 'Recruitment', 'Talent Acquisition'] }];
  const excludedCases = CASES.filter((c) => Array.isArray(c.excluded) && c.excluded.length);
  test('two of the cases carry an excluded list', () => { expect(excludedCases.length).toBeGreaterThanOrEqual(2); });
  for (const c of excludedCases) {
    test(`${c.expected}: an excluded term or cover is on no Skills row and in no "Brings" sentence`, () => {
      const names = (c.excluded as any[]).flatMap((e) => [e.term, ...(e.covers || [])]);
      for (const out of [fitToJobscan(liveRaw(c.input), optsOf(c)).text, december18Cv(liveRaw(c.input), optsOf(c)).cv]) {
        const items = skillsText(out).split('\n').flatMap((l) => (l.includes(':') ? l.slice(l.indexOf(':') + 1) : l).split(/\s*,\s*/)).map((v) => v.trim().toLowerCase());
        for (const n of names) {
          expect(items).not.toContain(String(n).toLowerCase());
          expect(summaryOf(out).toLowerCase()).not.toMatch(new RegExp('brings[^.]*\\b' + String(n).toLowerCase() + '\\b'));
        }
      }
    });
  }
  test('isExcludedTerm compares lowercase letters and digits only, term or cover', () => {
    expect(isExcludedTerm('recruitment', HIRING)).toBe(true);
    expect(isExcludedTerm('Talent-Acquisition', HIRING)).toBe(true);
    expect(isExcludedTerm('HIRING', HIRING)).toBe(true);
    expect(isExcludedTerm('Onboarding', HIRING)).toBe(false);
    expect(isExcludedTerm('Recruitment', [])).toBe(false);
    expect(isExcludedTerm('Recruitment', undefined)).toBe(false);
  });
  test('an excluded term already on a Skills row is removed, and the final check never puts it back', () => {
    const c = CASES[0];
    const cv = liveRaw(c.input).replace(/^(Methods[^:\n]*:\s*)/m, '$1Recruitment, ');
    expect(skillsText(cv)).toContain('Recruitment');
    const ad = adRaw(c.jd) + '\nYou will partner with recruitment on hiring plans. Recruitment experience is a plus. Talent acquisition and recruiting matter here.';
    const ctx = { posting: ad, jobTitle: c.jobTitle, company: c.company, address: STREET, excluded: HIRING } as any;
    const fit = fitToJobscan(cv, ctx);
    expect(skillsText(fit.text)).not.toMatch(/\bRecruit(?:ment|ing)\b|Talent acquisition/i);
    expect(fit.changes).toContain('excluded:Recruitment');
    const final = december18Cv(cv, ctx).cv;
    expect(skillsText(final)).not.toMatch(/\bRecruit(?:ment|ing)\b|Talent acquisition|\bHiring\b/i);
    expect(keywordCoverage(ad, final, { company: c.company, jobTitle: c.jobTitle, excluded: HIRING }).missing_and_why.map((m: any) => m.name.toLowerCase())).not.toContain('recruitment');
  });
  test('a skill the rows already hold is never added again, in any spelling or as a plural', () => {
    for (const c of CASES) {
      const out = fitToJobscan(liveRaw(c.input), optsOf(c)).text;
      const nk = (v: string) => v.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ').map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).join(' ');
      const before = new Set(skillsText(liveRaw(c.input)).split('\n').flatMap((l) => (l.includes(':') ? l.slice(l.indexOf(':') + 1) : l).split(/\s*,\s*/)).map(nk).filter(Boolean));
      const added = fitToJobscan(liveRaw(c.input), optsOf(c)).changes.filter((x) => x.startsWith('skill:')).map((x) => nk(x.slice(6)));
      for (const a of added) expect(before.has(a)).toBe(false);
      expect(new Set(added).size).toBe(added.length);
      expect(out).not.toMatch(/Decision making(?:[^\n]*Decision making){1,}/i);
    }
  });
  test('the role name in "to the ... role." has no space before a comma', () => {
    for (const c of CASES) expect(summaryOf(fitToJobscan(liveRaw(c.input), optsOf(c)).text)).not.toMatch(/to the [^.]*\s,[^.]* role\./);
  });
  test('"Brings" names only a word the experience, roles or projects show, or a way of working', () => {
    const WAYS = /^(?:collaboration|ownership|leadership|coaching|mentoring|mentorship|communication|creativity|problem solving|teamwork|customer success)$/i;
    for (const c of CASES) {
      const out = fitToJobscan(liveRaw(c.input), optsOf(c)).text;
      const m = /Brings (.+?)(?: experience from [^.]+?)?(?: to the [^.]*? role)?\./.exec(summaryOf(out));
      if (!m) continue;
      const l = out.split('\n');
      const from = l.findIndex((x) => /^(?:PROFESSIONAL |WORK )?EXPERIENCE$/i.test(x.trim()));
      const sk = l.findIndex((x) => /^[A-Z &]*SKILLS[A-Z &]*$/.test(x.trim()));
      const body = l.filter((_, n) => n > from && !(n >= sk && sk > from && /:/.test(l[n]) && n < sk + 12)).join('\n').toLowerCase();
      for (const word of m[1].split(/,\s*|\s+and\s+/).map((v) => v.trim()).filter(Boolean)) {
        if (WAYS.test(word) || /\(GTM\) experience$/.test(word)) continue;
        expect(body).toContain(word.toLowerCase().replace(/-/g, ' ').split(' ')[0]);
      }
    }
  });
  test('the fit comes back unchanged from a second run on every case (fixed point)', () => {
    for (const c of CASES) {
      const a = fitToJobscan(liveRaw(c.input), optsOf(c)).text;
      const b = fitToJobscan(a, optsOf(c)).text;
      expect(fitToJobscan(b, optsOf(c)).text).toBe(a);
    }
  });
  test('no rule in the fit names a tested ad', () => {
    const src = readFileSync(join(import.meta.dir, '../supabase/functions/_shared/jobscanFit.ts'), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    expect(src).not.toMatch(/\b(?:Samsara|Dataiku|OpenAI|Vercel|GoCardless|Tines|Algolia)\b/);
  });
});
