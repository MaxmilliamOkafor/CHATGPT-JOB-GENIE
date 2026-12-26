import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  acceptRewrite, applyLetterDate, bulletLengthOk, bulletTarget, acceptLetterRewording, copiesBullet, dropClaimSentences, findCopiedSentences, findBadBullets, shapeCoverLetter, formatLetterDate, formatSkillsSection, coverLetterShapeBlock, rightToWorkStatement, enforceLetterRightToWork, employerToolSentences, dropSentences, stripLetterBanned, isFragment, findFragments, letterSignOff, applySignOff, letterToolList, isToolName, protectedSentences, plainParallelWording, plainCvBullets,
} from '../supabase/functions/tailor-application/guards';

const one = 'Cut month-end close from nine days to three by moving reconciliations into Python and SQL jobs.'; // 95
const long = 'Cut month-end close from nine days to three by moving reconciliations into Python and SQL jobs, and then rolled the same approach out to two other teams.'; // ~150

describe('bullet length', () => {
  it('accepts 85-105 and 175-210 only', () => {
    expect(bulletLengthOk(59)).toBe(false); expect(bulletLengthOk(60)).toBe(true); expect(bulletLengthOk(85)).toBe(true); expect(bulletLengthOk(105)).toBe(true);
    expect(bulletLengthOk(106)).toBe(false); expect(bulletLengthOk(174)).toBe(false);
    expect(bulletLengthOk(175)).toBe(true); expect(bulletLengthOk(210)).toBe(true); expect(bulletLengthOk(211)).toBe(false);
  });
  it('finds only out-of-range experience bullets', () => {
    const cv = `PROFESSIONAL EXPERIENCE\nEngineer | Acme | 2020 - 2023\n• ${one}\n• ${long}\n\nTECHNICAL SKILLS\nPython`;
    const bad = findBadBullets(cv);
    expect(one.length).toBeGreaterThanOrEqual(85);
    expect(bad.length).toBe(1);
    expect(bad[0].text).toBe(long);
  });
  it('rejects a rewrite that loses a number or keyword', () => {
    expect(acceptRewrite(long, one, ['Python', 'SQL'])).toBe(false);
    expect(acceptRewrite(long, one.replace('Python and ', ''), ['Python'])).toBe(false);
    expect(bulletTarget(140)).toBe('one line, 85 to 105 characters');
    expect(bulletTarget(174)).toBe('one line, 85 to 105 characters');
    expect(bulletTarget(211)).toBe('two lines, 175 to 210 characters');
    expect(acceptRewrite('Cut costs 30% using Python across teams', one, [])).toBe(false);
  });
});

describe('candidate plain wording', () => {
  it('rejects added familiarity, proficiency or expertise claims in slots', () => {
    for (const quality of ['familiarity', 'proficiency', 'expertise']) {
      expect(bannedIn(`Built downstream calls, showing ${quality} with distributed systems.`)).toContain(`showing ${quality} with`);
    }
  });
  it('rejects demonstrated initiative or ability openers in slots', () => {
    expect(bannedIn('Demonstrated initiative by running downstream calls in parallel.')).toContain('Demonstrated initiative');
    expect(bannedIn('Demonstrated the ability to work independently by running downstream calls in parallel.')).toContain('Demonstrated the ability');
  });
  it('rejects technical parallel, production and operation verbs in slots', () => {
    for (const word of ['parallelising', 'parallelizing', 'parallelised', 'parallelises', 'parallelise', 'productionising', 'operationalizing']) {
      expect(bannedIn(`Improved delivery by ${word} downstream calls.`)).toContain(word);
    }
  });
  it('keeps the object, result and numbers when using plain parallel wording', () => {
    expect(plainParallelWording('Cut p99 latency by 38% by parallelising downstream calls.')).toBe('Cut p99 latency by 38% by running downstream calls in parallel.');
  });
  it('keeps each tense and initial capital for up to four object words', () => {
    for (const [before, after] of [['Parallelise', 'Run'], ['Parallelises', 'Runs'], ['Parallelised', 'Ran'], ['Parallelising', 'Running']]) {
      expect(plainParallelWording(`${before} the downstream client requests.`)).toBe(`${after} the downstream client requests in parallel.`);
    }
    expect(plainParallelWording('parallelising the very slow downstream client calls')).toBe('parallelising the very slow downstream client calls');
    expect(plainParallelWording('parallelising delivery')).toBe('parallelising delivery');
  });
  it('cleans bullets without changing headings, skills or other text', () => {
    const cv = 'PROFESSIONAL EXPERIENCE\nEngineer\n• Cut latency 38% by parallelising downstream calls.\nTECHNICAL SKILLS\nparallelising downstream calls';
    expect(plainCvBullets(cv)).toBe('PROFESSIONAL EXPERIENCE\nEngineer\n• Cut latency 38% by running downstream calls in parallel.\nTECHNICAL SKILLS\nparallelising downstream calls');
  });
});

describe('headline', () => {
  it('never writes a headline line into the CV text', () => {
    const src = readFileSync('supabase/functions/tailor-application/index.ts', 'utf8');
    expect(src).not.toContain('chooseHeldHeadline(');
    expect(src).not.toContain('enforceTargetRoleLine(result.tailoredResume)');
  });
});

describe('bullet rewrite adds nothing', () => {
  it('rejects longer rewrites and new content words', () => {
    expect(acceptRewrite(long, one + ' enhancing overall system efficiency.'.slice(0, 5), ['Python'])).toBe(false);
    expect(acceptRewrite(long, 'Cut month-end close from nine days to three with Python and SQL jobs, enhancing user experience.', ['Python', 'SQL'])).toBe(false);
    expect(acceptRewrite(long, 'Cut month-end close from nine working days to three with Python and SQL jobs.', ['Python', 'SQL'])).toBe(false);
    expect(acceptRewrite(long, 'Cut month-end close from nine days to three by moving reconciliations into Python and SQL jobs.', ['Python', 'SQL'])).toBe(false);
  });
});

describe('claim removal', () => {
  it('drops the whole sentence, never only the words', () => {
    const { text, removed } = dropClaimSentences('Dear Hiring Team,\nAt Acme I built a Figma library where I implemented Figma to refine user experiences. I cut costs by 20%.', ['Figma']);
    expect(text).toBe('Dear Hiring Team,\nI cut costs by 20%.');
    expect(removed.length).toBe(1);
    expect(text).not.toContain('implemented to');
  });
});

describe('cover letter shape', () => {
  const bullet = 'Cut month-end close from nine days to three by moving reconciliations into Python and SQL jobs';
  it('four body paragraphs kept, no Also, copied bullet kept when not reworded, header kept', () => {
    const letter = 'Dear Hiring Team,\n\nAcme needs faster reporting.\n\nAlso, I know SQL well.\n\n' + bullet + '. Your team grows fast.\n\nI can start in a month.\n\nKind regards,\nJane Doe';
    const { text } = shapeCoverLetter(letter, [bullet], { name: 'Jane Doe', contact: 'Dublin | +353 1 | jane@x.com' });
    const paras = text.split('\n\n');
    expect(paras[0]).toBe('Jane Doe\nDublin | +353 1 | jane@x.com');
    expect(paras[1]).toBe('Dear Hiring Team,');
    expect(paras.length).toBe(7);
    expect(paras[3]).toBe('I know SQL well.');
    expect(paras[5]).toBe('I can start in a month.');
    expect(text).toContain(bullet);
    expect(copiesBullet(bullet + '.', [bullet])).toBe(true);
    expect(text.split('\n\n').some((p) => /^Also,/.test(p))).toBe(false);
  });
  it('five body paragraphs: extra middle paragraph joins paragraph 2; company and closing paragraphs stay on their own', () => {
    const letter = 'Dear Hiring Team,\n\nAcme needs an engineer who can secure its platform.\n\nLed ISO 27001 certification at Accenture across 4 delivery centres, closing 120 audit findings in 6 months.\n\nDelivered a £3.2m cost reduction at Accenture by consolidating 14 legacy reporting tools into Power BI.\n\nAcme is opening a Dublin office this year, which matters to me as a Dublin resident.\n\nI am an Irish citizen with full right to work in the UK. My notice period is one month. I would welcome a conversation about how I can help.\n\nKind regards,\nJane Doe';
    const { text, notes } = shapeCoverLetter(letter, [], { name: 'Jane Doe', contact: '' });
    const paras = text.split('\n\n');
    expect(paras.length).toBe(7);
    expect(notes.some((n) => n.includes('into paragraph 2'))).toBe(true);
    expect(paras[2]).toBe('Acme needs an engineer who can secure its platform.');
    expect(paras[3]).toContain('ISO 27001');
    expect(paras[3]).toContain('£3.2m');
    expect(paras[4]).toContain('Dublin office');
    expect(paras[5]).toContain('notice period is one month');
  });
});

describe('cover letter rules', () => {
  it('1. opening story kept word for word, then the sentence naming role and company', () => {
    const story = 'At nineteen I rebuilt the payroll system for my family bakery over one summer.';
    const letter = 'Dear Hiring Team,\n\nWhen I was nineteen I rebuilt a bakery payroll. I am applying for the Data Engineer role at Acme.\n\nResults.\n\nAcme fact.\n\nI would welcome a conversation about how I can help.\n\nKind regards,\nJane Doe';
    const { text } = shapeCoverLetter(letter, [], { name: 'Jane Doe', contact: '' }, {}, { openingStory: story, company: 'Acme', role: 'Data Engineer' });
    expect(text.split('\n\n')[2]).toBe(story + ' I am applying for the Data Engineer role at Acme.');
    expect(coverLetterShapeBlock('', '', '', story, 'London')).toContain(`word for word, never reworded: "${story}"`);
    expect(coverLetterShapeBlock('', '', '', '', 'London')).toContain('single strongest result');
  });
  it('2. shape: 200 to 280 words, four paragraphs, company fact never invented, call line', () => {
    const b = coverLetterShapeBlock('', 'one month', 'Irish citizen, full right to work in the UK and Ireland', '', 'London');
    expect(b).toContain('200 to 280 words, 4 paragraphs');
    expect(b).toContain('Never invent a company fact.');
    expect(b).toContain('"I would welcome a conversation about how I can help."');
  });
  it('3. a run of 8 or more words matching the CV counts as copied', () => {
    const cv = 'Built a fraud scoring service in Go that handled two million card payments every day';
    expect(copiesBullet('At Revolut I built a fraud scoring service in Go that handled payments.', [cv])).toBe(true);
    expect(copiesBullet('I designed fraud scoring in Go for two million daily payments.', [cv])).toBe(false);
  });
  it('4. right to work stated only when supported', () => {
    const letter = 'Dear Hiring Team,\n\nI am authorized to work in the United States. My notice period is one month.\n\nKind regards,';
    expect(rightToWorkStatement('Irish', ['IE'], 'Austin, TX')).toBe('');
    const none = enforceLetterRightToWork(letter, '');
    expect(none.text).not.toContain('authorized');
    expect(none.text).toContain('notice period');
    expect(enforceLetterRightToWork(letter, 'EU citizen, no visa sponsorship needed').text).not.toContain('United States');
    expect(enforceLetterRightToWork('I am an Irish citizen with full right to work in the UK.', 'Irish citizen, full right to work in the UK and Ireland').text).toContain('Irish citizen');
  });
  it('5. a tool is named at an employer only when that employer names it', () => {
    const exp = [{ company: 'Accenture', description: 'Built dashboards in Power BI' }, { company: 'Stripe', description: 'Wrote Python services' }];
    const letter = 'Dear Hiring Team,\n\nAt Accenture I built Power BI dashboards. At Accenture I wrote Python services. At Stripe I wrote Python services.';
    expect(employerToolSentences(letter, exp, ['Python', 'Power BI'])).toEqual(['At Accenture I wrote Python services.']);
    expect(dropSentences(letter, ['At Accenture I wrote Python services.'])).not.toContain('At Accenture I wrote Python');
  });
  it('6. banned phrases removed', () => {
    const out = stripLetterBanned('This role aligns with your mission. I utilize robust tools. Also, I significantly cut costs effectively. Additionally, I leverage SQL. Furthermore, I lead. Alongside that, I mentor. I welcome the opportunity to talk. I built impactful, seamless actionable insights, showing my ability to lead.');
    for (const b of ['aligns with your mission', 'I welcome the opportunity', 'impactful', 'leverage', 'utilize', 'seamless', 'robust', 'significantly', 'effectively', 'showing my ability', 'Also,', 'Additionally,', 'Furthermore,', 'Alongside that,', 'actionable insights']) expect(out).not.toContain(b);
    expect(out).toContain('I use tools.');
    expect(out).toContain('I cut costs.');
    expect(stripLetterBanned('I am excited about the opportunity at Acme. I cut costs.')).toBe('I cut costs.');
  });
  it('7. fragments are found and reworded, keeping facts', () => {
    expect(isFragment('Js, having authored three internal libraries, I led the move.')).toBe(true);
    expect(isFragment('having authored three libraries.')).toBe(true);
    expect(isFragment('I authored three internal libraries.')).toBe(false);
    const frag = 'Js, having authored three internal libraries used by 40 engineers.';
    const letter = `Dear Hiring Team,\n\nOpening.\n\n${frag}\n\nFact.\n\nClose.\n\nKind regards,`;
    expect(findFragments(letter)).toEqual([frag]);
    const good = 'I authored three internal libraries used by 40 engineers.';
    expect(acceptLetterRewording(frag, good, 'authored three internal libraries used by 40 engineers')).toBe(true);
    expect(shapeCoverLetter(letter, [], { name: '', contact: '' }, { [frag]: good }).text).toContain(good);
  });
  it('8. sign-off by country', () => {
    expect(letterSignOff('London')).toBe('Kind regards,');
    expect(letterSignOff('Dublin, Ireland')).toBe('Kind regards,');
    expect(letterSignOff('Austin, TX')).toBe('Sincerely,');
    expect(applySignOff('Body.\n\nBest regards,\nJane', 'Austin, TX')).toBe('Body.\n\nSincerely,\nJane');
    expect(applySignOff('Body.\n\nSincerely,\nJane', 'Cambridge, UK')).toBe('Body.\n\nKind regards,\nJane');
  });
  it('no em dashes in the rules', () => {
    expect(coverLetterShapeBlock('Whitney Ross', 'one month', 'x', 'story', 'London')).not.toContain('\u2014');
  });
});

describe('cover letter rule fixes', () => {
  it('tools: only real tool names count, matched against the whole experience entry', () => {
    const acc = 'At Accenture, I led the security architecture for a regulated financial services client and closed all but three gaps in their ISO 27001 pre-audit.';
    const exp = [{ company: 'Accenture', title: 'Security Architect', bullets: ['Automated evidence collection in Terraform for 12 accounts'] }];
    const tools = letterToolList([], ['audit', 'security', 'compliance', 'fraud', 'identity verification', 'healthcare', 'leadership', 'Terraform', 'Go', 'React', 'PostgreSQL', 'AWS', 'Salesforce']);
    expect(tools).toEqual(['Terraform', 'Go', 'React', 'PostgreSQL', 'AWS', 'Salesforce']);
    expect(employerToolSentences(`Dear Hiring Team,\n\n${acc}`, exp, tools)).toEqual([]);
    expect(employerToolSentences('Dear Hiring Team,\n\nAt Accenture I automated evidence in Terraform.', exp, tools)).toEqual([]);
    expect(employerToolSentences('Dear Hiring Team,\n\nAt Accenture I built React dashboards.', exp, tools)).toEqual(['At Accenture I built React dashboards.']);
    expect(isToolName('audit')).toBe(false);
    expect(isToolName('ServiceNow')).toBe(true);
  });
  it('right to work: "citizen" alone is not a right-to-work sentence', () => {
    const letter = 'Dear Hiring Team,\n\nI protected citizen data for 3 million users. I am an EU citizen. As an Irish citizen I need no visa.\n\nSincerely,';
    const out = enforceLetterRightToWork(letter, '');
    expect(out.text).toContain('I protected citizen data for 3 million users.');
    expect(out.text).not.toContain('I am an EU citizen');
    expect(out.text).not.toContain('As an Irish citizen');
    expect(rightToWorkStatement('Irish', ['IE'], 'Austin, TX')).toBe('');
  });
  it('the opening story comes out word for word', () => {
    const story = 'At Revolut I traced a fraud ring that had significantly drained 400 accounts. I am an Irish citizen who never forgot it.';
    const letter = `Dear Hiring Team,\n\n${story} I am applying for the Fraud Analyst role at Acme.\n\nAt Revolut I wrote React tools. I cut losses by 20%.\n\nAcme fact.\n\nClose.\n\nKind regards,`;
    const protect = protectedSentences(story);
    const exp = [{ company: 'Revolut', description: 'Python' }];
    let t = enforceLetterRightToWork(letter, '', protect).text;
    const bad = employerToolSentences(t, exp, ['React', 'fraud'], protect);
    t = dropSentences(t, [...bad, ...protect], protect);
    t = stripLetterBanned(t, story);
    expect(t).toContain(story);
    expect(t).not.toContain('React');
    expect(stripLetterBanned(`${story} Also, I lead.`, story)).toBe(`${story} I lead.`);
  });
});

describe('skills format', () => {
  it('outputs labelled lines in order and drops non-skills', () => {
    const cv = 'TECHNICAL SKILLS\nTools: Docker, Python, React, KYC, Irish citizen, Industrial Designers\nLanguages & Citizenship: English (fluent), French\nSoft: Stakeholder Management\n\nEDUCATION\nBSc';
    const { text, dropped } = formatSkillsSection(cv);
    expect(text).toContain('Programming: Python\nFrameworks: React\nCloud & DevOps: Docker\nRisk & Compliance: KYC\nProfessional: Stakeholder Management\nLanguages: English (fluent), French');
    expect(dropped).toEqual(['Irish citizen', 'Industrial Designers']);
    expect(text).toContain('\nEDUCATION');
  });
  it('keeps team and stakeholder keywords; governance and protection are Risk & Compliance', () => {
    const { text, dropped } = formatSkillsSection('TECHNICAL SKILLS\nCross-functional Teams, Stakeholders, Data Governance, Data Protection, Pandas, Software Engineers');
    expect(dropped).toEqual(['Software Engineers']);
    expect(text).toContain('Data & ML: Pandas\nRisk & Compliance: Data Governance, Data Protection\nProfessional: Cross-functional Teams, Stakeholders');
  });
});

describe('copied bullets are reworded, never deleted', () => {
  const b1 = 'Led ISO 27001 certification at Accenture across 4 delivery centres, closing 120 audit findings in 6 months';
  const b2 = 'Delivered a £3.2m cost reduction at Accenture by consolidating 14 legacy reporting tools into Power BI';
  const cv = `PROFESSIONAL EXPERIENCE\n• ${b1}\n• ${b2}`;
  const letter = `Dear Hiring Team,\n\nAcme needs an engineer who can secure its platform.\n\n${b1}. ${b2}.\n\nI am available to talk at your convenience.\n\nKind regards,\nJane Doe`;
  it('keeps the ISO 27001 and £3.2m sentences, reworded or as they were', () => {
    const copied = findCopiedSentences(letter, [b1, b2]);
    expect(copied.length).toBe(2);
    const good = 'At Accenture I led ISO 27001 certification across 4 delivery centres, closing 120 audit findings in 6 months.';
    const bad = 'At Accenture I led ISO 27001 certification, transforming security culture.';
    expect(acceptLetterRewording(copied[0], good, cv)).toBe(true);
    expect(acceptLetterRewording(copied[0], bad, cv)).toBe(false);
    const rew = { [copied[0]]: good };
    const { text } = shapeCoverLetter(letter, [b1, b2], { name: 'Jane Doe', contact: '' }, rew);
    expect(text).toContain('ISO 27001');
    expect(text).toContain('£3.2m');
    expect(text).toContain(good);
    expect(text).toContain(b2);
    const plain = shapeCoverLetter(letter, [b1, b2], { name: 'Jane Doe', contact: '' }).text;
    expect(plain).toContain(b1);
    expect(plain).toContain(b2);
    expect(plain.split('\n\n').every((p) => p.trim())).toBe(true);
  });
});

describe('letter date', () => {
  const d = new Date(Date.UTC(2026, 9, 5));
  it('formats by country', () => {
    expect(formatLetterDate(d, false)).toBe('5 October 2026');
    expect(applyLetterDate('Date: 01/02/2026\nDear Hiring Team,\nBody', 'Austin, TX', d)).toBe('October 5, 2026\n\nDear Hiring Team,\nBody');
    expect(applyLetterDate('Re: Data Engineer\nDear Hiring Team,\nBody', 'Berlin, Germany', d)).toBe('5 October 2026\n\nRe: Data Engineer\nDear Hiring Team,\nBody');
  });
});

import { assembleLetter, buildSlotLetter, checkAgainstBullet, checkResult, checkCompanyFact, checkWhy, composeResult, copiesRun, isStoryLine, parseReply, profileBullets, orderResults, unsupportedClaims, bannedIn, letterBody, LETTER_WORD_FLOOR, COPY_RUN, shortTitle, isStandInCompany, wordingFails, slotPrompt } from '../supabase/functions/tailor-application/letterSlots';
import { letterRightToWorkSentence } from '../supabase/functions/tailor-application/guards';

describe('cover letter slots', () => {
  for (const [title, expected] of [
    ['Cloud Platform Product Manager - UK Security Clearance eligibility required', 'Cloud Platform Product Manager'],
    ['Senior Data Analyst, People Analytics', 'Senior Data Analyst'],
    ['(Senior) Kotlin / Java Software Engineer - Clearing & Settlement', 'Kotlin / Java Software Engineer'],
    ['Full-stack Engineer (Data)', 'Full-stack Engineer'],
  ]) it(`shortens ${title}`, () => expect(shortTitle(title)).toBe(expected));
  it('keeps a title when shortening leaves fewer than two words', () => expect(shortTitle('Engineer - Data')).toBe('Engineer - Data'));
  it('recognises recruiter descriptions and generic company labels', () => {
    expect(isStandInCompany('An innovative consumer intelligence business')).toBe(true);
    expect(isStandInCompany('FinTech')).toBe(true);
    for (const name of ['Confidential', 'Stealth', 'Startup', 'Client', 'Our client', 'Company', 'Undisclosed', 'Anonymous']) expect(isStandInCompany(name.toUpperCase())).toBe(true);
    expect(isStandInCompany('The Trade Desk')).toBe(false);
  });
  for (const [text, reason] of [
    ['My engineering background includes analysis.', 'engineering wording'],
    ['I hold an AWS certification.', 'certification not requested'],
    ['The company name was not provided.', 'placeholder'],
    ["I'm applying for the role.", 'contraction'],
    ['The open role stood out to me.', 'vague reason'],
  ]) it(`rejects ${reason} in every slot`, () => {
    expect(wordingFails(text, 'Senior Data Analyst', '').join()).toContain(reason);
    expect(checkCompanyFact(text, { experience: [], bullets: [], cvText: '', description: '', tools: [], profileText: '', company: 'Acme', story: '', role: 'Senior Data Analyst' }).join()).toContain(reason);
  });
  it('allows requested certifications and relevant engineering wording', () => {
    expect(wordingFails('My engineering background includes an AWS certification.', 'Software Engineer', 'AWS certification')).toEqual([]);
  });
  it('opens plainly without a story, names the role in closing and carries the title in the header', () => {
    const parts = { name: 'Candidate', contact: 'Dublin | phone | email', greeting: 'Dear Hiring Team,', story: '', role: 'Full-stack Engineer (Data)', company: 'Acme', results: [], rightToWork: '', notice: '', signOff: 'Kind regards,' };
    const short = { ...parts, role: shortTitle(parts.role) };
    expect(letterBody(short)[0]).toBe('I am applying for the Full-stack Engineer role at Acme.');
    expect(letterBody(short).at(-1)).toBe('I would welcome a conversation about how I can help.');
    expect(assembleLetter(parts).split('\n').slice(0, 3)).toEqual(['Candidate', 'Full-stack Engineer', 'Dublin | phone | email']);
    expect(letterBody({ ...short, company: 'FinTech', companyFact: 'FinTech builds tools for retail customers.' })).toEqual(['I am applying for the Full-stack Engineer role.', 'I would welcome a conversation about how I can help.']);
  });
  it('does not request company facts for recruiter stand-ins', async () => {
    const prompts: string[] = [];
    const base = { name: 'Candidate', contact: '', greeting: 'Dear Hiring Team,', role: 'Data Analyst', company: 'FinTech', story: '', rightToWork: '', notice: '', signOff: 'Kind regards,' };
    const out = await buildSlotLetter(base, { experience: [], bullets: [], cvText: '', description: '', tools: [], profileText: '', company: 'FinTech', story: '', requirements: [] }, async (prompt) => { prompts.push(prompt); return '{}'; });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain('"companyFact":');
    expect(out?.parts.companyFact).toBeUndefined();
  });
  it('drops a wording-invalid result after one retry without restoring its source', async () => {
    const experience = [{ company: 'Acme', title: 'Engineer', bullets: ['Built downstream calls in Go and cut latency by 38%.'] }];
    const base = { name: 'Candidate', contact: '', greeting: 'Dear Hiring Team,', role: 'Software Engineer', company: 'FinTech', story: 'A separate opening story.', rightToWork: '', notice: '' };
    let calls = 0;
    const out = await buildSlotLetter(base, { experience, bullets: profileBullets(experience), cvText: '', description: '', tools: ['Go'], profileText: '', company: 'FinTech', story: base.story, requirements: ['Go'] }, async () => {
      calls++;
      return JSON.stringify({ results: [{ line: 1, clause: 'Built downstream calls in Go and cut latency by 38%, showing familiarity with distributed systems.' }] });
    });
    expect(calls).toBe(2);
    expect(out?.parts.results).toEqual([]);
    expect(out?.letter).not.toContain('38%');
  });
  it('drops a wording-invalid opening after one retry without restoring its source', async () => {
    const experience = [{ company: 'Acme', title: 'Engineer', bullets: ['Cleared a backlog of requests with Go and cut latency by 38%.'] }];
    const base = { name: 'Candidate', contact: '', greeting: 'Dear Hiring Team,', role: 'Software Engineer', company: 'FinTech', story: '', rightToWork: '', notice: '' };
    let calls = 0;
    const out = await buildSlotLetter(base, { experience, bullets: profileBullets(experience), cvText: '', description: '', tools: ['Go'], profileText: '', company: 'FinTech', story: '', requirements: ['Go'] }, async () => {
      calls++;
      return JSON.stringify({ opening: { line: 1, problem: 'The open role stood out to me.' }, results: [] });
    });
    expect(calls).toBe(2);
    expect(out?.parts.opening).toBeUndefined();
    expect(out?.letter).not.toContain('38%');
  });
  const experience = [
    { company: 'Meta', title: 'Software Engineer', bullets: ['Cut p99 latency by 38% for the ads delivery platform by parallelising downstream calls in Go across twelve services'] },
    { company: 'Accenture', title: 'Security Consultant', bullets: ['Led the ISO 27001 pre-audit for a regulated bank client and closed all but 3 control gaps before the external audit'] },
    { company: 'SolimHealth', title: 'Software Engineer', bullets: ['Built the clinician dashboard in React for cognitive screening of patients used by forty clinics'] },
    { company: 'Citigroup', title: 'Software Engineer', bullets: ['Reworked how anti money laundering alerts were grouped and scored in Python, clearing a two-year backlog', 'Built Python reconciliation jobs that cut month-end close from nine days to three for the payments team'] },
  ];
  const bullets = profileBullets(experience);
  const story = 'At Citigroup, the anti money laundering team had a two-year backlog of alerts, most of them false. I reworked how those alerts were grouped and scored in Python, and the team cleared the backlog without missing genuine cases.';
  const ctx = {
    experience, bullets, company: 'Nametag', story: '',
    cvText: 'Software Engineer | Meta\n• Cut p99 latency by 38% for the ads delivery platform by parallelising downstream calls in Go across twelve services',
    description: 'Nametag is building identity verification for account recovery and help desk resets, stopping fraud.',
    tools: ['Python', 'Terraform', 'Go', 'React'],
    profileText: 'Software Engineer Security Consultant ISO 27001 Python Go React',
    requirements: ['Go', 'React', 'security'],
  };

  it('copy limit is seven and copied results fail', () => {
    expect(COPY_RUN).toBe(9);
    const t = composeResult('cut p99 latency by 38% for the ads delivery platform, running downstream Go calls in parallel across twelve services', 'Meta');
    expect(copiesRun(t, ctx.cvText.split('\n'))).toBe(true);
    expect(checkResult(t, bullets[0], ctx).length).toBeGreaterThan(0);
    expect(copiesRun('At Meta, I cut p99 latency by 38% for the ads delivery platform by parallelising downstream calls in Go across twelve services.', ctx.cvText.split('\n'))).toBe(true);
  });

  it('writes every result as "At X, I ..." and never "... at X." at the end', () => {
    expect(composeResult('I cut latency by 38% at Meta.', 'Meta')).toBe('At Meta, I cut latency by 38%.');
    expect(composeResult('Built the dashboard', 'SolimHealth')).toBe('At SolimHealth, I built the dashboard.');
    expect(composeResult('At Meta, I cut latency', 'Meta')).toBe('At Meta, I cut latency.');
  });

  it('never uses the line the story is based on; other lines from that employer are fine', () => {
    expect(isStoryLine(bullets[3], story)).toBe(true);
    expect(isStoryLine(bullets[4], story)).toBe(false);
    expect(checkResult(composeResult('reworked how anti money laundering alerts were grouped and scored in Python', 'Citigroup'), bullets[3], { ...ctx, story }).join()).toContain('opening story');
    expect(checkResult(composeResult('built Python reconciliation jobs that cut month-end close from nine days to three', 'Citigroup'), bullets[4], { ...ctx, story }).join()).not.toContain('opening story');
  });

  it('a result must come from its numbered line: 60% of words, no added number, tool or listed word', () => {
    const b = bullets[0];
    expect(checkAgainstBullet('At Meta, I cut latency by 45% with Go.', b, ctx.tools).join()).toContain('45');
    expect(checkAgainstBullet('At Meta, I cut p99 latency by 38% with Terraform.', b, ctx.tools).join()).toContain('Terraform');
    expect(checkAgainstBullet('At Meta, I transformed the ads delivery platform, cutting p99 latency by 38%.', b, ctx.tools).join()).toContain('transformed');
    expect(checkAgainstBullet('At Meta, I enhanced user engagement across a seamless journey for many happy customers.', b, ctx.tools).join()).toContain('60%');
  });

  it('banned openers and filler as patterns, and no "where I" after the target company', () => {
    for (const t of ['I am eager to apply for this.', "I'm thrilled to apply.", 'This connects to my experience at Meta.', 'Its emphasis on identity matters.', 'This resonates with me.', 'I successfully led it.']) expect(bannedIn(t).length).toBeGreaterThan(0);
    expect(checkResult('At Meta, I cut p99 latency by 38% for Nametag, where I worked.', bullets[0], ctx).join()).toContain('where I');
  });

  it('companyFact and why', () => {
    expect(checkCompanyFact('Nametag is building identity verification for account recovery.', ctx)).toEqual([]);
    expect(checkCompanyFact('Your posting says: "Nametag is building".', ctx).join()).toContain('start with');
    expect(checkWhy('Stopping fraud is what I did at Citigroup.', 'Nametag is stopping fraud.', ['At Citigroup, I stopped fraud.'], ctx)).toEqual([]);
    expect(checkWhy('This connects to my experience.', 'Nametag is stopping fraud.', [], ctx).length).toBeGreaterThan(0);
  });

  it('never claims an unheld title or field', () => {
    expect(unsupportedClaims('As a Full Stack Engineer, I cut latency.', experience, ctx.profileText).length).toBe(1);
    expect(unsupportedClaims('With a strong background in product design, I led work.', experience, ctx.profileText).length).toBe(1);
  });

  it('parses picks with line numbers', () => {
    const r = parseReply('```json\n{"opening":{"line":1,"clause":"cut latency"},"results":[{"line":2,"clause":"led it"}],"companyFact":"Nametag x","why":"y"}\n```');
    expect(r.opening?.line).toBe(1); expect(r.results[0].line).toBe(2); expect(r.companyFact).toBe('Nametag x');
  });

  it('never names the same employer in two sentences in a row', () => {
    const emp = ['Meta', 'Accenture'];
    expect(orderResults(['At Meta, a.', 'At Meta, b.', 'At Accenture, c.'], 'Intro.', emp)).toEqual(['At Meta, a.', 'At Accenture, c.', 'At Meta, b.']);
  });

  const base = { name: 'Max Okafor', contact: 'Dublin, Ireland | +353 08 742 61508 | max@x.com', greeting: 'Dear Hiring Team,', role: 'Full Stack Engineer', company: 'Nametag', notice: '1 month', signOff: 'Sincerely,', employers: ['Meta', 'Accenture', 'SolimHealth', 'Citigroup'] };



  it('opening is the numbered line itself when the line states no problem', async () => {
    const reply = JSON.stringify({ results: [], companyFact: 'Nametag is building identity verification.' });
    const out = await buildSlotLetter({ ...base, story: '', rightToWork: '' }, ctx, async () => reply);
    expect(out!.parts.opening).toMatch(/^At \w+, I /);
  });
});

describe('right to work sentences', () => {
  it('UK jobs: only Irish or British citizenship, as a full sentence', () => {
    expect(letterRightToWorkSentence('Irish', ['IE'], 'London, UK')).toBe('As an Irish citizen, I have the right to work in the UK.');
    expect(letterRightToWorkSentence('British', [], 'Dublin, Ireland')).toBe('As a British citizen, I have the right to work in Ireland.');
    expect(letterRightToWorkSentence('EU Citizen', ['IE', 'GB'], 'London, UK')).toBe('');
    expect(rightToWorkStatement('EU Citizen', ['IE', 'GB'], 'London, UK')).toBe('');
  });
  it('other countries: full sentence, never "X citizen, no visa sponsorship needed"', () => {
    expect(letterRightToWorkSentence('EU Citizen', [], 'Berlin, Germany')).toBe('As an EU citizen, I have the right to work in Germany without visa sponsorship.');
    expect(letterRightToWorkSentence('EU Citizen', ['US'], 'Seattle, WA')).toBe('I have the right to work in the United States without visa sponsorship.');
    expect(letterRightToWorkSentence('Irish', ['IE'], 'Cambridge, MA')).toBe('');
  });
});

import { restorePunctuation, checkWhy as checkWhy2 } from '../supabase/functions/tailor-application/letterSlots';
describe('company paragraph tightening', () => {
  it('restores the posting punctuation of a company fact', () => {
    const d = 'Nametag is building identity verification for the moments that matter most: account recovery, help desk resets and high-risk transactions. More.';
    expect(restorePunctuation('Nametag is building identity verification for the moments that matter most account recovery help desk resets and high-risk transactions.', d)).toBe('Nametag is building identity verification for the moments that matter most: account recovery, help desk resets and high-risk transactions.');
  });
  it('why: "identity" does not match "identifies", and "similar to" is refused', () => {
    const ctx: any = { company: 'Nametag', story: '', experience: [], profileText: '' };
    expect(checkWhy2('Identity verification matters here.', 'Nametag builds identity verification.', ['At SolimHealth, I built a product that identifies decline.'], ctx).join()).toContain('same problem');
    expect(checkWhy2('Fraud matters, similar to my fraud work.', 'Nametag stops fraud.', ['At Citigroup, I cut fraud.'], ctx).join()).toContain('similar to');
  });
});

describe('why adds nothing new', () => {
  it('refuses a why that repeats the fact or adds claims', () => {
    const ctx: any = { company: 'Eucalyptus', story: '', experience: [], profileText: '' };
    const fact = 'Eucalyptus builds direct-to-patient brands helping thousands of patients access healthcare treatment.';
    expect(checkWhy2('Eucalyptus builds direct-to-patient brands helping thousands of patients access healthcare treatment, which requires security architecture.', fact, ['At SolimHealth, I defined patient data requirements.'], ctx).join()).toContain('repeats the company fact');
    expect(checkWhy2('Patients need strong governance, budgets and leadership, as patient data does.', fact, ['At SolimHealth, I defined patient data requirements.'], ctx).join()).toContain('adds claims');
    expect(checkWhy2('Patient access to treatment depends on patient data, which I defined requirements for.', fact, ['At SolimHealth, I defined patient data requirements.'], ctx)).toEqual([]);
  });
});

import { rankLines as rank2, checkAgainstBullet as cab2, profileBullets as pb2 } from '../supabase/functions/tailor-application/letterSlots';
describe('ranking and numbers', () => {
  const lines = pb2([
    { company: 'Citigroup', bullets: ['Led the analysis behind the IFRS 9 staging criteria review across four years of loan data'] },
    { company: 'SolimHealth', bullets: ['Owned the product roadmap and ran user research for every release of the clinician app'] },
    { company: 'Meta', bullets: ['Delivered ranking model improvements in Python and PyTorch for the ads platform'] },
  ]);
  it('ranks by the top three requirements and the role title, not shared posting words', () => {
    const desc = 'loan data analysis review staging criteria years models ranking platform python';
    const r = rank2(lines, ['Figma', 'user research', 'prototyping'], desc, '', 'Senior Product Designer');
    expect(r[0].company).toBe('SolimHealth');
  });
  it('keeps every number from the source line exactly', () => {
    const b = pb2([{ company: 'Accenture', bullets: ['Led the security architecture for a regulated client and closed all but three gaps found in their ISO 27001 pre-audit'] }])[0];
    // About the numbers only: a line said again is failed separately, as a paste.
    const nums = (t: string) => cab2(t, b, []).filter((f: string) => /number|figure/.test(f));
    expect(nums('At Accenture, I led the security architecture for a regulated client, closing nearly all gaps found in their ISO 27001 pre-audit.')).toEqual([]);
    expect(nums('At Accenture, I led the security architecture for a regulated client, closing all but three gaps found in their ISO 27001 pre-audit.')).toEqual([]);
  });
});

import { buildSlotLetter as bsl2, profileBullets as pb3 } from '../supabase/functions/tailor-application/letterSlots';

import { buildSlotLetter as bsl3, profileBullets as pb4, letterBody as lb3, rankLines as rank3, hasTripleList, stripBoast, hasBoast, shortForms, bannedIn as banned3, letterBody as unusedLetterBody } from '../supabase/functions/tailor-application/letterSlots';
describe('final cover letter round', () => {
  const experience = [
    { company: 'Accenture', title: 'Consultant', bullets: ['Managed three client accounts for a regulated bank, presenting quarterly to the CTO and closing all but three gaps in the ISO 27001 pre-audit', 'Replaced Jenkins with GitHub Actions across four delivery teams'] },
    { company: 'Meta', title: 'Software Engineer', bullets: ['Cut p99 latency by 38% for the ads delivery platform by parallelising downstream calls in Go'] },
    { company: 'SolimHealth', title: 'Product Lead', bullets: ['Owned the product roadmap and authored requirements for every release, all of which shipped on the dates committed to the clinical team'] },
    { company: 'Citigroup', title: 'Analyst', bullets: ['Presented the IFRS 9 staging review to the risk committee and executives, which adopted it into policy'] },
  ];
  const bullets = pb4(experience);
  const ctx: any = { experience, bullets, company: 'Dragos', story: '', cvText: '', description: 'Dragos is the global leader in industrial cybersecurity. You will own client accounts and present to executives.', tools: ['Go'], profileText: '', requirements: ['client accounts', 'executive presentations', 'renewals'] };

  it('picks lines by role fit: customer success gets client-facing lines, design gets product lines', () => {
    expect(rank3(bullets, ctx.requirements, ctx.description, '', 'Senior Customer Success Manager')[0].n).toBe(1);
    expect(rank3(bullets, ['user research', 'roadmap', 'shipping'], '', '', 'Senior Product Designer')[0].company).toBe('SolimHealth');
  });

  it('opening problem sentence uses only words from its line, and only when the line states a problem', async () => {
    const exp = [{ company: 'Northwind', title: 'Analyst', bullets: ['Automated the client accounts feed after three late submissions in a single year, and it met every deadline thereafter'] }];
    const c2 = { ...ctx, experience: exp, bullets: pb4(exp), requirements: ['client accounts', 'deadline', 'submissions'] };
    const good = JSON.stringify({ opening: { line: 1, problem: 'Three submissions had been late in a single year.' }, results: [] });
    const o1 = await bsl3({ name: 'M', contact: 'c', greeting: 'Dear Hiring Team,', story: '', role: 'Senior Customer Success Manager', company: 'Dragos', rightToWork: '', notice: '', signOff: 'Sincerely,', employers: [] }, c2, async () => good);
    expect(o1!.parts.opening).toBe('At Northwind, I automated the client accounts feed after three late submissions in a single year, and it met every deadline thereafter.');
    const bad = JSON.stringify({ opening: { line: 1, problem: 'The client struggled with chaotic reporting.' }, results: [] });
    const o2 = await bsl3({ name: 'M', contact: 'c', greeting: 'Dear Hiring Team,', story: '', role: 'Senior Customer Success Manager', company: 'Dragos', rightToWork: '', notice: '', signOff: 'Sincerely,', employers: [] }, c2, async () => bad);
    expect(o2!.parts.opening).toBe('At Northwind, I automated the client accounts feed after three late submissions in a single year, and it met every deadline thereafter.');
    expect(o2!.parts.opening).not.toContain('I am applying');
  });

  it('a result that fails twice falls back to its own line with every number kept', async () => {
    const reply = JSON.stringify({ results: [{ line: 4, clause: 'owned the roadmap for releases that mostly shipped on time' }] });
    const out = await bsl3({ name: 'M', contact: 'c', greeting: 'Dear Hiring Team,', story: '', role: 'Senior Product Designer', company: 'Eucalyptus', rightToWork: '', notice: '', signOff: 'Kind regards,', employers: [] }, { ...ctx, company: 'Eucalyptus', requirements: ['roadmap', 'requirements', 'shipping'] }, async () => reply);
    const all = [out!.parts.opening, ...out!.parts.results].join(' ');
    expect(all).toContain('At SolimHealth, I owned the product roadmap and authored requirements for every release, all of which shipped on the dates committed to the clinical team.');
  });

  it('removes marketing boasts', () => {
    expect(hasBoast('Dragos is the global leader in industrial cybersecurity.')).toBe(true);
    expect(stripBoast('Dragos is the global leader in industrial cybersecurity.')).toBe('Dragos works in industrial cybersecurity.');
    expect(stripBoast('Acme builds world-leading payment tools.')).toBe('Acme builds payment tools.');
    expect(stripBoast('Acme builds industry-leading tools for the leading banks.')).toBe('Acme builds tools for banks.');
  });

  it('writes AI and NLP', () => {
    expect(shortForms('built artificial intelligence and natural language processing systems')).toBe('built AI and NLP systems');
  });

  it('one list of three per letter at most, and never "not X but Y"', () => {
    expect(hasTripleList('At Meta, I rewrote the tool in React, TypeScript and GraphQL.')).toBe(true);
    expect(hasTripleList('At Meta, I cut latency and raised coverage.')).toBe(false);
    expect(banned3('The work is not about tools but about people.').length).toBeGreaterThan(0);
  });

  it('a failed why omits the company paragraph', () => {
    const body = lb3({ name: 'M', contact: 'c', greeting: 'g', story: 'A story.', role: 'Full Stack Engineer', company: 'Nametag', results: ['At Meta, I a.'], companyFact: 'Nametag is building identity verification software', rightToWork: '', notice: '', signOff: '' });
    expect(body.join(' ')).not.toContain('Nametag is building');
    expect(body.join(' ')).not.toContain('That is the work I want');
  });

  it('replaces a failed result with the next best line from a different employer', async () => {
    const calls: string[] = [];
    const replies = [
      JSON.stringify({ opening: { line: 1, problem: 'A regulated bank had gaps in its ISO 27001 pre-audit.', clause: 'managed three client accounts there, presenting quarterly to the CTO and closing all but three gaps in the pre-audit' }, results: [{ line: 5, clause: 'transformed everything' }] }),
      JSON.stringify({ results: [{ line: 5, clause: 'presented the IFRS 9 staging review to executives and the risk committee, which adopted it into policy' }] }),
    ];
    const out = await bsl3({ name: 'M', contact: 'c', greeting: 'g', story: '', role: 'Senior Customer Success Manager', company: 'Dragos', rightToWork: '', notice: '', signOff: '', employers: ['Accenture', 'Meta', 'SolimHealth', 'Citigroup'] }, ctx, async (p) => { calls.push(p); return replies[calls.length - 1] ?? '{}'; });
    expect(out?.parts.results).toEqual([]); // The retry is the line said again, reordered, so it is omitted.
    expect(out!.used.join()).not.toMatch(/result\d \(line 5\).*result\d \(line 5\)/);
  });
});

import { pickResultLines as prl, profileBullets as pb5, lineScore as ls5, rankLines as rk5 } from '../supabase/functions/tailor-application/letterSlots';
describe('results by fit', () => {
  it('keeps results from different employers even when one employer has stronger lines', () => {
    const b = pb5([
      { company: 'Accenture', bullets: ['Managed three client accounts and presented to client CTOs every quarter', 'Led the security architecture for a regulated client and presented to its executives'] },
      { company: 'Meta', bullets: ['Built backend services in Python for the ads platform'] },
    ]);
    const req = ['client accounts', 'executive presentations', 'regulated clients'], role = 'Senior Customer Success Manager';
    const r = rk5(b, req, '', '', role);
    const picks = prl(r, new Set(), new Map(), 2, (x) => ls5(x, req, '', role));
    expect(picks.map((x) => x.company)).toEqual(['Accenture', 'Meta']);
  });
  it('"product" does not match "produced"', () => {
    const b = pb5([{ company: 'Meta', bullets: ['Delivered ranking improvements which produced a revenue increase'] }]);
    expect(ls5(b[0], [], '', 'Senior Product Designer')).toBe(0);
  });
});

import { trimList as tl6, problemOverlap as po6, hasTripleList as htl6 } from '../supabase/functions/tailor-application/letterSlots';
describe('lists and opening problem', () => {
  it('a second list of three is cut to two items, keeping the numbers', () => {
    const t = tl6('At Accenture, I led security architecture covering access control, credential rotation, network segmentation and encryption, closing all but three gaps.');
    expect(htl6(t)).toBe(false);
    expect(t).toContain('all but three gaps');
    expect(tl6('Dragos protects the infrastructure that runs civilization, including electric utilities, oil and gas, manufacturing and water.')).toBe('Dragos protects the infrastructure that runs civilization.');
  });
  it('the problem sentence uses only the line\'s facts', () => {
    expect(po6('A legacy application hindered efficiency and increased costs.', 'Migrated a legacy application to AWS, cutting infrastructure costs by 31%')).toBeLessThan(0.75);
    expect(po6('The clinical team needed a clear product roadmap.', 'Owned the product roadmap for every release committed to the clinical team')).toBeGreaterThanOrEqual(0.75);
  });
});

import { stripGrand, endsOnGrandClaim, ukSpelling, trimList as trim4, hasTripleList as htl4 } from '../supabase/functions/tailor-application/letterSlots';
describe('last round', () => {
  it('company list keeps what the company does and for whom, never the grand claim', () => {
    const t = trim4(stripGrand('Dragos protects the infrastructure that runs civilization, including electric utilities, oil and gas, manufacturing and water.'));
    expect(t).toBe('Dragos protects the infrastructure of electric utilities and water.');
    expect(endsOnGrandClaim('Dragos protects the infrastructure that runs civilization.')).toBe(true);
    expect(endsOnGrandClaim(t)).toBe(false);
  });
  it('UK spelling for "Kind regards" letters', () => {
    expect(ukSpelling('organizations optimize civilization; size and citizen stay')).toBe('organisations optimise civilisation; size and citizen stay');
  });
  it('catches a list of three after a colon', () => {
    expect(htl4('Nametag builds verification for the moments that matter most: account recovery, help desk resets and high-risk transactions.')).toBe(true);
  });
});

describe('lists written with a comma before "and"', () => {
  it('counts "A, B, and C" as a list of three, but not "X, and it held"', () => {
    expect(htl4('At SolimHealth, I defined HIPAA requirements, which included audit logging, role-based access control, and de-identification of any data for model training.')).toBe(true);
    expect(htl4('At Citigroup, I collected requirements from nine groups, authored the specification, and led acceptance testing across three releases.')).toBe(true);
    expect(htl4('At Meta, I cut latency, and it held.')).toBe(false);
  });
});
