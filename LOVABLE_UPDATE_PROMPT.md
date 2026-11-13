# Job Genie Lovable update prompt

## Current prompt (10 November 2026)

Paste everything in this section into Lovable. It replaces the earlier prompts, which are kept below for reference.

Update my existing Job Genie Lovable app (website + Supabase edge functions) to match the browser extension at
GitHub MaxmilliamOkafor/CHATGPT-JOB-GENIE, branch codex/professional-ui-ats-autofill, commit 3fc7434 or later.
Inspect the existing app, schema and functions first. Preserve working authentication, existing user data and the
current look (near-black #0b0b18 background, dark violet #151527 cards, compact single-view layout). Implement,
test, deploy the edge functions named below, and report what you changed and what remains.

### 1. Sync the edge functions from the repository (do this first)

The repository folder supabase/functions is the source of truth. Take these files from it exactly as they are.

Changed since the last website deploy:
- supabase/functions/tailor-application/index.ts
- supabase/functions/tailor-application/guards.ts
- supabase/functions/tailor-application/letterSlots.ts
- supabase/functions/generate-pdf/index.ts
- supabase/functions/_shared/coverLetter.ts
- supabase/functions/_shared/coverage.ts
- supabase/functions/_shared/evidence.ts
- supabase/functions/_shared/skillsPlacement.ts
- supabase/functions/_shared/summaryShape.ts

New (the files above import them; the functions will not build without them):
- supabase/functions/tailor-application/review.ts
- supabase/functions/tailor-application/savedProfile.ts
- supabase/functions/generate-pdf/coverLetterStyle.ts
- supabase/functions/generate-pdf/documentIntegrity.ts
- supabase/functions/_shared/documentChecks.ts
- supabase/functions/_shared/keywordChecks.ts
- supabase/functions/_shared/monetaryClaims.ts
- supabase/functions/_shared/timeBudget.ts

Keep the website-only files that the repository does not have (_shared/boardJobs.ts, _shared/contactDiscovery.ts
and any other function not listed here). Do not delete or rewrite them.

Then deploy tailor-application and generate-pdf, and confirm both respond.

### 2. Tailoring rules to add to the tailor-application prompt

The extension now enforces the rules below on every document after it arrives. Add them to the generation prompt so
the text is right the first time. Each one is subject to the existing RULE -1 (immutable facts) and RULE 0
(anti-fabrication): nothing is added that the saved profile does not show.

**A. The document never talks about itself (hard ban).**
The CV and the cover letter must never contain the words ATS, applicant tracking, keyword, keywords, keyword
extraction, keyword injection, resume content, optimised/optimized for, job description requirements, or any sentence
about how the document was written or matched. Not in the summary, not in a bullet, not in a project line. A summary
that says "skilled in keyword extraction and aligning resume content to ATS requirements" is an automatic failure.

**B. Keywords go in the bullet that shows the work, not only in Skills.**
For each required keyword, in this order:
1. If an experience bullet already describes that same work under another name, use the posting's name there:
   "monthly close reporting" becomes "month-end close reporting".
2. If a bullet describes work that is an instance of the requirement, put the posting's word beside the candidate's
   own, once: "a four-week live test (A/B testing)", "GitHub Actions (CI/CD) pipelines", "built in PyTorch
   (deep learning)". Ordinary phrases in lower case; names and acronyms keep their capitals.
3. Otherwise the keyword goes in the Skills section only.

Limits: one such addition per bullet, six per CV. Never a ", using X." or ", leveraging X" tail (RULE 14 stays).
Never put a keyword into a bullet whose work does not show it.

**C. The Skills section reads like a person wrote it.**
- Every added term sits on the line where its peers already are (Kubernetes with the other infrastructure, Month-End
  Close with the other accounting terms). Never a line called "Additional Skills" or "Core Competencies".
- No line with a single item unless it is Languages or Soft Skills: a lone item joins the line most of whose items
  are its kind. "Tools" and "Tools & Platforms" are one line.
- A tool named in a bullet appears in Skills under its full name ("GitHub Actions", never "GitHub").
- Never list a qualification the profile does not hold: ACA, ACCA, CPA, CIMA, AAT, CGMA, CMA, CIA, CFA, CISSP, CISM,
  CKA, PMP, PRINCE2, any "certified", "chartered" or "licensed". If the posting asks for one the candidate lacks, it
  is left out of the CV entirely.

**D. Headline.**
The line under the name is the role only, as a whole title ("Lead Accountant", "Senior Data Engineer"). Never cut a
two-word title to its first word, and never add a platform or tool the experience does not show.

**E. What counts as a requirement (keyword extraction and requirement grading).**
Never treat any of these as a requirement or put them on the CV:
- the employer's own name, even when it is also a product name ("New Relic is hiring a Lead Accountant" does not ask
  for New Relic), unless the posting separately asks for experience with it by name;
- "hiring" from "X is hiring"; "leadership" from "our leadership team"; "shipping" from "shipping models/features to
  production";
- bare numbers and fragments: "6+", "FP" from "FP&A", "GAAP" when the posting says "US GAAP";
- departments the role partners with ("Partner with FP&A, Tax and Treasury").

"SOX controls" on a finance posting is the requirement "SOX", not "SOX IT Controls". A sentence that mentions GDPR is
legal boilerplate only when it is about the applicant's own data ("we process your personal data"); "experience with
dbt and exposure to GDPR" is a requirement sentence and must be read.

**F. Cover letter.**
- The opening names the employer. "I am applying for the <role> role at <Company>." Never "I am writing to apply",
  never "the role" with no company.
- No list of more than three tools or skills in one sentence. Keep the three the posting asks for, topped up only
  from tools the CV shows. Never name a tool in the letter that the CV does not contain.
- Every result told in the letter carries the CV's own figure. If the CV bullet says 38%, 2.1% or "from six hours to
  under one", the letter says the same; never "improved performance", "a revenue lift" or "much faster".
- No sentence any candidate could have written: "bridged technical and business stakeholders", "translated
  requirements into reliable delivery", "improved speed, quality and operational outcomes", "proven track record",
  "passionate about", "fast-paced environment", "results-driven". Delete it, unless it is the only sentence in its
  paragraph.
- "to your team" / "join your company" names the company.
- No bracketed shorthand from the CV in the letter: not "(CI/CD)", "(A/B testing)" or "(Python, Go and C++)".
- The line "For the <role> role at <Company>, I would bring hands-on X and Y from that work." appears at most once,
  and never when the paragraphs above it already name X and Y.
- The proof paragraphs come before the closing ("Thank you for considering my application..."), never after it.
- If a paragraph about the company exists (it starts with the company's name), it opens the letter, followed by
  "That is why I am applying for the <role> role." That sentence must be kept.

**G. Stable output.**
The extension re-runs its clean-up pass on the text every time the user previews or downloads. Do not add any
post-processing on the website that rewrites the CV or letter after it is returned, and make sure a second call with
the same inputs does not append a second copy of any sentence or bracketed word. The preview on the website and the
downloaded DOCX must contain exactly the same text.

**H. Lessons from a Stripe application in Dublin (12 November).**
- A requirement is never a bullet's verb. "Ability to understand complex technical ecosystems" must not become
  "Understood complex technical ecosystems by architecting...". The work leads: "Architected a UK retailer's
  migration...". Never open a bullet or a letter sentence with Understood, Demonstrated, Showed, Showcased,
  Exhibited, Displayed or Possessed followed by "by ...ing".
- A bracketed word goes only where a phrase ends, never between an adjective and its noun: not "cutting annual
  (operational efficiency) infrastructure cost". After a tool's name it is fine: "GitHub Actions (CI/CD) pipelines".
- A bare city name in a posting is the capital or major city people mean (Dublin is Ireland, Paris is France,
  Sydney is Australia), never the last match in a city table. Never write "Relocating to <city>" or "happy to
  relocate to <city>" when that city is where the candidate already lives, and never "US work authorised" for a job
  outside the US.
- A page title such as "Job Application for <role> at <Company>" gives the role and the company. "Job Application
  for" is never part of the role, the letter or a file name.
- One entry per language in Languages ("German (advanced)", never "German (advanced), German").
- A product named like an ordinary word (Segment, Heap, Mode, Linear, Notion, Close, Outreach, Gong) goes on the CV
  only when the saved profile shows the candidate used it; in an ad it is usually the plain word.
- Half-phrases from the ad are written the way a person lists the skill: "Cross-functional Collaboration", not
  "Cross Functional"; "Analytical Skills", not "Analytical Ability".
- The letter's opening names only needs the posting states in words. "Pre-sales" is not "sales". Two sentences in a
  row never both open "At <employer>,".
- When the posting asks for fluency in a language the CV lists, the letter says so once, at the CV's level ("I speak
  German at an advanced level."), before the closing line. The role's title "(German fluency)" does not count.

**I. One track, two pages, a clean timeline (12 November).**
- The request may now carry careerFocus, a short string such as "Machine Learning Engineer" or "Solutions
  Architect" (Settings > Career focus in the extension). When present, the professional summary's first sentence
  presents the candidate as that role, backed by the experience that supports it; other experience is described
  as support for that track, never as a second identity. Never open the summary with "Background in ...". When
  careerFocus is absent, follow the job's title as before. Never claim the focus title as a job held unless the
  experience section shows it.
- Education shows the graduation year only ("University of Derby 2020"), never a start date or a range. A course
  still running keeps "2025 - Present". This is what ATS parsers read as the education date, and it avoids study
  dates appearing to overlap full-time work. The application form's education fields are still filled from the
  profile, with full dates.
- The CV fits two pages. The latest role keeps all its bullets; other roles keep at most four; a role that ended more
  than five years ago or lasted under a year keeps at most three. Keep the bullets most related to the posting.

### 3. Website changes

**A. "What changed" summary.** After tailoring, show up to five plain lines above the keyword list:
- "Keyword coverage: 57% in your own CV, 71% now (5 of 7)." (or "the same as your own CV" when unchanged)
- "Now says, in the job's own words: ETL, dbt." (keywords in the tailored CV that the saved profile did not have;
  at most six names, then "and N more")
- one line per real removal ("Removed skills your CV does not show you using...", "Cut the headline back to the role
  your experience supports.", "Added tools named in your bullets to the Skills section...")
- "Not added, because your CV does not show them: Snowflake, dbt. Add them yourself only if they are true."

Compute it from the saved profile text (before) and the final CV text (after) with the same whole-term matcher as
the coverage gauge. Render the lines as text, never as HTML. Hide the box when there is nothing to say.

**B. Recruiter contact source.** The extension now writes contactRelevance = "leadocean" (as well as the existing
"flow-linkedin" and Apollo values) when the contact came from LeadOcean. Wherever contact provenance is stored,
validated or displayed, accept that value and label it "Found through LeadOcean". Do not reject, drop or relabel it.

**C. LeadOcean and Flow keys are kept with the user's account (11 November).** The extension now saves the
LeadOcean API key (lo_live_...) and the Flow API key (flow_live_...) against the signed-in user, so a reinstall or a
second computer gets them back without pasting. It reads and writes one table directly through the REST API, signed
in as the user. Create it with this migration, exactly:

```sql
create table if not exists public.user_integration_keys (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('leadocean', 'flow')),
  api_key text not null check (char_length(api_key) between 20 and 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.user_integration_keys enable row level security;
alter table public.user_integration_keys force row level security;

create policy "own keys: read" on public.user_integration_keys
  for select to authenticated using (auth.uid() = user_id);
create policy "own keys: insert" on public.user_integration_keys
  for insert to authenticated with check (auth.uid() = user_id);
create policy "own keys: update" on public.user_integration_keys
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own keys: delete" on public.user_integration_keys
  for delete to authenticated using (auth.uid() = user_id);

revoke all on public.user_integration_keys from anon;
grant select, insert, update, delete on public.user_integration_keys to authenticated;
```

Rules for this table:
- No policy for the anon role, and no policy that lets one user read another's row. Test it: a second signed-in
  user selecting from the table gets zero rows, and a signed-out request is refused.
- Do not add these keys to the profiles table, to any view, to any edge function response, to realtime
  publications, or to any log or analytics event.
- Do not proxy LeadOcean or Flow calls through an edge function: the extension calls them itself.
- The website never shows a key in full. If the Settings page lists integrations, show for each of LeadOcean and
  Flow either "Connected (ends in ab12)" with a Remove button that deletes the row, or "Not connected: add the key
  in the extension's Settings". Do not add a field for typing a key on the website.
- The extension upserts with on_conflict=user_id,provider and Prefer: resolution=merge-duplicates, selects
  provider and api_key for the user's own rows, and deletes one row when the user presses Clear.

**D. Job sites.** Where the site lists or validates supported job boards, add UKG / UltiPro (ultipro.com, ukg.net),
Phenom (employer career sites built on phenompeople.com), Eightfold (eightfold.ai) and ClearCompany
(clearcompany.com, hrmdirect.com).

**E. Education dates on the profile (13 November).** Wherever the website shows education (the Profile page, the
profile preview, any CV preview or PDF/DOCX built on the website), show each entry with its graduation year only:
"MSc Artificial Intelligence and Machine Learning, Imperial College London, 2021" and "BSc Computer Science,
University of Derby, 2020". A course still running shows "2025 - Present". Do not delete or change the stored start
and end dates: keep both fields in the database and in the profile edit form (label them "Start date" and
"Graduation date"), because the extension fills application forms (Workday and others) that ask for both. Only what
is displayed changes. If the profile editor has a free-text dates field, keep the value as typed and display only
its last year. No migration is needed.

### 4. Keep everything already in place

Do not revert any earlier rule: British English, RULE -1 and RULE 0, the two-sentence professional summary shape
(RULE 7), no "native" language proficiency, right-to-work statements kept, excluded keywords (jsonb column with the
covers array that may grow between reads), the four-paragraph cover letter shape, the originality rules that never
empty a paragraph and keep the body at 150 words or more, no em or en dashes, DOCX for both attachments, and the
evidence reader that reads every spelling of every field. A sync that overwrites those files with older copies
reintroduces bugs that were already fixed once.

### 5. Tests and report

Add regression tests for:
- a CV or letter containing "ATS", "keyword" or "resume content" is rejected and regenerated;
- "monthly close" becomes "month-end close" in the bullet; a keyword no bullet shows stays in Skills only;
- at most one added keyword per bullet and six per CV;
- no single-item skill line except Languages and Soft Skills; no "Core Competencies" line;
- ACA / ACCA / CPA never listed when the profile does not hold them;
- "Lead Accountant" headline stays whole;
- the employer's name, "6+", "FP", "Hiring", "Shipping" and "Leadership" (from "leadership team") are not returned
  as requirements for the postings that produced them;
- the letter names the employer in its opening, lists at most three tools, carries the CV's figures, and has no
  bracketed shorthand;
- a second signed-in user cannot read another user's row in user_integration_keys, and a signed-out request is
  refused;
- calling tailor-application twice with the same inputs returns the same CV and letter;
- for a Dublin posting and a Dublin candidate: no "Relocating to", no "US work authorised", no "Understood ... by",
  no bracketed word mid-phrase, German listed once, and the letter says German at the CV's level;
- with careerFocus "Machine Learning Engineer" the summary opens as that role; education shows graduation years
  only; a five-month role has at most three bullets;
- the Profile page shows "University of Derby, 2020" for an entry stored as 2016 to 2020, and both stored dates are
  still there after saving the profile.

Report: files changed, functions deployed, migration requirements (one: the user_integration_keys table in section 3C), test results with fixture
tests listed separately from live checks, and anything you could not do. Website changes alone do not update the
installed extension; say so in the report rather than claiming the extension changed.

---

## Earlier prompts (kept for reference; section 4 above depends on them)

Update my existing Job Genie Lovable app to align with the extension changes in draft PR #1 of MaxmilliamOkafor/CHATGPT-JOB-GENIE. Inspect the existing app and schema first; preserve working authentication and existing user data. Implement the changes, test them, and report remaining limitations.

1. Restore the original green styling and original compact sizing. Preserve the website's existing primary navigation and remove the added nested task tabs/subsections. Keep the main workflow in one straightforward view with advanced preferences collapsed. Use clear labels, readable text, and visible focus states. Do not impose the superseded navy/violet/teal four-view redesign.
2. Replace hardcoded profile-match percentages with keyword coverage computed from the actual final CV: matched unique terms / total unique terms. 8 of 19 must show 42%; no keywords must show an unmeasured state. Use whole-term matching that distinguishes Java from JavaScript and preserves C++, C#, and .NET. Never call coverage an ATS pass probability, perfect match, or recruiter approval.
3. Improve relevant coverage by mapping job requirements to explicit evidence in the saved profile. Suggest truthful synonyms and clearer descriptions. Show the supporting source for each proposed addition, and ask the candidate to confirm new facts. Never invent employment, dates, metrics, education, citizenship, authorization or skills. Separate missing evidence, keyword wording gaps and eligibility questions.
4. Add a screening-answer editor that stores exact question text, answer, applicable country/employer, and confirmation timestamp. Integrate through the extension's existing profile sync contract: ua_profile or ats_profile application_answers is a question-to-answer map. Inspect existing sync code before changing its schema. Leave unknown screening answers unresolved. Do not infer U.S. work authorization from Irish residence or EU citizenship. Explain which required questions need review.
5. Autofill native selects, radios and supported custom comboboxes only from confirmed profile answers. Resolve accessible labels and associated listboxes, wait for options, select exact unambiguous values, and verify committed selection. Keep user answers intact. Report filled, already answered, unanswered and unsupported fields separately. Handle iframe and multi-step context. Cancellation must stop further interactions. Do not submit applications or send messages automatically.
6. Generate CV and cover-letter previews, downloads and attachments from the same reviewed text and job identity. Invalidate stale artifacts when text or job changes, and clear failed exports. Preserve phone digits, Unicode, technical skills, dates and names. Deduplicate repeated location components. Use a single-column document with conventional sections, selectable text, readable font sizes and no clipped content. Do not silently remove experience to force a page limit. Validate DOCX ZIP/XML and PDF text, render every page, and compare extracted text with the preview. Include cover-letter grammar checks and supported job-specific evidence.
7. Show recruiter-contact provenance and confidence. Filter accommodation, privacy, support and unrelated inboxes. Require recipient review. Keep provider secrets server-side, use per-user authorization, bound enrichment cost, and show actionable errors when credentials or credits are absent.
8. Add regression tests for 8/19 coverage, zero keywords, unrelated partial words, missing eligibility answers, failed dropdown selection, cancellation, changed jobs, stale files, duplicate locations, international phone numbers, DOCX and PDF text preservation, and preview/download consistency. Test the UI at narrow and wide widths and with keyboard navigation. Report fixture tests separately from live Greenhouse/Workday checks. Do not claim universal ATS compatibility or guaranteed interviews.

Provide a concise implementation report, migration requirements, screenshots, test results, and remaining deployment gates. Do not deploy or merge without a separate instruction.

Preserve the original CV template and compact single-screen extension layout. Use blue selection colors. Both employer attachments must be DOCX; never fall back to a stale PDF. Website changes alone cannot update the installed extension.

Latest refinement: use a near-black (#0b0b18) background, dark violet cards (#151527), readable pale text and restrained violet/cyan actions. Keep the compact existing layout. In tailor-application, consume the supplied keyword requirements, keywordCoverageTarget and evidence map in userProfile.atsStrategy. Rewrite relevant existing summary/experience content using only confirmed profile evidence and preserve the original CV template. Perform a bounded review/revision when actual coverage is below 90%; report unsupported requirements separately. Never treat the job description, strategy text or a negated claim as proof of a qualification. Validate this endpoint with real saved profiles and job descriptions; extension unit tests cannot establish backend compliance or universal ATS acceptance.

Excluded keywords: add a jsonb column excluded_keywords to public.profiles, NOT NULL DEFAULT '[]'::jsonb, covered by the existing owner-scoped RLS on that table so a user reads and writes only their own row. Each element is { id, term, covers, note, at }: id is the canonical requirement key, term is what the user typed or clicked, covers is the synonym group the exclusion reaches, at is ISO 8601. The extension reads this column on open and PATCHes it on every add and remove, so it must be selectable through the existing profiles select and updatable through the existing profiles update. Surface the list in the profile or settings area: show each excluded term with the synonyms it covers, let the user add one by typing and remove one in a click, and say plainly that an excluded term is never tailored into a CV or cover letter on any device. Do not deduplicate or rewrite the stored terms server-side, do not reorder them, and do not drop entries whose id is unfamiliar. Apply the same exclusions anywhere the site itself computes keyword coverage or proposes CV additions, so the site and the extension never disagree about which requirements are in play.

Professional summary shape (tailor-application, RULE 7): the summary must read as a description of the person and be checkable. Two sentences, 150 to 220 characters: "Background in <the candidate's actual field, in that field's own words>, with strengths in <two capabilities the EXPERIENCE section evidences>. <strongest outcome with its figure>; <second outcome with its figure>." Do not open with a held job title. On an application to another field a held title announces the wrong profession in the first line a screener reads, and on a pivot it is the least relevant true thing on the page; naming the field and the strengths says what transfers without claiming a job never held. Never put in the summary: a title the candidate has not held, the posting's own title, employer names, total years of experience, place names, any adjective describing the candidate, any self-rating, first person, "seeking" or "looking for", or any tool, technology or comma-separated skill run. Do not write a closing sentence naming the target role: the extension's recruiter audit appends one, and two of them read as a draft nobody finished. Strength terms must be in the posting's wording and evidenced by an experience bullet, never by the skills list alone; if fewer than two qualify, omit the strengths clause rather than pad it. Two outcomes joined by a semicolon, figures exactly as the profile states them, never rounded, dropped or invented. Rank outcomes by a before-and-after, then a magnitude, then a percentage, then a count, and choose the outcomes the posting cares about over the biggest numbers on the CV: a coaching posting is better served by "trained 24 analysts across two offices" than by a batch job going from six hours to one.

Evidence reading (_shared/evidence.ts): buildEvidenceSources must read every shape a profile arrives in, not one. Accept professionalExperience and professional_experience, relevantProjects and relevant_projects, and on each record read bullets, description, achievements and responsibilities for demonstrations and technologies, techStack, tech_stack and skills for records. Unwrap nested values rather than stringifying them: an achievement stored as { text } must yield its text, not "[object Object]". Drop a source already held, because the same role reached through two aliases is one piece of evidence and duplicating it reads as corroboration. A reader that knows only camelCase returns nothing at all against a stored snake_case profile, every requirement then classifies as unsupported, and the tailoring has no evidence to write from.

Bias and truthfulness in generated documents: never write a language proficiency as "native", "native speaker", "mother tongue" or "first language" - use "fluent", because native fluency names where someone is from and what an employer needs is whether they can work in the language. Keep a right-to-work statement such as "EU Citizen": it is a legal status that costs an employer money to get wrong and names no nationality. Never state total years of experience in a summary. Never present years in one field as meeting a stated requirement for years in another: a posting asking for "1+ years of front-of-house hospitality operations at a hotel" is not met by eight years of software engineering, and a sentence claiming otherwise is a false statement on an application. Equipment is not a capability: internet, wifi, laptop, webcam, headset, workspace and transportation are conditions a job needs present in a room, never skills, and must never appear in a skills section.

Excluded keywords, second pass: the extension now fills in the synonym group for a term the site stored with only the spelling that was typed, and writes it back. Expect the covers array on an existing entry to grow between reads. Do not treat that as corruption, do not rewrite or reorder it, and keep matching on term plus every entry in covers so the site and the extension agree about which requirements are in play. Keep preserving entries whose id is unfamiliar: the extension derives identity from the term on every read and never trusts a stored id, so an id written by either side is advisory only.

New edge function, extract-skills-evidence: deploy it and set OPENAI_API_KEY as a function secret. It sends a job description to the model under a fixed extraction specification held in prompt.ts and returns the reply unchanged; it must decide nothing, because validation runs in the extension against the posting that side holds. Keep the posting as a separate JSON user message and never concatenate it into the instructions. On failure return the status only, never the upstream body or the request headers, since both can carry the credential. With the secret unset return 503 with a reason naming the missing credential, never an empty skills list, because an empty list reads as a posting with no skills in it. Do not add a score, a match percentage or an ATS verdict to its output.

Cover letter originality must say what SURVIVES, not only what is removed (_shared/coverLetter.ts). This is the correction to an earlier instruction of mine that was half a specification and produced two gutted letters. enforceCoverLetterOriginality drops any sentence that restates a CV bullet, which is right, but it drops them one at a time with no view of the document, and two real letters reached real employers at 85 and 80 words of body: one opening "Additionally, I mentored two junior engineers" and the other "This consultative approach resulted in improved patient outcomes", each pointing back at a paragraph that had been deleted. Every individual removal was correct and neither result was a letter. Three rules, and none of them weakens the removal itself: a paragraph holding one restatement and one original sentence must still lose the restatement.

First, a paragraph is never emptied. When every sentence in it would be removed, keep the least-restating one and report that paragraph in an emptiedParagraphs array as one the writing model should redo.

Second, and this is the rule that actually saves the letter, removal is capped by the document. After removal, if the body between the salutation and the sign-off is under 150 words, put sentences back, least restating first, until it clears 150, and report those in a restoredForLength array. A letter carrying one sentence that echoes the CV is a letter; a three-sentence letter is a fragment and no amount of originality makes it worth sending. Report what came back so the letter can be regenerated rather than the reader handed less.

Third, no paragraph is left referring to one that went. If the first body paragraph begins with Additionally, Furthermore, Moreover, In addition, Also, Secondly, Similarly or Likewise, strip that connective and capitalise what follows; the sentence stays whole and only the back-reference goes. Leave a connective in any later paragraph alone, since it refers to the paragraph above it and that is ordinary English. If the first body paragraph instead begins with a demonstrative (This, These, Those, That, Such, It), do NOT strip it, because removing the word leaves a sentence with no subject: report it in a danglingOpening field so the paragraph can be rewritten.

Cover letter shape (tailor-application): the prompt currently says nothing about what shape a letter takes, which is why one arrived with a paragraph missing and nothing noticed. Require four paragraphs in this order, every time, and never deliver a letter with one of them absent. (1) Opening: what the candidate's background is and which part of this posting's work it bears on. Do not open by announcing the application ("I am applying for the X position at Y") because the letter already carries a "Re: Application for X" line above the salutation, so that sentence repeats what is directly above it. (2) Proof: one specific thing the candidate did and what came of it, compressed to its point, and never a retelling of a CV bullet; a measured pair went out at 61% and 41% word overlap with the CV's own bullets. (3) This employer: the specific thing about this company or its work, connected to the candidate's own. (4) Close: one sentence, never a paragraph of thanks. Never begin any paragraph with a connective. The body between the salutation and the sign-off must be at least 150 words and at most 350: below 150 there is no room for an opening, a proof and a close, so one of the three is missing.

Evidence reading, second pass (_shared/evidence.ts): alias() returns the first field it finds, not every field present, and that silently loses evidence. A project carrying technologies: ["Kafka"] and tech_stack: ["Python"] reported only Python, and Kafka came back unsupported on a profile that names it. Read every spelling: for a role push technologies, techStack, tech_stack, skills and tools each in turn, and for a project techStack, tech_stack, technologies and skills. Separately, push must not flatten an array into one string. Each entry is its own evidence source, because the negation test reads backwards from the term it finds, so ["No Kafka experience", "Python"] became a single source and negated Python along with Kafka. Recurse over arrays and push each element.

extract-skills-evidence, two contract points: the function returns the model's JSON with no envelope, and the extension now reads that shape, a chat/completions envelope, or a Responses API envelope. Keep returning the bare result; if you change the envelope, say so, because the extension validates what it receives against the posting it holds and a shape it cannot unwrap reads to the user as "the extraction did not complete" rather than as a deployment change. Second, it currently asks for response_format json_object, which guarantees valid JSON but not the right shape. Use a strict JSON schema instead, with the exact fields term, category (hard_skill or soft_skill), evidence, requirement (required, preferred or unspecified), review_required and review_reason, all required and additionalProperties false. Without it a model that returns a plausible but differently-shaped record has every record rejected by the extension's validator, and the user sees a posting with no skills in it rather than a schema problem.

Do not revert any of the above on the next sync. The extension repository carries the same fixes, and a sync that overwrites these files reintroduces the bugs: the last one restored the narrow evidence reader that had already been fixed once.
