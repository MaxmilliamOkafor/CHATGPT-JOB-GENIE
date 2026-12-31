import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentTitle, cvBullets, monthYear, previewBullets, previewCv, profileCvText, skillNames } from '../src/lib/previewCv';

// Max, 31 Dec 2026: the CV preview in Settings is the CV Job Genie writes now.
const job = (company: string, title: string, startDate: string, endDate: string, bullets: string[]) => ({ company, title, startDate, endDate, location: 'London, United Kingdom', bullets });
const profile = {
  first_name: 'Maxmilliam', last_name: 'Okafor', city: 'Dublin', country: 'Ireland', phone: '+353 1 234 5678', email: 'someone@example.com', linkedin: 'https://www.linkedin.com/in/someone/',
  professional_experience: [
    job('Meta', 'Software Engineer', '2023-01', 'Present', ["Build and own Python and C++ backend services for Meta's ads delivery platform, serving billions of requests daily, and cut response times by running downstream calls in parallel.", 'Rewrote the internal campaign diagnostics tool in React, TypeScript and GraphQL. It had been slow enough that sales engineers raised tickets rather than use it, and the rewrite cleared most of that queue.', "Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one so the data is ready before the reporting team's deadline rather than after it."]),
    job('Solim Health', 'AI Product Manager', '2022-08', '2022-12', ['Owned the product roadmap and wrote requirements and acceptance criteria for every release across a five month contract, all shipped on the dates committed to the clinical team.', 'Developed a clinician dashboard in React and TypeScript with a TensorFlow.js avatar that ran cognitive screenings in the browser and kept patients engaged through an uncomfortable assessment.']),
    job('Accenture', 'Solutions Architect', '2021-04', '2022-07', ['Acted as technical lead on 5 pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs.', 'Chaired the architecture review board across 3 client accounts and mentored 4 consultants through AWS certification.']),
    job('Citi', 'Data Analyst', '2019-05', '2021-03', ['Automated the daily regulatory data feed using Airflow and SQL Server after 3 late submissions in a single year, and it met every deadline thereafter.', 'Rebuilt the credit risk reporting suite in SQL and Python for a consumer lending portfolio, replacing 4 conflicting sources with a single agreed set of exposure figures used daily by risk and finance.']),
    job('Citi', 'Junior Analyst', '2017-08', '2019-04', ['Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite, cutting the month-end reporting cycle from 9 working days to 3 and removing the manual rebuild entirely.', 'Trained 24 analysts across the London and Belfast offices in SQL and Power BI, reducing turnaround on routine data requests to same day.']),
  ],
  skills: [{ name: 'Python', years: 8 }, { name: 'SQL' }, 'SaaS', { name: 'React' }, { name: 'AWS' }, { name: 'Docker' }, { name: 'python' }, { name: '' }],
  relevant_projects: [{ name: 'SignalDesk', techStack: 'Python', bullets: ['Streams live news.'], liveUrl: 'https://example.com' }],
  education: [{ degree: 'BSc Computer Science', institution: 'University of Derby', end_year: 'July 2020' }],
  certifications: ['CISSP'], certifications_hidden: true,
  languages: [{ name: 'English', proficiency: 'Native' }],
};
test('the preview is the version C CV for the role typed', () => {
  const csm = previewCv(profile, 'Customer Success Manager');
  expect(csm.text).toContain('\nCustomer Success Manager\n');
  expect(csm.text).toContain('CORE COMPETENCIES');
  expect(csm.text).toMatch(/PROFESSIONAL SUMMARY\n.*Accenture Solutions Architect with 9\+ years at Meta/);
  expect(csm.text).toContain('(Power BI, Tableau)');
  const own = previewCv(profile);
  expect(own.title).toBe('Software Engineer');
  expect(own.text).not.toBe(csm.text);
  for (const cv of [csm, own]) for (const b of cv.text.match(/^- .*$/gm) || []) expect(b.length).toBeLessThan(125);
});
test('skills stored as names or as records are all read, once each', () => {
  expect(skillNames(profile.skills)).toEqual(['Python', 'SQL', 'SaaS', 'React', 'AWS', 'Docker']);
  expect(skillNames({ technical: [] })).toEqual([]);
});
test('dates, hidden certificates and an empty profile', () => {
  expect([monthYear('2023-01'), monthYear('12-2022'), monthYear('Present'), monthYear('2019')]).toEqual(['Jan 2023', 'Dec 2022', 'Present', '2019']);
  expect(profileCvText(profile, 'X')).not.toContain('CISSP');
  expect(profileCvText({ ...profile, certifications_hidden: false }, 'X')).toContain('CERTIFICATIONS\nCISSP');
  expect(currentTitle(null)).toBe('');
  expect(() => previewCv(null)).not.toThrow();
});
test('Settings shows the layout in use, not the old one', () => {
  const src = (f: string) => readFileSync(join(import.meta.dir, '../src', f), 'utf8');
  const modal = src('components/profile/CVPreviewModal.tsx');
  expect(modal).toContain('previewCv(');
  expect(modal).not.toContain('profileData');
  expect(modal).not.toContain('Job Title (Italic)');
  // Max, 31 Dec: "Put the old Skills box back only".
  expect(src('pages/Profile.tsx')).toContain('Prints as one section');
  expect(src('pages/Profile.tsx')).toContain('cvBullets(localProfile, expIndex)');
});
test('Work Experience shows the version C bullets and leaves the saved text alone', () => {
  const before = JSON.stringify(profile);
  const all = profile.professional_experience.map((_, i) => cvBullets(profile, i));
  expect(all[0]).toContain("Rewrote a slow diagnostics tool, clearing most of the sales engineers' ticket queue (React, TypeScript, GraphQL).");
  expect(all[4][0]).toBe('Cut month-end reporting from 9 working days to 3 by replacing a 40-tab Excel pack (Power BI, Tableau).');
  for (const b of all.flat()) expect(b).not.toMatch(/[*{}]/);
  // What a CV prints is what Settings lists.
  previewBullets(profile).forEach((bs, i) => { expect(bs.length).toBeGreaterThan(1); for (const b of bs) expect(all[i]).toContain(b); });
  // A new bullet of his is shown as he wrote it, and other people's jobs are untouched.
  const p = structuredClone(profile);
  p.professional_experience[0].bullets.push('Ran the annual hackathon.');
  expect(cvBullets(p, 0)).toContain('Ran the annual hackathon.');
  expect(cvBullets({ professional_experience: [job('Acme', 'Clerk', '', '', ['One.', 'Two.'])] }, 0)).toEqual(['One.', 'Two.']);
  expect(cvBullets(null, 0)).toEqual([]);
  expect(previewBullets(null)).toEqual([]);
  expect(JSON.stringify(profile)).toBe(before);
});
