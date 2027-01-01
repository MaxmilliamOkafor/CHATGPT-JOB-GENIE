/**
 * Job Genie - One description of every ATS the extension supports
 *
 * WHY THIS EXISTS
 *   Platform knowledge was spread across three files and disagreed with
 *   itself. content.js knew how to read a job on four platforms and fell
 *   back to og:title guessing on the other thirty-two; jd-contact-sources
 *   had its own container list; jd-contact-extractor knew four URL shapes
 *   for requisition IDs. A platform could therefore be "supported" -- its
 *   scripts loading, its host permitted -- while the tailor read a
 *   truncated description, which is what turns into "could not extract
 *   keywords" and takes the whole pipeline down with it.
 *
 *   One entry per platform, consumed by all three. Adding an ATS is adding
 *   an entry.
 *
 * WHAT AN ENTRY MEANS
 *   host        substrings that identify the platform from the hostname
 *   title/company/location/description
 *               ordered selectors, most specific first. Every list ends up
 *               merged with generic fallbacks by the caller, so a missing
 *               entry degrades rather than fails.
 *   jobId       URL pattern capturing the requisition ID, when the URL
 *               carries one
 *   apply       selectors for the apply/submit control, for autofill
 *   descriptionParts
 *               ALL of these, concatenated in order, when the platform
 *               splits the posting across several nodes. `description`
 *               above takes the FIRST selector that matches, which is
 *               right when one node holds the posting and wrong when it
 *               holds only the opening paragraph. A live audit found
 *               three platforms doing the latter: Workable keeps its
 *               requirements in [data-ui="job-requirements"] and its
 *               benefits elsewhere, SmartRecruiters splits into four
 *               ids, Lever into two. Reading only the first node means
 *               tailoring against the overview and never seeing what
 *               the employer actually asked for -- the exact truncation
 *               this file was written to stop, arriving by a different
 *               route.
 *   weightedParts
 *               { label: selector } for the parts worth more than the
 *               rest when tailoring. Qualifications sections are what a
 *               CV is scored against; benefits copy is noise.
 *   autofill    what the platform does with an uploaded CV. A live audit
 *               of ten of them found that only THREE parse it into the
 *               form at all, which is the difference between two jobs
 *               this extension can do:
 *
 *                 full / partial  the parse is visible in the DOM, so it
 *                                 can be read back and CHECKED against
 *                                 the profile -- a reversed name, a
 *                                 dropped country code, an empty
 *                                 portfolio field
 *                 none            the file attaches and every field
 *                                 stays blank; there is nothing to
 *                                 verify and the job is form-filling
 *                 gated           the upload sits behind a sign-in or a
 *                                 consent step, so say so rather than
 *                                 appearing to hang
 *                 exists-untested it advertises autofill and nobody has
 *                                 watched it work. Not the same as
 *                                 working.
 *
 *               phoneCountryDefault records a selector that defaults to
 *               the wrong country -- Teamtailor to +46, Recruitee to
 *               +61 -- which on a no-autofill platform the user
 *               otherwise corrects by hand on every application.
 *
 *   window.ATSPlatforms
 */
(function (global) {
  'use strict';

  // Excluded at the user's request and deliberately absent: Lever,
  // Rippling, Indeed, Glassdoor, Wellfound and Otta. Absence here is what
  // excludes them -- detection, the recognition gate, contact harvesting
  // and requisition-ID parsing all read this map, so removing an entry
  // removes the platform everywhere at once.
  // Ashby was on that list (7 Dec 2026) and is back at his request (1 Jan
  // 2027): 242 Ashby jobs in one LazyApply run went out with the general CV.
  const PLATFORMS = {
    ashby: {
      label: 'Ashby',
      host: ['jobs.ashbyhq.com'],
      // Measured on jobs.ashbyhq.com, 1 Jan 2027. The ad's JobPosting data is
      // on the form page (/application) as well as on the ad.
      title: ['h1.ashby-job-posting-heading', 'h1'],
      // The employer's name is only the logo's text; the JobPosting data has it.
      company: ['.ashby-job-posting-header [class*="navLogo"]'],
      location: ['.ashby-job-posting-left-pane > div:first-child p'],
      description: ['.ashby-job-posting-description', '[class*="ashby-job-posting-description"]'],
      jobId: /ashbyhq\.com\/[^/]+\/([0-9a-f]{8}-[0-9a-f-]{27})/i,
      apply: ['a[href$="/application"]', 'button[type="submit"]'],
      // "Autofill from resume" reads the CV and empties what was typed.
      autofill: { mode: 'exists-untested', verified: false, note: 'Never used: it clears the boxes already filled.' },
    },
    greenhouse: {
      label: 'Greenhouse',
      host: ['greenhouse.io'],
      title: ['h1.app-title', 'h1.posting-headline', '[data-test="posting-title"]', '.job__title h1', 'h1'],
      company: ['#company-name', '.company-name', '.posting-categories strong', '[class*="company"]'],
      location: ['.location', '.posting-categories .location', '.job__location'],
      // .job__description.body first, verified live 2026-08-20 on
      // job-boards.greenhouse.io. #content led this list and does not
      // exist on the current board at all, so every Greenhouse posting
      // was read by the second or third selector -- and .posting matches
      // the whole page including the application form, about 15k
      // characters of field labels the tailor then treats as the
      // posting. Kept last as a fallback for older boards.
      description: ['.job__description.body', '.job__description', '.posting-description',
        '#content', '.posting', '#app_body'],
      jobId: /greenhouse\.io\/[^/]+\/jobs\/(\d{5,})/i,
      apply: ['#apply_button', '[data-mapped="apply"]', 'button[type="submit"]'],
      // Verified live 2026-08-20: the file attaches and all eight
      // fields stay blank. Parsing happens server-side, where only
      // the recruiter sees it, so there is nothing here to read back.
      autofill: { mode: 'none', verified: true },
    },
    workday: {
      label: 'Workday',
      // myworkdaysite.com is Workday's OTHER tenant domain. Covering
      // only myworkdayjobs.com left half of Workday unsupported while
      // the platform read as done.
      host: ['workday.com', 'myworkdayjobs.com', 'myworkdaysite.com', 'myworkdayjobs-impl.com'],
      // No plain h1: on a branded Workday site it is the banner ("Corpay Careers").
      title: ['h1[data-automation-id="jobPostingHeader"]', '[data-automation-id="jobPostingHeader"]'],
      company: ['[data-automation-id="jobPostingCompany"]', '[data-automation-id="company"]'],
      location: ['[data-automation-id="locations"]', '[data-automation-id="jobPostingLocation"]'],
      description: ['[data-automation-id="jobPostingDescription"]', '[data-automation-id="job-posting-details"]'],
      // The requisition ends the job's slug: ..._R12345, ..._JR0156682
      // (McKesson, 13 Dec 2026: only "R" was read, so the follow-up went
      // without its Job ID), ..._REQ-1234, on either tenant domain.
      jobId: [/myworkdayjobs?\.com\/.*?[_-](R-?\d{4,})(?=[/?#_-]|$)/i,
        /myworkday(?:jobs|site)?(?:-impl)?\.com\/.*?\/job\/(?:[^?#]*\/)?[^/?#]*_([A-Z]{1,5}[-_]?\d{3,})(?:-\d{1,2})?(?=[/?#]|$)/i,
        /myworkday(?:jobs|site)?(?:-impl)?\.com\/.*?\/job\/(?:[^?#]*\/)?[^/?#]*_(\d{4,})(?:-\d{1,2})?(?=[/?#]|$)/i],
      apply: ['[data-automation-id="adventureButton"]', '[data-automation-id="applyButton"]'],
      // Verified live 2026-08-20: step 1 of the wizard is Create
      // Account, and 'Autofill with Resume' is step 2, so it cannot
      // be reached anonymously. Whether the parse then happens is
      // per-tenant -- see includeResumeParsing in API_BUILDERS.
      autofill: { mode: 'gated', verified: true, gate: 'account-creation' },
    },
    smartrecruiters: {
      label: 'SmartRecruiters',
      host: ['smartrecruiters.com'],
      title: ['h1[data-test="job-title"]', '.job-title', 'h1'],
      company: ['[data-test="job-company-name"]', '.company-name'],
      location: ['[data-test="job-location"]', '.job-location', '[itemprop="jobLocation"]'],
      description: ['[data-test="job-description"]', '#st-jobDescription', '.job-sections', '.jobad-main'],
      // Pre-split into four stable ids. #st-qualifications is the part
      // a CV is actually scored against.
      descriptionParts: ['#st-companyDescription', '#st-jobDescription', '#st-qualifications',
        '#st-additionalInformation'],
      weightedParts: { qualifications: '#st-qualifications' },
      jobId: /smartrecruiters\.com\/[^/]+\/(\d{6,})/i,
      apply: ['#st-applyButton', 'button[data-test="apply-button"]'],
      // The Easy Apply dropzone advertises autocomplete, but the
      // file input lives inside a <spl-dropzone> shadow root whose Lit
      // component ignores synthetic events -- so the audit could not
      // drive it from the page. A content script CAN reach a shadow
      // root via element.shadowRoot, so this is ours to try. Until
      // someone watches it work, it is untested rather than working.
      autofill: { mode: 'exists-untested', verified: false,
        note: 'file input is inside a spl-dropzone shadow root' },
    },
    workable: {
      label: 'Workable',
      host: ['workable.com'],
      title: ['[data-ui="job-title"]', 'h1'],
      company: ['[data-ui="company-name"]', '[data-ui="company"]'],
      location: ['[data-ui="job-location"]', '[data-ui="location"]'],
      description: ['[data-ui="job-description"]', '[data-ui="overview"]', '.section--text'],
      // Verified live 2026-08-20: the posting is three nodes. Reading
      // only job-description tailors against the overview and never
      // sees a single requirement.
      descriptionParts: ['[data-ui="job-description"]', '[data-ui="job-requirements"]',
        '[data-ui="job-benefits"]'],
      weightedParts: { qualifications: '[data-ui="job-requirements"]' },
      jobId: /workable\.com\/[^/]+\/j\/([A-Z0-9]{6,})/i,
      apply: ['[data-ui="apply-button"]', 'button[type="submit"]'],
      // Verified live 2026-08-20, and the strongest parser tested:
      // all four jobs with date ranges, both degrees with school and
      // field of study. The trigger matters -- dropping a file into
      // the Resume field alone does NOT start the parse.
      autofill: { mode: 'full', verified: true,
        trigger: 'Import resume from > My computer',
        fields: ['firstName', 'lastName', 'email', 'headline', 'phone',
          'address', 'educationRecords', 'experienceRecords'] },
    },
    icims: {
      label: 'iCIMS',
      host: ['icims.com', 'icims.eu'],
      title: ['.iCIMS_Header', 'h1.iCIMS_Header', '[class*="jobtitle"]', 'h1'],
      company: ['.iCIMS_Logo img', '[class*="company"]'],
      location: ['.iCIMS_JobHeaderTag', '[class*="location"]'],
      description: ['.iCIMS_JobContent', '.iCIMS_InfoMsg_Job', '.iCIMS_Expandable_Container'],
      jobId: /icims\.com\/jobs\/(\d{4,})/i,
      apply: ['.iCIMS_ApplyOnlineButton', 'a[title*="Apply"]'],
      // Verified live 2026-08-20: the upload sits behind an 'Enter
      // Your Information' step needing an email and a GDPR consent
      // tick before the resume screen exists.
      autofill: { mode: 'gated', verified: true, gate: 'email-and-consent' },
    },
    taleo: {
      label: 'Taleo',
      host: ['taleo.net'],
      title: ['.titlepage', '#requisitionDescriptionInterface\\.reqTitleLinkAction', 'h1'],
      company: ['.brandingHeader img', '[class*="company"]'],
      location: ['[id*="reqBasicLocation"]', '[class*="location"]'],
      description: ['#requisitionDescriptionInterface', '.joblayouttoken', '.mastercontentpanel'],
      jobId: /taleo\.net\/.*?[?&]job=(\d+)/i,
      apply: ['#requisitionDescriptionInterface\\.ID1600', 'a[id*="apply"]'],
    },
    teamtailor: {
      label: 'Teamtailor',
      host: ['teamtailor.com'],
      title: ['h1', '.block-hero h1'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.block-hero [class*="meta"]'],
      description: ['[data-controller*="job"]', '.block-body', '#job-description'],
      jobId: /teamtailor\.com\/jobs\/(\d{4,})/i,
      apply: ['a[href*="/applications/new"]', 'button[type="submit"]'],
      // Verified live 2026-08-20: the file reaches S3 and every field
      // stays blank. The phone country selector defaults to Sweden.
      autofill: { mode: 'none', verified: true, phoneCountryDefault: '+46' },
    },
    bamboohr: {
      label: 'BambooHR',
      host: ['bamboohr.com'],
      title: ['h1', '.PositionTitle', '[class*="jobTitle"]'],
      company: ['[class*="companyName"]', 'header img'],
      location: ['[class*="location"]', '.PositionLocation'],
      description: ['#jobDescriptionText', '.jss-job-description', '[class*="description"]'],
      jobId: /bamboohr\.com\/(?:careers|jobs)\/(\d+)/i,
      apply: ['button[type="submit"]', 'a[href*="apply"]'],
    },
    recruitee: {
      label: 'Recruitee',
      host: ['recruitee.com'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['.job-description', '#job-description', '[class*="description"]'],
      jobId: /recruitee\.com\/o\/([a-z0-9-]+)/i,
      apply: ['a[href*="/apply"]', 'button[type="submit"]'],
      // Verified live 2026-08-20: nothing populates. The phone country
      // selector defaults to Australia.
      autofill: { mode: 'none', verified: true, phoneCountryDefault: '+61' },
    },
    jazzhr: {
      label: 'JazzHR',
      host: ['jazzhr.com', 'applytojob.com', 'theresumator.com'],
      title: ['h1', '.job-title', '#job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['#job-description', '.description', '[class*="description"]'],
      jobId: /applytojob\.com\/apply\/([A-Za-z0-9]+)/i,
      apply: ['button[type="submit"]', 'a[href*="apply"]'],
    },
    jobvite: {
      label: 'Jobvite',
      host: ['jobvite.com'],
      title: ['.jv-header', 'h1', '.jv-job-detail-title'],
      company: ['[class*="company"]', '.jv-logo img'],
      location: ['.jv-job-detail-meta', '[class*="location"]'],
      description: ['.jv-job-detail-description', '[class*="description"]'],
      jobId: /jobvite\.com\/.*?\/job\/([A-Za-z0-9]{6,})/i,
      apply: ['.jv-button-apply', 'a[href*="apply"]'],
    },
    successfactors: {
      label: 'SAP SuccessFactors',
      host: ['successfactors.com', 'successfactors.eu', 'sapsf.com', 'sapsf.eu'],
      title: ['.jobTitle', 'h1', '[data-automation-id*="title"]'],
      company: ['[class*="company"]', '.logo img'],
      location: ['.jobLocation', '[class*="location"]'],
      description: ['.jobDescription', '.jobDisplayContentContainer', '[class*="jobDescription"]'],
      jobId: /(?:successfactors|sapsf)\.[a-z]+\/.*?[?&]jobId=(\d+)/i,
      apply: ['#applyBtn', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    personio: {
      label: 'Personio',
      host: ['personio.com', 'personio.de'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['#job-description', '.job-ad', '[class*="description"]'],
      jobId: /personio\.[a-z]+\/job\/(\d+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    eightfold: {
      label: 'Eightfold',
      host: ['eightfold.ai'],
      // No plain h1: verified live 2026-11-09 (paypal.eightfold.ai), the
      // page's only h1 is a screen-reader heading reading "Single
      // Position", which became the job title. The title is an h2 with a
      // hashed class (position-title-3TPtN).
      title: ['h2[class*="position-title"]', '[class*="position-title"]', '[data-test-id*="title"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="position-location"]', '[class*="location"]'],
      description: ['#job-description-container', '[class*="jobDescription"]', '[class*="job-description"]', '.job-description'],
      // /careers/job/<id> (current) and /careers?pid=<id> (older links).
      jobId: /eightfold\.ai\/careers(?:\/job\/|(?:\/apply)?\?(?:.*?&)?pid=)(\d+)/i,
      apply: ['a[href*="/careers/apply"]', '[class*="apply"]', 'button[type="submit"]'],
      // Verified live 2026-11-09: no sign-in; one page of labelled
      // fields (aria-labelledby on its dropdowns) with the CV upload at
      // the top. Whether it parses the CV into the form is unwatched.
      autofill: { mode: 'exists-untested', verified: false, note: 'guest form; dropdowns are ARIA comboboxes' },
    },
    phenom: {
      label: 'Phenom',
      // Phenom career sites live on the employer's own domain
      // (careers.mastercard.com), so the host list rarely matches; the
      // page is recognised by `signals` instead.
      host: ['phenompeople.com'],
      signals: ['script[src*="phenompeople.com"]', 'link[href*="phenompeople.com"]', '[data-ph-at-id="job-title"]'],
      // Title and location come from the page's JobPosting JSON-LD, which
      // content.js reads first. .job-title and .job-location are on the
      // "similar jobs" cards too, so they are not used.
      title: ['[data-ph-at-id="job-title"]', 'h1'],
      company: ['[class*="company"]', 'header img'],
      location: ['[data-ph-at-id="job-location"]'],
      // Verified live 2026-11-09. The posting is div.job-description; the
      // "similar jobs" cards use p.job-description and reuse data-ph-at-id=
      // "jobdescription-text", so neither the class nor that attribute
      // alone is the posting.
      description: ['div.job-description .jd-info', 'div.job-description'],
      jobId: /\/[a-z]{2}\/[a-z]{2}\/job\/([A-Za-z]{0,6}-?\d{3,}[A-Za-z0-9-]*)(?:\/|$)/,
      apply: ['a[data-ph-at-id="apply-link"]', 'a[href*="/apply?jobSeqNo="]'],
      // Every live job page carries a hidden "this position is no longer
      // available" block (data-ph-at-id="job-expire-block"); see
      // posting-check.js.
      closedBlock: '[data-ph-at-id="job-expire-block"]',
      // Verified live 2026-11-09: no sign-in, a multi-step form
      // (personalInformation first) with <label for> on every field.
      autofill: { mode: 'exists-untested', verified: false, note: 'guest multi-step form; often hands off to Workday instead' },
    },
    clearcompany: {
      label: 'ClearCompany',
      host: ['clearcompany.com', 'hrmdirect.com'],
      title: ['h1.ccs-job-description-title', 'h1'],
      company: ['[class*="company"]'],
      location: ['.ccs-job-description-meta-field-value-custom', '.ccs-job-description-meta-grid'],
      description: ['.ccs-job-description-text', '.ccs-job-description-body-card', 'article.ccs-job-description-article'],
      // apply.clearcompany.com/<tenant>?jobId=<guid> and
      // <tenant>.clearcompany.com/careers/jobs/<guid>/apply; the old
      // hrmdirect.com job-opening.php?req=<n> pages now redirect there.
      jobId: /(?:[?&]jobId=|\/careers\/jobs\/|job-opening\.php\?req=)([0-9a-f]{8}-[0-9a-f-]{27}|\d{5,})/i,
      apply: ['a.ccs-apply-button', 'a[href*="/apply"]'],
      // Verified live 2026-11-09: name, email twice, mobile and two
      // yes/no radios on a guest page; the label sits beside the input
      // in .form-group, not linked by for=.
      autofill: { mode: 'none', verified: false },
    },
    avature: {
      label: 'Avature',
      host: ['avature.net'],
      title: ['h1', '.job-title', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['.job-details', '.job-description', '[class*="description"]'],
      jobId: /avature\.net\/.*?\/(?:job|careers)\/(\d+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    cornerstone: {
      label: 'Cornerstone',
      host: ['csod.com', 'cornerstoneondemand.com'],
      title: ['h1', '[data-tag="job-title"]', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[data-tag="job-location"]', '[class*="location"]'],
      description: ['[data-tag="job-description"]', '.job-description', '[class*="description"]'],
      jobId: /csod\.com\/.*?\/requisition\/(\d+)/i,
      apply: ['[data-tag="apply-button"]', 'button[type="submit"]'],
    },
    brassring: {
      label: 'IBM BrassRing',
      host: ['brassring.com', 'kenexa.com'],
      title: ['h1', '.jobtitle', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['#job-description', '.jobdescription', '[class*="description"]'],
      jobId: /brassring\.com\/.*?[?&]jobId=(\d+)/i,
      apply: ['#applyButton', 'a[href*="apply"]'],
    },
    ultipro: {
      label: 'UKG / UltiPro',
      // ukg.net: UKG Pro Recruiting's newer tenants (*.rec.pro.ukg.net).
      host: ['ultipro.com', 'ukg.com', 'ukg.net'],
      // Verified live 2026-11-09 (recruiting.ultipro.com). The page is
      // built from ukg-* web components; these nodes are in the light DOM.
      title: ['[data-automation="opportunity-title"]', 'h1', '[data-automation="job-title"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[data-automation="city-state-zip-country-label"]', '[data-automation="physical-location"]', '[data-automation="city-state-location"]'],
      description: ['[data-automation="job-description"]', '.job-description', '[class*="description"]'],
      jobId: /(?:ultipro\.com|ukg\.net)\/.*?\/JobBoard\/.*?\/OpportunityDetail\?opportunityId=([0-9a-f-]+)/i,
      apply: ['[data-automation="apply-now-button"]', '[data-automation="apply"]', 'button[type="submit"]'],
      // Verified live 2026-11-09: "Apply now" goes to signin-us.ultipro.com
      // (sign in, sign up or Google) before any application field.
      autofill: { mode: 'gated', verified: true, gate: 'account-creation' },
    },
    adp: {
      label: 'ADP',
      host: ['adp.com', 'myadp.com'],
      title: ['h1', '[class*="jobTitle"]', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['[class*="jobDescription"]', '.job-description', '[class*="description"]'],
      // ADP PUBLISHES UNDER TWO SHAPES AND ONLY ONE WAS MATCHED.
      //
      //   myjobs.adp.com/<slug>/cx/job/<id>              <- the old pattern
      //   workforcenow.adp.com/mascsr/default/mdf/recruitment/
      //     recruitment.html?cid=<guid>&ccId=<id>&jobId=<id>
      //
      // The second is the one an employer's careers page links to, and
      // the requisition id sits in a query parameter, so the path-based
      // pattern never matched it. A posting with no id is a posting the
      // follow-up and the duplicate check cannot key on.
      jobId: [
        /adp\.com\/.*?\/job\/([A-Za-z0-9_-]+)/i,
        /adp\.com\/.*?[?&]jobId=([A-Za-z0-9_-]+)/i,
      ],
      apply: ['button[type="submit"]', 'a[href*="apply"]'],
      // Selectors above are UNVERIFIED against a live ADP posting. Every
      // entry in this file that has been checked carries a "Verified
      // live" note; this one does not, and must not be read as if it had.
    },
    breezy: {
      label: 'Breezy HR',
      host: ['breezy.hr'],
      title: ['h1', '.position-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['.position-location', '[class*="location"]'],
      description: ['.position', '.description', '[class*="description"]'],
      jobId: /breezy\.hr\/p\/([0-9a-f]+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
      // Verified live 2026-08-20: the file attaches, nothing populates.
      autofill: { mode: 'none', verified: true },
    },
    dover: {
      label: 'Dover',
      host: ['dover.com', 'dover.io', 'app.dover.io'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]'],
      jobId: /dover\.(?:com|io)\/.*?\/([0-9a-f-]{8,})/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    pinpoint: {
      label: 'Pinpoint',
      host: ['pinpointhq.com'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '#job-description', '[class*="description"]'],
      jobId: /pinpointhq\.com\/(?:jobs|postings)\/(\d+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
      // Verified live 2026-08-20: phone and LinkedIn both stay blank.
      autofill: { mode: 'none', verified: true },
    },
    zohorecruit: {
      label: 'Zoho Recruit',
      host: ['zohorecruit.com', 'zohorecruit.eu', 'zohorecruit.in', 'zohorecruit.com.au', 'zohorecruit.ca', 'zohorecruit.uk', 'zohorecruit.jp', 'zohorecruit.sa', 'zohorecruit.com.cn'],
      title: ['h1', '.job-title', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['#job-description', '.job-description', '[class*="description"]'],
      jobId: /zohorecruit\.com\/.*?\/([A-Za-z0-9_]+)$/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    occupop: {
      label: 'Occupop',
      host: ['occupop.com'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]'],
      jobId: /occupop\.com\/.*?\/(\d{4,})/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    bullhorn: {
      label: 'Bullhorn',
      host: ['bullhorn.com', 'bullhornstaffing.com', 'bullhorncdn.com'],
      title: ['h1', '.job-title', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '#job-description', '[class*="description"]'],
      jobId: /bullhorn[a-z]*\.com\/.*?\/(\d{5,})/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    oracle: {
      label: 'Oracle Recruiting',
      host: ['oraclecloud.com', 'oraclecloud.eu', 'oracle.com'],
      title: ['h1', '.job-title', '[data-bind*="title"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['.job-details', '.job-description', '[class*="description"]'],
      jobId: /\/hcmUI\/CandidateExperience\/.*?\/job\/(\d+)/i,
      apply: ['button[data-bind*="apply"]', 'a[href*="apply"]'],
      // On the employer's own domain too (Dell: enterpriseplatform.dell.com,
      // 6 Dec 2026): Oracle's candidate site always lives under this path.
      paths: [/\/hcmUI\/CandidateExperience\//i],
    },
    dayforce: {
      label: 'Ceridian Dayforce',
      host: ['dayforcehcm.com'],
      title: ['h1', '[class*="jobTitle"]', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['[class*="jobDescription"]', '.job-description', '[class*="description"]'],
      // View AND Apply: Dayforce moves from Posting/View/<id> to
      // Posting/Apply/<id>, and matching only the first meant the
      // application page carried no requisition id to tie it back to the
      // posting it came from.
      // Posting/View|Apply/<id> on old tenants, .../CANDIDATEPORTAL/jobs/<id> on
      // the new candidate portal (the links AI Apply applies on, Dec 2026).
      jobId: /dayforcehcm\.com\/.*?\/(?:Posting\/(?:View|Apply|Detail)|jobs)\/(\d+)/i,
      apply: ['a[href*="Apply"]', 'button[type="submit"]'],
    },
    careerplug: {
      label: 'CareerPlug',
      // [company].careerplug.com/jobs/<id> and /jobs/<id>/apps/new: one Rails
      // form, app[applicant_attributes][...], two file fields (CV, cover
      // letter), a reCAPTCHA on Submit (AI Apply applies here, Dec 2026).
      host: ['careerplug.com'],
      title: ['h1', '.job-title', '[class*="job-title" i]'],
      company: ['.company-name', '[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['.job-description', '[class*="description" i]', 'main'],
      jobId: /careerplug\.com\/jobs\/(\d+)/i,
      apply: ['a[href*="/apps/new"]', 'input[type="submit"][name="commit"]', 'button[type="submit"]'],
    },
    amazon: {
      label: 'Amazon Jobs',
      // www.amazon.jobs/en/jobs/<id>; applying moves to account.amazon.jobs
      // behind Amazon's own sign-in, which Max does himself.
      host: ['amazon.jobs'],
      title: ['h1.title', 'h1'],
      company: ['meta[property="og:site_name"]'],
      location: ['.location-icon + *', '[class*="location" i]'],
      description: ['#job-detail-body', '.section.description', '[class*="description" i]', 'main'],
      jobId: /amazon\.jobs\/(?:[a-z-]+\/)?jobs\/(\d+)/i,
      apply: ['a#apply-button', 'a[href*="/applicant/jobs/"]', 'a[href*="apply" i]'],
    },
    meta: {
      label: 'Meta Careers',
      // www.metacareers.com/profile/job_details/<id> and /jobs/<id>.
      host: ['metacareers.com'],
      title: ['h1', '[class*="title" i]'],
      company: ['meta[property="og:site_name"]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      jobId: /metacareers\.com\/(?:profile\/job_details|jobs|v2\/jobs)\/(\d+)/i,
      apply: ['a[href*="apply" i]', 'button[type="submit"]'],
    },
    freshteam: {
      label: 'Freshteam',
      host: ['freshteam.com'],
      title: ['h1', '.job-title', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]', '.job-location'],
      description: ['.job-description', '#job-description', '[class*="description"]'],
      jobId: /freshteam\.com\/jobs\/([A-Za-z0-9_-]+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    gusto: {
      label: 'Gusto',
      host: ['jobs.gusto.com'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]'],
      jobId: /jobs\.gusto\.com\/postings\/([^/]+)/i,
      apply: ['a[href*="applicants/new"]', 'button[type="submit"]'],
    },
    paylocity: {
      label: 'Paylocity',
      host: ['recruiting.paylocity.com', 'paylocity.com'],
      title: ['h1', '.job-title', '[class*="jobTitle"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]', '[class*="jobDescription"]'],
      jobId: /paylocity\.com\/Recruiting\/Jobs\/[^/]+\/(\d+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    comeet: {
      label: 'Comeet',
      host: ['comeet.co', 'comeet.com'],
      title: ['h1', '.job-title', '[class*="positionName"]'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]'],
      jobId: /comeet\.co\/jobs\/[^/]+\/([A-Za-z0-9._-]+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    polymer: {
      label: 'Polymer',
      host: ['jobs.polymer.co', 'polymer.co'],
      title: ['h1', '.job-title'],
      company: ['[class*="company"]', 'header img'],
      location: ['[class*="location"]'],
      description: ['.job-description', '[class*="description"]'],
      jobId: /jobs\.polymer\.co\/[^/]+\/(\d+)/i,
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    // ── From the ATS test of 27 Oct 2026 ─────────────────────────────
    // Platforms applied on (or filled up to a human check) that had no
    // entry, so the job was read by the generic fallbacks only. Each
    // note is what that test saw on the live form.
    homerun: {
      label: 'Homerun',
      // [company].homerun.co/[role]/en/apply (Trustoo, submitted).
      host: ['homerun.co'],
      title: ['h1', '[class*="job-title"]', '[class*="vacancy"] h1'],
      company: ['[class*="company-name"]', 'header img[alt]', '[class*="company"]'],
      location: ['[class*="location"]', '[class*="meta"] li'],
      description: ['[class*="job-description"]', '[class*="vacancy-description"]', '[class*="description"]', 'main article'],
      apply: ['a[href*="/apply"]', 'button[type="submit"]'],
      autofill: { mode: 'none', verified: true, note: 'One page: name, email, phone, LinkedIn, resume (Select files), free-text questions. No consent boxes.' },
    },
    cats: {
      label: 'CATS',
      // [company].catsone.com/careers/[id]/jobs/[id]/apply (KOMMLINk, submitted).
      host: ['catsone.com'],
      title: ['h1', '.job-title', '[class*="job-title"]'],
      company: ['[class*="company"]', 'header img[alt]'],
      location: ['[class*="location"]', '.job-location'],
      description: ['.job-description', '[class*="description"]', '#job-details'],
      jobId: /catsone\.com\/careers\/\d+\/jobs\/(\d+)/i,
      apply: ['a[href*="/apply"]', 'button[type="submit"]'],
      autofill: { mode: 'none', verified: true, note: 'Resume (drop or browse), name, email, address, city, state, zip, phone, then an hCaptcha a person ticks.' },
    },
    careerpuck: {
      label: 'CareerPuck',
      // app.careerpuck.com/job-board/[company]/job/[id]/apply (Thyme Care).
      host: ['careerpuck.com'],
      title: ['h1', '[class*="job-title"]', '[class*="JobTitle"]'],
      company: ['[class*="company"]', 'header img[alt]'],
      location: ['[class*="location"]', '[class*="Location"]'],
      description: ['[class*="job-description"]', '[class*="JobDescription"]', '[class*="description"]'],
      jobId: /careerpuck\.com\/job-board\/[^/]+\/job\/([0-9a-f-]{8,})/i,
      apply: ['a[href*="/apply"]', 'button[type="submit"]'],
      autofill: { mode: 'exists-untested', verified: false, note: 'Slow to load (about five seconds). Email first, then Autofill from resume; the upload resisted scripted attachment.' },
    },
    gem: {
      label: 'Gem',
      // jobs.gem.com/[company]/[id] (Hilabs).
      host: ['jobs.gem.com'],
      title: ['h1', '[class*="job-title"]', '[class*="JobTitle"]'],
      company: ['[class*="company"]', 'header img[alt]'],
      location: ['[class*="location"]', '[class*="Location"]'],
      description: ['[class*="job-description"]', '[class*="description"]', 'main'],
      jobId: /jobs\.gem\.com\/[^/]+\/([\w-]{6,})/i,
      apply: ['button[type="submit"]', 'a[href*="apply"]'],
      autofill: { mode: 'none', verified: true, note: 'Name, email, LinkedIn URL, resume (click to upload), work-authorisation radios. The upload resisted scripted attachment: pick the file by hand.' },
    },
    join: {
      label: 'JOIN',
      // join.com/companies/[company]/[id]/apply (Weflow).
      host: ['join.com'],
      title: ['h1', '[data-testid*="JobTitle"]', '[class*="JobTitle"]'],
      company: ['[data-testid*="CompanyName"]', '[class*="CompanyName"]', 'header img[alt]'],
      location: ['[data-testid*="Location"]', '[class*="Location"]'],
      description: ['[data-testid*="JobDescription"]', '[class*="JobDescription"]', '[class*="description"]', 'main'],
      jobId: /join\.com\/companies\/[^/]+\/(\d+)/i,
      apply: ['a[href*="/apply"]', 'button[type="submit"]'],
      autofill: { mode: 'gated', verified: true, gate: 'email-magic-link',
        note: 'Sign-in by emailed link, then Upload your CV and Confirm your CV (a parsed preview). The site\'s content security policy blocks scripted upload.' },
    },
    trakstar: {
      label: 'Trakstar Hire',
      // [company].hire.trakstar.com (Celtra).
      host: ['hire.trakstar.com'],
      title: ['h1', '.js-job-title', '[class*="job-title"]'],
      company: ['[class*="company"]', 'header img[alt]'],
      location: ['[class*="location"]', '.js-job-location'],
      description: ['.js-job-description', '[class*="job-description"]', '[class*="description"]'],
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
      autofill: { mode: 'none', verified: true, note: 'Name, email, phone, resume (Choose file), two privacy Yes/No consents, expected salary, reCAPTCHA.' },
    },
    // ---- The rest of the ATS LikeRemote fills (its v0.4.100 site list,
    // 29 Nov). Read from the forms it targets; not yet watched live from
    // here, so no autofill claim is made for them.
    heyrecruit: {
      label: 'HeyRecruit',
      host: ['heyrecruit.de'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="job-description" i]', '[class*="description" i]', 'main'],
      apply: ['a[href*="bewerb" i]', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    hibob: {
      label: 'HiBob',
      // [company].careers.hibob.com, an Angular app: lists open in a
      // .cdk-overlay-pane at body level.
      host: ['careers.hibob.com'],
      title: ['h1', '[class*="job-title" i]', '[class*="position-name" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="job-description" i]', '[class*="description" i]', 'main'],
      apply: ['button#apply-to-job-btn', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    hrmanager: {
      label: 'HR Manager',
      host: ['hr-manager.net'],
      title: ['h1', '.jobTitle', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="jobDescription"]', '[class*="description" i]', 'main'],
      apply: ['a[href*="apply" i]', 'input[type="submit"]', 'button[type="submit"]'],
    },
    isolved: {
      label: 'isolved Hire',
      // [company].isolvedhire.com: form#apply, then contact info, screening
      // and source steps; a returning applicant signs in with a code.
      host: ['isolvedhire.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['#job_description', '[class*="description" i]', 'main'],
      apply: ['a[href*="apply"]', 'form#apply button[type="submit"]', 'button[type="submit"]'],
    },
    jobylon: {
      label: 'Jobylon',
      host: ['jobylon.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="job-description" i]', '[class*="description" i]', 'main'],
      apply: ['#submit-id-submit', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    manatal: {
      label: 'Manatal',
      // [company].careers-page.com
      host: ['careers-page.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="job-description" i]', '[class*="description" i]', 'main'],
      apply: ['button.btn-apply', '#submit-id-submit', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    revolutpeople: {
      label: 'Revolut People',
      host: ['people-jobs.com', 'revolutpeople.com'],
      title: ['h1', '[class*="title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['a[href*="apply"]', 'form button[type="submit"]', 'form button'],
    },
    softgarden: {
      label: 'softgarden',
      // [company].softgarden.io: chosen.js lists over hidden selects.
      host: ['softgarden.io'],
      title: ['h1', '[class*="job-title" i]', '[class*="jobtitle" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="jobad" i]', '[class*="job-description" i]', '[class*="description" i]', 'main'],
      apply: ['a[href*="apply" i]', 'a[href*="bewerb" i]', 'button[type="submit"]'],
    },
    talemetry: {
      label: 'Talemetry',
      // apply.talemetry.com: a step-by-step #apply-app with a "Next"
      // worklet button. Jobvite's apply.app.jobvite.com is the same app and
      // reads as Jobvite, which owns it.
      host: ['talemetry.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['[id^="worklet_button_"]', 'button[type="submit"]'],
    },
    teamdash: {
      label: 'Teamdash',
      // Custom elements: select-element, multiselect-element, file-element.
      host: ['teamdash.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['a[href*="apply"]', 'button[type="submit"]'],
    },
    traffit: {
      label: 'TRAFFIT',
      // Fields are named dynamic_form[...]; the city list loads after the
      // country is chosen.
      host: ['traffit.com'],
      title: ['h1', '[class*="job-title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['[name="dynamic_form[submit]"]', 'a[href*="apply"]', 'button[type="submit"]'],
    },
    connexys: {
      label: 'Connexys (Bullhorn)',
      // Salesforce Sites pages: only the /apex/ application pages.
      host: ['*.my.salesforce-sites.com/apex/'],
      title: ['h1', '[class*="title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['a[href*="apply" i]', 'input[type="submit"]', 'button[type="submit"]'],
    },
    careercockpit: {
      label: 'SAP Candidate Career Cockpit',
      // SAP UI5 on candidatecareercockpit-<tenant>.dispatcher.hana.ondemand.com
      host: ['candidatecareercockpit-*.dispatcher.hana.ondemand.com'],
      title: ['h1', '.sapMTitle', '[class*="title" i]'],
      company: ['[class*="company" i]', 'header img[alt]'],
      location: ['[class*="location" i]'],
      description: ['[class*="description" i]', 'main'],
      apply: ['button[type="submit"]', '.sapMBtn'],
    },
    linkedin: {
      label: 'LinkedIn',
      host: ['linkedin.com'],
      title: ['.job-details-jobs-unified-top-card__job-title', '.top-card-layout__title', 'h1'],
      company: ['.job-details-jobs-unified-top-card__company-name', '.topcard__org-name-link'],
      location: ['.job-details-jobs-unified-top-card__bullet', '.topcard__flavor--bullet'],
      description: ['[id^="JobDetails_AboutTheJob_"] [data-testid="expandable-text-box"]', '[id^="JobDetails_AboutTheJob_"]',
        '#job-details', '.jobs-description__content', '.jobs-description-content__text', '.jobs-box__html-content',
        '.show-more-less-html__markup', '.description__text', '.show-more-less-html'],
      jobId: /linkedin\.com\/jobs\/view\/(\d{6,})/i,
      apply: ['.jobs-apply-button'],
    },
  };

  // Generic fallbacks appended to every platform's list, so an ATS with a
  // thin entry, or one not listed at all, still has something to read.
  const GENERIC = {
    title: ['h1', '[class*="job-title" i]', '[class*="jobTitle"]', '[itemprop="title"]'],
    company: ['[itemprop="hiringOrganization"]', '[class*="company-name" i]', '[class*="companyName"]'],
    location: ['[itemprop="jobLocation"]', '[class*="job-location" i]', '[class*="location" i]'],
    description: [
      '[itemprop="description"]', '[id*="job-description" i]', '[class*="job-description" i]',
      '[class*="jobDescription"]', '[data-testid*="description" i]', 'main', 'article',
    ],
  };

  /**
   * The platform for a hostname, or '' when it is not a known ATS.
   *
   * Matching is on a DOMAIN-LABEL boundary, not a substring. Substring
   * matching says myworkdayjobs.com.evil.example is Workday, which is
   * exactly the shape of a phishing host -- and this answer is used to
   * decide whether to type a password into a page, so it has to be right.
   */
  // A wildcard entry ("candidatecareercockpit-*.dispatcher.hana.ondemand.com",
  // "*.my.salesforce-sites.com/apex/") names a host shape, and a path
  // when it has one, on a whole-label boundary.
  function _globMatches(hostname, href, frag) {
    const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const slash = frag.indexOf('/');
    const hostPart = slash === -1 ? frag : frag.slice(0, slash);
    const pathPart = slash === -1 ? '' : frag.slice(slash);
    const re = new RegExp('^' + hostPart.split('*').map(esc).join('[a-z0-9-]+(?:\\.[a-z0-9-]+)*') + '$', 'i');
    if (!re.test(hostname)) return false;
    if (!pathPart) return true;
    let path = '';
    try { path = new URL(String(href)).pathname.toLowerCase(); } catch (e) { return false; }
    return path.indexOf(pathPart.toLowerCase()) === 0;
  }

  function _hostMatches(hostname, frag) {
    if (!hostname || !frag) return false;
    if (frag.indexOf('*') !== -1) return false;     // a host shape: _globMatches
    // A path fragment (jobs.gusto.com style entries never have one, but
    // zoho.com/recruit does) is checked against the full URL by the caller.
    if (frag.indexOf('/') !== -1) return false;
    return hostname === frag || hostname.endsWith('.' + frag);
  }

  function detect(hostname, href, doc) {
    const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
    const u = String(href || '').toLowerCase();
    for (const key of Object.keys(PLATFORMS)) {
      for (const frag of PLATFORMS[key].host) {
        if (frag.indexOf('*') !== -1) { if (_globMatches(h, u, frag)) return key; continue; }
        if (_hostMatches(h, frag)) return key;
        // Path-bearing entries identify a platform by URL prefix instead.
        if (frag.indexOf('/') !== -1 && u.indexOf('//' + frag) !== -1) return key;
      }
    }
    // A platform known by its page address, whatever the domain (Oracle's
    // /hcmUI/CandidateExperience/ on enterpriseplatform.dell.com).
    for (const key of Object.keys(PLATFORMS)) {
      for (const re of PLATFORMS[key].paths || []) {
        try { if (re.test(String(href || ''))) return key; } catch (e) {}
      }
    }
    // A platform on the employer's own domain (Phenom on
    // careers.mastercard.com) is known by what its page loads. Only the
    // page being asked about: the current document when href is its own.
    let d = doc || null;
    try {
      if (!d && typeof document !== 'undefined' && typeof location !== 'undefined'
        && String(location.href).toLowerCase() === u) d = document;
    } catch (e) {}
    if (d && d.querySelector) {
      for (const key of Object.keys(PLATFORMS)) {
        for (const sel of PLATFORMS[key].signals || []) {
          try { if (d.querySelector(sel)) return key; } catch (e) {}
        }
      }
    }
    return '';
  }

  /**
   * The platform's own "this job is closed" block, when the platform
   * ships one hidden on every live page (Phenom). '' when it has none.
   */
  function closedBlockFor(platformKey) {
    const p = PLATFORMS[platformKey];
    return (p && p.closedBlock) || '';
  }

  /**
   * Selectors for one field, platform-specific first then generic. Always
   * returns something, so a caller never has to special-case an unknown
   * platform.
   */
  /**
   * The nodes that together make up the posting, for a platform that
   * splits it. Empty for a platform that keeps it in one node, which is
   * the caller's signal to use `description` as before.
   *
   * Returned as { selector, weight } so the caller can tell the
   * qualifications section from the benefits copy. Weight is advisory:
   * every part is still read, in order, and concatenated.
   */
  function descriptionPartsFor(platformKey) {
    const p = PLATFORMS[platformKey];
    const parts = (p && p.descriptionParts) || [];
    if (!parts.length) return [];
    const weighted = (p && p.weightedParts) || {};
    const heavy = Object.keys(weighted).reduce((acc, label) => {
      acc[weighted[label]] = label;
      return acc;
    }, {});
    return parts.map((selector) => ({
      selector,
      weight: heavy[selector] ? 2 : 1,
      label: heavy[selector] || '',
    }));
  }

  /**
   * A LINKEDIN POSTING ON THE 2026 LAYOUT (taken from ResumeLens 0.1.2,
   * 15 Dec 2026). LinkedIn's redesign has hashed class names, so the old
   * top-card and description classes find nothing and the job read as
   * "No job here". What stays stable:
   *   - the "About the job" heading, with the description in the
   *     expandable text box under it (the JobDetails_AboutTheJob_<id> id
   *     before it was dropped in December);
   *   - the tab title, "Role | Company | LinkedIn" (a "(3)" notification
   *     count may lead).
   * Scoped to the detail pane on purpose: never `main`, which on
   * /jobs/search-results/ is the results list.
   */
  const LI_TITLE = ['.job-details-jobs-unified-top-card__job-title h1', '.job-details-jobs-unified-top-card__job-title',
    '.jobs-unified-top-card__job-title', '.topcard__title', 'h1.top-card-layout__title'];
  const LI_COMPANY = ['.job-details-jobs-unified-top-card__company-name a', '.job-details-jobs-unified-top-card__company-name',
    '.jobs-unified-top-card__company-name a', '.jobs-unified-top-card__company-name', '.topcard__org-name-link'];
  const LI_DESC = ['[id^="JobDetails_AboutTheJob_"] [data-testid="expandable-text-box"]', '[id^="JobDetails_AboutTheJob_"]',
    '#job-details', 'article.jobs-description__container', '.jobs-description__content', '.jobs-description-content__text',
    '.jobs-box__html-content', '.show-more-less-html__markup', '.description__text'];
  function linkedinJob(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const out = { title: '', company: '', description: '' };
    if (!d || !d.querySelector) return out;
    const txt = (el) => (el ? String(el.innerText || el.textContent || '').trim() : '');
    const first = (sels) => { for (const s of sels) { try { const v = txt(d.querySelector(s)); if (v) return v; } catch (e) {} } return ''; };
    let jd = '';
    try {
      let sec = Array.from(d.querySelectorAll('h2')).find((h) => /^about the job$/i.test(txt(h)));
      for (let i = 0; sec && i < 5 && !sec.querySelector('[data-testid="expandable-text-box"]'); i++) sec = sec.parentElement;
      jd = txt(sec && sec.querySelector('[data-testid="expandable-text-box"]'));
    } catch (e) {}
    for (const s of LI_DESC) { try { const v = txt(d.querySelector(s)); if (v.length > jd.length) jd = v; } catch (e) {} }
    out.description = jd.replace(/^\s*About the job\s*/i, '').replace(/\s*…\s*(?:see\s+)?more\s*$/i, '').trim();
    const parts = String(d.title || '').replace(/^\(\d+\+?\)\s*/, '').split(' | ').map((x) => x.trim());
    const tab = parts.length >= 3 && /^LinkedIn$/i.test(parts[parts.length - 1])
      ? { title: parts.slice(0, -2).join(' | '), company: parts[parts.length - 2] } : { title: '', company: '' };
    out.title = first(LI_TITLE) || tab.title;
    out.company = first(LI_COMPANY) || tab.company;
    return out;
  }

  function selectorsFor(platformKey, field) {
    const p = PLATFORMS[platformKey];
    const own = (p && p[field]) || [];
    const generic = GENERIC[field] || [];
    const out = [];
    for (const s of own.concat(generic)) if (out.indexOf(s) === -1) out.push(s);
    return out;
  }

  /**
   * The posting as the EMPLOYER declared it, from schema.org JobPosting.
   *
   * Most ATS and nearly every large employer's own careers site emit this
   * so the role appears in Google Jobs. It carries the title, the full
   * description, the company and the location as structured data -- no
   * selector guessing, no truncation, and it works identically on a
   * platform nobody has written selectors for.
   *
   * This is what makes an unknown ATS, or one of the 73 employer career
   * sites, read as well as Greenhouse does.
   */
  const _NAMED = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: "'", lsquo: "'",
    rdquo: '"', ldquo: '"', ndash: '-', mdash: '-', hellip: '...', bull: '-', middot: '-' };
  function _entities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; } catch (x) { return m; }
      }
      const v = _NAMED[e.toLowerCase()];
      return v == null ? m : v;
    });
  }
  // A description keeps its paragraphs, headings and list items on their own
  // lines: flattened, "What you'll do" + "Set direction" read "doSet", and
  // the keyword step could not tell the role from the company pitch.
  function _stripHtmlBlocks(html) {
    let s = String(html || '');
    if (/&lt;\/?(?:p|div|li|ul|ol|br|h[1-6])\b(?:(?!&gt;)[^<>])*&gt;/i.test(s)) {
      s = s.replace(/&lt;(\/?(?:p|div|li|ul|ol|br|span|strong|b|em|i|u|h[1-6]|a|table|tr|td)\b(?:(?!&gt;)[^<>])*?)&gt;/gi, '<$1>');
      // The text inside was escaped with it (&amp;mdash; -> &mdash;).
      s = s.replace(/&amp;(#?\w+;)/g, '&$1');
    }
    // A note hidden in the ad for AI tools is never read (job-ad-guard.js).
    if (typeof JobAdGuard !== 'undefined') s = JobAdGuard.cleanHtml(s).html;
    return _entities(s
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|section|article|blockquote)[^>]*>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ''))
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\n{2,}- /g, '\n- ')
      .trim();
  }

  function _stripHtml(html) {
    let s = String(html || '');
    // Some careers sites escape the markup itself ("&lt;p&gt;"). Unescape
    // real tags first so they are stripped, not left in the text.
    if (/&lt;\/?(?:p|div|li|ul|ol|br|span|strong|b|em|i|u|h[1-6]|a|table|tr|td)\b(?:(?!&gt;)[^<>])*&gt;/i.test(s)) {
      s = s.replace(/&lt;(\/?(?:p|div|li|ul|ol|br|span|strong|b|em|i|u|h[1-6]|a|table|tr|td)\b(?:(?!&gt;)[^<>])*?)&gt;/gi, '<$1>');
      // The text inside was escaped with it (&amp;mdash; -> &mdash;).
      s = s.replace(/&amp;(#?\w+;)/g, '&$1');
    }
    // A note hidden in the ad for AI tools is never read (job-ad-guard.js).
    if (typeof JobAdGuard !== 'undefined') s = JobAdGuard.cleanHtml(s).html;
    return _entities(s
      // Block boundaries first, or textContent runs sentences together.
      .replace(/<\/(p|div|li|h[1-6]|tr|section|br)[^>]*>/gi, '$& ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _walk(node, hits) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((n) => _walk(n, hits)); return; }
    const types = [].concat(node['@type'] || []);
    if (types.some(t => /^(?:https?:\/\/schema\.org\/)?JobPosting$/i.test(String(t)))) hits.push(node);
    for (const k of Object.keys(node)) {
      if (node[k] && typeof node[k] === 'object') _walk(node[k], hits);
    }
  }

  // PAYLOCITY'S AD PAGE (ABEC, 26 Dec 2026, live). It carries no job data of
  // its own kind, and its form page (/Jobs/Apply/<id>) holds only a consent
  // notice: the employer was read as "Recruiting", the title as "ABEC Inc -
  // Bioprocess Solutions Engineer ... Application", and the CV was tailored
  // to the drug-screening notice.
  function paylocityAdPath(url) {
    try {
      const u = new URL(String(url || ''));
      const m = /(^|\.)paylocity\.com$/i.test(u.hostname) && /^\/recruiting\/jobs\/(?:apply|details)\/(\d+)/i.exec(u.pathname);
      return m ? '/Recruiting/Jobs/Details/' + m[1] : '';
    } catch (e) { return ''; }
  }
  function fromPaylocityPage(doc) {
    const none = { found: false, title: '', company: '', location: '', description: '' };
    try {
      const tx = (s) => { const e = doc.querySelector(s); return e ? String(e.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
      const title = tx('.job-preview-title') || tx('.breadcrumb-title');
      const box = doc.querySelector('.job-preview-details');
      if (!title || !box) return none;
      const tab = String(doc.title || '').replace(/\s+/g, ' ').trim();
      const company = tx('#LayoutLogoName') || (tab.endsWith(' - ' + title) ? tab.slice(0, -(title.length + 3)).trim() : '');
      const d = box.cloneNode(true);
      d.querySelectorAll('.mobile-apply-btn, .preview-bottom-apply-btn, a.apply-link-marker, script, style').forEach((n) => n.remove());
      d.querySelectorAll('li').forEach((n) => n.insertBefore(doc.createTextNode('- '), n.firstChild));
      d.querySelectorAll('p, li, br, div, h1, h2, h3, h4').forEach((n) => n.appendChild ? n.parentNode && n.parentNode.insertBefore(doc.createTextNode('\n'), n.nextSibling) : 0);
      const description = String(d.textContent || '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      return { found: true, title, company, location: tx('.preview-location'), description };
    } catch (e) { return none; }
  }

  // THE JOB DECLARED IN THE PAGE'S OWN MARKUP (SAP SuccessFactors career sites:
  // Ornua and EY, 26 Dec 2026, live). They sit on the employer's address and
  // carry no JSON: the popup had the title alone, no employer and no place.
  function fromMicrodata(doc) {
    const none = { found: false, title: '', company: '', location: '', description: '' };
    try {
      const shell = doc.querySelector('[itemtype$="schema.org/JobPosting" i]');
      if (!shell) return none;
      const prop = (n) => {
        const e = shell.querySelector('[itemprop="' + n + '"]');
        const inner = e && !e.getAttribute('content') && e.querySelector('[itemprop="name"]');
        const x = inner || e;
        return x ? String(x.getAttribute('content') || x.textContent || '').replace(/\s+/g, ' ').trim() : '';
      };
      const box = shell.querySelector('[itemprop="description"]');
      const title = prop('title') || prop('name');
      if (!title || !box) return none;
      const d = box.cloneNode(true);
      d.querySelectorAll('script, style').forEach((n) => n.remove());
      d.querySelectorAll('li').forEach((n) => n.insertBefore(doc.createTextNode('- '), n.firstChild));
      d.querySelectorAll('p, li, br, div, h1, h2, h3, h4').forEach((n) => n.parentNode && n.parentNode.insertBefore(doc.createTextNode('\n'), n.nextSibling));
      const description = String(d.textContent || '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      // "Dublin, IE, D02 H638" -> "Dublin, Ireland"; "San Jose, CA, US, 95134".
      const spoken = [prop('addressLocality'), prop('addressRegion'), prop('addressCountry')].filter(Boolean).join(', ') || prop('streetAddress');
      const parts = spoken.split(/\s*,\s*/).filter(Boolean);
      let at = -1;
      parts.forEach((p, i) => { if (i && /^[A-Z]{2}$/.test(p)) at = i; });
      if (at > 0) {
        parts.length = at + 1;
        try { parts[at] = new Intl.DisplayNames(['en'], { type: 'region' }).of(parts[at]) || parts[at]; } catch (e) {}
      }
      return { found: true, title, company: prop('hiringOrganization'), location: parts.join(', '), description };
    } catch (e) { return none; }
  }

  function fromJobPostingLd(doc) {
    const out = { title: '', company: '', location: '', description: '', jobId: '', found: false };
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return out;
    try {
      for (const el of d.querySelectorAll('script[type="application/ld+json"]')) {
        let data;
        try { data = JSON.parse(el.textContent || ''); } catch (e) { continue; }
        const hits = [];
        _walk(data, hits);
        for (const p of hits) {
          // Never combine one listing's title with another listing's description.
          if (!_stripHtml(p.title) || !_stripHtml(p.description)) continue;
          out.found = true;
          if (!out.title) out.title = _stripHtml(p.title);
          if (!out.description) out.description = _stripHtmlBlocks(p.description);
          if (!out.company) {
            const ho = p.hiringOrganization;
            out.company = _stripHtml(typeof ho === 'string' ? ho : (ho && ho.name));
          }
          if (!out.location) {
            const jl = Array.isArray(p.jobLocation) ? p.jobLocation[0] : p.jobLocation;
            const addr = jl && (jl.address || jl);
            if (addr) {
              out.location = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
                .map((x) => _stripHtml(typeof x === 'string' ? x : (x && x.name)))
                .filter(Boolean).join(', ');
            }
            // Remote roles declare it here instead of in an address.
            if (!out.location && p.jobLocationType) out.location = 'Remote';
          }
          if (!out.jobId) {
            const id = p.identifier;
            out.jobId = _stripHtml(typeof id === 'string' ? id : (id && id.value));
          }
          return out;
        }
      }
    } catch (e) {}
    return out;
  }

  /** Every description container across all platforms, for page harvesting. */
  function allDescriptionSelectors() {
    const out = [];
    for (const key of Object.keys(PLATFORMS)) {
      for (const s of PLATFORMS[key].description || []) if (out.indexOf(s) === -1) out.push(s);
    }
    for (const s of GENERIC.description) if (out.indexOf(s) === -1) out.push(s);
    return out;
  }

  /**
   * THE POSTING AS THE PLATFORM'S OWN API RETURNS IT.
   *
   * A selector describes where the text sits in today's markup, and
   * markup is redesigned. These endpoints are unauthenticated, return
   * the posting as data, and do not move: Greenhouse's board API and
   * Workday's CXS endpoint were both verified live on 2026-08-20.
   *
   * Only the two that were actually verified are here. Lever's API is
   * real but Lever is deliberately absent from this map; Recruitee's
   * single-offer shape was never confirmed, and guessing at it would put
   * an invented endpoint in a file whose whole point is that its entries
   * are true. Both fall through to JSON-LD, which is verified for them.
   *
   * Returns { url, map } where map names the JSON paths, or null.
   */
  const API_BUILDERS = {
    greenhouse(u) {
      // job-boards.greenhouse.io/{boardToken}/jobs/{jobId}
      let board = '', id = '';
      const m = u.pathname.match(/^\/([^/]+)\/jobs\/(\d{4,})/);
      if (m && m[1] !== 'embed') { board = m[1]; id = m[2]; }
      // THE FORM A CAREERS SITE EMBEDS (Elastic, 13 Dec 2026):
      // job-boards.greenhouse.io/embed/job_app?for={board}&token={jobId}.
      // It holds only the application questions, and Job Genie tailored
      // against them: "DPRK", "DNR", "LNR" and "WhatsApp" were the job's
      // requirements and the letter said the role "centres on ukrainian".
      // Some sites pass the id as gh_jid instead of token.
      if (!board && /^\/embed\/job_app\/?$/.test(u.pathname)) {
        board = u.searchParams.get('for') || '';
        id = u.searchParams.get('token') || u.searchParams.get('gh_jid') || '';
      }
      if (!/^[A-Za-z0-9_-]+$/.test(board) || !/^\d{4,}$/.test(id)) return null;
      return {
        url: 'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs/' + id + '?content=true',
        map: { title: 'title', descriptionHtml: 'content', location: 'location.name',
          company: 'company_name', jobId: 'requisition_id' },
      };
    },
    workday(u) {
      // {tenant}.wd{N}.myworkdayjobs.com/{lang}/{site}/job/{...}
      //   -> /wday/cxs/{tenant}/{site}/job/{...}
      // A dash in the address is an underscore in the feed: vhr-epri ->
      // /wday/cxs/vhr_epri/ (EPRI, 6 Dec 2026; the dash answers 422).
      const tenant = u.hostname.split('.')[0].replace(/-/g, '_');
      if (!tenant) return null;
      const seg = u.pathname.split('/').filter(Boolean);
      // The language segment is optional and looks like en-US or en_GB.
      if (seg.length && /^[a-z]{2}([-_][A-Za-z]{2})?$/.test(seg[0])) seg.shift();
      // Inside the application (…/apply/applyManually, …/login) the feed
      // answers 406 for the whole address (Genesys, 6 Dec 2026): only the
      // job's own part is asked for, so the ad is read on every page of
      // the form, not just the ad. "/details/<slug>" is the same job.
      const cut = seg.findIndex((x, i) => i > 1 && /^(apply|applyManually|autofillWithResume|useMyLastApplication|login|createAccount|signin)$/i.test(x));
      if (cut > 0) seg.splice(cut);
      if (seg.length >= 2 && seg[1] === 'details') seg[1] = 'job';
      if (seg.length < 3 || seg[1] !== 'job') return null;
      const site = seg[0];
      const rest = seg.slice(1).join('/');
      return {
        url: u.origin + '/wday/cxs/' + tenant + '/' + site + '/' + rest,
        headers: { Accept: 'application/json' },
        map: { title: 'jobPostingInfo.title', descriptionHtml: 'jobPostingInfo.jobDescription',
          location: 'jobPostingInfo.location', company: 'hiringOrganization.name',
          jobId: 'jobPostingInfo.jobReqId',
          // Per-tenant: whether Workday will parse the CV at all once the
          // user has made an account. Worth knowing BEFORE signing up.
          resumeParsingEnabled: 'jobPostingInfo.includeResumeParsing' },
      };
    },
    smartrecruiters(u) {
      // The ad: jobs.smartrecruiters.com/{Company}/{postingId}-{slug}.
      // The one-click form: jobs.smartrecruiters.com/oneclick-ui/company/
      // {Company}/publication/{uuid}[/screening|/success]. The form holds no
      // description, so Job Genie tailored Primark's Solution Architect
      // (13 Dec 2026) against "Easy Apply Choose an option..." with no
      // company. The public postings API answers for either id, verified
      // live 13 Dec 2026 (Primark 744000166603390 / e99a2b7b-...).
      if (!/(^|\.)smartrecruiters\.com$/i.test(u.hostname)) return null;
      let co = '', id = '';
      const oc = u.pathname.match(/^\/oneclick-ui\/company\/([^/]+)\/publication\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (oc) { co = oc[1]; id = oc[2]; } else {
        const ad = u.pathname.match(/^\/([^/]+)\/(\d{6,})(?:-[^/]*)?(?:\/|$)/);
        if (ad && !/^oneclick-ui$/i.test(ad[1])) { co = ad[1]; id = ad[2]; }
      }
      if (!co || !id) return null;
      return {
        url: 'https://api.smartrecruiters.com/v1/companies/' + encodeURIComponent(co) + '/postings/' + id,
        headers: { Accept: 'application/json' },
        map: { title: 'name',
          descriptionHtml: ['jobAd.sections.companyDescription.text', 'jobAd.sections.jobDescription.text',
            'jobAd.sections.qualifications.text', 'jobAd.sections.additionalInformation.text'],
          location: 'location.city', company: 'company.name', jobId: 'id',
          // What the recruiter searches by (JR-17355) and the ad itself,
          // not the one-click form (Primark follow-up, 14 Dec 2026).
          reference: 'refNumber', postingUrl: 'postingUrl' },
      };
    },
    oracle(u) {
      // {tenant}.fa.{dc}.oraclecloud.com/hcmUI/CandidateExperience/{lang}/sites/{site}/job/{id}
      // (and .../job/{id}/apply/..., the form). The candidate site's own
      // feed, unauthenticated, verified live on JPMorgan Chase 6 Dec 2026.
      // The page is drawn by script: read early, its title was "." and its
      // description the privacy notice.
      const m = u.pathname.match(/\/hcmUI\/CandidateExperience\/[^/]+\/sites\/([^/]+)\/(?:job|requisitions\/preview)\/(\d+)/i);
      if (!m) return null;
      return {
        url: u.origin + '/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22' + m[2] + '%22,siteNumber=' + encodeURIComponent(m[1]),
        headers: { Accept: 'application/json' },
        map: { root: 'items.0', title: 'Title',
          descriptionHtml: ['ExternalDescriptionStr', 'ExternalResponsibilitiesStr', 'ExternalQualificationsStr'],
          location: 'PrimaryLocation', company: 'LegalEmployer',
          // No employer field is filled on most sites; the company blurb
          // opens with its name ("JPMorganChase, one of the oldest...").
          companyFromText: 'CorporateDescriptionStr', jobId: 'Id' },
      };
    },
  };

  /**
   * TEXT THAT IS AN APPLICATION FORM, NOT A JOB AD.
   *
   * An embedded form's page text is its questions: "First Name*",
   * "Select...", "Attach", "Accepted file types". Read as a job ad it gave
   * Elastic's posting the requirements DPRK, DNR, LNR and WhatsApp
   * (13 Dec 2026). Four or more of these markers, and few job-ad words
   * per marker, is a form.
   */
  function looksLikeApplicationForm(text) {
    const t = String(text || '');
    if (!t.trim()) return false;
    const MARKERS = [/indicates a required field/i, /\bFirst Name\s*\*/i, /\bLast Name\s*\*/i,
      /\bEmail\s*\*/i, /\bPhone\s*\*/i, /\bSelect\.\.\./, /\bAttach\b/, /Enter manually/i,
      /Accepted file types/i, /Resume\/CV\s*\*/i, /\bSubmit application\b/i, /Apply for this job/i];
    const hits = MARKERS.filter((re) => re.test(t)).length;
    if (hits < 4) return false;
    const AD = t.match(/\b(?:responsibilit\w*|requirements?|qualifications?|what you.?ll|you will|about the role|about you|we are looking|years of experience)\b/gi) || [];
    return AD.length < 3 || t.length < 2500;
  }

  /** "JPMorganChase, one of the oldest..." -> "JPMorganChase". */
  function _nameOpening(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    const m = t.match(/^(?:At\s+)?([A-Z][\w&.'’-]*(?:\s+(?:&\s+)?[A-Z][\w&.'’-]*){0,3})(?=\s*(?:,|\(|\s+is\b|\s+offers\b|\s+was\b|\s+has\b|\s+helps\b|\s+builds\b))/);
    if (!m) return '';
    const n = m[1].trim();
    return /^(?:We|Our|The|This|About|Join|As|At|In)$/.test(n) ? '' : n;
  }

  /**
   * What this platform does with an uploaded CV.
   *
   * Unknown by default, and unknown is its own answer: a platform nobody
   * has watched must not be treated as one that autofills, or the
   * extension waits for a parse that is never coming and reports its
   * absence as a failure.
   */
  function autofillCapability(platformKey) {
    const p = PLATFORMS[platformKey];
    const a = (p && p.autofill) || null;
    return {
      mode: (a && a.mode) || 'unknown',
      verified: !!(a && a.verified),
      gate: (a && a.gate) || '',
      trigger: (a && a.trigger) || '',
      phoneCountryDefault: (a && a.phoneCountryDefault) || '',
      fields: (a && a.fields) || [],
      note: (a && a.note) || '',
      // The two questions a caller actually asks.
      parsesCv: !!(a && (a.mode === 'full' || a.mode === 'partial')),
      blocked: !!(a && a.mode === 'gated'),
    };
  }

  function apiRequestFor(platformKey, href) {
    const build = API_BUILDERS[platformKey];
    if (!build) return null;
    try {
      const req = build(new URL(String(href || '')));
      return req && req.url ? req : null;
    } catch (e) { return null; }
  }

  /** Read a dotted path out of a parsed API response. */
  function pluck(obj, dotted) {
    let cur = obj;
    for (const key of String(dotted || '').split('.')) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[key];
    }
    return cur;
  }

  /** An API response mapped into the shape extractJobInfo works in. */
  function fromApiResponse(json, map) {
    const out = { title: '', company: '', location: '', description: '', jobId: '',
      reference: '', postingUrl: '', resumeParsingEnabled: null, found: false };
    if (!json || !map) return out;
    if (map.root) json = pluck(json, map.root);
    if (!json) return out;
    // Several parts (Oracle: description, responsibilities, qualifications),
    // each kept when it has text, in that order.
    const html = Array.isArray(map.descriptionHtml)
      ? map.descriptionHtml.map((k) => pluck(json, k)).filter((x) => x && String(x).replace(/<[^>]*>|&nbsp;|\s/g, '')).join('\n<br>\n')
      : pluck(json, map.descriptionHtml);
    // Paragraphs, headings and list items stay on their own lines: flattened
    // to one line, the server's section finder could not see "What You Will
    // Be Doing" and took Elastic's pay-policy paragraph as the
    // responsibilities, leaving 0 keywords (13 Dec 2026).
    const description = _stripHtmlBlocks(html);
    // A response that carries no description is not worth preferring
    // over the page: something changed, and the ladder should fall
    // through rather than report an empty posting.
    if (!description || description.length < 80) return out;
    out.description = description;
    out.title = String(pluck(json, map.title) || '').trim();
    // Workday names the legal entity with its code ("8396 Ireland - Genesys
    // Cloud Services Ireland Limited"): the code and the country go.
    out.company = String(pluck(json, map.company) || '').trim().replace(/^\d{2,}\s+[^-–]{0,40}\s[-–]\s+/, '');
    if (!out.company && map.companyFromText) out.company = _nameOpening(_stripHtml(pluck(json, map.companyFromText)));
    const loc = pluck(json, map.location);
    out.location = String((loc && loc.name) || loc || '').trim();
    out.jobId = String(pluck(json, map.jobId) || '').trim();
    if (map.reference) {
      const ref = String(pluck(json, map.reference) || '').trim();
      if (ref && ref.length <= 40 && ref.toLowerCase() !== out.jobId.toLowerCase()) out.reference = ref;
    }
    if (map.postingUrl) {
      const pu = String(pluck(json, map.postingUrl) || '').trim();
      if (/^https:\/\/[^\s]+$/i.test(pu)) out.postingUrl = pu;
    }
    if (map.resumeParsingEnabled) {
      const flag = pluck(json, map.resumeParsingEnabled);
      if (typeof flag === 'boolean') out.resumeParsingEnabled = flag;
    }
    out.found = true;
    return out;
  }

  /** Requisition ID from the URL, using whichever platform matches. */
  function jobIdFromUrl(url) {
    const u = String(url || '');
    for (const key of Object.keys(PLATFORMS)) {
      const spec = PLATFORMS[key].jobId;
      if (!spec) continue;
      // A platform may publish under more than one URL shape. ADP does:
      // a path-based one on myjobs and a query-parameter one on
      // workforcenow, and only the first was ever matched.
      for (const re of (Array.isArray(spec) ? spec : [spec])) {
        const m = u.match(re);
        if (m && m[1]) return m[1];
      }
    }
    // Shapes common to several ATS, tried after the specific ones so a
    // platform's own pattern always wins.
    for (const re of [/\/jobs?\/(\d{5,})/i, /[?&](?:jobId|job_id|requisitionId|gh_jid|pid)=([A-Za-z0-9_-]{3,})/i]) {
      const m = u.match(re);
      if (m && m[1]) return m[1];
    }
    return '';
  }

  function list() {
    return Object.keys(PLATFORMS).map((id) => ({ id, label: PLATFORMS[id].label, host: PLATFORMS[id].host }));
  }

  global.ATSPlatforms = {
    PLATFORMS, GENERIC, detect, selectorsFor, descriptionPartsFor,
    apiRequestFor, fromApiResponse, autofillCapability,
    allDescriptionSelectors, jobIdFromUrl, list,
    fromJobPostingLd, fromMicrodata, fromPaylocityPage, paylocityAdPath, closedBlockFor, looksLikeApplicationForm, linkedinJob,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.ATSPlatforms;
})(typeof window !== 'undefined' ? window : globalThis);
