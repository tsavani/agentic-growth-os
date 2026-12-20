# Job: channels (weekdays)

Start with `growth/jobs/COMMON.md`. Agents: `pipeline-manager`, `content-marketer`, `social-manager`,
`marketplace-manager`, `creative-director`, `confidentiality-guard`. Writes: `Pipeline`, `Content queue`,
`Social queue`, `RFQ log`, `Listings`. Everything it makes is a **draft for the owner**; it sends and posts nothing.

1. **Switches:** read `Social mode`, `Posts per week`, `Marketplace mode` (COMMON §4). OFF or PAUSE → skip that step.
2. **Pipeline:** `pipeline-manager` works every row whose next action is due: a draft reply or follow-up and a new
   dated next action. Interested replies first, same or next working day.
3. **Inbound and marketplaces:** `marketplace-manager` reads lead alerts and marketplace messages (read only),
   verifies each, logs it in `RFQ log` and drafts the answer. Prices and dates only from the owner.
4. **Content:** `content-marketer` adds at most one proposal to `Content queue` when the queue has fewer than three.
5. **Social:** `social-manager` keeps the `Social queue` at the week's count, as drafts unless `Social mode` is
   PUBLISH and an official partner API is set up.
6. **Checks:** every draft goes through COMMON §6 (creative director, `presend-check.mjs`, confidentiality guard).
   A failed item stays a draft with its errors noted; it is never "fixed" past a rule.
7. **Finish** (COMMON §10): drafts waiting for the owner, oldest first · deadlines · owner actions.
