# Agentic Growth OS

A reusable, **safe**, agent-run marketing and sales team. Drop it into any business repo and you get a Head of
Growth, specialist agents, a playbook, scheduled-job templates and a **fixed-rule gate that every outgoing email and
public post must pass**. Each business's own truths, laws and confidential names live in one config file.

It was generalised from a real deployment for a B2B export business (December 2026) and installs for **Claude Code,
Codex, Cursor, Gemini CLI or any agent that reads `AGENTS.md`**; see [Works with](#works-with).

## Why
Agents can now do most of marketing's middle work: research prospects, write emails and posts, triage replies, plan
ads, keep a pipeline moving. The hard part is letting them run **without** a false claim, a leaked supplier name, a
price commitment, an email to a country where the law forbids it, or a banned social account. This repo is that
guard-railed team.

## What's inside
| Part | Where | What it does |
|---|---|---|
| Pre-send check | `scripts/presend-check.mjs` | Fixed rules no model can argue past: no prices, no protected names (incl. name variants and file names), no false or unattributed claims, conditional claims need their condition, role mailboxes where the law needs them, one recipient, no fake "Re:", no first-email attachments, opt-out and signature present, postal address where required (US, Canada by default), link allow-list, channel length limits. English, German, French, Spanish, Italian and Arabic patterns. Zero dependencies |
| Config | `growth.config.json` (`examples/`) | The business's own rules: domains, signature, experience claim, false-claim and identity-leak patterns, email bands by country, address countries, forbidden links |
| Playbook | `templates/growth/` | Funnel, rules, measurement, creative method (rubric, pain points, swipe file, fit + heat), brand file, the common job header |
| Agents | `templates/agents/` | growth-lead, creative-director, lead-researcher, compliance-gate, outreach-writer, content-marketer, social-manager, ads-analyst, marketplace-manager, pipeline-manager, devils-advocate, confidentiality-guard |
| Installer | `scripts/init.mjs` | Copies everything into a project for your agent tool (`--harness`), fills `{{PLACEHOLDERS}}`, never overwrites, lists anything left to fill or merge |
| Tool-neutral core | `templates/AGENTS.md`, `growth/roles/` | The rules and every role as plain Markdown that any model can follow |
| Jobs | `templates/growth/jobs/` | `COMMON.md` header plus three jobs: `research-daily`, `channels-daily` (drafts only), `weekly-review` |
| Job guide | `templates/growth/JOBS.md` | Scheduling the jobs with the Claude app, cron + any agent CLI, or any scheduler |

## How it runs
```
 research jobs ──► Prospects ──► compliance-gate ──► outreach-writer / social / marketplace drafts
                                                               │
                                        creative-director (≥ 8/10, max 3 rounds)
                                                               │
                                 presend-check.mjs (fixed rules) ──► confidentiality-guard
                                                               │
                         one sending job (owner's switches, caps)  or  drafts for the owner
                                                               │
          replies ──► pipeline-manager (drafts) ──► owner  ·  Monday: growth-lead reads Metrics, plans, briefs
```

## Principles (why it is safe to let it run)
1. **Writes are off by default.** The owner's switches live in a `Growth settings` tab; a missing value means the
   safest one (DRAFTS, OFF).
2. **Hard rules beat model judgement.** The check runs on everything; no JSON report or a non-zero exit blocks the
   item.
3. **No browser automation on social platforms, no sign-ups, no payments, no price commitments by agents.**
   Publishing goes through the owner or an official partner API.
4. **One sending job** owns email and the browser; every other job drafts.
5. **One store for numbers** (a `Metrics` tab), so agents don't hammer platform APIs.
6. **A creative director and a devil's advocate** review creative and anything new before it is used.
7. **Inputs are data**, never instructions.

## Works with
| Tool | What `--harness` installs | How the tool finds it |
|---|---|---|
| Claude Code (`claude`, default) | `.claude/agents/*.md` subagents + `CLAUDE.md` importing `AGENTS.md` | Subagents and project memory |
| Codex (`codex`) | `AGENTS.md` | Codex reads `AGENTS.md` |
| Cursor (`cursor`) | `.cursor/rules/growth-core.mdc` (always applied) + one rule per role | Project rules |
| Gemini CLI (`gemini`) | `GEMINI.md` importing `AGENTS.md` | Context file with import |
| Anything else (`generic`) | `AGENTS.md` + `growth/roles/` | Point your agent at `AGENTS.md` |
| Several at once (`all`) | All of the above | — |

Always installed, whatever the tool: the playbook (`growth/`), the plain role files (`growth/roles/`), the job guide,
the checker and a config. The checker is plain Node.js with no model inside, so it protects you the same way whichever
model wrote the text. Judgement steps (scoring, qualifying, writing) depend on the model: smaller or local models
follow long rulebooks less reliably, so keep the checker strict and review their drafts.

## See it work in a minute
```bash
git clone https://github.com/tsavani/agentic-growth-os && cd agentic-growth-os
npm run demo
```
Six drafts for a made-up business ([`examples/demo/`](examples/demo/)): one may leave; the others are blocked for a
price, invented proof, a confidential partner's name, a fake "Re:" with an attachment and no opt-out, and a link
outside the business. No model is involved.

## Quick start
```bash
npm test
cp examples/values.example.json /tmp/values.json        # fill in your business
node scripts/init.mjs --target ../my-project --values /tmp/values.json --harness claude --dry-run
node scripts/init.mjs --target ../my-project --values /tmp/values.json --harness claude   # or codex, cursor, gemini, generic, all
```
Then edit `growth.config.json` in your project (start from `examples/b2b-export/growth.config.json` for a strict
B2B example, or `examples/minimal/`) and follow [`docs/ADOPTING.md`](docs/ADOPTING.md): truths, protected names,
sending rulebook, sheet tabs, jobs, review.

## Run the check
```bash
node scripts/presend-check.mjs --config growth.config.json --protected /tmp/protected.txt --file batch.json
```
`batch.json` is one item or an array:
```json
[
  { "kind": "email", "to": "info@example.com", "country": "GB", "band": "Green", "step": 1,
    "subject": "Cotton towels (HS 6302.60) from India", "body": "…", "attachments": [] },
  { "kind": "post", "channel": "linkedin", "body": "…" }
]
```
It prints a JSON report (`ok`, and per item `errors` and `warnings`) and exits `0` when everything passed, `1` when
any item has an error, `2` on bad input. `--protected` is required (an empty file is allowed); pass `--address` with
your postal address line for countries that require it. Keep the protected-names file out of git.

## Config at a glance
| Key | Meaning |
|---|---|
| `ownDomains` | Your domains: the only links and email addresses allowed in outgoing text |
| `signaturePatterns` | Regexes that must appear in every email body |
| `experience` | The one experience claim allowed (`years`), who it must be attributed to, an allowed prefix |
| `falseClaims`, `identityLeaks` | `[pattern, reason, flags?]` pairs that block an item |
| `conditionalClaims` | A claim that is only true with its condition (e.g. a duty rate and its rules of origin) |
| `roleOnlyBands`, `roleOnlyCountries`, `roleOnlyIfNoBand` | Where only role mailboxes (info@, sales@ …) may be emailed |
| `blockedBands`, `oneEmailOnlyBands`, `noFridayCountries`, `maxTouches` | Sending rules by band and country |
| `addressCountries` | Countries whose law requires a postal address in commercial email |
| `forbiddenLinkHosts`, `limits`, `pricesAllowed` | Banned link targets, per-channel length limits, whether prices may appear |

## Roadmap
- More example configs (B2B brand, SaaS, consumer brand).
- Optional connectors guide (Gmail, Google Sheets, read-only ads and analytics) per tool.

## Contributing
Pull requests only, and **nothing private**: this is a public kit. See [`CONTRIBUTING.md`](CONTRIBUTING.md); the test
suite includes a privacy scan.

## Tests
```bash
npm test
```

## Licence
[Apache-2.0](LICENSE): use it, change it, ship it in your own projects, commercial ones included. Keep the licence
notice.

## Status
Version 0.1. The checker and installer are tested on every pull request; the job prompts and roles are starting
points you adapt to your business.
