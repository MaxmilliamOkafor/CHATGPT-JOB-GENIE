# Apollo contacts for application follow-ups

In Job Genie’s follow-up settings, enable **Contact lookup**, select **Apollo.io**, and save your own Apollo API key. The key needs access to People API Search and People Enrichment. A successful key check does not guarantee access to both endpoints or available enrichment credits.

Open a job listing. Job Genie uses the employer, job title, location and employer website. For an ATS/job-board listing without an employer website, enter the real company domain in **Employer website for this listing** (for example, `company.com`). This override is limited to that employer while the popup stays open. Use the contact lookup test to retry immediately.

Apollo searches local and distributed hiring teams, compares recruiting specialisms and relevant department leadership, and enriches at most two distinct candidates per lookup. Search results are only candidates: Job Genie checks current employer information again after enrichment and excludes personal, placeholder and invalid addresses. Country and city evidence affect ranking; a recruiter's residence does not establish which requisitions they own.

The follow-up recipient shows the person’s title, location and verification evidence. Verified work addresses can be suggested for recruiters or managers in the role’s discipline. Other results are displayed for manual review. Review the recipient before sending: Apollo cannot confirm that a person owns the specific vacancy. Existing published-contact precedence and send-review controls remain in place.

Enrichment can consume Apollo credits. No Apollo credentials are bundled. The supplied Apollo extension archive is not installed or copied; the integration uses your API account. Keys are stored by the extension's existing local credential settings, not committed to the repository.

Reference: https://docs.apollo.io/reference/people-api-search and https://docs.apollo.io/reference/people-enrichment

Validation: `node tests/apollo-targeting.test.cjs`, `node tests/contact-targeting.test.cjs`, `node tests/contact-enrichment.test.cjs`, `node tests/followup-autosend.test.cjs`, and `node scripts/check-release.cjs`. Apollo tests mock the network; a live lookup requires a configured account.
