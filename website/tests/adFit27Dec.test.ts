// 27 December 2026 (extension 3.13.120): on the website too, each role leads
// with the work the ad asks about, and a name the ad uses never costs a bullet.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as fit from '../supabase/functions/_shared/adFit';
import * as finish from '../supabase/functions/_shared/finishCv';
import { saysLess } from '../supabase/functions/_shared/extensionParity';
import { composeRecruiterSummary } from '../supabase/functions/_shared/recruiterSummary';

const FX = join(import.meta.dir, 'fixtures');
const base = readFileSync(join(FX, 'max-tailor-base-cv.txt'), 'utf8');
const ad = (n: string) => readFileSync(join(FX, 'ads-26dec', `${n}.txt`), 'utf8');
const SEC = 'Senior Cloud Security Engineer. '.repeat(2) + 'You will secure our AWS cloud. Cloud security, access control, encryption and security architecture. Lead security incident response and on-call. Security engineering experience, threat detection, security monitoring, infrastructure as code with Terraform.';
const titled = (t: string) => { const L = base.split('\n'); L[1] = t; return L.join('\n'); };
const jobs = (t: string) => t.split(/\nPROJECTS/)[0].split('\n').filter((x) => /^- /.test(x));
const leads = (cv: string, co: string) => { const L = cv.split('\n'); return L.slice(L.findIndex((x) => x.startsWith(co))).find((x) => /^- /.test(x)) || ''; };

describe('the work the ad asks about comes first', () => {
  test('security', () => expect(leads(fit.bulletsForThisAd(titled('Senior Cloud Security Engineer'), SEC, ''), 'Accenture')).toMatch(/security architecture/));
  test('pre-sales', () => expect(leads(fit.bulletsForThisAd(titled('Sales Engineer'), ad('jazz'), ''), 'Accenture')).toMatch(/pre-sales bids/));
  test('nothing lost, nothing reworded, a second pass moves nothing', () => {
    for (const n of ['bamboo', 'jazz', 'pin', 'pay', 'orn', 'toast']) {
      const one = fit.bulletsForThisAd(titled('Platform Engineer'), ad(n), '');
      expect(jobs(one).sort()).toEqual(jobs(titled('Platform Engineer')).sort()); expect(fit.bulletsForThisAd(one, ad(n), '')).toBe(one);
    }
  });
});
test('what the job leaves to others is not in Skills', () => {
  const cv = 'Sam\nEngineer\n\nTECHNICAL SKILLS\nTools: Python, TypeScript, AWS, MCP, Notion\nJob skills: Procurement, Vendor management, Slack, Automation\n\nEDUCATION\nMSc';
  const out = fit.skillsForThisAd(cv, ad('pin'), '');
  expect(out).not.toMatch(/Procurement|Vendor/); expect(out).toMatch(/Job skills: Slack, Automation/);
});
test('a name neither the profile nor the CV shows gives way to a bullet', () => {
  const bullets = Array.from({ length: 6 }, (_, i) => `- Built service ${i} ${Array.from({ length: 150 }, (_, k) => `part${i}x${k}`).join(' ')}.`);
  const page = (b: string[], skills: string) => `Sam\nEngineer\n\nPROFESSIONAL EXPERIENCE\nAcme\tDublin\nEngineer\n2020 - Present\n${b.join('\n')}\n\nTECHNICAL SKILLS\nTools: Python, SQL, AWS\nJob skills: ${skills}\n\nEDUCATION\nMSc`;
  const many = Array.from({ length: 80 }, (_, i) => `Vector${i}`).join(', ');
  const out = finish.everyBullet(page(bullets.slice(0, 5), many), page(bullets, many), '["Python","SQL","AWS"]');
  expect(jobs(out).length).toBe(6); expect(out).toMatch(/Python, SQL, AWS/);
});
test('"billions of requests" is a figure', () => {
  const own = 'Build and own Python and C++ backend services, serving billions of requests daily, and cut response times.';
  expect(saysLess(own, 'Designed and implemented backend services in Python and C++, optimising for high availability and low latency for all.')).toBe(true); expect(saysLess(own, own)).toBe(false);
});
test('no mentoring as the one result, no C++ to fill the row', () => {
  const s = composeRecruiterSummary(titled('Platform Engineer'), ad('bamboo'), 'DOCOsoft', base);
  expect(s).toMatch(/ At [A-Z]/); expect(s).not.toMatch(/C\+\+|, (?:mentored|chaired|trained) /);
});
