/**
 * The CV preview in Settings, written by the same version C code as every
 * tailored CV (roleCvSource.js), from the profile as it is on screen.
 * Preview only: nothing here is saved or sent.
 */
import { RoleCv } from '../../supabase/functions/_shared/roleCv';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const bare = (url: unknown) => String(url || '').trim().replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/+$/, '');
const linesOf = (item: any): string[] =>
  (list(item?.bullets).length ? list(item.bullets) : String(item?.description || '').split(/\r?\n/))
    .map((b) => String(b || '').replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

/** "2023-01" and "01-2023" read "Jan 2023"; anything else is left as written. */
export function monthYear(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/present|current/i.test(s)) return 'Present';
  const m = /^(\d{4})-(\d{1,2})/.exec(s), n = /^(\d{1,2})[-/](\d{4})$/.exec(s);
  const month = MONTHS[Number(m ? m[2] : n ? n[1] : 0) - 1], year = m ? m[1] : n ? n[2] : '';
  return month ? `${month} ${year}` : s;
}

/** The skills on the profile, one name each, first come first. */
export function skillNames(skills: unknown): string[] {
  const seen = new Set<string>();
  return list(skills)
    .map((s) => String((typeof s === 'string' ? s : s?.name) || '').trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && !!seen.add(s.toLowerCase()));
}

/** The role the preview is written for until another is typed. */
export const currentTitle = (profile: any): string => String(list(profile?.professional_experience)[0]?.title || '').trim();

/** The profile as the plain-text CV the shared code reads. */
export function profileCvText(profile: any, title: string): string {
  const p = profile || {};
  const out: string[] = [`${p.first_name || ''} ${p.last_name || ''}`.trim(), title];
  const add = (heading: string, lines: string[]) => { if (lines.some(Boolean)) out.push('', heading, ...lines); };
  out.push([p.city, p.country].filter(Boolean).join(', '));
  out.push([p.phone, p.email, bare(p.linkedin), bare(p.github), bare(p.portfolio)].filter(Boolean).join(' · '));

  const jobs = list(p.professional_experience);
  add('PROFESSIONAL SUMMARY', [`${title} with experience at ${[...new Set(jobs.map((j) => j?.company).filter(Boolean))].join(', ')}.`]);
  add('PROFESSIONAL EXPERIENCE', jobs.flatMap((j, i) => [
    ...(i ? [''] : []),
    [j?.company, j?.location].filter(Boolean).join('\t'),
    j?.title || '',
    [monthYear(j?.startDate), monthYear(j?.endDate)].filter(Boolean).join(' - '),
    ...linesOf(j).map((b) => `- ${b}`),
  ]));
  add('TECHNICAL SKILLS', skillNames(p.skills).length ? [`Job skills: ${skillNames(p.skills).join(', ')}`] : []);
  add('PROJECTS', list(p.relevant_projects).flatMap((r, i) => [
    ...(i ? [''] : []),
    r?.name || '',
    ...(r?.techStack ? [String(r.techStack)] : []),
    ...linesOf(r).map((b) => `• ${b}`),
    ...(r?.liveUrl || r?.codeUrl ? [[r?.liveUrl && `Live demo: ${r.liveUrl}`, r?.codeUrl && `Code: ${r.codeUrl}`].filter(Boolean).join(' | ')] : []),
  ]));
  add('EDUCATION', list(p.education).flatMap((e, i) => [
    ...(i ? [''] : []),
    e?.degree || '',
    [e?.institution || e?.school, /\d{4}/.exec(String(e?.graduation_year || e?.end_year || ''))?.[0]].filter(Boolean).join(' '),
  ]));
  const off = new Set(list(p.certifications_excluded).map((c) => String(c).toLowerCase()));
  if (!p.certifications_hidden) add('CERTIFICATIONS', [list(p.certifications).filter((c) => !off.has(String(c).toLowerCase())).join(', ')]);
  add('LANGUAGES', [list(p.languages).map((l) => (typeof l === 'string' ? l : `${l?.name}${l?.proficiency ? ` (${l.proficiency})` : ''}`)).join(', ')]);
  return out.join('\n') + '\n';
}

/** The CV for that role: version C when the profile holds the jobs it knows, else the profile as it is. */
export function previewCv(profile: any, role?: string): { text: string; title: string } {
  const title = String(role || '').trim() || currentTitle(profile) || 'Curriculum Vitae';
  const text = profileCvText(profile, title);
  const p = profile || {};
  const facts = [p.professional_experience, p.relevant_projects, p.skills, p.certifications_hidden ? [] : p.certifications, p.education].map((v) => JSON.stringify(v || '')).join('\n');
  return { text: RoleCv.finish(text, { title, posting: '', facts }).text, title };
}

const jobKey = (job: any): string => {
  const co = String(job?.company || ''), title = String(job?.title || '');
  if (/solim/i.test(co)) return 'solim';
  if (/accenture/i.test(co)) return 'acc';
  if (/\bmeta\b/i.test(co)) return 'meta';
  return /citi/i.test(co) ? (/junior|intern/i.test(title) ? 'cja' : 'cda') : '';
};

/**
 * Every one-line bullet the CVs can use for one job, read from the saved text.
 * Display only. Go is named only on a CV whose ad asks for it. A saved bullet the CV code has no short line for is shown as written.
 */
export function cvBullets(profile: any, index: number): string[] {
  const job = list(profile?.professional_experience)[index], saved = linesOf(job);
  const work: any[] = (RoleCv as any)._work, oneLine: (s: string) => boolean = (RoleCv as any).oneLine;
  const text = saved.join('\n'), key = jobKey(job);
  const lines = work.filter((w) => w.co === key && w.t && w.fact.test(text)).map((w) => {
    const base: string = typeof w.t === 'string' ? w.t : w.t[''];
    const tools: string[] = (w.tools || []).filter((t: string) => t !== 'Go' && (t === 'NLP' || text.toLowerCase().includes(t.toLowerCase())));
    for (let k = Math.min(3, tools.length); k > 0; k--) {
      const s = base.replace('{}', ` (${tools.slice(0, k).join(', ')})`);
      if (oneLine(s)) return s.replace(/\*/g, '');
    }
    return base.replace('{}', '').replace(/\*/g, '');
  });
  if (lines.length < 2) return saved;
  return lines.concat(saved.filter((b) => !work.some((w) => w.fact.test(b)) && !/\b(?:HIPAA|patient data)\b/i.test(b)));
}

/** The bullets of each job, in order, on the CV for that role with no job ad. */
export function previewBullets(profile: any, role?: string): string[][] {
  const jobs = list(profile?.professional_experience);
  const body = /\nPROFESSIONAL EXPERIENCE\n([\s\S]*?)(?=\n\n[A-Z][A-Z &]+\n|$)/.exec(previewCv(profile, role).text)?.[1] || '';
  const found = body.split(/\n\s*\n/).map((b) => b.split('\n').filter((l) => /^- /.test(l)).map((l) => l.slice(2)));
  return found.length === jobs.length ? found : jobs.map(linesOf);
}
