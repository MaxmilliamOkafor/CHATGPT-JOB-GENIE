# Automatic Apollo contact lookup in Job Genie

Job Genie 3.4.2 uses your signed-in Apollo website session. No API key or separate Apollo extension is needed. All controls and results stay in Job Genie. Sign in to Apollo once in the same browser profile if necessary.

## Automatic workflow

During tailoring, Job Genie first uses a relevant address published in the listing or on the employer’s careers page. Otherwise it opens an inactive Apollo tab, searches employer keywords and role-specific recruiting/management titles, ranks contact rows by role and location fit, and uses Apollo’s normal Access email control for up to two contacts. It closes its tab when finished.

The selected email and contact name flow into the follow-up composer. The built-in Dear {{greeting_name}}, greeting uses the contact’s first name, even for opaque employee-number email addresses. Changing the recipient breaks the old name association. Missing or masked names use Dear Hiring Manager,. Custom templates are preserved; use {{greeting_name}} or {{recipient_first_name}} to personalise them.

Provider-derived contacts remain marked for review and existing follow-up send rules apply. Lookup does not independently send emails.

## Defaults and controls

This release selects Apollo in Job Genie — no API key and enables lookup once, as requested. Later provider choices and disabling the toggle are preserved. Existing API credentials remain stored. No password, cookie or Apollo session token is read or copied by this feature.

Results are cached separately for each listing, employer, role, location and domain for 24 hours. The two-contact reveal limit is recorded before each click to avoid spending again after interruption. Jobs run one at a time. An interrupted lookup may need retrying after its 90-second window; closing Chrome stops it. Reopening the same job reuses a completed lookup.

## Limits and recovery

This is browser-interface automation, not an official Apollo integration. It depends on Apollo’s rendered table and search controls and may need maintenance when those change. It examines the first page in up to three bounded role searches, not the entire database. Exact employer-name checks reject other companies and ambiguous labels. Location, recruiting specialism, management function and email-domain evidence affect selection. A person’s residence is not proof of which vacancies they handle, and no database guarantees ownership of a requisition.

Login, verification challenges, rate limits, unavailable emails, page failures and exhausted credits produce an attention message in Job Genie. Complete login or verification on Apollo itself. Reveals can spend existing Apollo credits; Job Genie does not buy credits, upgrade plans, access phone numbers, add sequences or send through Apollo.

The supplied modified Apollo archive is not installed or bundled. Its credit/plan modification script is not used.

## Validation

The signed-in live Apollo UI was inspected to verify title filters, employer results, nested table columns and email-reveal controls. No live reveal credits were spent. DOM fixtures and mocked Chrome calls cover contact identity, nested columns, matching, reveal limits, caching, login/credit/verification failures, tab cleanup and first-name rendering. A complete installed-extension lookup still needs verification in the target browser.

Run node --test tests/apollo-browser.test.cjs tests/followup-first-name.test.cjs with jsdom available, plus the existing contact-enrichment, apollo-targeting, contact-targeting and scripts/check-release.cjs checks.
