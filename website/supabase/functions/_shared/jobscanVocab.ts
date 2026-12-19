// Jobscan's own skill names (18 Dec 2026, A6): JF_VOCAB from cv-polish.js in
// extension 3.13.47 (3.13.56 additions included), the names Jobscan listed in 70 real reports, in the
// extension's own spelling and order. When a job ad writes one of these word
// for word and the CV does not show it, it joins the Skills section in
// sentence case with acronyms and product names kept (JOBSCAN_PROPER).
// tests/december18.test.ts checks this list against cv-polish.js.
export const JOBSCAN_VOCAB: string[] = [
  "A/B Testing", "Ability to collaborate", "Ability to delegate", "Ability to lead", "Ability to work independently", "Able to prioritize",
  "Access control", "Access management", "Account Management", "Account Strategy", "Account-based marketing", "Accounting practices",
  "Accounting systems", "Accounts Receivable", "Adaptable", "Advanced analytics", "Advanced sql skills", "Advocacy", "Algorithms",
  "Analytical", "Analytics", "Analytics Engineering", "Analytics Tools", "API", "Articulate", "Artificial intelligence",
  "Attention to Detail", "Audit trails", "Automated Testing", "Automation", "AWS", "B2B", "B2C", "Best practice", "Bilingual", "Billing",
  "Brainstorming", "Build relationships", "Building teams", "Business analysis", "Business Analytics", "Business case",
  "Business intelligence", "Business leadership", "Business Requirements", "Business reviews", "Business strategy", "C/c++", "CI/CD",
  "Client interaction", "Cloud architecture", "Cloud hosting", "Cloud infrastructure", "Coach", "Coachable", "CloudFormation",
  "Code review", "Coding", "Collaboration", "Collaboration skills", "Collaborative", "Commercial acumen", "Committed", "Communication",
  "Communication skills", "Competitive landscape", "Computer systems", "Confidentiality", "Consistent", "Consulting", "Contact center",
  "Creative", "Creative problem solver", "Creativity", "Credit risk", "Critical thinker", "Critical thinking skills", "CRM",
  "Cross-functional collaboration", "Cross-functional team", "Customer focus", "Customer Needs", "Customer Success", "Customer-centric",
  "Customer-facing", "Cybersecurity", "Data analysis", "Data analytics", "Data Engineering", "Data governance", "Data Infrastructure",
  "Data integrity", "Data manipulation", "Data Modeling", "Data processing", "Data processing systems", "Data protection", "Data quality",
  "Data science", "Data security", "Data Structures", "Data warehouse", "Data warehousing", "Data-driven", "Database Programming",
  "Database technologies", "Deal pricing", "Debugging", "Decision making", "Deep learning", "Demand generation", "Demonstrations",
  "Dependable", "Design patterns", "Design templates", "Detail-oriented", "Digital content", "Digital engagement", "Distributed Systems",
  "Django", "Documentation", "Domain knowledge", "Educate customers", "Effective communication", "Elasticsearch", "Emerging technologies",
  "Empathy", "Encryption", "Engineering practices", "Entrepreneurial", "Excellent written communication", "Exercise sound judgment",
  "Experiments", "Exploratory data analysis", "Failure modes", "Feasibility", "Feature engineering", "Finance reporting", "Fintech",
  "Forecasts", "Full Stack", "Git", "Github", "Go-To-Market", "Google analytics", "Graphql", "GRC", "Growth mindset", "GTM",
  "Highly competitive", "Hive", "Honest", "Identify trends", "Identifying opportunities", "Incident response", "Independent thinker",
  "Instrumentation", "Integration patterns", "Intellectual property", "Interacting with customers", "Internal controls",
  "Interpersonal skills", "Java", "Knowledge base", "Javascript", "KYC", "Large Language Models", "Large scale distributed systems",
  "LDAP", "Leadership", "Leadership skills", "Licensing", "Listening", "LLMs", "Localization", "Looker", "Machine learning",
  "Manage a team", "Manage multiple projects", "Management consulting", "MCP", "Mentoring", "Mentorship", "Meticulous", "Microsoft azure",
  "Mlops", "Ms excel", "Network security", "Neural networks", "NLP", "Node.js", "Numpy", "Operational excellence", "Operational Support",
  "Organizational skills", "Outreach", "Pandas", "Patience", "Performance tuning", "Persistence", "Personal connection",
  "Platform Engineering", "Playbooks", "POCs", "Positive attitude", "Postgres", "Pragmatic", "Pre-sales", "Predictive analytics",
  "Predictive models", "Presentation Skills", "Pricing", "Prioritization", "Prioritizing", "Problem solver", "Problem-solving skills",
  "Process automation", "Procurement", "Product adoption", "Product demonstrations", "Product Operations", "Product usage",
  "Production environment", "Production Support", "Production systems", "Professional services", "Programming languages",
  "Programming skills", "Project Management", "Project methodology", "Provide guidance", "Public cloud", "Python", "Quoting",
  "Reconciliation", "Recruitment", "Redshift", "Reinforcement learning", "Relational Database", "Relationship management", "Reliability",
  "Research", "Researching", "Resilient", "Resolve issues", "REST APIs", "Revenue Operations", "Revenue recognition principles",
  "Risk Assessment", "Risk mitigation", "Root cause analysis", "Ruby on rails", "SaaS", "Sales", "Sales engineering", "Sales Operations",
  "Sales presentations", "Sales techniques", "Salesforce", "Scalability", "Scheduling", "Scikit-learn", "Scripting", "Security",
  "Semi-structured data", "Snowflake", "Social Impact", "Software Development", "Software engineering", "Software sales",
  "Solution design", "Solutions Architecture", "Solve complex problems", "Solving Problems", "Sound judgement", "Spark", "SQL",
  "Sql queries", "SSL", "Statistical analysis", "Statistical modeling", "Statistics", "Storyteller", "Strategic thinker",
  "Streaming technologies", "Strong problem-solving skills", "Supportive", "System architecture", "Systems analysis", "Tableau",
  "Technical account management", "Technical documentation", "Technical evaluation", "Technical experience", "Technical fluency",
  "Technical frameworks", "Technical Projects", "Technical specs", "Technical support", "Telemetry", "Territory planning",
  "Time management skills", "Troubleshoot", "Troubleshoot issues", "Troubleshooting", "Typescript", "User research", "User stories",
  "Verbal and written communication skills", "Verbal communication skills", "Version control", "Version Control Systems", "Warehousing",
  "Web Applications", "Willingness to learn", "Work autonomously", "Work cross-functionally", "Work Independently", "Work management",
  "Workflow software", "Written and oral communication skills", "Written and verbal communication", "Written Communication",
  "Written communication skills"
];

// JF_PROPER from the same file: how a word of a name is written whatever its
// place in the name ("Ms excel" reads "MS Excel", "Github" reads "GitHub").
export const JOBSCAN_PROPER: Record<string, string> = { azure: 'Azure', microsoft: 'Microsoft', excel: 'Excel', ms: 'MS', github: 'GitHub', gitlab: 'GitLab', javascript: 'JavaScript', typescript: 'TypeScript', graphql: 'GraphQL', numpy: 'NumPy', pandas: 'pandas', rails: 'Rails', ruby: 'Ruby', 'c/c++': 'C/C++', sql: 'SQL', ai: 'AI', api: 'API', apis: 'APIs', rest: 'REST', ci: 'CI', 'ci/cd': 'CI/CD', aws: 'AWS', google: 'Google', 'node.js': 'Node.js', mlops: 'MLOps', 'scikit-learn': 'scikit-learn', saas: 'SaaS', 'go-to-market': 'Go-to-market', crm: 'CRM', b2b: 'B2B', b2c: 'B2C', llms: 'LLMs', nlp: 'NLP', iso: 'ISO', poc: 'PoC', pocs: 'PoCs', gtm: 'GTM', grc: 'GRC', ldap: 'LDAP', ssl: 'SSL', mcp: 'MCP', ui: 'UI', elasticsearch: 'Elasticsearch', salesforce: 'Salesforce', snowflake: 'Snowflake', tableau: 'Tableau', looker: 'Looker', redshift: 'Redshift', spark: 'Spark', hive: 'Hive', git: 'Git', python: 'Python', java: 'Java', french: 'French', 'a/b': 'A/B' };

/**
 * A list name as the CV writes it: sentence case, with acronyms and product
 * names kept ("Revenue operations", "Microsoft Azure", "Ruby on Rails"). When
 * the ad spells a product name with inner capitals the list does not have
 * ("GitHub" for "Github"), the ad's own form is used.
 */
export function jobscanLabel(name: string, adForm = ""): string {
  const form = String(adForm || "").replace(/\s+/g, " ");
  const inner = /[a-z][A-Z]|\b[A-Z]{2,}/.test(form) && !/[a-z][A-Z]|\b[A-Z]{2,}/.test(name);
  const raw = inner ? form : name.split(" ").map((w, k) => {
    const p = JOBSCAN_PROPER[w.toLowerCase()];
    if (p) return p;
    if (/^[A-Z0-9/+&.-]{2,}$/.test(w) || /[a-z][A-Z]/.test(w)) return w;
    return k ? w.toLowerCase() : w;
  }).join(" ");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
