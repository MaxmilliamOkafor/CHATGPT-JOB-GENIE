import { stripNonRequirementSections } from './postingRequirements.ts';

/** Repair lost section boundaries without splitting product names such as MongoDB. */
export function restorePostingLines(raw: string): string {
  return String(raw || '')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\b(role|do|experience|qualifications|responsibilities)(?=Our\b|About\b|You\b|Lead\b|At\b|What\b)/g, '$1\n')
    .replace(/([.!?])\s*(?=[A-Z][a-z])/g, '$1\n')
    // Not after a lowercase word and a space: "the responsibilities and
    // complexity associated with each role" (Elastic's pay paragraph) is a
    // sentence, not a heading, and made it the role's responsibilities.
    .replace(/(?<![a-z,;]\s)\s*\b(Core Skills and Qualifications|Basic Qualifications|Preferred Qualifications|About You|What You Will Do|What You'll Do|Responsibilities|Requirements|Qualifications|Benefits|Equal Employment Opportunity|Privacy Notice|Cookie Policy)\s*:?\s*/g, '\n$1:\n');
}

export function postingInput(raw: string): { text: string; noticeOnly: boolean } {
  const restored = restorePostingLines(raw);
  const stripped = stripNonRequirementSections(restored).text;
  const text = stripped.split('\n').filter((line) => !/\b(cookie(?:s|bot)?|onetrust|accept all|manage consent|recruitment database|retain your application|privacy policy)\b/i.test(line)).join('\n').trim();
  const notice = /\b(cookie|privacy|recruitment database|personal data)\b/i.test(restored);
  return { text, noticeOnly: notice && text.replace(/\b(?:notice|policy|settings|preferences)\b/gi, '').trim().length < 50 };
}

/** Mandatory block ends at the next recognised heading, not at the next sentence. */
export function coreRequirements(raw: string): string {
  const text = restorePostingLines(raw);
  const start = text.match(/(?:^|\n)(?:Core Skills and Qualifications|About You|Basic Qualifications):?\s*\n/i);
  if (!start || start.index === undefined) return '';
  const tail = text.slice(start.index + start[0].length);
  return tail.split(/\n(?=(?:[A-Z][A-Za-z &'/-]{2,65}:\s*$|Preferred Qualifications|Responsibilities|Benefits|About Us|What We Offer|Equal Employment|Privacy))/m)[0].trim();
}

// Literal posting terms only: no candidate claims and no inferred tool synonyms.
const TERMS = ['Infrastructure as Code','REST APIs','API design','distributed systems','CI/CD','A/B testing','A/B experiment','prompt engineering','Retrieval-Augmented Generation','RAG','vector databases','model fine-tuning','Machine Learning','Deep Learning','FinOps','Well-Architected Framework','disaster recovery','high availability','serverless','landing zones','TOGAF','Agile','Scrum','Kanban','ITIL','ISO 27001','SOC 2','PCI DSS','GDPR','CISSP','CISM','CCNA','PMP','JavaScript','TypeScript','Java','Python','C++','C#','.NET','Node.js','React','Angular','Vue','Spring Boot','Spring','Django','Flask','FastAPI','Go','Rust','Ruby','PHP','Scala','Kotlin','Swift','SQL','NoSQL','Bash','PowerShell','HTML','CSS','GraphQL','gRPC','REST','APIs','AWS','Azure','GCP','Google Cloud','Kubernetes','Docker','Terraform','Ansible','CloudFormation','Jenkins','GitHub Copilot','GitHub Actions','GitHub','GitLab','Git','Azure DevOps','ArgoCD','Helm','Linux','Windows Server','VMware','EC2','S3','Lambda','EKS','ECS','RDS','SageMaker','Snowflake','BigQuery','Databricks','PostgreSQL','Postgres','pgvector','Pinecone','MongoDB','MySQL','SQL Server','Redis','Elasticsearch','Kafka','RabbitMQ','Airflow','dbt','Spark','Hadoop','TensorFlow','PyTorch','Hugging Face','LangChain','MLflow','scikit-learn','Pandas','NumPy','Power BI','Tableau','Excel','Salesforce','ServiceNow','Jira','Confluence','Okta','SentinelOne','Google Workspace','Microsoft 365','Active Directory','Splunk','Datadog','Grafana','Prometheus','OpenTelemetry','JUnit','Selenium','Playwright','Cypress','Jest','pytest','unit testing','integration testing','microservices','test automation'];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function literalPostingTerms(raw: string): string[] {
  const text = postingInput(raw).text;
  const result: string[] = [];
  for (const term of TERMS) {
    const match = text.match(new RegExp(`(?<![\\w+#])${escape(term)}(?![\\w+#])`, 'i'));
    if (!match) continue;
    if (term === 'GitHub' && !/\bGitHub\b(?!\s+(?:Copilot|Actions))/i.test(text)) continue;
    if (term === 'Go' && !/\b(?:Go(?:lang)?(?:\s+(?:language|programming))?|Python|Java|Rust)\b\s*(?:[,/]|and)/i.test(text) && !/\bGo\s+(?:language|programming)\b/i.test(text)) continue;
    result.push(match[0]);
  }
  // Technical methods/domain requirements in postings that name no vendor tools.
  // Keep their own words, rather than inventing a stack for a pre-sales role.
  for (const phrase of ['Technical Consulting', 'technical solution design', 'Sales Engineering', 'RFI/P/Q', 'data center', 'Network', 'Cloud', 'Tenable', 'CNAPP', 'CSPM', 'CWPP', 'OCI', 'DSPM', 'ASM/EASM', 'Zero Trust', 'NIST Cybersecurity Framework', 'CIS Benchmarks', 'CSA Cloud Controls Matrix', 'CVSS', 'EPSS', 'CISA KEV', 'CCSP', 'CKA', 'HashiCorp Terraform Associate']) {
    const match = text.match(new RegExp(`(?<![\\w+#])${escape(phrase)}(?![\\w+#])`, 'i'));
    if (match && !result.some((term) => term.toLowerCase() === match[0].toLowerCase())) result.push(match[0]);
  }
  const core = coreRequirements(raw);
  return result.sort((a, b) => Number(new RegExp(escape(b), 'i').test(core)) - Number(new RegExp(escape(a), 'i').test(core)) || text.toLowerCase().indexOf(a.toLowerCase()) - text.toLowerCase().indexOf(b.toLowerCase()));
}

export function fallbackKeywords(raw: string) {
  const terms = literalPostingTerms(raw);
  const tools = terms.filter((term) => TERMS.some((known) => known.toLowerCase() === term.toLowerCase()) && !/^(?:Agile|Scrum|Kanban|ITIL|TOGAF|FinOps|RAG|Machine Learning|Deep Learning|distributed systems|API design|serverless|high availability|disaster recovery)$/i.test(term));
  return { source: 'fallback' as const, structured: { required_skills: terms, tools_and_platforms: tools, priority_keywords: terms }, all: terms, highPriority: terms, mediumPriority: [], lowPriority: [], total: terms.length };
}