// Public-repo guard: nothing private may be committed. Runs on every PR.
// 1. Generic patterns: real email addresses, home-directory paths, Google Sheet/Doc IDs, API keys and tokens,
//    international phone numbers, IBAN-like and card-like numbers.
// 2. A local word list (`.private-denylist`, one word or phrase per line, git-ignored, never committed): names of the
//    businesses, people, places and accounts that use this kit privately. CI has no list; maintainers run it locally.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root }).toString()
  .split('\n').filter((f) => f && !/\.(png|jpg|jpeg|gif|webp|pdf|ico)$/i.test(f));
const text = (f) => { try { return readFileSync(new URL(f, root), 'utf8'); } catch { return ''; } };

// Reserved or obviously fictional domains the examples may use.
const SAFE_EMAIL = /@(?:[\w-]+\.)*(?:example(?:\.[a-z.]+)?|test|invalid|localhost|x\.com|y\.com|x\.sa|acmeweave\.com)$/i;

const PATTERNS = [
  [/\/(?:Users|home)\/[A-Za-z0-9._-]+\//, 'a home-directory path'],
  [/\b1[A-Za-z0-9_-]{40,}\b/, 'a Google Sheet or Doc ID'],
  [/\b(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|xox[bp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})/, 'an API key or token'],
  [/\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/, 'an international phone number'],
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/, 'an IBAN-like number'],
  [/\b(?:\d{4}[\s-]){3}\d{4}\b/, 'a card-like number'],
];

test('no real email addresses, paths, IDs, keys, phone or bank numbers in the repo', () => {
  const found = [];
  for (const f of files) {
    const s = text(f);
    for (const e of s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) || []) {
      if (/\.(?:md|mdc|mjs|js|json|txt|ya?ml|toml)$/i.test(e)) continue; // file names such as @AGENTS.md
      if (!SAFE_EMAIL.test(e)) found.push(`${f}: email ${e}`);
    }
    for (const [re, why] of PATTERNS) { const m = s.match(re); if (m) found.push(`${f}: ${why} (${m[0]})`); }
  }
  assert.deepEqual(found, []);
});

test('no word from the local private list (skipped when the list is absent, e.g. in CI)', (t) => {
  const list = new URL('.private-denylist', root);
  if (!existsSync(list)) return t.skip('no .private-denylist on this machine');
  const words = readFileSync(list, 'utf8').split('\n').map((w) => w.trim()).filter((w) => w && !w.startsWith('#'));
  const found = [];
  for (const f of files.filter((x) => x !== '.private-denylist')) {
    const s = text(f).toLowerCase();
    for (const w of words) if (s.includes(w.toLowerCase())) found.push(`${f}: "${w}"`);
  }
  assert.deepEqual(found, [], 'private words found (see .private-denylist)');
});

test('.private-denylist itself is git-ignored', () => {
  assert.match(readFileSync(new URL('.gitignore', root), 'utf8'), /^\.private-denylist$/m);
});
