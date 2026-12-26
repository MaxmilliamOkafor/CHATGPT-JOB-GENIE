// ============================================================
// THE OPENING NAMES THE WORK (26 Dec 2026).
//
// The opening named a need only when one of the ad's first three terms was
// spelled the same way in a saved bullet. Toast's were Kotlin, Java and Spark
// and DOCOsoft's Azure, OAuth2 and Bash, so both letters opened "because it
// builds on the work I did at Meta", a line that fits any job. The ads also
// asked for data pipelines, infrastructure as code and CI/CD, which the CV
// shows in its own words ("PySpark and Presto pipeline", "Terraform modules").
//
// A kind of work is named only when the ad asks for it AND a saved bullet
// shows it. Nothing here is ever claimed from the ad alone.
// ============================================================

export interface LetterTheme { label: string; asked: RegExp; shown: RegExp }

export const LETTER_THEMES: LetterTheme[] = [
  { label: 'data pipelines', asked: /\b(?:data|streaming|batch|etl|elt) pipelines?\b|\bETL\b|\bELT\b|\bdata (?:platforms?|infrastructure|engineering|ingestion|lakehouse)\b/gi, shown: /\b(?:PySpark|Spark|Airflow|Presto|dbt)\b|\bdata (?:pipelines?|feed)\b/i },
  { label: 'infrastructure as code', asked: /\binfrastructure[- ]as[- ]code\b|\bIaC\b|\bTerraform\b|\bBicep\b|\bCloudFormation\b|\bPulumi\b/gi, shown: /\bTerraform\b|\bHelm charts?\b|\binfrastructure as code\b/i },
  { label: 'CI/CD', asked: /\bCI\s*\/\s*CD\b|\bcontinuous (?:integration|delivery|deployment)\b|\bprogressive delivery\b|\brelease engineering\b|\bdeployment (?:pipelines?|strategies)\b/gi, shown: /\bGitHub Actions\b|\bArgoCD\b|\bJenkins\b|\bCI\/CD\b/i },
  { label: 'production monitoring', asked: /\bobservability\b|\bmonitoring\b|\balerting\b|\bSLOs?\b|\bSLIs?\b/gi, shown: /\bmonitoring and alerting\b|\bPrometheus\b|\bGrafana\b/i },
  { label: 'incident response', asked: /\bincident (?:response|management)\b|\bon-?call\b/gi, shown: /\bincident response\b|\bon-?call\b/i },
  { label: 'backend services', asked: /\bback-?\s?end\b|\bmicroservices?\b|\bdistributed systems?\b|\bREST(?:ful)? APIs?\b/gi, shown: /\bback-?end services?\b|\bmicroservices\b/i },
  { label: 'cloud migration', asked: /\bcloud migrations?\b|\bmigrat\w+ (?:\w+ ){0,5}(?:to|into) (?:the )?(?:cloud|AWS|Azure|GCP)\b|\blegacy (?:modernisation|modernization|migration)\b/gi, shown: /\bfrom a legacy application to AWS\b|\bcloud migration\b/i },
  { label: 'machine learning', asked: /\b[Mm]achine [Ll]earning\b|\bML\b|\b[Aa]pplied (?:AI|[Ss]cien\w+)\b|\bAI models?\b|\bPyTorch\b|\bTensorFlow\b|\bdeep learning\b/g, shown: /\bPyTorch\b|\branking model\b|\bmachine learning\b/i },
  { label: 'natural language processing', asked: /\bNLP\b|\bnatural language\b|\bspeech (?:recognition|analysis|processing)\b/gi, shown: /\bnatural language processing\b|\bNLP\b|\bNLTK\b/i },
  { label: 'security architecture', asked: /\bsecurity architect\w*\b|\baccess control\b|\bleast[- ]privilege\b|\bISO 27001\b|\bnetwork segmentation\b/gi, shown: /\bsecurity architecture\b|\bISO 27001\b/i },
  { label: 'pre-sales', asked: /\bpre-?\s?sales\b|\bRFPs?\b|\bsales engineer\w*\b|\bsolutions? engineer\w*\b|\btechnical demos?\b/gi, shown: /\bpre-?sales bids?\b/i },
  { label: 'product roadmaps', asked: /\bproduct (?:roadmaps?|strategy|requirements|backlog)\b|\broadmaps?\b/gi, shown: /\bproduct roadmap\b/i },
  { label: 'web interfaces', asked: /\bReact(?:\.js)?\b|\bfront-?\s?end\b|\bfull-?\s?stack\b/gi, shown: /\bReact\b/i },
  { label: 'anti-money-laundering analysis', asked: /\bfraud\b|\banti[- ]money[- ]laundering\b|\bAML\b|\bfinancial crime\b/gi, shown: /\banti[- ]money[- ]laundering\b|\bAML\b|\bfraud\b/i },
  { label: 'credit risk reporting', asked: /\bcredit risk\b|\bIFRS 9\b/gi, shown: /\bcredit risk\b|\bIFRS 9\b/i },
  { label: 'regulatory reporting', asked: /\bregulatory (?:reporting|returns|submissions?|data)\b/gi, shown: /\bregulatory (?:data|reporting)\b/i },
  { label: 'reporting dashboards', asked: /\bdashboards?\b|\breporting\b|\bbusiness intelligence\b|\bPower BI\b|\bTableau\b/gi, shown: /\bPower BI\b|\bTableau\b|\breporting suite\b/i },
  { label: 'requirements gathering', asked: /\b(?:gather\w*|collect\w*|captur\w*|elicit\w*) (?:\w+ ){0,3}requirements\b|\brequirements (?:gathering|analysis|elicitation)\b|\bbusiness analy\w+\b/gi, shown: /\bcollected requirements\b|\bwrote requirements\b/i },
  { label: 'clinical software', asked: /\bclinical\b|\bclinicians?\b|\bpatients?\b|\bhealthcare\b/gi, shown: /\bclinicians?\b/i },
];

/**
 * The kinds of work this ad asks for that a saved bullet shows, the most asked
 * first. The job's own title counts for more than its text, and a word the ad
 * says once in passing is not what the job "centres on".
 */
export function sharedThemes(title: string, rolePosting: string, bullets: string[]): LetterTheme[] {
  const said = (theme: LetterTheme, text: string) => (String(text || '').match(theme.asked) || []).length;
  return LETTER_THEMES
    .map((theme, index) => ({ theme, index, n: Math.min(said(theme, rolePosting), 6) + (said(theme, title) ? 6 : 0) }))
    .filter((x) => x.n >= 2 && bullets.some((b) => x.theme.shown.test(b)))
    .sort((a, b) => b.n - a.n || a.index - b.index)
    .map((x) => x.theme);
}
