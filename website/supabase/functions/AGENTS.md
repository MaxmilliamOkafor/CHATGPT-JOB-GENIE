# Server functions: project rules
- Saved-job company and title rules (legal-entity codes, address or slug names, glued job ids, bot-check titles, help-centre pages) live in the pure shared jobNames helper; boardNames caches the employer's own name per board in board_names and postingTitle re-reads a title once. jobRecords, search-jobs-google and clean-ups all call it.
- ingest-jobs fetches six boards at a time but writes through one queue, stamps a board before fetching it and stops starting boards after WRITE_BUDGET writes, so a backlog cannot starve reads or loop on the same boards.

- Application summaries use the pure recruiterSummary composer through summaryShape with saved role evidence and target context, and are composed last before PDF generation; this prevents legacy opener and trim passes undoing the new shape.
- Cloud import and link-check endpoints use requestAuth with the generated cron-auth helper and managed authenticated schedules; this keeps manual signed-in refresh and scheduled callbacks valid without exposing credentials.
- validate-job-urls uses publicFetch to check globally routed HTTP destinations and every redirect before fetching; this prevents private-network requests.
