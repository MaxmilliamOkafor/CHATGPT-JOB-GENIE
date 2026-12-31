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
