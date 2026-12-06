import { literalPostingTerms } from './postingText.ts';
import { categoriseSkill, isSoftCapability } from './skillsPlacement.ts';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (text: string, term: string) => new RegExp(`(?<![\\w+#])${escape(term)}(?![\\w+#])`, 'i').test(text);
export const NON_SKILLS = /^(?:roadmaps?|strategy|governance|audit|stakeholder management|architecture direction|software engineering|scalability)$/i;
export function handsOnTerm(term: string): boolean {
  return !NON_SKILLS.test(term.trim()) && !isSoftCapability(term) && !/^(?:Agile|Scrum|Agile\/Scrum|Kanban|client|delivery|Network|Cloud|pre-sales|consulting)$/i.test(term.trim());
}

export function employerBrand(raw: string): string {
  const text = String(raw || '').trim().replace(/^[-|]+\s*/, '');
  if (/\bMcKesson\b/i.test(text)) return 'McKesson';
  if (/\bDell Technologies\b/i.test(text)) return 'Dell Technologies';
  if (/^Dell$/i.test(text)) return 'Dell Technologies';
  return text.replace(/\s+(?:Inc\.?|Ltd\.?|Limited|LLC|PLC|Corporation)\b.*$/i, '').trim();
}

export function proseCase(text: string): string {
  return text.replace(/\bapi design\b/gi, 'API design').replace(/\bapis\b/gi, 'APIs')
    .replace(/\bjava\b/gi, 'Java').replace(/\bnode\.js\b/gi, 'Node.js')
    .replace(/\bMicroservices\b/g, 'microservices');
}

/** Tools across the whole section precede named methods; excluded practices never become skills. */
export function toolsFirstSkills(cv: string): string {
  const lines = cv.split('\n');
  const start = lines.findIndex((line) => /^TECHNICAL SKILLS\s*$/i.test(line.trim()));
  if (start < 0) return cv;
  let end = start + 1;
  while (end < lines.length && !/^[A-Z][A-Z &/-]{3,}$/.test(lines[end].trim())) end++;
  const seen = new Set<string>();
  const tools: string[] = [], methods: string[] = [], other: string[] = [];
  for (const line of lines.slice(start + 1, end)) {
    if (/^(?:Languages?(?: & Citizenship)?|Citizenship):/i.test(line.trim())) { other.push(line); continue; }
    const content = line.includes(':') ? line.slice(line.indexOf(':') + 1) : line;
    for (const term of content.split(/[,|]/).map((item) => item.trim()).filter(Boolean)) {
      if (NON_SKILLS.test(term) || /^Agile\/Scrum$/i.test(term)) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      (categoriseSkill(term) === 'methods' || isSoftCapability(term) ? methods : tools).push(proseCase(term));
    }
  }
  const chunks = (items: string[], label: string) => {
    const result: string[] = [];
    for (let i = 0; i < items.length; i += 10) result.push(`${i ? label + ' continued' : label}: ${items.slice(i, i + 10).join(', ')}`);
    return result;
  };
  lines.splice(start + 1, end - start - 1, ...chunks(tools, 'Tools & technologies'), ...chunks(methods, 'Methods & professional skills'), ...other, '');
  return lines.join('\n');
}

/** Repeated product names in outcome prose refer back to the already named technology. */
export function uniqueSummaryTools(summary: string): string {
  let result = proseCase(summary.replace(/\s*\([^)]*\)/g, ''));
  const terms = literalPostingTerms(result).filter(handsOnTerm).sort((a, b) => b.length - a.length);
  for (const term of terms) {
    let seen = false;
    result = result.replace(new RegExp(`(?<![\\w+#])${escape(term)}(?![\\w+#])`, 'gi'), (value) => {
      if (!seen) { seen = true; return value; }
      return 'the same technology';
    });
  }
  return result;
}

/** Export-only degree repairs; saved education dates and titles remain unchanged. */
export function educationWording(text: string): string {
  return text.replace(/\bM\.?Sc\.?\b/gi, 'Master of Science').replace(/Master of Science\s*[|,:-]\s*(?=\n|$)/g, 'Master of Science');
}

/** 5/4/4/3 by newest role. A sole carrier of a posting term always survives. */
export function limitCvBullets(cv: string, requirements: string[]): { cv: string; notes: string[] } {
  const lines = cv.split('\n');
  const start = lines.findIndex((line) => /^PROFESSIONAL EXPERIENCE$/i.test(line.trim()));
  if (start < 0) return { cv, notes: [] };
  let end = start + 1;
  while (end < lines.length && !/^(?:TECHNICAL SKILLS|PROJECTS|CERTIFICATIONS|EDUCATION|LANGUAGES)$/.test(lines[end].trim())) end++;
  const blocks: number[][] = [];
  let indices: number[] = [];
  for (let i = start + 1; i < end; i++) {
    if (/^\s*[-•*]\s+/.test(lines[i])) indices.push(i);
    else if (lines[i].trim() && indices.length) { blocks.push(indices); indices = []; }
  }
  if (indices.length) blocks.push(indices);
  const all = blocks.flat();
  const removed = new Set<number>(), notes: string[] = [];
  blocks.forEach((block, role) => {
    const cap = [5, 4, 4, 3][role] ?? 3;
    const essential = block.filter((i) => requirements.some((term) => whole(lines[i], term) && all.filter((j) => whole(lines[j], term)).length === 1));
    const keep = new Set(essential);
    for (const i of block) if (keep.size < cap) keep.add(i);
    if (keep.size > cap) notes.push(`Role ${role + 1} retains ${keep.size} bullets to preserve sole requirement evidence.`);
    block.forEach((i) => { if (!keep.has(i)) removed.add(i); });
  });
  return { cv: lines.filter((_, i) => !removed.has(i)).join('\n'), notes };
}