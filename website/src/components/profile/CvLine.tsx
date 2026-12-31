import { RoleCv } from '../../../supabase/functions/_shared/roleCv';

/** One CV bullet, with its result in bold as the PDF prints it. */
export function CvLine({ text }: { text: string }) {
  const parts = RoleCv.strong(text);
  return parts ? <>{parts[0]}<strong>{parts[1]}</strong>{parts[2]}</> : <>{text}</>;
}
