import { describe, expect, it } from 'bun:test';
import {
  UNREAD_TITLE,
  boardOf,
  cleanCompanyName,
  isNotAJobUrl,
  isPlaceholderTitle,
  nameJob,
  slugName,
  titleFromUrl,
  unwrapHiringTitle,
} from '../supabase/functions/_shared/jobNames';
import { fetchBoardName, resolveBoardNames } from '../supabase/functions/_shared/boardNames';
import { readPostingTitle, titleFromHtml } from '../supabase/functions/_shared/postingTitle';
import { displayJob, hasRealTitle, tidyJobForSave } from '../src/lib/jobRecords';

// Fixtures only: no network, no saved account data.

const workday = { platform: 'workday' };

describe('1. Workday legal-entity codes in company names', () => {
  it.each([
    ['1000 European Molecular Biology Laboratory', 'European Molecular Biology Laboratory'],
    ['100000 Motorola Solutions', 'Motorola Solutions'],
    ['441 SFDC Ireland', 'SFDC Ireland'],
    ['DEU15 Carrier Klimatechnik GmbH', 'Carrier Klimatechnik GmbH'],
    ['NL010 Mercer (Netherlands) Bv', 'Mercer (Netherlands) Bv'],
    ['LE005 ABC Fitness Solutions', 'ABC Fitness Solutions'],
    ['8396 Ireland - Genesys Cloud Services Ireland', 'Genesys Cloud Services Ireland'],
    ['11101 Citibank Europe plc Poland', 'Citibank Europe plc Poland'],
  ])('%s reads %s', (raw, want) => {
    expect(cleanCompanyName(raw, workday)).toBe(want);
  });

  it('reads the Workday context from the address too', () => {
    const url = 'https://salesforce.wd12.myworkdayjobs.com/en-US/External_Career_Site/job/Ireland---Dublin/Engineer_JR1';
    expect(cleanCompanyName('441 SFDC Ireland', { url })).toBe('SFDC Ireland');
  });

  it('a code with a country goes anywhere; a name that starts with a number stays elsewhere', () => {
    expect(cleanCompanyName('8396 Ireland - Genesys Cloud Services Ireland')).toBe('Genesys Cloud Services Ireland');
    expect(cleanCompanyName('360 Learning')).toBe('360 Learning');
    expect(cleanCompanyName('3M')).toBe('3M');
    expect(cleanCompanyName('MKS2 Technologies')).toBe('MKS2 Technologies');
  });

  it('"Https://workday" reads "Workday"', () => {
    const url = 'https://workday.wd5.myworkdayjobs.com/en-US/Workday/job/Canada-ON-Toronto/Software-Development-Engineer-III_JR-0102779';
    expect(cleanCompanyName('Https://workday', { url })).toBe('Workday');
  });

  it('is unchanged when run again', () => {
    for (const raw of ['441 SFDC Ireland', 'DEU15 Carrier Klimatechnik GmbH', 'Cloudflare 4310719234']) {
      const once = cleanCompanyName(raw, workday);
      expect(cleanCompanyName(once, workday)).toBe(once);
    }
  });
});

describe('2. company names built from the board address', () => {
  const names: Record<string, string> = {
    'smartrecruiters/deutschetelekomitsolutionsslovakia': 'Deutsche Telekom IT Solutions Slovakia',
    'greenhouse/precisionmedicinegroup': 'Precision Medicine Group',
    'greenhouse/guidepointsecurity': 'GuidePoint Security',
    'workable/keepersecurity': 'Keeper Security, Inc.',
  };
  const boardName = (b: { provider: string; token: string }) => names[`${b.provider}/${b.token.toLowerCase()}`];

  it.each([
    ['Deutschetelekomitsolutionsslovakia', 'https://jobs.smartrecruiters.com/DeutscheTelekomITSolutionsSlovakia/744000012-engineer', 'Deutsche Telekom IT Solutions Slovakia'],
    ['Precisionmedicinegroup', 'https://boards.greenhouse.io/precisionmedicinegroup/jobs/5537439004', 'Precision Medicine Group'],
    ['Guidepointsecurity', 'https://job-boards.greenhouse.io/guidepointsecurity/jobs/5537439004?gh_jid=5537439004', 'GuidePoint Security'],
    ['Https://apply', 'https://apply.workable.com/keepersecurity/j/0DA7B2705E', 'Keeper Security, Inc.'],
  ])('%s takes the board own name', (raw, url, want) => {
    expect(cleanCompanyName(raw, { url, boardName })).toBe(want);
  });

  it('falls back to the slug only when the board gives no name', () => {
    expect(cleanCompanyName('Guidepointsecurity', { url: 'https://boards.greenhouse.io/guidepointsecurity/jobs/1' })).toBe('Guidepointsecurity');
    expect(cleanCompanyName('Paloaltonetworks2', { url: 'https://jobs.smartrecruiters.com/PaloAltoNetworks2/744000074272335-x' })).toBe('Palo Alto Networks');
    expect(cleanCompanyName('Https://apply', { url: 'https://apply.workable.com/ai-robot-association/j/F1AD45FE54' })).toBe('Ai Robot Association');
  });

  it('leaves a real name alone even on a named board', () => {
    const url = 'https://boards.greenhouse.io/precisionmedicinegroup/jobs/1';
    expect(cleanCompanyName('Precision for Medicine', { url, boardName })).toBe('Precision for Medicine');
  });

  it('reads the board from each kind of address', () => {
    expect(boardOf('https://jobs.smartrecruiters.com/Version1/744000088858589-ai-engineer')).toEqual({ provider: 'smartrecruiters', token: 'Version1' });
    expect(boardOf('https://job-boards.eu.greenhouse.io/acme/jobs/1')).toEqual({ provider: 'greenhouse', token: 'acme' });
    expect(boardOf('https://boards.greenhouse.io/embed/job_app?for=acme&token=1')).toEqual({ provider: 'greenhouse', token: 'acme' });
    expect(boardOf('https://apply.workable.com/j/88634E6772')).toBeNull();
    expect(boardOf('https://www.linkedin.com/jobs/view/1')).toBeNull();
    expect(slugName('RyanairGroupHoldings')).toBe('Ryanair Group Holdings');
    expect(slugName('Version1')).toBe('Version1');
  });

  it('asks each board for its name: SmartRecruiters posting, Greenhouse board, Workable account', async () => {
    const asked: string[] = [];
    const fake = async (url: string) => {
      asked.push(url);
      const body = url.includes('smartrecruiters')
        ? { content: [{ company: { name: 'Deutsche Telekom IT Solutions Slovakia' } }] }
        : url.includes('greenhouse')
          ? { name: 'GuidePoint Security' }
          : { name: 'Keeper Security, Inc.' };
      return new Response(JSON.stringify(body), { status: 200 });
    };
    expect(await fetchBoardName({ provider: 'smartrecruiters', token: 'DeutscheTelekomITSolutionsSlovakia' }, fake)).toBe('Deutsche Telekom IT Solutions Slovakia');
    expect(await fetchBoardName({ provider: 'greenhouse', token: 'guidepointsecurity' }, fake)).toBe('GuidePoint Security');
    expect(await fetchBoardName({ provider: 'workable', token: 'keepersecurity' }, fake)).toBe('Keeper Security, Inc.');
    expect(asked[0]).toBe('https://api.smartrecruiters.com/v1/companies/DeutscheTelekomITSolutionsSlovakia/postings?limit=1');
    expect(asked[1]).toBe('https://boards-api.greenhouse.io/v1/boards/guidepointsecurity');
    expect(await fetchBoardName({ provider: 'greenhouse', token: 'gone' }, async () => new Response('', { status: 404 }))).toBeNull();
  });

  it('caches per board: a cached board is not asked again, a new one is asked once and saved', async () => {
    const saved: any[] = [];
    const db = {
      from: () => ({
        select: () => ({ in: async () => ({ data: [{ provider: 'greenhouse', token: 'guidepointsecurity', name: 'GuidePoint Security', fetched_at: new Date().toISOString() }] }) }),
        upsert: async (rows: any[]) => { saved.push(...rows); return { error: null }; },
      }),
    };
    let calls = 0;
    const fake = async () => { calls++; return new Response(JSON.stringify({ name: 'Anduril Industries' }), { status: 200 }); };
    const out = await resolveBoardNames(db, [
      { provider: 'greenhouse', token: 'guidepointsecurity' },
      { provider: 'greenhouse', token: 'andurilindustries' },
      { provider: 'workday', token: 'nvidia' },
    ], { fetchImpl: fake });
    expect(calls).toBe(1);
    expect(out.get('greenhouse/guidepointsecurity')).toBe('GuidePoint Security');
    expect(out.get('greenhouse/andurilindustries')).toBe('Anduril Industries');
    expect(saved.map((r) => r.token)).toEqual(['andurilindustries']);
  });
});

describe('3. a job id glued to the company', () => {
  it('drops a trailing number of six or more digits', () => {
    expect(cleanCompanyName('Cloudflare 4310719234')).toBe('Cloudflare');
    expect(cleanCompanyName('Bcg Digital Ventures 829909280')).toBe('Bcg Digital Ventures');
  });
  it('keeps a short number that is part of the name', () => {
    expect(cleanCompanyName('Studio 54')).toBe('Studio 54');
    expect(cleanCompanyName('Area 2024')).toBe('Area 2024');
  });
});

describe('4. error and bot-check pages are never a title', () => {
  it.each(['Just a moment...', 'Error', 'Untitled', 'Untitled role', '', 'Attention Required! | Cloudflare', 'Access Denied', '404 Not Found'])(
    '"%s" is not a title',
    (t) => expect(isPlaceholderTitle(t)).toBe(true),
  );
  it.each(['Data Scientist', 'Error Analyst', 'Loading Dock Supervisor', 'Untitled Games Producer'])('"%s" is a title', (t) =>
    expect(isPlaceholderTitle(t)).toBe(false),
  );

  it('reads the LinkedIn page title as the role', () => {
    const out = nameJob('Cloudflare hiring Data Scientist in Toronto, Ontario, Canada', 'Cloudflare 4310719234', {
      url: 'https://ca.linkedin.com/jobs/view/data-scientist-at-cloudflare-4310719234',
    });
    expect(out).toEqual({ title: 'Data Scientist', company: 'Cloudflare', place: 'Toronto, Ontario, Canada', unread: false });
  });

  it('keeps " in " that belongs to the role, and leaves ordinary titles alone', () => {
    const url = 'https://ie.linkedin.com/jobs/view/x-at-epam-systems-4275393396';
    expect(unwrapHiringTitle('EPAM Systems hiring Automated Testing in JavaScript Trainee ...', '', url)?.title).toBe('Automated Testing in JavaScript Trainee');
    expect(unwrapHiringTitle('We are hiring engineers in Cork', 'Acme', 'https://acme.com/jobs/1')).toBeNull();
    expect(nameJob('Hiring Manager', 'Acme').title).toBe('Hiring Manager');
  });

  it('EMBL JR4992: the check page title gives way to the role in the posting address', () => {
    const url = 'https://embl.wd103.myworkdayjobs.com/en-US/EMBL/job/Heidelberg/Light-Microscopy-Specialist---Automation-and-AI_JR4992';
    expect(titleFromUrl(url)).toBe('Light Microscopy Specialist - Automation and AI');
    expect(nameJob('Just a moment...', '1000 European Molecular Biology Laboratory', { url })).toEqual({
      title: 'Light Microscopy Specialist - Automation and AI',
      company: 'European Molecular Biology Laboratory',
      place: '',
      unread: false,
    });
  });

  it('a title that cannot be read is saved as unread and stays out of Top Matches', () => {
    const out = nameJob('Untitled role', 'Unknown company', { url: 'https://job-boards.greenhouse.io/tigera/jobs/4758936005' });
    expect(out.unread).toBe(true);
    expect(out.title).toBe(UNREAD_TITLE);
    expect(out.company).toBe('Tigera');
    expect(hasRealTitle({ title: out.title })).toBe(false);
    expect(hasRealTitle({ title: 'Just a moment...' })).toBe(false);
    expect(hasRealTitle({ title: 'Data Scientist' })).toBe(true);
  });

  it('re-reads the posting once: the board first, never a check page title', async () => {
    const asked: string[] = [];
    const board = async (url: string) => {
      asked.push(url);
      return new Response(JSON.stringify({ title: 'Senior Software Engineer - Agentic AI Security' }), { status: 200 });
    };
    expect(await readPostingTitle('https://job-boards.greenhouse.io/tigera/jobs/4758936005', board)).toBe('Senior Software Engineer - Agentic AI Security');
    expect(asked).toEqual(['https://boards-api.greenhouse.io/v1/boards/tigera/jobs/4758936005']);

    let calls = 0;
    const checkPage = async () => { calls++; return new Response('<html><head><title>Just a moment...</title></head></html>', { status: 200 }); };
    expect(await readPostingTitle('https://example.com/careers/role-123', checkPage)).toBe('');
    expect(calls).toBe(1);
    expect(titleFromHtml('<script type="application/ld+json">{"@type":"JobPosting","title":"Data Scientist"}</script>')).toBe('Data Scientist');
    expect(titleFromHtml('<title>Open Roles | Datavant</title>')).toBe('');
  });

  it('a help-centre article is not a job', () => {
    expect(isNotAJobUrl('https://help.bullhorn.com/article/Error-Resume-Just-shows-Loading')).toBe(true);
    expect(isNotAJobUrl('https://support.teamtailor.com/en/articles/5053096-recruit-safely')).toBe(true);
    expect(isNotAJobUrl('https://kb.bullhorn.com/connexys/Content/Topics/English/Candidates.html')).toBe(true);
    expect(isNotAJobUrl('https://boards.greenhouse.io/acme/jobs/1')).toBe(false);
    expect(isNotAJobUrl('https://helpscout.com/careers/engineer-123')).toBe(false);
  });
});

describe('saved and shown records use the same rules', () => {
  it('tidies a job when it is saved', () => {
    const out = tidyJobForSave({
      title: 'Just a moment...',
      company: '1000 European Molecular Biology Laboratory',
      location: 'Heidelberg',
      url: 'https://embl.wd103.myworkdayjobs.com/en-US/EMBL/job/Heidelberg/Light-Microscopy-Specialist---Automation-and-AI_JR4992',
    });
    expect(out.title).toBe('Light Microscopy Specialist - Automation and AI');
    expect(out.company).toBe('European Molecular Biology Laboratory');
  });

  it('shows an older row the same way without rewriting it', () => {
    const row = { title: 'Software Tester', company: '100000 Motorola Solutions', location: 'Cork', platform: 'workday' };
    expect(displayJob(row).company).toBe('Motorola Solutions');
    expect(row.company).toBe('100000 Motorola Solutions');
  });

  it('leaves a good record exactly as it is', () => {
    const row = { title: 'Account Executive - Enterprise Germany', company: 'Stripe', location: 'Dublin', url: 'https://stripe.com/jobs/listing/x/123' };
    expect(tidyJobForSave(row)).toEqual(row);
  });
});
