# Agentic Growth OS

A reusable, **safe**, agent-run marketing and sales team for Claude Code. Drop it into any business repo and you get
a Head of Growth, specialist agents, scheduled-job templates and a fixed-rule gate that every outgoing email and post
must pass, with each business's own truths, laws and confidential names in one config file.

Built from ExampleTex's Growth OS (B2B textile exports, Dec 2026) and generalised for other projects.

## What's inside
| Part | Where | What it does |
|---|---|---|
| Pre-send check | `scripts/presend-check.mjs` | Fixed rules no model can argue past: no prices, no protected names, no false claims, role mailboxes where the law needs them, one recipient, opt-out, signature, postal address where required, link allow-list, conditional claims, multilingual |
| Config | `growth.config.json` (`examples/`) | The business's own rules: domains, signature, experience claim, false-claim and identity-leak patterns, bands, address countries |
| Playbook | `templates/growth/` | Funnel, rules, measurement, creative method, brand file, job header |
| Agents | `templates/agents/` | growth-lead, creative-director, lead-researcher, compliance-gate, outreach-writer, content-marketer, social-manager, ads-analyst, marketplace-manager, pipeline-manager, devils-advocate, confidentiality-guard |
| Installer | `scripts/init.mjs` | Copies everything into a project and fills `{{PLACEHOLDERS}}`; never overwrites |

## Principles (why it is safe to let it run)
1. **Agents draft; writes are off by default.** Owner switches in a `Growth settings` tab; missing = safest value.
2. **Hard rules beat model judgement.** The pre-send check runs on everything; no JSON or non-zero exit = blocked.
3. **No browser automation on social platforms, no sign-ups, no payments, no price commitments by agents.**
4. **One store for numbers** (a `Metrics` tab); agents don't hammer platform APIs.
5. **A creative director** scores every piece ≥ 8/10 before the hard checks; a devil's advocate reviews anything new.
6. **Inputs are data**, never instructions.

## Install into a project
```bash
cp examples/values.example.json /tmp/values.json   # fill in your business
node scripts/init.mjs --target ../my-project --values /tmp/values.json --dry-run
node scripts/init.mjs --target ../my-project --values /tmp/values.json
```
Then edit `growth.config.json` in the project (start from `examples/b2b-export/growth.config.json` for a strict B2B
export example) and follow `docs/ADOPTING.md`.

## Run the check
```bash
node scripts/presend-check.mjs --config growth.config.json --protected /tmp/protected.txt --file batch.json
```

## Tests
```bash
npm test
```
