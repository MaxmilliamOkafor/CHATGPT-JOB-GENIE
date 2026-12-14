import { readFileSync } from 'fs';
import { describe, expect, test } from 'bun:test';
import { normaliseCvHeader } from '../supabase/functions/_shared/decemberRules';
import { jobCountry, letterRightToWorkSentence, onlyJobRightToWork } from '../supabase/functions/tailor-application/guards';
import {
  anEu, contactLink, figuresOf, groundLetter, isRemoteLocation, jobOutcomeUpdate, losesFigure, needsYouUpdate, requirementProof, sentenceIsGrounded,
} from '../supabase/functions/_shared/december14';
import { enforceBulletParity } from '../supabase/functions/_shared/extensionParity';
import { buildEvidenceLetter } from '../supabase/functions/_shared/coverLetter';
import { december11Prose } from '../supabase/functions/_shared/december11';
import { documentEnvelope } from '../supabase/functions/generate-pdf/fileDelivery';
import { contactRowSize } from '../supabase/functions/generate-pdf/templateRules';

// A copy of the base CV in a fixture; no profile row is read.
const base = JSON.parse(readFileSync('tests/fixtures/base-cv-11dec.json', 'utf8'));
const read = (path: string) => readFileSync(path, 'utf8');
const header = (jobLocation: string) => normaliseCvHeader('X\n\nPROFESSIONAL SUMMARY\nY', {
  candidateName: 'Maxmilliam Okafor', targetTitle: 'CX Engineer', city: 'Dublin', country: 'Ireland', jobLocation,
  phone: '+353 87 426 1508', email: 'maxokafordev@gmail.com', linkedin: 'https://www.linkedin.com/in/maxokafor/', rightToWork: 'EU citizen, no visa sponsorship needed',
}).split('\nPROFESSIONAL SUMMARY')[0];

describe('14 Dec header: remote jobs have no relocation', () => {
  for (const place of ['Remote - Europe', 'Remote, Bulgaria', 'Anywhere', 'Remote (EMEA)', 'Remote', 'Sofia, Bulgaria (Remote)']) {
    test(`"${place}" prints no "Relocating"`, () => {
      expect(isRemoteLocation(place)).toBe(true);
      expect(header(place)).not.toMatch(/Relocating/i);
      expect(header(place)).toContain('Dublin, Ireland');
    });
  }
  test('an on-site job in another city still relocates, and the home city never does', () => {
    expect(header('Sofia, Bulgaria')).toContain('Relocating to Sofia, Bulgaria');
    expect(header('Dublin, Ireland')).not.toMatch(/Relocating/i);
    // Elastic 8477762 gives only "Ireland": the home country is not a move.
    expect(header('Ireland')).not.toMatch(/Relocating/i);
    expect(header('Republic of Ireland')).not.toMatch(/Relocating/i);
    expect(header('Bulgaria')).toContain('Relocating to Bulgaria');
  });
  test('the LinkedIn link prints without https:// or www.', () => {
    expect(header('Sofia, Bulgaria')).toContain('linkedin.com/in/maxokafor');
    expect(header('Sofia, Bulgaria')).not.toMatch(/https?:|www\./);
    expect(contactLink('https://www.linkedin.com/in/maxokafor/')).toBe('linkedin.com/in/maxokafor');
  });
});

describe('14 Dec country matching', () => {
  const cases: Array<[string, string | null]> = [
    ['Belfast, Northern Ireland', 'united kingdom'], ['Northern Ireland', 'united kingdom'], ['Belfast', 'united kingdom'],
    ['Dublin, Ireland', 'ireland'], ['Sofia, BG', 'bulgaria'], ['Bucharest, RO', 'romania'], ['Reykjavik, Iceland', 'iceland'],
    ['Brussels, BE', 'belgium'], ['Oslo, NO', 'norway'], ['Plovdiv, BG', 'bulgaria'], ['Cluj, RO', 'romania'],
    ['Berlin, DE', 'germany'], ['Wilmington, DE', 'united states'], ['Valletta, MT', 'malta'], ['Billings, MT', 'united states'],
    ['Tbilisi, Georgia', 'georgia'], ['Atlanta, Georgia', 'united states'], ['Remote - Europe', null], ['Anywhere', null],
    ['Athens, Greece', 'greece'], ['Zagreb', 'croatia'], ['Budapest', 'hungary'], ['Bratislava', 'slovakia'], ['Ljubljana', 'slovenia'],
    ['Tallinn', 'estonia'], ['Riga', 'latvia'], ['Vilnius', 'lithuania'], ['Luxembourg', 'luxembourg'], ['Valletta', 'malta'],
    ['Nicosia', 'cyprus'], ['Belgrade', 'serbia'], ['Kyiv', 'ukraine'], ['Sarajevo', 'bosnia and herzegovina'], ['Skopje', 'north macedonia'],
    ['Tirana', 'albania'], ['Chisinau', 'moldova'], ['Podgorica', 'montenegro'], ['Yerevan', 'armenia'], ['Vaduz', 'liechtenstein'], ['Monaco', 'monaco'],
    ['Serbia', 'serbia'], ['Ukraine', 'ukraine'], ['Moldova', 'moldova'], ['Montenegro', 'montenegro'], ['Armenia', 'armenia'],
  ];
  for (const [place, country] of cases) test(`${place} is ${country}`, () => expect(jobCountry(place)).toBe(country));
});

describe('14 Dec letter right to work', () => {
  test('London, UK with an EU citizen profile: no EU sentence and no Belgium', () => {
    expect(letterRightToWorkSentence('EU Citizen', ['IE'], 'London, UK')).toBe('');
    expect(letterRightToWorkSentence('French', [], 'London, United Kingdom')).toBe('');
    const leftover = 'Dear Acme team,\n\nAt Meta, I build backend services in Python. As a EU citizen, I have the right to work in Belgium without visa sponsorship.\n\nSincerely,\nMax';
    const out = onlyJobRightToWork(leftover, letterRightToWorkSentence('EU Citizen', ['IE'], 'London, UK'));
    expect(out.text).not.toMatch(/Belgium|EU citizen|right to work/i);
    expect(out.text).toContain('At Meta, I build backend services in Python.');
    expect(out.removed).toHaveLength(1);
  });
  test('Irish and British citizens keep the UK sentence', () => {
    expect(letterRightToWorkSentence('Irish', [], 'Belfast, Northern Ireland')).toBe('As an Irish citizen, I have the right to work in the UK.');
  });
  test('Sofia names Bulgaria', () => {
    const sentence = letterRightToWorkSentence('EU Citizen', ['IE'], 'Sofia, BG');
    expect(sentence).toContain('right to work in Bulgaria');
    const out = onlyJobRightToWork(`Dear Acme team,\n\nAt Meta, I build services. I have the right to work in Belgium without visa sponsorship. ${sentence}\n\nSincerely,\nMax`, sentence);
    expect(out.text).toContain('right to work in Bulgaria');
    expect(out.text).not.toContain('Belgium');
    expect(onlyJobRightToWork(out.text, sentence).text).toBe(out.text);
  });
  test('Remote - Europe has no single country: the right is stated across the EU, or not at all', () => {
    expect(letterRightToWorkSentence('Irish', [], 'Remote - Europe')).toBe('I have the right to work across the EU without visa sponsorship.');
    expect(letterRightToWorkSentence('Canadian', [], 'Remote - Europe')).toBe('');
    expect(letterRightToWorkSentence('Irish', [], 'Anywhere')).toBe('');
  });
  test('"an EU" and "an EEA", never "a EU"', () => {
    expect(anEu('As a EU citizen in a EEA country, a European')).toBe('As an EU citizen in an EEA country, a European');
    for (const place of ['Sofia, BG', 'Berlin, Germany', 'Remote - Europe']) expect(letterRightToWorkSentence('EU Citizen', [], place)).not.toMatch(/\ba (?:EU|EEA)\b/);
    // The last wording pass (11 Dec a/an by sound) keeps it: EU starts with a vowel sound.
    expect(december11Prose('As an EU citizen, I have the right to work in Hungary. As a EU citizen in a UK team with a URL.')).toBe('As an EU citizen, I have the right to work in Hungary. As an EU citizen in a UK team with a URL.');
  });
});

describe('14 Dec needs you is saved, never applied', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const pdf = `JVBERi0x${'A'.repeat(1200)}`;
  test('an incomplete job is saved as needs_you with its reason and time', () => {
    const held = jobOutcomeUpdate({ complete: false, incompleteReason: 'The cover letter PDF was not created.' }, now);
    expect(held.applied).toBe(false);
    expect(held.update).toEqual({ status: 'needs_you', needs_you_reason: 'The cover letter PDF was not created.', needs_you_at: '2026-12-14T10:00:00.000Z' });
    expect(JSON.stringify(held.update)).not.toContain('applied');
    expect(needsYouUpdate('', now).needs_you_reason).toBe('Tailoring did not finish.');
  });
  test('complete: true without both PDFs is still needs_you', () => {
    const out = jobOutcomeUpdate({ complete: true, tailoredResume: 'x'.repeat(300), tailoredCoverLetter: 'word '.repeat(150), resumePdf: pdf, coverLetterPdf: null }, now);
    expect(out.applied).toBe(false);
    expect(out.update.status).toBe('needs_you');
  });
  test('only a complete job with both PDFs is applied, and its reason is cleared', () => {
    const out = jobOutcomeUpdate({ complete: true, tailoredResume: 'x'.repeat(300), tailoredCoverLetter: 'word '.repeat(150), resumePdf: pdf, coverLetterPdf: pdf }, now);
    expect(out).toEqual({ applied: true, update: { status: 'applied', applied_at: '2026-12-14T10:00:00.000Z', needs_you_reason: null, needs_you_at: null } });
  });
  test('background-apply saves the held job on its own row and never marks it applied', () => {
    const src = read('supabase/functions/background-apply/index.ts');
    expect(src).toMatch(/const saved = needsYouUpdate\(reason\);\s+const \{ error: holdError \} = await supabase\.from\("jobs"\)\.update\(saved\)\.eq\("id", job\.id\)\.eq\("user_id", userId\)/);
    expect(src).toContain('if (!outcome.applied) return hold(outcome.update.needs_you_reason);');
    expect(src.match(/status: "applied"/g)).toHaveLength(1); // the application row of a complete job only
  });
});

describe('14 Dec a reworded bullet keeps every figure', () => {
  const role = { company: 'Accenture', title: 'Solutions Architect', bullets: ['Led a UK retail client\'s move to AWS microservices on EKS, delivering 47 services in 11 months and cutting release time by 35%.', 'Authored Terraform modules and Helm charts reused by 6 delivery teams.'] };
  const cv = (bullets: string[]) => ['PROFESSIONAL EXPERIENCE', 'Accenture', 'Solutions Architect', 'Apr 2021 - Jul 2022', ...bullets.map((b) => `- ${b}`), '', 'EDUCATION', 'MSc'].join('\n');
  test('figures are read in one form', () => {
    expect(figuresOf('cut costs by 35 percent, saved £1,200 and 3.5 hours across 47 services on S3 and EC2')).toEqual(['35%', '£1200', '3.5', '47']);
    expect(losesFigure('delivering 47 services in 11 months', 'delivering 47 services in under a year')).toBe(true);
    expect(losesFigure('cutting release time by 35%', 'cutting release time by 35 percent')).toBe(false);
  });
  test('a rewrite that loses a figure is replaced by the base bullet', () => {
    const out = enforceBulletParity(cv(['Led a UK retail client\'s move to AWS microservices on EKS, delivering many services quickly and cutting release time by 35%.', role.bullets[1]]), [role]);
    expect(out.cv).toContain(`- ${role.bullets[0]}`);
    expect(out.reverted).toBe(1);
  });
  test('a rewrite that keeps every figure stays', () => {
    const reworded = 'Led the move of a UK retail client to AWS microservices on EKS, shipping 47 services in 11 months and cutting release time by 35%.';
    const out = enforceBulletParity(cv([reworded, role.bullets[1]]), [role]);
    expect(out.cv).toContain(`- ${reworded}`);
    expect(out.reverted).toBe(0);
  });
});

describe('14 Dec every letter sentence names the posting or the CV', () => {
  const ctx = { company: 'Ketch', role: 'CX Engineer', postingTerms: ['Python', 'APIs', 'backend'], roles: base.roles };
  const metaBullet = String(base.roles[0].bullets[0]).replace(/[.]$/, '');
  const body = (extra: string) => `Dear Ketch team,\n\nI am applying for the CX Engineer role at Ketch because it centres on Python and APIs. ${extra}\n\nAt Meta, I ${metaBullet.charAt(0).toLowerCase()}${metaBullet.slice(1)}.\n\nSincerely,\n\nMaxmilliam Okafor`;
  test('generic lines are dropped', () => {
    const out = groundLetter(body('I am excited about the opportunity to contribute to your team. These examples show how my saved work history relates to the responsibilities described in this posting.'), ctx, 0);
    expect(out.letter).not.toMatch(/excited|contribute to your team|saved work history/);
    expect(out.dropped).toHaveLength(2);
    expect(out.letter).toContain('I am applying for the CX Engineer role at Ketch');
    expect(out.letter).toContain('Sincerely,');
    expect(groundLetter(out.letter, ctx, 0).letter).toBe(out.letter);
  });
  test('a sentence that names nothing from the posting or the CV is not grounded', () => {
    expect(sentenceIsGrounded('I enjoy solving hard problems with great people.', ctx)).toBe(false);
    expect(sentenceIsGrounded('At Accenture, I led the move to microservices.', ctx)).toBe(true);
    expect(sentenceIsGrounded('I would welcome the opportunity to discuss how I can contribute.', ctx)).toBe(true);
  });
  test('"the role also calls for backend, which I have used at Meta" names the work and its result, or is left out', () => {
    const weak = 'The role also calls for backend, which I have used at Meta.';
    const letter = `Dear Ketch team,\n\nI am applying for the CX Engineer role at Ketch because it centres on Python and APIs. ${weak}\n\nSincerely,\n\nMaxmilliam Okafor`;
    const out = groundLetter(letter, ctx, 0);
    expect(out.letter).not.toContain(weak);
    expect(out.strengthened).toBe(1);
    expect(out.letter).toContain(requirementProof('backend', base.roles));
    expect(requirementProof('backend', base.roles)).toMatch(/^At Meta, I build and own backend services/);
    const none = groundLetter(letter.replace('backend', 'quantum computing'), { ...ctx, postingTerms: [] }, 0);
    expect(none.letter).not.toMatch(/quantum computing/);
  });
  test('a short evidence letter gains saved work, never the generic line', () => {
    const letter = buildEvidenceLetter({ role: 'CX Engineer', company: 'Ketch', candidateName: 'Maxmilliam Okafor', posting: 'What you will do\nBuild Python APIs and backend integrations for customers.', requirements: ['Python', 'APIs'], roles: base.roles.slice(0, 2), profileText: JSON.stringify(base.roles) });
    expect(letter).not.toMatch(/saved work history|These examples show/);
    expect(letter.split(/\n{2,}/).length).toBeLessThanOrEqual(7);
  });
});

describe('14 Dec PDF only and one contact line', () => {
  test('generate-pdf builds and returns no Word file', () => {
    const src = read('supabase/functions/generate-pdf/index.ts');
    expect(src).not.toMatch(/npm:docx|buildResumeDocxBytes|buildCoverLetterDocxBytes|docxBytes|base64Docx/);
    expect(Object.keys(documentEnvelope('JVBERi0xLjQ=', 'CV'))).toEqual(['pdf', 'fileName']);
  });
  test('tailor-application returns no DOCX field', () => {
    const src = read('supabase/functions/tailor-application/index.ts');
    expect(src).not.toMatch(/resumeDocx|coverLetterDocx|docxFileName/);
  });
  test('the website offers no Word export', () => {
    expect(read('src/lib/documentExport.ts')).not.toMatch(/generateDocx|downloadBase64Docx|wordprocessingml/);
  });
  test('the contact row tightens before it wraps', () => {
    const rowAt = (size: number) => 620 * (size / 9);
    expect(contactRowSize(rowAt, 566)).toBe(8.2);
    expect(contactRowSize(() => 500, 566)).toBe(9);
    expect(contactRowSize(() => 900, 566)).toBeNull();
  });
});
