/** Job sites whose posting links the queue accepts, matched on the hostname. */
export const SUPPORTED_JOB_SITE_DOMAINS = [
  'greenhouse.io',
  'ashbyhq.com',
  'workday.com',
  'myworkdayjobs.com',
  'workable.com',
  'teamtailor.com',
  'smartrecruiters.com',
  'bamboohr.com',
  'applytojob.com',
  'jazzhr.com',
  'successfactors.com',
  'successfactors.eu',
  'breezy.hr',
  'recruitee.com',
  'oraclecloud.com',
  'dayforcehcm.com',
  'dayforce.com',
  'careerplug.com',
  'lever.co',
  'paylocity.com',
  'manatal.com',
  'ultipro.com',
  'ukg.net',
  'adp.com',
  'icims.com',
  'amazon.jobs',
  'metacareers.com',
  // Existing accepted sites retained for saved queues.
  'jobvite.com',
  'linkedin.com',
  'phenompeople.com',
  'eightfold.ai',
  'clearcompany.com',
  'hrmdirect.com',
];

export function isSupportedJobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (/\/hcmUI\/CandidateExperience\//i.test(parsed.pathname)) return true;
    return SUPPORTED_JOB_SITE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}
