# Adopting the Growth OS in a business

1. **Install** with `scripts/init.mjs` (README). Fill every placeholder it lists.
2. **Write the truths**: the exact claims the business may make (`TRUE_CLAIMS`), and the false ones to block
   (`falseClaims` in `growth.config.json`).
3. **Protected names**: where the confidential list lives (supplier sheet, partner list, the founder's private name).
   Jobs export it to a temp file at run time and pass `--protected`; it is never committed.
4. **Sending rulebook**: who may be emailed, bands by country, caps, the send procedure. Keep it separate from the OS
   (only the owner changes it).
5. **Sheet tabs**, created once by hand or by Claude on the owner's instruction: `Growth settings` (keys in
   `growth/README.md` §4, safest values), `Prospects`, `Screening log`, `Outreach log`, `Suppression`, `Pipeline`,
   `Social queue`, `Content queue`, `RFQ log`, `Programmes`, `Listings`, `Growth journal`, `Metrics`, `Swipe file`,
   `AI search`. Jobs never create or rename tabs.
6. **Jobs**: one sending job (the only one that sends and the only one that uses a browser), one region/research job,
   one channels job, one Monday review. Each prompt starts with `growth/jobs/COMMON.md`. Create them as scheduled
   tasks only after the OS is merged to main (jobs read from `origin/main`).
7. **Review**: run `devils-advocate` and `confidentiality-guard` on the installed files before the first run.

## Reference example
`examples/b2b-export/growth.config.json`: a strict rule set for a B2B exporter (role-mailbox bands, one-email bands,
no-Friday countries, CAN-SPAM/CASL address, identity-leak patterns for Indian suppliers, duty claims that need their
rules-of-origin condition).
