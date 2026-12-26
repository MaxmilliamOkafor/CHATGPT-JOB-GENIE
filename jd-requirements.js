/**
 * WHAT THE EMPLOYER REQUIRES, SEPARATED FROM EVERYTHING ELSE ON THE PAGE.
 *
 * A job posting is a requirements list wrapped in a company pitch, a
 * values list, a benefits table, a working-conditions note and a page of
 * legal text. Only one of those describes the job. Extraction that reads
 * the page as one flat blob produces chips like these, all taken from a
 * single real IT-support posting:
 *
 *   Benefits Administration   from the employee benefits section
 *   Training, Mentorship      from "training budget", "mentorship programme"
 *   Ownership                 from equity, not accountability
 *   Presentation              from presentation EQUIPMENT in meeting rooms
 *   warmth, flexibility       culture adjectives, not skills
 *   physical office work      a working condition, not a skill
 *
 * Every one of those reached the CV's skills section, because the
 * coverage pass writes what extraction returns. Precision here is not a
 * tidiness concern: it decides what the candidate claims in writing.
 *
 * THREE RULES DO THE WORK.
 *
 *   1. WHERE IT WAS SAID. A statement in the benefits section is not a
 *      requirement, however skill-shaped its words are. "We administer
 *      your benefits" is a promise to the employee.
 *
 *   2. WHAT WAS SAID AROUND IT. "Go" is a language beside Python and a
 *      verb in "go the extra mile". The same surface form resolves from
 *      its own sentence, never from a global allowlist or blocklist.
 *
 *   3. A DUTY IS NOT A LABEL. "Diagnose hardware and software issues" is
 *      a sentence, and no CV contains it. The concepts inside it --
 *      hardware troubleshooting, software troubleshooting -- are what a
 *      CV can carry and an applicant tracking system can search for.
 *
 * Every record carries the span of source text that produced it, so a
 * requirement that cannot be pointed at in the posting does not survive.
 *
 * Reads window.KeywordTaxonomy for the concept table.  window.JDRequirements
 */
(function (global) {
  'use strict';

  const TX = () => (global && global.KeywordTaxonomy)
    || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);

  // ── SECTIONS ─────────────────────────────────────────────────────────
  //
  // Nine classes, of which four feed coverage. The rest are kept and
  // reported rather than deleted: a working-conditions line matters when
  // the candidate decides whether to apply, it is just not a skill.
  const SECTION = {
    REQUIRED: 'required',
    PREFERRED: 'preferred',
    RESPONSIBILITY: 'responsibility',
    SOFT: 'soft-skills',
    CONDITIONS: 'working-conditions',
    COMPANY: 'company',
    BENEFITS: 'benefits',
    LEGAL: 'legal',
    APPLICATION: 'application',
    UNKNOWN: 'unknown',
  };
  const COVERED = new Set([SECTION.REQUIRED, SECTION.PREFERRED,
    SECTION.RESPONSIBILITY, SECTION.SOFT, SECTION.UNKNOWN]);

  // Matched against a heading. Order matters: the first hit wins, so the
  // narrow patterns come before the broad ones.
  // ORDER IS THE WHOLE RULE, AND IT USED TO BE THE WRONG WAY ROUND.
  //
  // First hit wins, and BENEFITS sat above REQUIRED. So a combined
  // heading resolved to the half that is NOT the job, and every
  // requirement under it vanished without a trace:
  //
  //   "Skills and Benefits"                -> benefits, nothing read
  //   "Your experience and what we offer"  -> benefits, nothing read
  //   "Compensation and Qualifications"    -> benefits, nothing read
  //   "Who we are looking for"             -> company,  nothing read
  //
  // A leaked keyword is visible on screen. A deleted section is not: the
  // chip list is simply short and nothing looks wrong. So where a
  // heading names both, the half that carries requirements wins now.
  //
  // LEGAL, APPLICATION and CONDITIONS stay above REQUIRED deliberately.
  // "Travel requirements" and "Physical requirements" are facts about
  // the job, and the word "requirements" in them is not an invitation to
  // read them as skills.
  const HEADINGS = [
    [SECTION.LEGAL, /equal opportunit|\beeo\b|legal|privacy|data protection|gdpr|disclosure|accommodation|e-verify|pay transparency/i],
    [SECTION.APPLICATION, /how to apply|application (?:process|instructions)|our process|interview process|what to expect|hiring process|job alert/i],
    [SECTION.CONDITIONS, /working (?:conditions|arrangements|hours)|physical (?:requirements|demands)|travel|location|eligibility|work authoriz|right to work|visa|sponsorship|shift|equipment|home office|work(?:ing)?[- ](?:from[- ]home )?set[- ]?up|(?:system|hardware|computer|pc|internet) requirements|work schedule|schedule\b/i],
    [SECTION.SOFT, /soft skills|interpersonal|behavio(?:u)?ral|competenc/i],
    [SECTION.PREFERRED, /nice to have|preferred|bonus|desirable|a plus|ideally|good to have|pluses/i],
    [SECTION.REQUIRED, /non[- ]negotiable|requirement|qualification|what you(?:'| a|'l| wi)?l*l? (?:need|bring|have)|what we(?:'| a)?re looking for|who you are|about you\b|skills|experience|we(?:'| a)?re looking for|must[- ]have|you have|your background|your profile|the ideal candidate|candidate profile|what you bring/i],
    [SECTION.RESPONSIBILITY, /responsibilit|what you(?:'| wi)?ll do|the role|the position|about the (?:role|position|job)|day to day|day-to-day|duties|your impact|what you will be doing|in this role|why this role exists|what you(?:'| wi)?ll own|what success looks like|position summary|job description|scope of|the opportunity|your mission/i],
    [SECTION.BENEFITS, /benefit|perks?|what we offer|compensation|salary|the package|pay and|why (?:join|work)|rewards?|wellbeing|well-being|our offer|why you should apply|what.s in it for you|pay range|^pay$/i],
    [SECTION.COMPANY, /^about\b(?!\s+(?:the\s+)?(?:role|job|position|opportunity|team|work))|who we are\b(?!\s+looking)|our (?:story|values|mission|culture|team|purpose)|core values|company (?:overview|profile)|life at|meet the team|^why (?!this\b|the\b|you\b|join\b|work\b)[A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*)?\??:?$/i],
  ];

  // A section is often introduced by prose with no heading at all, and
  // legal text in particular is dropped in bare.
  // EVERY MARKER IS WORD-BOUNDED. Without it "provision laptops" was read
  // as a benefits line, because "provision" contains "vision", and the
  // whole IT onboarding duty was discarded as a perk. A bare substring
  // is never safe against ordinary English.
  const PROSE_MARKERS = [
    [SECTION.LEGAL, /\b(?:equal opportunity employer|unlawful discrimination|without regard to race|protected veteran|reasonable accommodation|e-verify|gdpr(?=[^.]{0,120}\b(?:your (?:personal )?data|applicants?|candidates?|privacy (?:notice|policy)|recruitment)\b)|(?:your (?:personal )?data|privacy (?:notice|policy)|we (?:process|collect|store|retain))[^.]{0,120}\bgdpr|data protection law|recruitment database|zero tolerance policy)\b/i],
    [SECTION.BENEFITS, /\b(?:we offer|our benefits|benefits package|paid time off|pto|health insurance|dental|vision(?:\s+(?:insurance|cover|plan))?|401\s?\(?k\)?|pension|stock options|equity (?:ownership|grant|package)|parental leave|learning (?:budget|stipend)|training budget|wellness stipend|home office stipend|mentorship programme|mentorship program)\b|\byou(?:'| wi)?ll (?:get|receive|enjoy)\b/i],
    [SECTION.CONDITIONS, /\b(?:must be able to lift|ability to lift|onsite \d|in[- ]office|hybrid schedule|days per week in|willing to travel|travel up to|must reside|authorized to work|authorised to work|physical office work)\b/i],
  ];

  // ── AMBIGUOUS SURFACE FORMS ──────────────────────────────────────────
  //
  // Resolved from the statement they appear in, never globally. `need`
  // is a cue that confirms the technical sense; `reject` is a cue that
  // rules it out and always wins. `siblings` means the term is accepted
  // when the same statement names another, unambiguous technical
  // concept -- which is what makes "Python, Go, and Java" work without
  // listing every possible phrasing of a language list.
  const AMBIGUOUS = {
    // Three ordinary words read as requirements (9 Nov): "New Relic is
    // hiring a Lead Accountant" asked for Hiring, "recommendations for our
    // leadership team" asked for Leadership, and "experience shipping
    // models to production" asked for Shipping. Each went to the CV's
    // skills section.
    'Hiring': { need: /\bhiring\s+(?:managers?|process(?:es)?|pipelines?|plans?|decisions?|loops?|panels?|strategy|bar)\b|\b(?:experience|involved|participat\w+|help\w*|support\w*|lead\w*|own\w*)\s+(?:in |with |on |the |our )*hiring\b|\btechnical hiring\b|\brecruit(?:ing|ment)\b|\btalent acquisition\b/i,
      reject: /\b(?:is|are|we(?:'| a)re|now|currently|actively)\s+hiring\b|\bhiring\s+(?:an?|for|our next|across)\b/i },
    // Only the group of people ("our leadership team"). "Updates to senior
    // leadership" is left as it was read before: a posting that asks you
    // to present to leaders is, by the existing fixtures, asking for it.
    'Leadership': { reject: /\bleadership\s+(?:team|group|meetings?|principles)\b/i },
    'Shipping': { need: /\bshipping\s+(?:(?:and|&)\s+)?(?:receiving|logistics|handling|labels?|rates?|costs?|carriers?|operations|documents?|manifests?)\b|\b(?:freight|parcels?|carriers?|warehouse|logistics|fulfil?lment|customs|couriers?)\b/i,
      reject: null },
    // "Metrics" is a KPI in a business posting and telemetry in an
    // engineering one. "Grafana Cloud Metrics" is a product, and "metrics
    // pipeline" is infrastructure; neither is a KPI to report on.
    'KPI': { need: /\bKPIs?\b|key performance indicators?|\b(?:performance|business|success|product|sales|marketing|financial|operational|program(?:me)?|team|customer|growth|revenue|engagement)\s+metrics\b|\b(?:defin|track|report|measur|own|set|agree)\w*\s+(?:\w+\s+){0,3}(?:kpis?|metrics)\b/i,
      reject: /\b[A-Z][a-z]+\s+(?:Cloud\s+)?Metrics\b|\bmetrics\s+(?:pipelines?|ingestion|storage|backends?|databases?|platforms?|collection|scraping|exporters?|endpoints?|stack)\b|\btime[- ]series\b/ },
    // "the person who has to press go on everything" (Zinc, 26 Dec 2026): the
    // language is written with a capital, or in a list of languages.
    'Go': { siblings: true, bare: /\bgolang\b|\bGo\b|\bGO\b|[,/(]\s*go\b|\bgo\s*[,/)]|\bgo\s*(?:lang|routines?|modules?|programming)\b|\bin go\b/, need: /\bgolang\b|\bgo\s*(?:lang|routines?|modules?|programming)\b|\bin go\b/i,
      reject: /\bgo\s+(?:to|through|live|beyond|above|the extra|out of)\b|\bon the go\b|\bgo-to\b|\bgo home\b|\blet\s+go\b/i },
    // "R&D", "R&S", "C-level", "C-suite" and "Series C" are not the
    // languages (4 Dec 2026, five real postings). `mask` blanks those
    // forms before the language is looked for at all.
    'R': { siblings: true, mask: /\bR\s*&(?:amp;)?\s*[A-Z]\b|\bR\s*&\s*$|\bR-\w+/g, bare: /(?<![\w&+#.-])R(?![\w&+#-])/,
      need: /\br\s*(?:\/|,|\)|and)|statistical|\br\s+programming\b|\bin r\b/i, reject: null },
    'C': { siblings: true, mask: /\bC-(?:level|suite|sweet|corp|class|section)\w*|\b(?:series|round|grade|class|tier|type|plan|vitamin|level|group|section|part|appendix|schedule|annex|option)\s+C\b|\bC\s*&(?:amp;)?\s*[A-Z]\b|\bPro\*C\b/gi, bare: /(?<![\w&+#.*-])C(?![\w&+#*-])/,
      need: /\bc\s*(?:\/|,|\))|\bc\s+programming\b|\bin c\b/i, reject: null },
    'Rust': { siblings: true, need: /\brust\s*(?:lang|programming|developer|code)?\b/i,
      reject: /\brust(?:ing|ed|proof|y)\b|corrosion|\brust\s+(?:removal|prevention)\b/i },
    'React': { siblings: true, need: /\breact(?:\.js|js)?\b(?!\s+(?:to|quickly|calmly|fast|promptly|appropriately))/i,
      reject: /\breact\s+(?:to|quickly|calmly|fast|promptly|appropriately|well)\b|\breacting\b/i },
    'Spring': { siblings: true, need: /\bspring\s*(?:boot|framework|mvc|cloud|security|data)\b/i,
      reject: /\bspring\s+(?:20\d\d|semester|season|break)\b|\bnext spring\b/i },
    'Spark': { siblings: true, need: /\b(?:apache\s+)?spark\b/i,
      reject: /\bspark(?:s|ed|ing)?\s+(?:joy|conversation|debate|interest|curiosity|ideas)\b/i },
    'Swift': { siblings: true, need: /\bswift\s*(?:ui|lang|programming|developer)?\b/i,
      reject: /\bswift(?:ly)?\s+(?:action|response|resolution|turnaround|decision)\b|\bswift\s+(?:payments?|network|code|messaging|transfers?)\b/i },
    'Azure': { siblings: true, need: /\bazure\b/i, reject: /\bazure\s+(?:blue|sky|waters?)\b/i },
    'Teams': { siblings: true, need: /\b(?:microsoft|ms)\s+teams\b|\bteams\s+(?:rooms?|admin|channels?|meetings?)\b/i,
      reject: /\b(?:cross-functional|engineering|product|our|the|multiple|global|remote|internal)\s+teams\b|\bteams\s+(?:across|of|work|collaborate)\b/i },
    'Windows': { siblings: true, need: /\bwindows\s*(?:1[01]|server|xp|update|defender|autopilot|deployment|os)\b|\bmicrosoft windows\b/i,
      reject: /\b(?:time|maintenance|delivery|release|deployment)\s+windows?\b/i },
    'Access': { siblings: true, need: /\b(?:microsoft|ms)\s+access\b|\baccess\s+database\b/i,
      reject: /\baccess\s+(?:to|control|management|reviews?|rights?|permissions?|requests?|levels?)\b|\bgrant(?:ing)?\s+access\b|\buser access\b/i },
    'Excel': { siblings: true, need: /\b(?:microsoft|ms|advanced)\s+excel\b|\bexcel\s*(?:spreadsheets?|formulas?|macros?|pivot)\b|\bexcel\b\s*[,)]/i,
      reject: /\bexcel\s+(?:at|in|as)\b|\bexcels?\s+(?:at|in)\b/i },
    'Power BI': { siblings: true, need: /\bpower\s*bi\b/i, reject: null },
    'Looker': { siblings: true, need: /\blooker\b/i, reject: /\bgood[- ]?looker\b/i },
    'Snowflake': { siblings: true, need: /\bsnowflake\b/i, reject: /\bsnowflake\s+schema\b/i },
    'Oracle': { siblings: true, need: /\boracle\s*(?:database|db|ebs|cloud|fusion|apps|erp|\d)/i, reject: null },
    'Workday': { siblings: true, need: /\bworkday\s*(?:hcm|financials?|studio|extend|adaptive|reports?)\b|\bin workday\b|\bworkday\b\s*[,)]/i,
      reject: /\b(?:a|the|each|per|every|average|normal|typical|busy|long)\s+work\s?day\b|\bworkday\s+(?:begins|starts|ends)\b/i },
    'ServiceNow': { siblings: true, need: /\bservicenow\b/i, reject: null },
    // siblings was true here, and that is what put GNU Make on a customer
    // support CV. "Troubleshoot and make outbound calls for escalated
    // issues" names Escalation Management, which is a genuine
    // requirement and an unambiguous one, so Make rode in beside it.
    //
    // Not a rare shape. "make" is one of the commonest verbs in English
    // and every careers page uses it, so a sibling rule admits the build
    // tool on a large share of all postings. The reject list cannot
    // carry this either: enumerating what the verb may be followed by is
    // hopeless, and the list below missed "outbound" for exactly that
    // reason. The cue has to be explicit and it has to be the only way in.
    'Make': { siblings: false,
      need: /\bmake\.com\b|\bmake\s*\(automation\)|\bgnu\s+make\b|\bmakefiles?\b|\bautomake\b|\bmake\s+(?:targets?|recipes?)\b|\b(?:built?|compiled?|compiling|building)\s+with\s+make\b|\b(?:zapier|integromat|n8n|workato|tray\.io|power\s*automate)\b[\s\S]{0,60}\bmake\b|\bmake\b[\s\S]{0,60}\b(?:zapier|integromat|n8n|workato|tray\.io|power\s*automate)\b/i,
      reject: /\bmakes?\s+(?:sure|certain|a|an|the|it|them|us|you|your|outbound|inbound|contact|decisions?|recommendations?|improvements?|changes?|progress|time|sense|use)\b|\bmaking\b/i },
    'Chef': { siblings: true, need: /\bchef\s*(?:cookbooks?|recipes?|infra|automation|server)\b|\b(?:puppet|ansible|salt|terraform)\b/i,
      reject: /\b(?:head|sous|executive|pastry)\s+chef\b|\bchefs?\s+(?:cook|prepare|kitchen)\b/i },
    'Puppet': { siblings: true, need: /\bpuppet\s*(?:manifests?|modules?|enterprise|agent)\b|\b(?:chef|ansible|salt|terraform)\b/i,
      reject: /\bpuppet(?:s|ry)?\s+(?:show|theatre|theater)\b/i },
    'Salt': { siblings: true, need: /\bsaltstack\b|\bsalt\s*(?:project|states?|minions?|master)\b/i,
      reject: /\bsalt\b(?!\s*(?:stack|project|states?|minions?))/i },
    'Assembly': { siblings: true, need: /\bassembly\s*(?:language|code|programming|x86|arm)\b/i,
      reject: /\bassembly\s+(?:line|plant|process|of components?)\b|\bassembl(?:e|ing|ed)\b/i },
    'Scrum': { siblings: true, need: /\bscrum\s*(?:master|team|events?|ceremonies|framework)?\b|\bagile\b|\bsprints?\b/i, reject: null },
    'Lean': { siblings: true, need: /\blean\s*(?:six sigma|manufacturing|methodology|principles|process)\b/i,
      reject: /\blean\s+(?:on|into|towards?|forward)\b|\blean\s+team\b/i },
    'AI': { siblings: true, need: /\b(?:ai|artificial intelligence)[- ](?:powered|driven|assisted|enabled|based|tools?|features?|products?|models?|systems?|agents?)\b|\b(?:machine learning|llm|genai|generative ai|copilot|chatgpt)\b|\b(?:build|train|deploy|develop)\w*\s+(?:ai|models?)\b|\busing ai\b|\bwith ai\b/i,
      reject: null },
    'Security': { siblings: true, need: /\b(?:cyber|information|infosec|network|application|cloud|endpoint|data)\s*security\b|\bsecurity\s*(?:engineer|analyst|operations|controls?|posture|tooling|incidents?|patch)/i,
      reject: /\bsecurit(?:y|ies)\s+(?:guard|deposit|clearance check|firm|trading)\b|\bfinancial securities\b|\bphysical security\b|\bsocial security\b|\bjob security\b/i },
    'Networking': { siblings: true, need: /\bnetwork(?:ing)?\s*(?:equipment|hardware|switches|routers?|configuration|troubleshooting|protocols?|infrastructure|stack|lan|wan|wifi|wi-fi)\b|\b(?:tcp|dns|dhcp|vpn|vlan|firewall)\b/i,
      reject: /\bnetworking\s+(?:events?|opportunit|with (?:peers|people|professionals)|skills to build relationships)\b/i },
    'Inventory Management': { siblings: true, need: /\b(?:hardware|software|asset|equipment|device|it|laptop|licen[cs]e)\s+inventory\b|\binventory\s+of\s+(?:hardware|software|devices?|equipment|assets?|laptops?)\b/i,
      reject: /\b(?:stock|warehouse|retail|product|merchandise|store)\s+inventory\b/i },
    'Ownership': { siblings: false, need: /\b(?:take|takes|taking|taken|sense of|strong|end[- ]to[- ]end|full|personal)\s+ownership\b|\bowns?\s+(?:the|our|end[- ]to[- ]end|delivery|outcomes?)\b|\baccountab/i,
      reject: /\b(?:equity|stock|share|employee|option)\s*(?:ownership|options?)\b|\bownership\s+(?:stake|interest|of the company|in the company)\b|\besop\b/i },
    'Training': { siblings: false, need: /\b(?:deliver|delivering|provide|providing|conduct|conducting|run|running|lead|leading|create|creating|develop|developing)\s+(?:\w+\s+){0,3}training\b|\btraining\s+(?:end users?|employees?|staff|new hires?|others|the team|sessions? for)\b|\btrain(?:ing)?\s+(?:models?|data)\b/i,
      reject: /\btraining\s*(?:budget|allowance|stipend|fund|programme?s? (?:for you|available)|opportunit|and development (?:budget|opportunit))\b|\b(?:access to|we (?:offer|provide)|paid)\s+training\b/i },
    'Mentorship': { siblings: false, need: /\b(?:mentor|mentoring|mentorship of|coach|coaching)\s+(?:\w+\s+){0,3}(?:engineers?|juniors?|team|colleagues?|others|staff|analysts?|developers?)\b|\bmentor(?:ing|ship)?\s+(?:junior|new|less experienced)\b|\byou will mentor\b/i,
      reject: /\bmentorship\s*(?:programme?|scheme|available|opportunit|from)\b|\b(?:access to|we (?:offer|provide))\s*(?:a\s+)?mentor/i },
    'Presentation': { siblings: false, need: /\bpresent(?:ing|ation)?\s+(?:to|findings|results|recommendations?|proposals?|insights?|data)\b|\bpublic speaking\b|\bpresentation skills\b/i,
      reject: /\bpresentation\s*(?:equipment|hardware|systems?|screens?|displays?|technology|av)\b|\b(?:av|audio[- ]?visual)\s+(?:equipment|systems?)\b/i },
    'Onboarding': { siblings: false, need: null, reject: null,
      // Never bare. The posting always says WHOSE onboarding, and the
      // three meanings are different jobs.
      qualify: [
        [/\b(?:it|device|laptop|equipment|hardware|system|account|technical)\s+onboarding\b|\bonboarding\s+(?:and offboarding\s+)?(?:of\s+)?(?:new hires?|employees?|staff|users?)\b.{0,60}\b(?:laptop|device|account|hardware|equipment|access|system)/i, 'IT Onboarding'],
        [/\b(?:employee|new[- ]hire|staff|people|hr)\s+onboarding\b|\bonboarding\s+new\s+(?:hires?|employees?|starters?)\b/i, 'Employee Onboarding'],
        [/\b(?:customer|client|merchant|vendor|partner|user|account)\s+onboarding\b/i, 'Customer Onboarding'],
      ] },
    'Benefits Administration': { siblings: false,
      need: /\b(?:administer|administering|administration of|manage|managing|process|processing)\s+(?:\w+\s+){0,2}benefits\b|\bbenefits\s+administration\b(?=.{0,80}\b(?:you will|responsible|duties|manage|administer))/i,
      reject: /\b(?:our|your|employee|comprehensive|competitive|company)\s+benefits\b|\bbenefits\s+(?:package|include|offered|programme?)\b/i },
    'QA': { siblings: true, need: /\b(?:quality assurance|qa)\s*(?:engineer|analyst|automation|testing|process|team)\b|\btest(?:ing)?\b/i, reject: null },
    'Architecture': { siblings: true, need: /\b(?:software|system|solution|enterprise|cloud|data|technical|application|microservices?|security)\s+architect/i,
      reject: /\b(?:building|landscape|interior|naval)\s+architecture\b/i },
    // ── PRODUCT NAMES THAT ARE ALSO ORDINARY ENGLISH ──────────────────
    //
    // Every one of these is a real tool AND a word a careers page uses in
    // a sentence. They are accepted only when the statement gives a
    // technical cue or names another unambiguous tool beside them, which
    // is how "Load testing with Locust and Artillery" works while "an
    // artillery of ideas" does not.
    'Lighthouse': { siblings: true, need: /\blighthouse\s*(?:audits?|scores?|ci|reports?|performance)\b|\brun lighthouse\b/i,
      reject: /\blighthouse\s+(?:project|customer|account|client|brand)\b/i },
    'Locust': { siblings: true, need: /\blocust\s*(?:io|files?|load|swarm)?\b(?=.{0,40}\b(?:load|performance|test|users?)\b)|\bload test\w*\b/i, reject: /\blocust[- ]like\b/i },
    'Artillery': { siblings: true, need: /\bartillery\b(?=.{0,40}\b(?:load|performance|test|script)\b)|\bload test\w*\b/i,
      reject: /\bartillery of\b/i },
    'Percy': { siblings: true, need: /\bpercy\b(?=.{0,40}\b(?:visual|snapshot|regression|screenshot)\b)|\bvisual regression\b/i, reject: null },
    'Feast': { siblings: true, need: /\bfeast\b(?=.{0,40}\b(?:feature store|features?|ml|serving)\b)|\bfeature store\b/i,
      reject: /\bfeast\s+(?:on|of|for)\b/i },
    'Lit': { siblings: true, need: /\blit\s*(?:element|html|web components?)\b/i,
      reject: /\blit\s+(?:team|culture|up|fuse)\b|\bwell[- ]lit\b/i },
    'Sanity': { siblings: true, need: /\bsanity\s*(?:\.io|cms|studio|content)\b/i,
      reject: /\b(?:your|our|the|maintain|keep)\s+sanity\b|\bsanity\s+check\b/i },
    'Remix': { siblings: true, need: /\bremix\s*(?:run|js|framework|routes?|loaders?)\b/i,
      reject: /\ba remix of\b|\bremix\s+of\b/i },
    'Kong': { siblings: true, need: /\bkong\s*(?:gateway|api|ingress|enterprise)\b|\bapi gateway\b/i,
      reject: /\bthe kong of\b|\bking kong\b/i },
    'Soda': { siblings: true, need: /\bsoda\s*(?:core|cloud|cl|checks?|scans?)\b|\bdata quality\b/i,
      reject: /\b(?:a|the|free|grab a)\s+soda\b/i },
    'Ray': { siblings: true, need: /\bray\s*(?:serve|tune|train|cluster|core|data)\b|\bdistributed (?:compute|training)\b/i,
      reject: /\bray of\b|\bx[- ]ray\b/i },
    'Pest': { siblings: true, need: /\bpest\s*(?:php|testing|framework)\b|\bphpunit\b/i,
      reject: /\bpest[- ]free\b|\bpest\s+control\b/i },
    'Heap': { siblings: true, need: /\bheap\s*(?:analytics|io)\b|\bproduct analytics\b/i,
      reject: /\bheap\s+of\b|\bheap\s+(?:analysis|dump|memory|size)\b/i },
    'Chroma': { siblings: true, need: /\bchroma\s*(?:db)?\b(?=.{0,40}\b(?:vector|embedding|retrieval|rag)\b)|\bvector (?:database|store|search)\b/i, reject: null },
    'Falco': { siblings: true, need: /\bfalco\b(?=.{0,40}\b(?:runtime|security|kubernetes|container)\b)|\bruntime security\b/i, reject: null },
    'Wiz': { siblings: true, need: /\bwiz\b(?=.{0,40}\b(?:cloud|security|cspm|cnapp)\b)|\bcloud security\b/i,
      reject: /\bwiz(?:ard|ardry)\b/i },
    'Envoy': { siblings: true, need: /\benvoy\s*(?:proxy|filter|sidecar)\b|\bservice mesh\b|\bapi gateway\b/i, reject: null },
    'Segment': { siblings: true, need: /\bsegment\s*(?:\.com|io)\b|\bcustomer data platform\b|\bcdp\b/i,
      reject: /\b(?:customer|market|user|audience|network|business)\s+segments?\b|\bsegment\s+(?:of|the)\b/i },
    'Cargo': { siblings: true, need: /\bcargo\s*(?:build|test|crates?|toml)\b|\brust\b/i,
      reject: /\bcargo\s+(?:ship|freight|handling|plane)\b/i },
    'Poetry': { siblings: true, need: /\bpoetry\s*(?:lock|install|add|env)\b|\bpython\b/i, reject: null },
    'Composer': { siblings: true, need: /\bcomposer\s*(?:install|require|json)\b|\bphp\b/i, reject: null },
    'Bundler': { siblings: true, need: /\bbundler\b(?=.{0,30}\b(?:ruby|gem|gemfile)\b)|\bruby\b/i, reject: null },
    'Unity': { siblings: true, need: /\bunity\s*(?:3d|engine|editor|c#)\b|\bgame (?:development|engine)\b/i,
      reject: /\bunity\s+(?:of|and diversity|in the team)\b|\bteam unity\b/i },
    'Emotion': { siblings: true, need: /\bemotion\s*(?:js|css|styled)\b|\bcss[- ]in[- ]js\b/i,
      reject: /\bemotion(?:al|s)?\b/i },
    'Squid': { siblings: true, need: /\bsquid\s*(?:proxy|cache)\b|\bproxy server\b/i, reject: null },
    'Snort': { siblings: true, need: /\bsnort\b(?=.{0,40}\b(?:ids|ips|intrusion|rules?|network)\b)|\bintrusion detection\b/i, reject: null },
    'Zeek': { siblings: true, need: /\bzeek\b(?=.{0,40}\b(?:network|nsm|logs?|monitoring)\b)|\bnetwork security monitoring\b/i, reject: null },
    'Sentinel': { siblings: true, need: /\b(?:microsoft|azure)\s+sentinel\b|\bsentinel\b(?=.{0,30}\b(?:siem|soc|logs?)\b)/i, reject: null },
    'Prettier': { siblings: true, need: /\bprettier\b(?=.{0,30}\b(?:eslint|format|lint|config)\b)|\beslint\b/i,
      reject: /\bprettier\s+than\b|\bmuch prettier\b/i },
    'Reproducibility': { siblings: true, need: /\breproducib\w+\b(?=.{0,40}\b(?:model|experiment|build|pipeline|research)\b)|\bexperiment tracking\b/i, reject: null },
    'Estimation': { siblings: false, need: /\b(?:effort|story|sprint|project|cost|delivery)\s+estimation\b|\bestimat\w+\s+(?:effort|work|stories|delivery|timelines?)\b/i, reject: null },
    // A web framework, and the commonest verb for asking you to apply:
    // "Please express your interest by sending your CV".
    'Express': { siblings: true, need: /\bexpress(?:\.js|js)\b|\bnode(?:\.js|js)?\b|\b(?:mern|mean) stack\b/i,
      reject: /\bexpress(?:es|ed|ing)?\s+(?:your|their|our|his|her|an?|ideas?|interest|views?|yourself|themselves|opinions?|concerns?|complex|thoughts?|gratitude)\b|\bamerican express\b|\bexpress (?:entry|delivery|shipping|mail|post|checkout|lane)\b|\bexpressway\b/i },
    // An HR specialism, and the pay line of every posting. Only the first
    // is a skill: "compensation planning", "comp and ben", "administer
    // compensation". "Competitive compensation" is what you are offered.
    'Compensation': { siblings: false,
      need: /\bcompensation\s+(?:planning|analysis|analytics|strategy|structures?|benchmarking|reviews? (?:cycles?|process)|cycles?|programmes?|programs?|design|and benefits|&\s*benefits|administration)\b|\bcomp(?:ensation)?\s*(?:&|and)\s*ben(?:efits|s)?\b|\b(?:manage|managing|administer|administering|design|designing|run|running|lead|leading|own|owning|benchmark|benchmarking)\s+(?:\w+\s+){0,3}compensation\b|\bexecutive compensation\b/i,
      reject: /\b(?:competitive|attractive|generous|your|our|base|total|annual)\s+compensation\b|\bcompensation\s+(?:package|range|is|will|for this|of|includes?|starts?)\b/i },
    // "Languages: English" asks for English, and English is the keyword.
    // The word "Languages" on its own is a heading, not a skill.
    'Languages': { siblings: false,
      need: /\bmultilingual\b|\bbilingual\b|\badditional languages?\b|\bsecond language\b|\bforeign languages?\b|\blanguage skills\b/i, reject: null },
    'Provisioning': { siblings: true, need: /\bprovision(?:ing)?\s+(?:\w+\s+){0,2}(?:devices?|laptops?|accounts?|users?|hardware|equipment|infrastructure|servers?|access)\b/i, reject: null },
  };

  // ── A DUTY SENTENCE NAMES A CAPABILITY ───────────────────────────────
  //
  // "Diagnose hardware and software issues" is a sentence, and no CV
  // contains it. The capability it describes is what a CV can carry and
  // what a keyword screen can find. These cues read the EMPLOYER'S
  // wording only; they are deliberately not the candidate-evidence table,
  // because what the employer requires must not be inferred from what the
  // candidate happens to have done.
  const DUTY_CUES = [
    [/\b(?:diagnos|troubleshoot|resolv|fix|repair)\w*\s+(?:\w+\s+){0,3}hardware\b|\bhardware\s+(?:issues?|faults?|problems?|failures?)\b/i, 'Hardware Troubleshooting'],
    [/\b(?:diagnos|troubleshoot|resolv|fix|debug)\w*\s+(?:\w+\s+){0,3}software\b|\bsoftware\s+(?:issues?|faults?|problems?|bugs?)\b|\bapplication (?:issues?|support)\b/i, 'Software Troubleshooting'],
    [/\bprovision(?:ing)?\s+(?:\w+\s+){0,2}(?:laptops?|devices?|hardware|equipment|machines?)\b|\bequipment provisioning\b/i, 'Provisioning'],
    [/\b(?:maintain|track|manage)\w*\s+(?:\w+\s+){0,3}inventory\b|\basset (?:tracking|register)\b/i, 'Inventory Management'],
    [/\b(?:resolve|triage|route|close|action)\w*\s+(?:\w+\s+){0,3}tickets?\b|\bticket (?:queue|triage|volume)\b/i, 'Ticketing'],
    [/\bcreate\s+accounts?\b|\bgrant\s+(?:\w+\s+){0,2}access\b|\buser access administration\b/i, 'Provisioning'],
    [/\b(?:reset|resetting)\s+passwords?\b|\bpassword resets?\b/i, 'Password Reset'],
    [/\bescalat\w+\b.{0,40}\b(?:issues?|tickets?|incidents?)\b|\bincident (?:response|management)\b/i, 'Escalation Management'],
    [/\b(?:document|documenting|write|writing|maintain)\w*\s+(?:\w+\s+){0,3}(?:runbooks?|knowledge base|documentation|sops?)\b/i, 'Documentation'],
  ];

  /** Capabilities a duty sentence names without using their names. */
  // ── TOOLS THE TAXONOMY HAS NEVER HEARD OF ───────────────────────────
  //
  // "Experience with observability tooling such as Prometheus, Grafana,
  // Loki, Tempo or Pyroscope." The taxonomy knew the first two, so Loki,
  // Tempo and Pyroscope were never extracted, never written into the CV
  // and never counted -- on the posting that named them as the job. The
  // same for "Confident with PowerPoint, Excel and Google Drive", "gRPC",
  // "Power BI (DAX)" and "regulatory reporting (CRR, EBA)".
  //
  // A named tool has a shape: it is listed after "such as", "with",
  // "in" and the like, it is capitalised or written in internal caps,
  // or it is an acronym. Only those shapes are read, only from the
  // statements the posting uses to state requirements (extract() applies
  // the section rule to these exactly as to everything else), and never
  // a department ("Sales, Customer Success and Marketing stakeholders"),
  // a degree subject, a place, or a name from the posting's own header.
  const _NOT_A_TOOL = new Set(['i', 'we', 'you', 'our', 'your', 'the', 'a', 'an', 'this', 'that', 'it',
    'strong', 'excellent', 'good', 'great', 'solid', 'proven', 'experience', 'knowledge', 'ability',
    'degree', 'bachelor', 'master', 'sales', 'marketing', 'finance', 'risk', 'technology', 'product',
    'engineering', 'design', 'operations', 'legal', 'support', 'customer', 'customers', 'business',
    'data', 'security', 'management', 'leadership', 'strategy', 'research', 'content', 'events',
    'europe', 'america', 'asia', 'africa', 'emea', 'apac', 'latam', 'us', 'usa', 'uk', 'eu', 'ireland',
    'monday', 'friday', 'january', 'december', 'team', 'teams', 'people', 'hr', 'it', 'people ops',
    'head', 'director', 'manager', 'lead', 'senior', 'junior', 'staff', 'principal', 'remote',
    'hybrid', 'office', 'we\'re', 'all', 'any', 'one', 'two', 'three', 'new', 'other', 'etc',
    // People, not tools: "working with PMs and engineers".
    'pm', 'pms', 'em', 'ems', 'devs', 'sres', 'qas', 'bas', 'ctos', 'ceos', 'founders', 'engineers',
    'designers', 'analysts', 'clients', 'users', 'patients', 'stakeholders']);
  const _NOT_AN_ACRONYM = new Set(['EMEA', 'APAC', 'LATAM', 'US', 'USA', 'UK', 'EU', 'IE', 'NYC', 'SF',
    'CV', 'PTO', 'CEO', 'CTO', 'CFO', 'COO', 'CIO', 'VP', 'SVP', 'EVP', 'IT', 'OR', 'AND', 'TBD', 'FAQ',
    'ASAP', 'ETA', 'NB', 'PS', 'EOE', 'EEO', 'DEI', 'LGBTQ', 'GMT', 'UTC', 'CET', 'CEST', 'AM', 'PM',
    'OK', 'MBA', 'BA', 'BS', 'MS', 'PHD', 'BSC', 'MSC', 'HQ', 'ID', 'NA', 'N/A', 'Q1', 'Q2', 'Q3',
    'Q4', 'H1', 'H2', 'TV', 'PC', 'FTE', 'OTE', 'USD', 'EUR', 'GBP', 'AI',
    // Country and currency codes: "PH time", "PHP 80,000", "INR".
    'PH', 'PHL', 'IN', 'CA', 'AU', 'NZ', 'SG', 'DE', 'FR', 'ES', 'NL', 'PL', 'PT', 'MX', 'BR', 'ZA', 'AE',
    'INR', 'AUD', 'CAD', 'SGD', 'PHP', 'CHF', 'SEK', 'PLN', 'EST', 'PST', 'CST', 'MST', 'EDT', 'PDT', 'BST', 'IST',
    // Home-office kit, not skills: "8GB RAM", "HD webcam".
    'RAM', 'GB', 'TB', 'MB', 'HD', 'SSD', 'CPU', 'UPS', 'MBPS',
    // Words about the job or the culture, not skills: "60% IC", "our ERGs".
    'IC', 'ERG', 'ERGS', 'WFH', 'OOO',
    // Heading words in capitals ("WHAT YOU'LL DO", "PREFERRED SKILLS"),
    // roman numerals ("SRD II", "Engineer III"), share and pay codes.
    'WHAT', 'DO', 'YOU', 'YOUR', 'OUR', 'WE', 'THE', 'ROLE', 'ABOUT', 'JOB', 'TEAM', 'WHO', 'HOW', 'WHY',
    'WILL', 'NEED', 'OFFER', 'PERKS', 'NICE', 'SKILLS', 'LL', 'II', 'III', 'IV', 'VI', 'VII', 'RSU', 'RSUS',
    'NYSE', 'NASDAQ', 'LSE', 'GP', 'MA', 'MD', 'JD', 'BAU']);
  // The same, when the model returns them: never a CV keyword.
  const NOT_A_SKILL = /^(?:ic|ics|erg|ergs|employee resource groups?|individual contributor|wfh|ooo|phd|psyd|mba)$/i;
  const _TOOL_CUE = /\b(?:such as|e\.g\.,?|i\.e\.,?|including|like|for example|experience (?:with|in|using|of)|proficien\w* (?:in|with)|knowledge of|familiar\w* with|expertise (?:in|with)|skills? (?:in|with)|using|with|in|of|on)\s+/gi;
  const _LIST_SPLIT = /\s*(?:,|\/|;|\bor\b|\band\b|&)\s*/;
  const _WORD = /^(?:[A-Z][\w.+#-]*|[a-z]+[A-Z][\w.+#-]*|\d[\w.+#-]*)$/;
  // Places are not skills: "Washington State" from the pay notice, "Mars"
  // from a mission statement, a city from the office list.
  const _PLACE = new RegExp('^(?:' + [
    'mars', 'moon', 'earth',
    'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
    'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine',
    'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska',
    'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
    'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas',
    'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming',
    'ireland', 'england', 'scotland', 'wales', 'britain', 'united kingdom', 'united states', 'america', 'canada',
    'mexico', 'brazil', 'germany', 'france', 'spain', 'italy', 'portugal', 'netherlands', 'belgium', 'poland',
    'sweden', 'norway', 'denmark', 'finland', 'switzerland', 'austria', 'india', 'china', 'japan', 'singapore',
    'australia', 'new zealand', 'europe', 'asia', 'africa',
    'london', 'dublin', 'cork', 'belfast', 'manchester', 'edinburgh', 'paris', 'berlin', 'munich', 'madrid',
    'barcelona', 'lisbon', 'amsterdam', 'redmond', 'seattle', 'hawthorne', 'austin', 'boston', 'chicago',
    'san francisco', 'los angeles', 'toronto', 'sydney', 'bangalore',
    'galway', 'limerick', 'waterford', 'kilkenny', 'clonakilty', 'athlone', 'cambridge', 'oxford', 'bristol', 'leeds',
    'glasgow', 'birmingham', 'dubai', 'abu dhabi', 'riyadh', 'doha', 'tel aviv', 'cairo', 'lagos', 'nairobi',
    'johannesburg', 'cape town', 'zurich', 'geneva', 'stockholm', 'copenhagen', 'oslo', 'helsinki', 'warsaw', 'krakow',
    'prague', 'vienna', 'budapest', 'bucharest', 'milan', 'rome', 'athens', 'tokyo', 'seoul', 'beijing', 'shanghai',
    'hong kong', 'hyderabad', 'pune', 'chennai', 'mumbai', 'delhi', 'bengaluru', 'melbourne', 'auckland', 'vancouver',
    'montreal', 'denver', 'atlanta', 'miami', 'dallas', 'houston', 'phoenix', 'portland', 'orlando', 'new zealand',
  ].join('|') + ')(?:\\s+(?:state|city|county|area|region|office))?$', 'i');
  function isPlace(term) { return _PLACE.test(String(term || '').trim()); }


  // TWO WORDS GLUED BY THE SCRAPE ARE NOT A PRODUCT NAME. A page that
  // drops the break between a heading and its text gives "The roleOur
  // InfoSec team" and "What you'll doLead our incident response", and the
  // internal-capitals rule (gRPC, PowerPoint) read roleOur and doLead as
  // tools; both reached the keyword panel on a real Paddle posting
  // (4 Dec 2026). The left half is an ordinary English word ending a
  // heading, or the right half an ordinary word starting a sentence.
  const _GLUE_LEFT = /^(?:role|do|you|us|we|our|team|offer|bring|need|about|have|expect|apply|process|skills|requirements|responsibilities|qualifications|experience|opportunity|overview|description|perks|benefits|position|company|mission|culture|looking|are|is|be|will|for|plus|bonus|day|job|work|values|join|who|what|how|why|here|there|today|now|more|summary|details)$/;
  const _GLUE_RIGHT = /^(?:Our|We|You|Your|The|This|These|In|As|At|Join|About|Lead|Build|Help|Use|Improve|Own|Drive|Work|Design|Develop|Manage|Support|Partner|Have|Bring|Are|Is|Can|Will|What|Who|How|Why|Key|Main|Responsibilities|Requirements|Qualifications|Benefits|Skills|Experience|If|At|For|With|And|Plus|Bonus|Must|Nice|Ideally|Preferred|Desired)$/;
  function _isGluedWords(term) {
    const m = /^([a-z]{2,})([A-Z][a-z]+)$/.exec(String(term || '').trim());
    return !!m && (_GLUE_LEFT.test(m[1]) || _GLUE_RIGHT.test(m[2]));
  }
  // THE COMPANY'S NAME FOR ITS OWN PEOPLE IS NOT A SKILL. "Our global
  // team of Paddlers", "Stripes", "Googlers": a word built on a name the
  // posting uses for the employer ("defend Paddle") is the employer.
  function _isEmployerWord(term, jdText) {
    const w = String(term || '').trim();
    if (!/^[A-Z][a-z]{4,}$/.test(w)) return false;
    const tx = TX();
    if (tx && typeof tx.keyOf === 'function' && /^g:/.test(String(tx.keyOf(w) || ''))) return false;
    const text = String(jdText || '');
    for (const suf of ['ians', 'ites', 'ists', 'ers', 'rs', 's']) {
      if (!w.endsWith(suf)) continue;
      const stem = w.slice(0, -suf.length);
      if (stem.length < 4) continue;
      // The stem is used on its own as a name, mid-sentence: "defend Paddle".
      if (new RegExp('[a-z,]\\s' + stem + 'e?\\b').test(text)) return true;
    }
    return false;
  }
  let _employerText = '';

  // Sanctions and export-control clauses name countries and regions, not
  // tools: Elastic's (13 Dec 2026) gave "Cuba, Iran, North Korea, Syria",
  // "DPRK", "DNR", "LNR" and "Ukrainian" as requirements.
  const SANCTIONS_SENTENCE = /\b(?:sanction\w*|embargo\w*|export control\w*|OFAC|annex\w*|comprehensively sanctioned|restricted (?:countries|regions|parties)|denied part(?:y|ies)|specially designated nationals)\b/i;
  function namedTools(statement, header) {
    const text = SANCTIONS_SENTENCE.test(String(statement || ''))
      ? String(statement || '').split(/(?<=[.!?])\s+|\n+/).filter((x) => !SANCTIONS_SENTENCE.test(x)).join('\n')
      : String(statement || '');
    const out = [];
    const add = (raw) => {
      const v = String(raw || '').replace(/[()"'“”]/g, '').replace(/\s+/g, ' ').trim()
        .replace(/[.,;:]+$/, '');
      if (!v || v.length < 2 || v.length > 30) return;
      const low = v.toLowerCase();
      if (_NOT_A_TOOL.has(low) || v.split(' ').every((w) => _NOT_A_TOOL.has(w.toLowerCase()))) return;
      if (header && header.has(low)) return;
      if (isPlace(v)) return;
      if (_isGluedWords(v) || _isEmployerWord(v, _employerText)) return;
      if (/^\d+$/.test(v)) return;
      // A degree is not a skill: "PhD", "PsyD", "MBA".
      if (/^(?:phd|psyd|edd|mba|msc|bsc|ba|bs|ms|ma|md|jd|llb)s?$/i.test(v)) return;
      // A date is not a tool: "June 2027", "Q3 2026".
      if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{2,4}$|^q[1-4]\s+\d{4}$/i.test(v)) return;
      // A stock ticker after its exchange: "NYSE: HUBS".
      if (new RegExp('\\b(?:NYSE|NASDAQ|LSE|TSX)\\s*:\\s*' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text)) return;
      // "6+" from "with 6+ years of experience": no letter, no tool.
      if (!/[A-Za-z]/.test(v)) return;
      if (!out.some((o) => o.toLowerCase() === low)) out.push(v);
    };
    // A degree subject, a qualification or a place of study is not a tool.
    const scholastic = /\b(?:degree|graduate|bachelor|master'?s|bsc|msc|phd|diploma|discipline|university|college)\b/i.test(text);
    if (!scholastic) {
      _TOOL_CUE.lastIndex = 0;
      let m;
      while ((m = _TOOL_CUE.exec(text))) {
        const rest = text.slice(m.index + m[0].length);
        const list = rest.split(/[.;:!?]|\s[-–]\s/)[0];
        // "Partner with FP&A, Tax and Treasury": FP&A is one name. Split
        // at the "&" it gave "FP", which went on the CV (9 Nov).
        if (/\b[A-Z]{1,4}&[A-Z]{1,4}\b/.test(list)) continue;
        const items = list.split(_LIST_SPLIT);
        // "Coordinate with Sales, Customer Success and Marketing
        // stakeholders" names departments, not software.
        const tail = items[items.length - 1] || '';
        if (/\b(?:stakeholders?|teams?|departments?|functions?|colleagues|partners|leaders|customers)\b/i.test(tail)) continue;
        for (const item of items) {
          const words = item.trim().split(/\s+/);
          const run = [];
          for (const w of words) {
            const bare = w.replace(/[(),]/g, '');
            // "STARLINK services": a word in capitals longer than an
            // acronym is emphasis or a brand, not a tool the job uses.
            if (/^[A-Z]{7,}$/.test(bare)) break;
            if (_WORD.test(bare)) run.push(w); else break;
          }
          if (run.length && run.length <= 3) add(run.join(' '));
          if (!run.length) break;       // the list has ended
        }
      }
    }
    // A spoken language the posting asks for goes on the CV's languages
    // line, where it is matched: "Spanish or German is a plus".
    // Only where the sentence is about speaking it: Elastic's sanctions
    // clause, "the Ukrainian territories annexed by Russia", put Ukrainian
    // on a CV (13 Dec 2026).
    {
      const LANG = /\b(?:English|Irish|Spanish|German|French|Italian|Portuguese|Dutch|Flemish|Polish|Czech|Swedish|Danish|Norwegian|Finnish|Greek|Turkish|Arabic|Hebrew|Russian|Ukrainian|Romanian|Hungarian|Mandarin|Cantonese|Chinese|Japanese|Korean|Hindi|Urdu|Bengali|Punjabi|Tamil|Malay|Indonesian|Vietnamese|Thai|Tagalog|Swahili)\b/g;
      const SPEAK = /\b(?:speak\w*|spoken|fluen\w*|proficien\w*|languages?|native|bilingual|written|verbal|business[- ]level|working knowledge|mother tongue|C1|C2|B2)\b/i;
      for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
        const found = sentence.match(LANG);
        if (!found || !SPEAK.test(sentence)) continue;
        if (/\b(?:territor\w*|sanction\w*|government|regime|annex\w*|embargo\w*)\b/i.test(sentence)) continue;
        for (const w of found) add(w);
      }
    }
    // Internal capitals: gRPC, PowerPoint, MongoDB, OpenTelemetry.
    for (const w of text.match(/\b(?:[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*)\b/g) || []) add(w);
    // Acronyms, with a version where one is attached: DAX, CRR, IFRS 9.
    //
    // WHOLE WORDS ONLY. Without the closing boundary this took the first
    // six letters of every capitalised heading word, and a SpaceX posting
    // written in capitals produced COUNTR, EXPERI, QUALIF, REQUIR, RESPON
    // and STARLI as requirements, and they went onto a real CV. Text that
    // is mostly capitals is a heading or a shouted title, not a list of
    // acronyms, so it is not read for them at all; nor is a degree line,
    // where "STEM" is a subject, not a skill.
    const letters = text.replace(/[^A-Za-z]/g, '');
    const shouting = letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6;
    if (!shouting && !scholastic) {
      // A plural is the same acronym: "payment APIs", "program KPIs".
      // Never half of a hyphenated word: "PRE-EMPLOYMENT" is not PRE.
      // Never half of "FP&A" or "R&D" ("FP" went on a CV, 9 Nov), and
      // never the second half of "US GAAP", which is its own requirement.
      // Three or more words in capitals in a row are a shouted line, not
      // acronyms ("EMPLOYEE RIGHTS UNDER FEDERAL LABOR LAWS", 19 Dec 2026).
      const unshout = text.replace(/\b[A-Z]{2,}(?: [A-Z]{2,}){2,}\b/g, (x) => ' '.repeat(x.length));
      for (const m of unshout.matchAll(/(?<![A-Za-z]-|&)\b[A-Z]{2,6}(?:\s\d{1,5})?s?\b(?!-[A-Za-z]|&)/g)) {
        const raw = m[0];
        if (/\b(?:US|UK|EU|Irish|German|French)\s$/.test(text.slice(0, m.index))) continue;
        const w = /^[A-Z]{2,6}s$/.test(raw) ? raw.slice(0, -1) : raw;
        if (!_NOT_AN_ACRONYM.has(w.split(' ')[0])) add(w);
      }
    }
    return out;
  }

  function dutyConcepts(statement) {
    const out = [];
    for (const [re, label] of DUTY_CUES) if (re.test(statement)) out.push(label);
    return out;
  }

  // Personality adjectives a posting uses to describe a person rather
  // than a capability. Jobscan scores some soft skills, so this is not
  // "no soft skills": Communication and Attention to Detail are things
  // you do and can point at. Warmth is not.
  const VAGUE = /^(?:warmth|warm|friendly|kind|kindness|positivity|positive|enthusiasm|enthusiastic|passion(?:ate)?|energy|energetic|flexibility|flexible|humility|humble|curiosity|curious|grit|gritty|tenacity|tenacious|hunger|hungry|drive|driven|integrity|authenticity|empathy for|nice|fun|approachable|personable|scrappy|scrappiness|resilience|resilient|adaptable|adaptability|self[- ]starter|go[- ]getter|team player|can[- ]do|proactive|motivated|ambitious|dynamic|hard[- ]working)$/i;

  // A working condition is a fact about the job, not a skill on a CV.
  const CONDITION = /^(?:\d+\s?(?:gb|tb|mb|ghz|mbps)\b|ram$|hd$|hd webcam|webcam|headset|noise[- ]cancell?ing|internet (?:connection|speed)|backup (?:power|internet)|night shift|graveyard shift|pre[- ]employment|physical office work|on[- ]?site|onsite|in[- ]?office|hybrid|remote|relocation|travel|shift work|weekend work|on[- ]call rota|lifting|standing|driving licence|driver'?s licence|drivers license|work authorisation|work authorization|visa|sponsorship|right to work|background check|security clearance)/i;

  // ── SEGMENTATION ─────────────────────────────────────────────────────

  const LEAD_IN = /^(?:we (?:have|offer|provide)|you(?:'ll| will)? (?:get|receive|enjoy)|(?:our )?(?:perks|benefits)(?: include)?|(?:this|these|which) includes?|including|plus|in addition|on top of that|and more)\s*:?$/i;

  function _isHeading(lines, i) {
    const l = String(lines[i] == null ? '' : lines[i]).trim();
    if (!l || l.length > 70) return false;
    if (/[.,;]$/.test(l)) return false;
    if (/^[-*•·◦]|^\d+[.)]/.test(l)) return false;
    if (i > 0 && String(lines[i - 1] == null ? '' : lines[i - 1]).trim()) {
      // A HEADING STRAIGHT UNDER A PARAGRAPH. A page's text often comes out
      // with no blank line before "What you bring", and requiring one read
      // the whole requirements list as part of "About Remote" and threw it
      // away. Accepted only for a short line that is a known heading and
      // names no skill, so "Experience with Kubernetes" stays content.
      const bare = l.replace(/:$/, '');
      if (bare.split(/\s+/).length > 6 || !/^[A-Z]/.test(bare) || /[.!?,;]$/.test(bare)) return false;
      if (!classifyHeading(bare)) return false;
      const tx = TX();
      try { if (tx && tx.sweep(bare, 3).length) return false; } catch (e) { return false; }
      return true;
    }
    if (/:$/.test(l)) return true;
    const letters = l.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
    return /^[A-Z][^.!?]*$/.test(l) && l.split(/\s+/).length <= 9;
  }

  function classifyHeading(heading) {
    const h = String(heading || '').trim();
    if (!h) return null;
    for (const [cls, re] of HEADINGS) if (re.test(h)) return cls;
    return null;
  }

  function classifyProse(text) {
    for (const [cls, re] of PROSE_MARKERS) if (re.test(text)) return cls;
    return null;
  }

  /**
   * The posting as statements, each carrying its section and the exact
   * offsets it came from. Offsets are into the ORIGINAL string, so a
   * record's evidence can always be pointed at on the page.
   */

  // ── A POSTING SCRAPED WITHOUT ITS LINE BREAKS ─────────────────────────
  //
  // Some pages lose every break between blocks when read, and the posting
  // arrives as "The roleOur InfoSec team...", "About the RoleYou will...",
  // "Stripe careersStripeAt Stripe, we...", "BackgroundROOT is...", with
  // literal "\n" left in by a JSON feed ("nHow"). Read like that, the
  // headings are lost (so the pay notice and the GDPR text count as
  // requirements) and the joins read as product names. On 120 real
  // postings from 19 ATS (4 Dec 2026) this produced RoleYou, StripeAt,
  // HubSpotHubSpot, TetherTether, teamOpenAI, inclusionSAP and more.
  //
  // A join is split back into two lines only when it cannot be a name:
  // one half is a heading word or a function word, the right half starts
  // a sentence, the word repeats itself, or one half is the employer.
  // GitHub, PowerShell, macOS, iOS, SentinelOne and ServiceNow stay whole.
  const _GLUE_HEAD = new Set(('role roles description background responsibilities responsibility requirements qualifications ' +
    'qualification experience overview summary purpose location locations growth privacy story benefits perks offer ' +
    'team company about mission culture values opportunity position job details information skills apply process ' +
    'us we you our your for and or the to of in at with do is are be will who what why how here today now more ' +
    'inclusion diversity equality accommodations accommodation statement notice compensation salary pay package ' +
    'expect expectations bonus plus looking need needs bring careers career hiring openings opening posting ' +
    'impact day life ideal candidate profile essential desirable preferred nice-to-have tasks duties com org io net ie co uk').split(' '));
  const _GLUE_START = new Set(('You We The At Our Are This What How As In Is It Your Join Taking If With For Key ' +
    'Who When Why Here Do Help Must Should Can Will Are Be Being Has Have Having Make Making Work Working Lead ' +
    'Leading Build Building Design Designing Develop Developing Own Owning Drive Driving Partner Partnering ' +
    'Manage Managing Support Supporting Ensure Ensuring Collaborate Collaborating Contribute Create Deliver ' +
    'Delivering Improve Improving Maintain Write Writing Bachelor Bachelors Minimum Strong Excellent Experience ' +
    'Proven Proficiency Knowledge Ability About Responsibilities Requirements Qualifications Benefits Location ' +
    'Salary Compensation Please Apply Note Equal Applicants Candidates Successful All Each Every Some Many An A ' +
    'To Of On Or And But Not No Yes Since From By Through Within Across Over Under After Before During While ' +
    'Description Overview Summary Purpose Background Preferred Desired Nice Bonus Plus Perks Why Its They ' +
    'Their There These Those That Then So Also Just Only Currently Today Now New Get Take Grow Additional First').split(' '));
  // Names written as one word with an inner capital that the rules below
  // would otherwise split: "LinkedIn" is not "Linked" + "In".
  const _BRANDS = new Set(('linkedin youtube whatsapp paypal fedex doordash airbnb soundcloud mailchimp datadog blackrock ' +
    'jpmorgan mckinsey playstation sharepoint onedrive onenote facetime chatgpt openai deepmind pagerduty cloudflare ' +
    'digitalocean stackoverflow wordpress servicenow salesforce hubspot netsuite quickbooks snowflake tiktok instagram ' +
    'dropbox gitlab github bitbucket jetbrains intellij powerbi sharepoint workday successfactors smartrecruiters ' +
    'greenhouse teamtailor bamboohr applytojob jobvite icims taleo myworkdayjobs ashbyhq lever eightfold').split(' '));
  function _ungluePair(left, right, company) {
    const l = left.toLowerCase(), r1 = (right.match(/^[A-Z][a-z]+|^[A-Z]{2,}(?![a-z])/) || [right])[0];
    if (right.toLowerCase().startsWith(l) && l.length >= 3) return true;          // HubSpotHubSpot, TetherTether
    if (_GLUE_HEAD.has(l)) return true;                                          // roleOur, DescriptionLinkedIn
    if (_GLUE_START.has(r1) && r1.length >= 2) return true;                      // RoleYou, StripeAt                      // RoleYou, StripeAt
    if (/^[a-z]{4,}$/.test(left)) return true;                                   // teamOpenAI, inclusionSAP
    // A heading that ended in an abstract noun, run into the next line:
    // "CommunicationTeam", "ExperiencesAWS", "MaintenanceReview".
    if (/^[A-Z][a-z]{3,}(?:tions?|sions?|ments?|ences?|ances?|ings?|ity|ities|ness|ship|ships|ure|ures|ism|ists?)$/.test(left) && right.length >= 2) return true;
    if (company) {
      const words = company.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      if (words.includes(l) || words.includes(r1.toLowerCase())) return true;   // ArchitectPFH, UsSoda
    }
    return false;
  }
  function unglue(jdText, company) {
    let text = String(jdText == null ? '' : jdText);
    if (!text) return text;
    text = text.replace(/\\[nr]/g, '\n').replace(/\\t/g, ' ');
    // A sentence run into the next: "...at scale.What you'll do"
    text = text.replace(/([a-z\)’'"])([.!?:])([A-Z])/g, (m, a, p, b) => a + p + '\n' + b);
    // A bullet run into the line before: "Impact- Winning the deal".
    text = text.replace(/([a-z])- ([A-Z][a-z])/g, '$1\n- $2');
    const tx = TX();
    const known = (w) => { try { return !!(tx && typeof tx.keyOf === 'function' && /^g:/.test(String(tx.keyOf(w) || ''))); } catch (e) { return false; } };
    const co = String(company || '');
    const coWords = co.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    return text.replace(/[A-Za-z’']{3,}/g, (tok) => {
      if (known(tok)) return tok;
      // The same word twice: "HubSpotHubSpot", "RWSRWS".
      const h = tok.length / 2;
      if (tok.length % 2 === 0 && h >= 3 && tok.slice(0, h) === tok.slice(h)) return tok.slice(0, h) + '\n' + tok.slice(h);
      if (coWords.includes(tok.toLowerCase())) return tok;
      if (_BRANDS.has(tok.toLowerCase()) || /^(?:Mc|Mac|Mic)[A-Z]/.test(tok)) return tok;
      // Never at an apostrophe ("YOU'LL"), never a plural acronym ("LLMs").
      const m = /^(.*?[a-z])([A-Z].*)$/.exec(tok) || /^([A-Z]{2,})([A-Z][a-z]{2,}.*)$/.exec(tok);
      if (!m || /['’]/.test(m[1].slice(-1))) return tok;
      const [, left, right] = m;
      if (!right.length || (right.length < 2 && !/^[a-z]{4,}$/.test(left) && !_GLUE_HEAD.has(left.toLowerCase())) || !_ungluePair(left, right, co)) return tok;
      return left + '\n' + right;
    });
  }

  function segment(jdText) {
    const text = String(jdText == null ? '' : jdText);
    if (!text.trim()) return [];
    const lines = text.split('\n');
    const out = [];
    let section = SECTION.UNKNOWN;
    let offset = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const lineStart = offset;
      offset += line.length + 1;
      if (!line.trim()) continue;

      // A HEADING WRITTEN INLINE IS STILL A HEADING. Scraped postings often
      // arrive as "RESPONSIBILITIES: - Lead the launch... - Build..." on one
      // line, and the heading was never seen: the whole posting stayed
      // unclassified, so the pay notice and the legal footer were read as
      // requirements. The heading sets the section, and the rest of the
      // line is read as its content. Offsets still point into the source.
      let lineRel = 0;
      const inl = /^\s*([A-Z][A-Za-z &/'’()-]{2,60}?)\s*:\s+(?=\S)/.exec(line);
      const inlCls = inl ? classifyHeading(inl[1]) : null;
      if (inlCls) { section = inlCls; lineRel = inl[0].length; }

      if (!lineRel && _isHeading(lines, i)) {
        const cls = classifyHeading(line);
        if (cls) {
          section = cls;
        } else if (LEAD_IN.test(line.trim())) {
          // "Benefits & Perks:" then "We have:" (Lumos, 25 Nov). A line
          // that only introduces the list below is not a new section, and
          // reading it as one sent HSA, FSA and T-Mobile to the CV's Skills.
        } else if (!COVERED.has(section)) {
          // AN UNRECOGNISED HEADING ENDS A SECTION THAT IS NOT THE JOB.
          //
          // Inheriting unconditionally meant a posting opening with
          // "About Extenteam" and continuing under headings this table
          // does not know -- "Why this role exists", "Non-negotiables" --
          // stayed classified as company prose to the end, and produced
          // zero requirements from a posting full of them.
          //
          // It still inherits INSIDE a requirements section, where a bare
          // sub-heading is common and forgetting the section would
          // readmit nothing. Unknown is itself covered, so the safe
          // direction is to read the text rather than discard it.
          section = SECTION.UNKNOWN;
        }
        continue;
      }

      // Bullets split on their own; prose splits into sentences, so one
      // paragraph mixing a duty and a benefit is judged per statement.
      const pieces = [];
      const rest = line.slice(lineRel);
      const bullet = /^\s*(?:[-*•·◦]|\d+[.)])\s*/.exec(rest);
      // Bullets run together on one line: " - Lead ... - Build ...".
      const inlineBullets = [...rest.matchAll(/(?:^|\s)[-•·◦▪]\s+(?=[A-Z0-9])/g)];
      if (inlineBullets.length >= 2 || (bullet && inlineBullets.length >= 1 && inlineBullets[0].index > 0)) {
        for (let b = 0; b < inlineBullets.length; b++) {
          const from = inlineBullets[b].index + inlineBullets[b][0].length;
          const to = b + 1 < inlineBullets.length ? inlineBullets[b + 1].index : rest.length;
          if (b === 0 && inlineBullets[0].index > 0) pieces.push([lineRel, rest.slice(0, inlineBullets[0].index)]);
          pieces.push([lineRel + from, rest.slice(from, to)]);
        }
      } else if (bullet) {
        pieces.push([lineRel + bullet[0].length, rest.slice(bullet[0].length)]);
      } else if (lineRel) {
        for (const m of rest.matchAll(/[^.!?]+[.!?]*/g)) {
          if (m[0].trim()) pieces.push([lineRel + m.index, m[0]]);
        }
        if (!pieces.length) pieces.push([lineRel, rest]);
      } else {
        let at = 0;
        for (const m of line.matchAll(/[^.!?]+[.!?]*/g)) {
          if (m[0].trim()) pieces.push([m.index, m[0]]);
          at = m.index;
        }
        if (!pieces.length) pieces.push([0, line]);
        void at;
      }

      for (const [rel, piece] of pieces) {
        const body = String(piece);
        if (!body.trim()) continue;
        // A statement can override its section: legal and benefits text
        // is routinely dropped into a list with no heading of its own.
        // A DUTY IS NOT RECLASSIFIED BY A NOUN INSIDE IT. "You will
        // administer benefits for 400 staff, including medical and
        // pension" is the job, and the word "pension" was moving it into
        // the benefits section and deleting the one requirement it
        // stated. A sentence that tells the reader what they will DO
        // keeps the section it was written under.
        const promises = /^\s*(?:you(?:'| wi)?ll|we(?:'| wi)?ll|the (?:role|successful)|responsible for|manage|administer|handle|own|run|lead|deliver|support|maintain|provide|process)\b/i.test(body)
          || /\byou will\b/i.test(body);
        const override = promises ? null : classifyProse(body);
        out.push({
          text: body.trim(),
          section: override || section,
          start: lineStart + rel,
          end: lineStart + rel + body.length,
        });
      }
    }
    return out;
  }

  // ── CONCEPT DETECTION, ONE STATEMENT AT A TIME ───────────────────────

  /**
   * Does this statement name an unambiguous technical concept?
   *
   * Takes the concepts ALREADY found in the statement when the caller has
   * them. Re-sweeping here meant every ambiguous hit paid for a second
   * full scan of the statement, on top of the one that found it.
   */
  function _hasSibling(statement, exceptLabel, known) {
    const named = Array.isArray(known) ? known
      : (TX() ? TX().sweep(statement, 8).map((r) => r.label) : []);
    return named.some((label) => label !== exceptLabel && !AMBIGUOUS[label]);
  }

  /**
   * Is this concept genuinely being asked for HERE, and under what name?
   *
   * Returns null when the surface form is present but means something
   * else, which is the whole point: "Access" beside "control" is a
   * permission, "Excel" before "at" is a verb, and "Teams" after
   * "cross-functional" is a group of people.
   */
  function resolve(label, statement, known) {
    const rule = AMBIGUOUS[label];
    if (!rule) return label;
    if (rule.mask) statement = String(statement).replace(rule.mask, ' ');
    if (rule.bare && !rule.bare.test(statement)) return null;
    if (rule.reject && rule.reject.test(statement)) return null;
    if (Array.isArray(rule.qualify)) {
      for (const [re, qualified] of rule.qualify) if (re.test(statement)) return qualified;
      // Bare and unqualified: the posting did not say whose, so there is
      // nothing a CV can honestly be matched against.
      return null;
    }
    if (rule.need && rule.need.test(statement)) return label;
    if (rule.siblings && _hasSibling(statement, label, known)) return label;
    // A rule that asks for context and finds none REJECTS. Falling
    // through to acceptance is what let "a lighthouse project", "feast on
    // interesting problems" and "maintain your sanity" read as Lighthouse,
    // Feast and Sanity -- all three are real products, and all three
    // sentences are ordinary English from a careers page.
    return (rule.need || rule.siblings) ? null : label;
  }

  /**
   * Every statement with the concepts it names, computed once per posting.
   *
   * extract() and filterAgainstPosting() both need exactly this, and both
   * are called on the same posting in the same run. Computing it twice
   * doubled the cost of the one path the popup blocks on.
   */
  let _lastText = null;
  // The employer of the posting being read, when the caller knows it.
  let _employer = '';
  function setEmployer(name) { const n = String(name || '').trim(); if (n !== _employer) { _employer = n; _lastText = null; _lastScan = null; } }
  let _lastScan = null;
  function _scan(jdText) {
    const key0 = String(jdText == null ? '' : jdText);
    if (_lastText === key0 && _lastScan) return _lastScan;
    const key = unglue(key0, _employer);
    const tx = TX();
    _employerText = key;
    const statements = segment(key);
    // The posting's own header -- title, company, location -- names the
    // employer, and "Stripe" or "Celonis" is not a skill to put on a CV.
    // The title line itself is the role, and a product in it ("Engineering
    // Manager, Observability (Mimir)") is the job; only what follows an
    // " at " / " - " / " | " there is the employer.
    const header = new Set();
    const top = key.split('\n').filter((x) => x.trim()).slice(0, 3);
    if (top.length) {
      const m = top[0].match(/\s(?:at|@|[-–|])\s(.+)$/i);
      top[0] = m ? m[1] : '';
    }
    for (const l of top) {
      for (const part of l.split(/\s+[-–|@]\s+|,\s*|\s*\(\s*|\s*\)\s*/)) {
        const p = part.trim().toLowerCase();
        if (p) { header.add(p); for (const w of p.split(/\s+/)) if (w.length > 2) header.add(w); }
      }
    }
    // THE PREAMBLE IS THE COMPANY'S STORY. Where a posting has sections,
    // everything before the first one is about the employer ("the ultimate
    // goal of enabling human life on Mars"), and a name read there is a
    // product or a place, not a tool the job uses.
    // PAY AND LEGAL TEXT BY WHAT IT SAYS, NOT ONLY BY ITS HEADING. A
    // posting scraped without its headings leaves the pay notice and the
    // equal-opportunity paragraph unlabelled, and "Compensation", "Total
    // Rewards", "Washington State" and "Accessibility" were then read as
    // requirements. A statement that reads as pay, benefits or the legal
    // footer is filed there whatever heading it lost.
    const PAY = /\bpay range\b|\bbase salary\b|\bsalary range\b|\$\s?\d[\d,.]*\s*(?:-|to)\s*\$?\s?\d|\btotal rewards\b|\b401\(?k\)?|\bpaid (?:time off|vacation|holidays?|leave)\b|\bparental leave\b|\bhealth(?:care)? (?:insurance|benefits)\b|\bstock (?:options|grants?)\b|\blong-term incentives\b|\bcompany stock\b|\bthis position may be located\b|\bpension (?:scheme|plan)\b/i;
    // Local currencies too: "PHP 80,000 to 100,000 monthly", "€60k - €70k".
    const PAY_LOCAL = /(?:\b(?:php|usd|eur|gbp|inr|aud|cad|sgd|chf)|[₱€£])\s?\d[\d,.]*\s*k?\s*(?:-|to|–)\s*(?:(?:php|usd|eur|gbp|inr|aud|cad|sgd|chf)|[₱€£])?\s?\d|\b\d[\d,.]*\s*k?\s*(?:monthly|per month|a month|per annum|per year|a year|p\.a\.)\b/i;
    // The kit you work on, not the work: "a laptop with at least 8GB RAM",
    // "HD webcam and headset", "25 Mbps internet". Read as working
    // conditions unless the statement is an IT duty about someone else's
    // machines ("provision laptops with 16GB RAM for new starters").
    const EQUIPMENT = /\b\d+\s?gb\s+(?:of\s+)?(?:ram|memory)\b|\b(?:laptop|desktop|computer|pc|machine)\b[^.]{0,60}\b(?:\d+\s?gb|ram|core i[3579]|processor)\b|\bwebcam\b|\bheadsets?\b|\bnoise[- ]cancell?ing\b|\binternet (?:connection|speed|plan)\b|\b\d+\s?mbps\b|\bcore i[3579]\b|\bbackup (?:power|internet|connection)\b|\b(?:night|graveyard) shift\b|\bpre[- ]employment\b/i;
    // Written in capitals, so "on time" and "gives us time" are not a time zone.
    const SHIFT_ZONE = /\b(?:US|UK|EST|PST|CST|AEST|[A-Z]{2}) (?:business |working |office )?(?:hours|time)\b|\b(?:Eastern|Pacific|Central) (?:[Tt]ime|hours)\b/;
    const IT_DUTY = /\b(?:provision|image|imaging|configure|deploy|install|support|troubleshoot|repair|upgrade|maintain)\w*\b.{0,40}\b(?:laptops?|desktops?|devices?|machines?|servers?|endpoints?|users?)\b/i;
    const LEGAL = /\bequal opportunity\b|\breasonable accommodation\b|\bexport (?:regulations|control)\b|\bitar\b|\bu\.s\. (?:citizen|person|government)\b|\bprotected (?:veteran|characteristic)\b|\bregardless of (?:race|gender|age)\b/i;
    for (const st of statements) {
      if (st.section === SECTION.BENEFITS || st.section === SECTION.LEGAL) continue;
      if (PAY.test(st.text) || PAY_LOCAL.test(st.text)) st.section = SECTION.BENEFITS;
      else if ((EQUIPMENT.test(st.text) || SHIFT_ZONE.test(st.text)) && !IT_DUTY.test(st.text)) st.section = SECTION.CONDITIONS;
      else if (LEGAL.test(st.text) && st.section === SECTION.UNKNOWN) st.section = SECTION.LEGAL;
    }
    const JOB = new Set([SECTION.REQUIRED, SECTION.PREFERRED, SECTION.RESPONSIBILITY, SECTION.SOFT]);
    const firstSection = statements.findIndex((st) => JOB.has(st.section));
    const scanned = statements.map((st, idx) => {
      const named = tx ? tx.sweep(st.text, 12).map((h) => h.label) : [];
      for (const extra of dutyConcepts(st.text)) if (!named.includes(extra)) named.push(extra);
      // Named tools the taxonomy does not carry. Anything it DOES know is
      // already in `named` under its canonical label, so a raw duplicate
      // is not added beside it.
      const known = new Set(named.map((n) => (tx ? tx.keyOf(n) : n.toLowerCase())));
      const preamble = firstSection > 0 && idx < firstSection && st.section === SECTION.UNKNOWN;
      for (const tool of (preamble ? [] : namedTools(st.text, header))) {
        const k = tx ? tx.keyOf(tool) : tool.toLowerCase();
        if (known.has(k)) continue;
        // "BI" is the end of "Power BI", not a second requirement.
        const inside = new RegExp('\\b' + tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
        if (named.some((n) => n.length > tool.length && inside.test(n))) continue;
        // A taxonomy term spelled differently ("SLOs") resolves to a label
        // already present; so does anything the sweep would find alone.
        if (tx && tx.sweep(tool, 2).some((h) => known.has(tx.keyOf(h.label)))) continue;
        known.add(k);
        named.push(tool);
      }
      return { st, named, preamble };
    });
    _lastText = key0;
    _lastScan = { statements, scanned };
    return _lastScan;
  }

  // ── THE PASS ─────────────────────────────────────────────────────────

  /**
   * Every requirement the posting states, with the text that states it.
   *
   * Returns { requirements, excluded, conditions, sections }. `excluded`
   * carries a reason per rejected term so extraction failures can be
   * diagnosed without guessing.
   */
  function extract(jdText) {
    const tx = TX();
    const { statements, scanned } = _scan(jdText);
    const requirements = [];
    const excluded = [];
    const conditions = [];
    if (!tx || !statements.length) {
      return { requirements, excluded, conditions, statements, version: VERSION };
    }
    const byKey = new Map();

    for (const { st, named } of scanned) {
      const inCoverage = COVERED.has(st.section);
      // A working condition is a fact about the job, recorded for the
      // person deciding whether to apply and never scored as a skill.
      if (st.section === SECTION.CONDITIONS) {
        conditions.push({ label: st.text, evidence: st.text, start: st.start, end: st.end });
      }
      for (const label of named) {
        const hit = { label };
        const resolved = resolve(hit.label, st.text, named);
        if (!resolved) {
          excluded.push({ term: hit.label, reason: 'means something else here',
            section: st.section, evidence: st.text, start: st.start, end: st.end });
          continue;
        }
        if (!inCoverage) {
          excluded.push({ term: resolved, reason: 'stated in the ' + st.section + ' section',
            section: st.section, evidence: st.text, start: st.start, end: st.end });
          if (st.section === SECTION.CONDITIONS) {
            conditions.push({ label: resolved, evidence: st.text, start: st.start, end: st.end });
          }
          continue;
        }
        if (VAGUE.test(resolved)) {
          excluded.push({ term: resolved, reason: 'a personality adjective, not a capability',
            section: st.section, evidence: st.text, start: st.start, end: st.end });
          continue;
        }
        if (CONDITION.test(resolved)) {
          conditions.push({ label: resolved, evidence: st.text, start: st.start, end: st.end });
          excluded.push({ term: resolved, reason: 'a working condition, not a skill',
            section: st.section, evidence: st.text, start: st.start, end: st.end });
          continue;
        }

        const key = tx.keyOf(resolved);
        const status = st.section === SECTION.PREFERRED ? 'preferred'
          : st.section === SECTION.RESPONSIBILITY ? 'responsibility'
            : st.section === SECTION.SOFT ? 'soft' : 'required';
        const existing = byKey.get(key);
        const surface = resolved === label ? _surfaceForm(resolved, st.text) : null;
        // The posting's own word is checked too. "Delivery" was found
        // through "shipping models to production", relabelled with the
        // posting's word, and went out as the requirement "Shipping"
        // without ever being asked what it meant here (9 Nov).
        if (surface && surface !== resolved && AMBIGUOUS[surface] && !resolve(surface, st.text, named)) {
          excluded.push({ term: surface, reason: 'means something else here',
            section: st.section, evidence: st.text, start: st.start, end: st.end });
          continue;
        }
        if (existing && surface && !existing._literal) {
          existing.label = surface;
          Object.defineProperty(existing, '_literal', { value: true, enumerable: false, writable: true });
        }
        if (existing) {
          // Required outranks preferred outranks responsibility, and the
          // strongest statement keeps the evidence.
          const rank = { required: 3, soft: 2, responsibility: 1, preferred: 0 };
          existing.mentions += 1;
          if (rank[status] > rank[existing.status]) {
            if (surface) existing.label = surface;
            existing.status = status;
            existing.evidence = st.text;
            existing.start = st.start;
            existing.end = st.end;
            existing.section = st.section;
          }
          continue;
        }
        const record = {
          id: key,
          label: surface || resolved,
          category: (typeof tx.categoryOf === 'function' && tx.categoryOf(resolved)) || null,
          status,
          section: st.section,
          evidence: st.text,
          start: st.start,
          end: st.end,
          mentions: 1,
          coverage: true,
        };
        Object.defineProperty(record, '_literal', { value: !!surface, enumerable: false, writable: true });
        byKey.set(key, record);
        requirements.push(record);
      }
    }

    // EVERY RECORD MUST BE POINTABLE AT. A requirement whose evidence is
    // not in the posting is an invention, whatever produced it.
    const source = String(jdText == null ? '' : jdText);
    const verified = requirements.filter((r) => {
      const ok = r.evidence && source.indexOf(r.evidence) !== -1;
      if (!ok) excluded.push({ term: r.label, reason: 'no source span in the posting', evidence: r.evidence });
      return ok;
    });

    // Explicit requirement language and repetition, not frequency alone.
    const weight = { required: 3, soft: 2, responsibility: 1, preferred: 0 };
    verified.sort((a, b) => (weight[b.status] - weight[a.status])
      || (b.mentions - a.mentions) || a.label.localeCompare(b.label));

    // ── THE BACKSTOP ───────────────────────────────────────────────────
    //
    // This is not a fix for the classification bugs found so far. It is a
    // fix for the ones not found yet, and it is the most important rule
    // in the file.
    //
    // Section scoping fails in two directions and they are not equally
    // bad. A section wrongly READ leaks a keyword, which is visible on
    // screen and can be reported. A section wrongly SKIPPED deletes
    // requirements silently: the chip list is short and nothing looks
    // wrong. A posting in a language this table cannot read, an ATS
    // layout it cannot parse, a heading nobody anticipated -- all of
    // them fail the second way.
    //
    // So if scoping found nothing and reading the whole posting would
    // have found something, the scoping was wrong about this posting and
    // is abandoned for it. Every future classification failure degrades
    // into the visible direction instead of the silent one.
    //
    // It fires on ONE condition: no statement in the whole posting landed
    // in a section that states requirements. That is classification
    // having swallowed the document, which is the failure worth
    // overriding. A posting that HAS requirements sections and simply
    // states no requirements in them has been read correctly, and the
    // honest answer there is nothing -- firing on that would undo the
    // term-level rules and put "lighthouse project" back on the CV.
    //
    // And even then only the SECTION gate is abandoned. Ambiguous terms
    // still resolve against the text, adjectives and working conditions
    // still go. Those rules were never the thing in doubt.
    // A SUBSTANTIAL posting, because that is what makes zero requirements
    // sections implausible. A two-line travel note or a stub with nothing
    // but an About paragraph really does state no requirements, and
    // reading it whole would put "Python is used on client sites" on a CV
    // from a section about where the job is. Five statements is the line:
    // below it, absence is ordinary; above it, absence means the headings
    // were not understood.
    const anyCovered = statements.some((st) => COVERED.has(st.section));
    if (!verified.length && !anyCovered && statements.length >= 5) {
      const body = String(jdText == null ? '' : jdText);
      const whole = (tx ? tx.sweep(body, 40) : [])
        .map((hit) => ({ hit, resolved: resolve(hit.label, body) }))
        .filter((x) => x.resolved && !VAGUE.test(x.resolved) && !CONDITION.test(x.resolved))
        .map((x) => ({ label: x.resolved, hits: x.hit.hits }));
      if (whole.length) {
        const fallback = whole.map((hit) => ({
          id: tx.keyOf(hit.label),
          label: hit.label,
          category: (typeof tx.categoryOf === 'function' && tx.categoryOf(hit.label)) || null,
          status: 'required',
          section: SECTION.UNKNOWN,
          evidence: '',
          start: -1,
          end: -1,
          mentions: hit.hits,
          coverage: true,
          unscoped: true,
        }));
        excluded.push({ term: '(section scoping)', reason: 'found nothing on this posting, '
          + 'so the whole text was read instead' });
        return { requirements: fallback, excluded, conditions, statements,
          scopingAbandoned: true, version: VERSION };
      }
    }
    // THE EMPLOYER IS NOT ONE OF ITS OWN REQUIREMENTS. "New Relic is
    // hiring a Lead Accountant" put New Relic, the monitoring product, on
    // an accountant's CV (9 Nov). Whoever the posting says is hiring is
    // the employer, and its name is dropped unless the posting also asks
    // for it by name as a skill ("experience with New Relic").
    const body = String(jdText == null ? '' : jdText);
    const employers = new Set();
    const NAME = "([A-Z][\\w&.'-]*(?: [A-Z][\\w&.'-]*){0,2})";
    for (const re of [
      new RegExp('(?:^|[\\n.!?]\\s*)' + NAME + ' (?:is|are) (?:now |currently |actively )?(?:hiring|looking for|seeking|recruiting|searching for)\\b', 'g'),
      new RegExp('(?:^|\\n)\\s*(?:About|Why|Life at|Working at) ' + NAME + '\\s*(?:\\n|$)', 'g'),
      new RegExp('\\b(?:At|Join) ' + NAME + ",? (?:we|you(?:'ll| will)?|our)\\b", 'g'),
    ]) {
      let m;
      while ((m = re.exec(body))) employers.add(m[1].trim().toLowerCase());
    }
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const kept = !employers.size ? verified : verified.filter((r) => {
      if (!employers.has(String(r.label).toLowerCase())) return true;
      const askedFor = new RegExp('\\b(?:experience (?:with|in|using)|knowledge of|familiar\\w* with|proficien\\w* (?:in|with)|using|skills? (?:in|with))\\s+(?:[\\w.+#/-]+,?\\s+(?:and\\s+|or\\s+)?){0,6}' + esc(r.label) + '\\b', 'i').test(body);
      if (askedFor) return true;
      excluded.push({ term: r.label, reason: 'the employer, not a requirement', section: r.section, evidence: r.evidence, start: r.start, end: r.end });
      return false;
    });
    return { requirements: kept, excluded, conditions, statements, version: VERSION };
  }

  /**
   * Does this read as a sentence describing a duty rather than a label?
   *
   * A skills line holds "Inventory Management". A responsibilities list
   * holds "Maintain hardware and software inventory". The second is the
   * same requirement written as an instruction, and the giveaway is that
   * it opens with a verb.
   */
  const _DUTY_OPENER = /^(?:resolve|diagnos|maintain|manage|support|handle|provide|deliver|create|build|develop|design|implement|monitor|track|troubleshoot|configure|install|administer|coordinate|perform|conduct|ensure|own|drive|lead|assist|respond|escalate|document|update|review|analyse|analyze|use|using|work|partner|collaborate|provision|triage|route|close)\w*\b/i;
  function _looksLikeDuty(term) {
    const t = String(term || '').trim();
    if (t.split(/\s+/).length < 3) return false;
    return _DUTY_OPENER.test(t);
  }

  /**
   * Keep only the terms the POSTING actually asks for, by the same rules.
   *
   * The model extractor returns labels with no evidence attached, and
   * that is where "Benefits Administration", "warmth" and "physical
   * office work" came from: it read the whole page and reported what it
   * saw. A label survives here only if some statement the posting makes,
   * in a section that states requirements, names it under the reading
   * that this term actually has.
   *
   * It never invents. A term the model missed is added by extract(); a
   * term it returned that no covered statement supports is dropped with
   * a reason.
   */
  // ── THE POSTING'S OWN WORDS ─────────────────────────────────────────
  //
  // The taxonomy files synonyms under one label, and the label is what
  // came back: a posting asking for "distributed systems" produced the
  // requirement "Scalability", which went into the CV in place of the
  // phrase the posting used. A recruiter's search and an ATS keyword
  // match are both literal, so the CV then lacked the exact words it was
  // being screened for while the gauge, matching by group, said covered.
  // The requirement is now named the way the posting names it, whenever
  // one of its forms is what the statement actually says.
  // Literally, not by group: appearsIn() answers for every synonym.
  function _strictIn(text, form) {
    const f = String(form || '').trim();
    if (!f) return false;
    const body = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+');
    return new RegExp('(?<![\\p{L}\\p{N}_+#])' + body + '(?:s|es)?(?![\\p{L}\\p{N}_+#])', 'iu').test(String(text || ''));
  }
  // A form is only used when it is as specific as the label it stands in
  // for, and is a noun: "Benefits" does not replace "Benefits
  // Administration", and "Prioritise" or "Ship" are things the posting
  // asks you to DO, not skills to list.
  const _VERB_FORM = /^(?:prioriti[sz]e|ship|deliver|lead|manage|build|own|drive|run|support|design|develop|analy[sz]e|communicate|collaborate|mentor|coach|hire|present|plan|test|deploy|operate|maintain|review|troubleshoot|automate|report|document|scale|monitor|debug|launch|execute|organi[sz]e|negotiate|sell|write)$/i;
  const _words = (x) => String(x).trim().split(/\s+/).length;
  function _surfaceForm(label, text) {
    const tx = TX();
    if (!tx || !text) return null;
    try {
      if (_strictIn(text, label)) return label;
      for (const form of (tx.groupOf(label) || [])) {
        if (form === label || _VERB_FORM.test(form) || _words(form) < _words(label)) continue;
        if (_strictIn(text, form)) return form;
      }
    } catch (e) {}
    return null;
  }

  // THE EMPLOYER'S PARENT IS THE EMPLOYER TOO (Fin, 24 Dec 2026). "Fin,
  // now part of Salesforce … Together with Salesforce, the #1 AI CRM":
  // Salesforce and CRM reached the CV's skills from the company's own
  // pitch. The owner named that way counts as the employer, and a
  // sentence about the employer or its owner states no requirement.
  function employerFamily(jdText) {
    const text = String(jdText || '');
    const names = new Set();
    if (_employer) names.add(_employer);
    const NAME = "([A-Z][\\w&.'-]+(?:\\s+[A-Z][\\w&.'-]+){0,2})";
    const pats = [
      new RegExp('\\b(?:now\\s+)?(?:a\\s+)?part of\\s+(?:the\\s+)?' + NAME, 'g'),
      new RegExp('\\bacquired by\\s+' + NAME, 'g'),
      new RegExp('\\b(?:a\\s+)?(?:subsidiary|division|unit) of\\s+' + NAME, 'g'),
      new RegExp('\\bowned by\\s+' + NAME, 'g'),
    ];
    const head = text.slice(0, 1500);
    for (const re of pats) {
      let m;
      while ((m = re.exec(head))) {
        const n = m[1].replace(/\s+(?:Group|Inc|Ltd|LLC|Company|Corp(?:oration)?)\.?$/, '').trim();
        if (n.length >= 3 && !/^(?:The|Our|This|A|An|We)$/.test(n)) names.add(n);
      }
    }
    return Array.from(names).filter(Boolean);
  }
  function _namesEmployer(sentence, family) {
    const t = String(sentence || '');
    if (/\b(?:you|your|you'll|you’ll|candidates?|applicants?)\b/i.test(t)) return false;
    return family.some((n) => new RegExp('(?:^|[^\\w])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w])').test(t));
  }

  // A LONG AD, TOLD BY ITS REQUIREMENTS (Vanta, 24 Dec 2026). The hosted
  // tailoring stops with WORKER_RESOURCE_LIMIT on postings past about
  // 7,000 characters of pitch, benefits and requirements together: Vanta's
  // 11,870 failed three times, its first 6,000 tailored in 15 seconds. The
  // second try sends what the job asks, in the ad's order, within `max`:
  // requirements and duties first, the pitch, perks and legal text last.
  function compactPosting(jdText, max) {
    const text = String(jdText || '');
    const cap = Math.max(1500, Number(max) || 6000);
    if (text.length <= cap) return text;
    let st = [];
    try { st = segment(text); } catch (e) { st = []; }
    const rank = { [SECTION.REQUIRED]: 0, [SECTION.RESPONSIBILITY]: 1, [SECTION.PREFERRED]: 2, [SECTION.SOFT]: 3, [SECTION.UNKNOWN]: 4 };
    const pick = st.map((s, i) => ({ s, i })).filter((x) => x.s && Object.prototype.hasOwnProperty.call(rank, x.s.section))
      .sort((a, b) => rank[a.s.section] - rank[b.s.section] || a.i - b.i);
    let total = 0;
    const keep = new Set();
    for (const x of pick) {
      const n = String(x.s.text || '').length + 1;
      if (total + n > cap) continue;
      keep.add(x.i); total += n;
    }
    const out = st.filter((s, i) => keep.has(i)).map((s) => s.text).join('\n').trim();
    return out.length >= 800 ? out : text.slice(0, cap);
  }

  function filterAgainstPosting(labels, jdText) {
    const tx = TX();
    const list = Array.isArray(labels) ? labels : [];
    if (!tx || !String(jdText || '').trim()) return { kept: list.slice(), dropped: [] };
    const { statements, scanned } = _scan(jdText);
    const family = employerFamily(jdText);
    const familyLow = family.map((n) => n.toLowerCase());
    // Only the owner's sentences are skipped: "At Stripe we build in Go"
    // still states the stack, while "Together with Salesforce, the #1 AI
    // CRM" is the parent's pitch.
    const owners = family.filter((n) => n.toLowerCase() !== String(_employer || '').toLowerCase());
    const supported = new Map();
    for (const { st, named, preamble } of scanned) {
      if (!COVERED.has(st.section)) continue;
      if (owners.length && _namesEmployer(st.text, owners)) continue;
      // The company's pitch before the first section ("take ownership of
      // your work", "our joint venture with T-Mobile") states no
      // requirement; unknown terms were already held to this.
      if (preamble) continue;
      for (const label of named) {
        const resolved = resolve(label, st.text, named);
        if (!resolved) continue;
        if (VAGUE.test(resolved) || CONDITION.test(resolved)) continue;
        const surface = resolved === label ? _surfaceForm(resolved, st.text) : null;
        const k = tx.keyOf(resolved);
        const prior = supported.get(k);
        if (!prior) supported.set(k, { resolved: surface || resolved, st, literal: !!surface });
        else if (!prior.literal && surface) Object.assign(prior, { resolved: surface, literal: true });
      }
    }
    const kept = [];
    const dropped = [];
    for (const raw of list) {
      const term = String(raw == null ? '' : raw).trim();
      if (!term) continue;
      if (VAGUE.test(term)) {
        dropped.push({ term, reason: 'a personality adjective, not a capability' });
        continue;
      }
      if (_isGluedWords(term)) {
        dropped.push({ term, reason: 'two words the page ran together' });
        continue;
      }
      if (familyLow.includes(term.toLowerCase())) {
        dropped.push({ term, reason: "the employer or the company that owns it" });
        continue;
      }
      if (_isEmployerWord(term, jdText)) {
        dropped.push({ term, reason: "the employer's name for its own people" });
        continue;
      }
      if (CONDITION.test(term)) {
        dropped.push({ term, reason: 'a working condition, not a skill' });
        continue;
      }
      if (NOT_A_SKILL.test(term)) {
        dropped.push({ term, reason: 'describes the job or the culture, not a skill' });
        continue;
      }
      const hit = supported.get(tx.keyOf(term));
      if (hit) {
        // Under the posting's own reading: "Onboarding" becomes "IT
        // Onboarding" where the posting said whose. And in the posting's
        // own words: a term it states literally is kept as given.
        const literal = statements.some((st) => COVERED.has(st.section) && _strictIn(st.text, term));
        kept.push(literal ? term : hit.resolved);
        continue;
      }
      // A DUTY SENTENCE IS NOT A LABEL.
      //
      // "Diagnose hardware and software issues" is literally in the
      // posting, so the literal test below would keep it, and no CV on
      // earth contains that string. The capabilities it names are
      // already on the list, added from the same statement. Dropping the
      // sentence removes a chip that could never match while losing
      // nothing, because what it meant is still there.
      if (_looksLikeDuty(term)) {
        const names = dutyConcepts(term)
          .concat(tx.sweep(term, 4).map((h) => h.label));
        if (names.some((n) => supported.has(tx.keyOf(n)))) {
          dropped.push({ term, reason: 'a duty sentence; the capability it names is listed as '
            + names.filter((n) => supported.has(tx.keyOf(n)))
              .map((n) => supported.get(tx.keyOf(n)).resolved).join(', ') });
          continue;
        }
      }
      // A term the table does not know cannot be checked this way, and
      // dropping it would lose every emerging tool and niche industry.
      // It survives only when the posting literally contains it in a
      // section that states requirements.
      if (!tx.groupOf(term)) {
        if (isPlace(term)) {
          dropped.push({ term, reason: 'a place, not a skill' });
          continue;
        }
        const firstSection = statements.findIndex((st) => st.section === SECTION.REQUIRED
          || st.section === SECTION.PREFERRED || st.section === SECTION.RESPONSIBILITY || st.section === SECTION.SOFT);
        // Not from a degree line either: "a STEM discipline" names a
        // subject to have studied, not a skill to list.
        const SCHOLASTIC = /\b(?:degree|graduate|bachelor|master'?s|bsc|msc|phd|diploma|discipline|university|college)\b/i;
        const literal = statements.some((st, idx) => COVERED.has(st.section)
          && !(firstSection > 0 && idx < firstSection && st.section === SECTION.UNKNOWN)
          && !(owners.length && _namesEmployer(st.text, owners))
          && !SCHOLASTIC.test(st.text)
          && tx.appearsIn(st.text, term));
        if (literal) { kept.push(term); continue; }
        dropped.push({ term, reason: 'not stated in any requirements section' });
        continue;
      }
      dropped.push({ term, reason: 'not supported by a requirements statement' });
    }
    return { kept, dropped };
  }

  /** The tiered shape the rest of the extension already speaks. */
  function toKeywords(result) {
    const reqs = (result && result.requirements) || [];
    const high = reqs.filter((r) => r.status === 'required').map((r) => r.label);
    const medium = reqs.filter((r) => r.status === 'soft' || r.status === 'responsibility')
      .map((r) => r.label);
    const low = reqs.filter((r) => r.status === 'preferred').map((r) => r.label);
    return { all: high.concat(medium, low), highPriority: high, mediumPriority: medium, lowPriority: low };
  }

  const VERSION = '1.0.0';

  global.JDRequirements = {
    unglue, setEmployer,
    extract, toKeywords, segment, resolve, classifyHeading, classifyProse,
    filterAgainstPosting, dutyConcepts, employerFamily, compactPosting,
    SECTION, COVERED, AMBIGUOUS, VAGUE, CONDITION, VERSION, namedTools, isPlace,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.JDRequirements;
})(typeof window !== 'undefined' ? window : globalThis);
