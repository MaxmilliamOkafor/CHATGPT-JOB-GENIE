// Jobscan's own skill names (18 Dec 2026, A6). When a job ad writes one of
// these word for word and the CV does not show it, it joins the Skills
// section under this spelling: sentence case, acronyms and product names kept.
//
// The extension's full list (JF_VOCAB in cv-polish.js 3.13.44, 302 names from
// 70 real Jobscan reports) is not on GitHub main yet (main holds 3.13.43).
// This file holds the names Max's 18 December brief quotes; replace the array
// with the full list when 3.13.44 is pushed. Nothing else needs to change.
export const JOBSCAN_VOCAB: string[] = [
  "Commercial acumen",
  "Work management",
  "Cloud hosting",
  "Independent thinker",
  "Ability to delegate",
  "Strategic thinker",
  "Building teams",
  "Technical projects",
  "Revenue operations",
  "Problem-solving skills",
  "Demand generation",
  "Design patterns",
  "Effective communication",
  "Relational database",
  "Account-based marketing",
  "Lead generation",
  "Risk assessment",
  "CRM",
  "Microsoft Azure",
  "GitHub",
  "Ruby on Rails",
  "iPaaS",
];
