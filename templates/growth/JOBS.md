# Running the growth jobs with any tool

A job is a prompt file in `growth/jobs/` that starts with `growth/jobs/COMMON.md`. Any scheduler can run it with any
agent CLI that can read files, run shell commands and reach your data (Sheet, mailbox). Typical set:

| Job | When | Does |
|---|---|---|
| sending job | weekdays, in recipients' business hours | the only job that sends email and the only one that uses a browser |
| research job | weekdays | finds and scores prospects, writes them to the sheet |
| channels job | weekdays | social queue, RFQ triage, content proposals, deadlines; drafts only |
| weekly review | Monday | `growth-lead`: metrics, plan, owner brief |

## Option A: Claude desktop app
Create a scheduled task per job whose prompt is the job file's text. Run each once by hand so its tool approvals are
saved.

## Option B: cron (macOS/Linux) with an agent CLI
Run from the project folder; write each run's output to a log. Check each CLI's own docs for its non-interactive
flags and permission settings, and give a job only the tools it needs.

```cron
# m  h  dom mon dow  command
30   9  *   *   1-5  cd /path/to/project && claude -p "$(cat growth/jobs/channels-daily.md)" >> .local/logs/channels.log 2>&1
0   11  *   *   1-5  cd /path/to/project && codex exec "$(cat growth/jobs/research-daily.md)" >> .local/logs/research.log 2>&1
30   8  *   *   1    cd /path/to/project && gemini -p "$(cat growth/jobs/weekly-review.md)" >> .local/logs/weekly.log 2>&1
```

## Option C: any other scheduler
GitHub Actions, a server cron or a task runner can call the same commands. Never put mailbox passwords, API keys or
the protected-names list in the repo or the workflow file; use the platform's secret store.

## Rules that hold whatever runs the jobs
- Only one job sends; only one job uses a browser; jobs never run the same tab writes at the same time.
- Every outgoing item passes `scripts/presend-check.mjs`; no report or a non-zero exit blocks it.
- A job that cannot read the owner's switches uses the safest values.
- Smaller or local models follow long rulebooks less reliably: keep the checker strict and review their drafts.
