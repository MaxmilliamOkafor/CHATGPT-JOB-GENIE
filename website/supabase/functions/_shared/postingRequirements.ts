// Requirement-only input shared by extraction, tailoring and keyword scores.
const EXCLUDED = /\b(?:benefits?|perks?|pay range|compensation|salary|remuneration|equity|stock|pension|what (?:we|you(?:'|’)ll) (?:offer|get)|why\s+\S+|about (?:us|the company|our)|who we are|our (?:story|values|culture|mission|team|people)|values|culture|diversity|inclusion|belonging|equal (?:employment )?opportunity|eeo|e-verify|legal|privacy|data protection|gdpr|accommodation|disability|how to apply|application (?:process|instructions)|hiring process|interview process|next steps|life at|our offer|package)\b/i;
const REQUIRED = /\b(?:requirements?|qualifications?|skills?|experience|responsibilities|duties|what you(?:'|’)ll do|what you(?:'|’)ll bring|what you (?:will )?(?:be doing|do|bring)|what you bring|bonus points|nice to haves?|what (?:is )?the role|what makes you a great fit|what we(?:'|’)re looking for|about you|you (?:will|should) have|must have|nice to have|the role|role overview|day to day|day-to-day|tech stack|technologies)\b/i;
const LEAD_IN = /^(?:we have|we offer|you(?:'|’)ll get|including)\s*:?$/i;
const NOTICE = /\b(?:your|applicant(?:'s|s')?|candidate(?:'s|s')?)\s+(?:personal\s+)?(?:data|information)\b|\b(?:process|collect|store|hold|retain|use)\s+(?:your\s+)?personal\s+(?:data|information)\b|\bprivacy\s+(?:notice|policy|statement)\b|\b(?:applicant|candidate|recruitment)\s+privacy\b|\bdata\s+protection\s+(?:notice|policy|statement)\b/i;
export const isApplicantDataNotice = (line: string): boolean => NOTICE.test(line);

export function stripNonRequirementSections(jobDescription: string): { text: string; removedSections: string[] } {
  const kept: string[] = [], removedSections: string[] = [];
  let skipping = false;
  const plain = String(jobDescription || '').replace(/<\/(?:p|div|li|h[1-6])>/gi, '\n').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/(?:^|\s)(Why [A-Za-z][\w &'-]{0,45}?|About us|Benefits?(?:\s*&\s*Perks)?|Perks|Pay Range|Compensation|What we offer|What You(?:'|’)ll Do|What You(?:'|’)ll Bring|What Makes You a Great Fit|Requirements|Responsibilities|Qualifications|Equal (?:Employment )?Opportunity|We have|We offer|You(?:'|’)ll get|Including):\s*/gi, '\n$1:\n');
  for (const line of plain.split(/\r?\n/)) {
    const heading = line.trim().replace(/^#{1,6}\s*|\*\*/g, '');
    const leadIn = LEAD_IN.test(heading);
    const headingShaped = heading && heading.length <= 80 && (/:$/.test(heading) || (!/[.!?]$/.test(heading) && heading.split(/\s+/).length <= 8 && /^[A-Z]/.test(heading)));
    const regulationRequirement = /\b(?:gdpr|data protection|privacy|legal)\b/i.test(heading) && /\b(?:experience|exposure|knowledge|understanding|working|with|skills?)\b/i.test(heading) && !isApplicantDataNotice(heading);
    if (!leadIn && headingShaped) {
      if (EXCLUDED.test(heading) && !regulationRequirement) {
        skipping = true;
        removedSections.push(heading.replace(/:$/, ''));
        continue;
      }
      // Unknown headings and short list lead-ins cannot reopen a benefits section.
      if (REQUIRED.test(heading) || regulationRequirement) skipping = false;
    }
    if (!skipping && !isApplicantDataNotice(line) && !/\b(?:equal[- ]opportunity employer|all qualified applicants|without regard to race)\b/i.test(line)) kept.push(line);
  }
  // Never restore removed boilerplate, even when it is most of the posting.
  return { text: kept.join('\n').trim(), removedSections };
}

/**
 * Role duties and requirements only. Employer pitches before "About the role"
 * and everything from salary, benefits or a renewed employer pitch onwards go.
 */
export function rolePostingText(jobDescription: string): string {
  if (!String(jobDescription || '').trim()) return '';
  const text = String(jobDescription || '').replace(/\r/g, '');
  const lines = text.split('\n');
  const startPattern = /^(?:about the role|job responsibilities|job requirements|responsibilities|requirements|qualifications|core skills and qualifications|basic qualifications|the role|what (?:is )?the role|what you(?:'|’)ll (?:be )?do(?:ing)?|what you will (?:be )?do(?:ing)?)\s*[?:]?/i;
  const endPattern = /^(?:salary range|compensation|benefits?|perks?|here (?:are|is).*benefits?|join\s+\S+|equal employment|eeo|privacy|who we are|about (?:us|the company)|why\s+\S+|love (?:how|whom|what))\b/i;
  let start = lines.findIndex((line) => startPattern.test(line.trim().replace(/^#{1,6}\s*|\*\*/g, '')));
  if (start < 0) start = 0;
  let end = lines.length;
  const clean = (l: string) => l.trim().replace(/^#{1,6}\s*|\*\*/g, '');
  for (let i = start + 1; i < lines.length; i++) {
    const h = clean(lines[i]);
    if (!endPattern.test(h)) continue;
    // An employer pitch ("Why join us") placed BETWEEN the role and its
    // duties (Elastic, 13 Dec 2026) is skipped, not the end: the role
    // carries on at the next duties or requirements heading.
    if (/^why\s+\S+/i.test(h) && lines.slice(i + 1).some((l) => startPattern.test(clean(l)) || (clean(l).length <= 80 && REQUIRED.test(clean(l)) && !EXCLUDED.test(clean(l))))) continue;
    end = i; break;
  }
  const role = lines.slice(start, end).join('\n');
  return stripNonRequirementSections(role).text;
}