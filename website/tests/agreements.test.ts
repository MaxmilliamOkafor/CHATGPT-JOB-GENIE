import { describe, expect, it } from 'vitest';
import { agreementAsks, profileAnswer } from '../supabase/functions/_shared/applicationAnswers';

const HELD = [
 "Are you bound by a continuing confidentiality or patent agreement or any agreements that contain a restrictive covenant including a non-compete, non-solicitation or non-disclosure?",
 "Are you subject to a non-compete agreement?",
 "Are you restricted by a non-competition clause?",
 "Are you bound by any confidentiality agreement?",
 "Are you currently bound by a confidentiality, non-disclosure or invention assignment agreement with a current or former employer?",
 "Are you party to any non-disclosure agreement (NDA) with a previous employer?",
 "Do you have any patent or invention assignment agreements with a former employer?",
 "Do you have any agreements with current or former employers that would restrict your ability to work for us?",
 "Have you signed a non-compete, non-solicit or confidentiality agreement with your current employer?",
 "Are you under any contractual obligation or restrictive covenant that could limit your ability to perform this job?",
 "Are you bound by any agreements, such as non-solicitation or trade secret agreements, that may affect your employment with us?",
 "Are you subject to any post-employment restrictions?",
 "Do you have a non-compete?"
];
const FREE = [
 "Are you free from any non-compete or restrictive covenant?",
 "Can you confirm that you are not bound by any non-compete agreement?"
];
const OTHER = [
 "Are you willing to sign a confidentiality agreement?",
 "Would you be willing to sign a non-disclosure agreement?",
 "Are you willing to sign a non-compete agreement?",
 "Do you agree to keep the interview process confidential?",
 "Do you have experience drafting non-disclosure agreements?",
 "Do you have experience with patent law?",
 "If you are bound by a non-compete agreement, please describe it.",
 "Do you have any prior inventions to exclude from the invention assignment agreement?"
];

describe('agreements you are bound by (none, 29 Dec 2026)', () => {
  const ask = (label: string) => profileAnswer({ label, options: ['Yes', 'No'] } as any, {});
  it('bound by one: No', () => { for (const q of HELD) expect([q, ask(q)]).toEqual([q, 'No']); });
  it('free of any: Yes', () => { for (const q of FREE) expect([q, ask(q)]).toEqual([q, 'Yes']); });
  it('signing one, or experience with them, is another question', () => { for (const q of OTHER) expect([q, agreementAsks(q)]).toEqual([q, '']); });
});
