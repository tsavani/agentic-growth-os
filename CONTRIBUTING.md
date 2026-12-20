# Contributing

This repository is a **public, plug-and-play kit**. Anyone can install it into their own project. Changes are welcome
through pull requests.

## Two rules
1. **Every change goes through a pull request.** `master` is protected: no direct pushes, CI must pass.
2. **Nothing private, ever.** No real business, brand, person, customer, supplier, email address, phone number,
   postal address, registration or tax number, sheet or document ID, local path, API key, price, or anything that
   hints at a real deployment. Use made-up names and reserved domains (`example.com`, `*.example`). Business-specific
   rules belong in each user's own `growth.config.json` and private repo, not here.

## Before you open a PR
- `npm test` passes. It includes `tests/no-private-data.test.mjs`, which scans every file for emails, home paths,
  document IDs, keys, phone and bank numbers.
- Maintainers also keep a local, git-ignored `.private-denylist` (one word per line: their own business names, people
  and places). The same test checks it when present. Never commit that file.
- New rules in `presend-check.mjs` come with tests; new templates keep the non-negotiables in `templates/growth/01-RULES.md`.
