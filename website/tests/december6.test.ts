import { describe, expect, test } from 'bun:test';
import { coreRequirements, fallbackKeywords, postingInput, restorePostingLines } from '../supabase/functions/_shared/postingText';
import { toolsFirstSkills, uniqueSummaryTools, employerBrand, educationWording, limitCvBullets } from '../supabase/functions/_shared/decemberRules';
import { oracleJob, oraclePosting } from '../supabase/functions/_shared/oracleRecruiting';
import { profileAnswer } from '../supabase/functions/_shared/applicationAnswers';
import { oneNetworkRetry } from '../supabase/functions/_shared/fastTailoring';
import { verificationCode, verificationSince, senderMatches } from '../supabase/functions/_shared/verificationMail';
import { buildMemoryPayload, matchAnswer } from '../src/lib/screeningAnswers';
import equinixPosting from './fixtures/equinixJR165024.json';

describe('6 December posting requirements', () => {
  const equinix = 'Equinix JR-165024 The roleOur team builds backend services. Core Skills and Qualifications Java, distributed systems, APIs, CI/CD and MongoDB. About You Experience with Kubernetes and AWS. Benefits Paid leave and cookie preferences.';
  test('flattened Equinix text yields literal tools and never soft skills alone', () => {
    const result = fallbackKeywords(equinix);
    expect(result.source).toBe('fallback');
    for (const tool of ['Java', 'APIs', 'CI/CD', 'MongoDB', 'Kubernetes', 'AWS']) expect(result.all).toContain(tool);
  });
  test('actual Equinix JR-165024 retains technical pre-sales methods without inventing tools', () => {
    const result = fallbackKeywords(equinixPosting.description);
    expect(result.source).toBe('fallback');
    expect(result.all).toContain('RFI/P/Q');
    expect(result.all).toContain('technical solution design');
    expect(result.all).not.toContain('Java');
    expect(result.all).not.toContain('communication');
  });
  test('repairs real joins but not MongoDB', () => { expect(restorePostingLines('roleOur MongoDB')).toBe('role\nOur MongoDB'); });
  test('rejects privacy/cookie-only pages', () => { expect(postingInput('Cookie Policy Accept all cookies. OneTrust manages your personal data and recruitment database.').noticeOnly).toBe(true); });
  test('mandatory skills stop at the next heading', () => { expect(coreRequirements('Core Skills and Qualifications Java and APIs. Benefits Pension.')).not.toContain('Pension'); });
  test('Copilot does not request bare GitHub', () => { expect(fallbackKeywords('Requirements: GitHub Copilot and Java.').all).not.toContain('GitHub'); });
});
describe('6 December documents', () => {
  test('all tools precede methods and practice words are absent', () => {
    const output = toolsFirstSkills('TECHNICAL SKILLS\nMethods: Agile, roadmap, governance, audit, Scrum\nCloud: AWS, Terraform\nProgramming: Python, API design\nEDUCATION');
    expect(output.indexOf('Python')).toBeLessThan(output.indexOf('Agile'));
    for (const term of ['roadmap', 'governance', 'audit']) expect(output).not.toContain(term);
  });
  test('each summary tool is named once', () => { expect(uniqueSummaryTools('Java and Python. Built Java APIs using Python.').match(/Java/g)?.length).toBe(1); });
  test('brand names are not legal entities', () => { expect(employerBrand('MIR McKesson Cork Limited')).toBe('McKesson'); expect(employerBrand('- Genesys')).toBe('Genesys'); });
  test('degrees keep the profile abbreviation style unless the posting requests the level', () => {
    expect(educationWording('EDUCATION\nMSc Computer Science')).toBe('EDUCATION\nMSc Computer Science');
    expect(educationWording('EDUCATION\nMSc Artificial Intelligence\nBSc Computer Science', "A master's degree is required")).toBe('EDUCATION\nMaster of Science (MSc) in Artificial Intelligence\nBachelor of Science (BSc) in Computer Science');
  });
  test('five newest-role bullets but sole evidence never goes', () => {
    const cv = 'PROFESSIONAL EXPERIENCE\nMeta\nEngineer\n01-2023 - Present\n' + Array.from({length: 7}, (_, i) => `- Built service ${i}${i === 6 ? ' in Java' : ''}.`).join('\n') + '\nTECHNICAL SKILLS';
    const result = limitCvBullets(cv, ['Java']).cv;
    expect(result.match(/^- /gm)?.length).toBe(5); expect(result).toContain('in Java');
  });
});
const profile = { first_name: 'Ada', email: 'ada@example.test', zip_code: 'K78 Y940', citizenship: 'Nigerian', country: 'Ireland', work_authorized_countries: ['Ireland'], education: [{ end_year: '2021' }], race_ethnicity: 'Black or African American', professional_experience: [{ company: 'Meta', endDate: 'Present', bullets: ['Built software services.'] }] };
const answer = (label: string, options?: string[], country = 'Ireland') => profileAnswer({ id: 'q', label, options }, profile, { company: 'Dell', country, now: new Date('2026-12-06') });
describe('honest application answers', () => {
  test('on-site hiring personnel is about current employer', () => { expect(answer("Are Dell personnel on site at your employer's facilities?")).toBe('No'); });
  test('2021 graduate is not a recent graduate', () => { expect(answer('Recent graduate less than 2 years since latest degree?')).toBe('No'); });
  test('restrictive employer agreements default to No', () => { expect(answer('An agreement with your previous employer that might restrict your ability to work for us?')).toBe('No'); });
  test('export control compares citizenship and residence', () => { expect(answer('Citizen or resident of Cuba, Iran, North Korea, Syria, Crimea?')).toBe('No'); });
  test('named auditor is compared with actual history', () => { expect(answer('Are you an employee of Ernst & Young?')).toBe('No'); });
  test('country-specific authorisation is not a generic flag', () => { expect(answer('Legally authorised to work in the United States?')).toBe('No'); expect(answer('Legally authorised to work in Ireland?')).toBe('Yes'); });
  test('sponsorship polarity is respected', () => { expect(answer('Do you require sponsorship in the United States?')).toBe('Yes'); });
  test('tax residence uses home country', () => { expect(answer('Tax resident in Ireland?')).toBe('Yes'); });
  test('future applications are retained', () => { expect(answer('Keep my application for future roles?')).toBe('Yes'); });
  test('verification consent matches exactly', () => { expect(answer('Screenshot or verification consent?', ['I Agree', 'I Disagree'])).toBe('I Agree'); });
  test('preferred contact is Email', () => { expect(answer('Preferred contact method?', ['Email', 'Phone'])).toBe('Email'); });
  test('job opportunity marketing is never selected', () => { expect(answer('Updates about new job opportunities?', ['Yes', 'No'])).toBe('No'); });
  // 18 Dec seventh follow-up: race, ethnicity and Hispanic/Latino are always declined.
  test('race is declined although the profile says Black or African American', () => {
    expect(profile.race_ethnicity).toBe('Black or African American');
    expect(answer('Race', ['Asian', 'Black or African American', 'White', 'Decline to self-identify'])).toBe('Decline to self-identify');
    expect(answer('What is your ethnicity?', ['African (Ireland)', 'I do not wish to answer'])).toBe('I do not wish to answer');
    expect(answer('Are you Hispanic/Latino?', ['Yes', 'No', 'Prefer not to say'])).toBe('Prefer not to say');
    expect(answer('Race / Ethnicity', ['Black or African American', 'I prefer not to say'])).toBe('I prefer not to say');
    expect(answer('Ethnic origin', ['Black', "I don't wish to answer"])).toBe("I don't wish to answer");
  });
  test('race with no decline option is left unanswered, and gender stays his own', () => {
    expect(answer('Ethnicity', ['African (Ireland)', 'African (United States)'])).toBeNull();
    expect(answer('Race')).toBeNull();
    expect(profileAnswer({ id: 'g', label: 'Gender', options: ['Male', 'Female', 'Decline to self-identify'] }, { ...profile, gender: 'Male' }, { company: 'Dell', country: 'Ireland' })).toBe('Male');
  });
  test('Non EU is not EU or another country citizen', () => { expect(answer('Citizenship status', ['EU Citizen', 'Non EU Citizen', 'EU Citizen (Ireland)'])).toBe('Non EU Citizen'); });
  test('contact fields use profile and never learned answers', () => {
    expect(answer('Eircode / postcode')).toBe('K78 Y940');
    const saved = [{ question: 'Eircode / postcode', answer: 'D04 XY12', confirmed_at: '2026-12-06T00:00:00Z' }];
    expect(matchAnswer(saved[0].question, saved).kind).toBe('none');
    expect(buildMemoryPayload(saved).application_answers).toEqual({});
  });
  test('unknown questions remain unanswered', () => { expect(answer('GPA?')).toBeNull(); });
  test('passport possession is not its number', () => { expect(answer('Passport number')).toBeNull(); });
});
describe('Oracle employer-domain feeds', () => {
  test('Dell application paths normalise to the same job', () => {
    const url = 'https://enterpriseplatform.dell.com/hcmUI/CandidateExperience/en/sites/CX_1/job/297469';
    expect(oracleJob(url + '/apply/email')?.url).toBe(url);
    expect(oracleJob(url)?.feedUrl).toContain('recruitingCEJobRequisitionDetails');
  });
  test('company comes from corporate text, never the host', () => { expect(oraclePosting({ items: [{ Title: 'Engineer', CorporateDescriptionStr: '<p>Who We Are</p><p>Dell Technologies is a unique family of businesses.</p>', ExternalDescriptionStr: 'Java services', PrimaryLocation: 'Ireland' }] })?.company).toBe('Dell Technologies'); });
  test('private destinations are rejected', () => { expect(oracleJob('https://127.0.0.1/hcmUI/CandidateExperience/en/sites/CX/job/1')).toBeNull(); });
});
describe('bounded transport and private verification mail', () => {
  test('one immediate retry on a network failure', async () => { let n = 0; expect(await oneNetworkRetry(async () => { if (++n === 1) throw new TypeError('network'); return n; })).toBe(2); });
  test('timeout never retries', async () => { let n = 0; await expect(oneNetworkRetry(async () => { n++; throw new DOMException('timeout', 'TimeoutError'); })).rejects.toThrow(); expect(n).toBe(1); });
  test('mail is bounded to fifteen minutes', () => { const now = Date.parse('2026-12-06T21:00:00Z'); expect(verificationSince('2026-12-06T19:00:00Z', now)).toBe(now - 900000); });
  test('only a labelled six-digit verification code is extracted', () => { expect(verificationCode('Your verification code is 123456.')).toBe('123456'); expect(verificationCode('Order 123456 has shipped.')).toBeNull(); });
  test('sender hints match the address, not a forged display name', () => { expect(senderMatches('Oracle <spam@example.test>', 'oracle')).toBe(false); });
});