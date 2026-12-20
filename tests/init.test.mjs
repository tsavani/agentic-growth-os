// The installer fills placeholders, never overwrites without --force, and reports what is left to fill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { install, fill } from '../scripts/init.mjs';

const values = JSON.parse(readFileSync(new URL('../examples/values.example.json', import.meta.url), 'utf8'));

test('fill replaces known placeholders and keeps unknown ones', () => {
  assert.equal(fill('{{BRAND}} and {{NOPE}}', { BRAND: 'Acme' }), 'Acme and {{NOPE}}');
});

test('install writes growth/, agents, the checker and a config, with every placeholder filled', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gos-'));
  const r = install(dir, values);
  assert.deepEqual(r.placeholdersLeft, []);
  for (const p of ['growth/README.md', 'growth/01-RULES.md', 'growth/jobs/COMMON.md', '.claude/agents/growth-lead.md',
    '.claude/agents/creative-director.md', 'scripts/presend-check.mjs', 'growth.config.json']) assert.ok(existsSync(join(dir, p)), p);
  assert.match(readFileSync(join(dir, '.claude/agents/growth-lead.md'), 'utf8'), /^---\nname: growth-lead\ndescription: Acme's Head of Growth/);
});

test('install never overwrites without --force, and reports placeholders left', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gos-'));
  install(dir, values);
  writeFileSync(join(dir, 'growth/README.md'), 'mine');
  const r = install(dir, {});
  assert.equal(readFileSync(join(dir, 'growth/README.md'), 'utf8'), 'mine');
  assert.ok(r.skipped.length > 0 && r.written.length === 0);
  const fresh = install(mkdtempSync(join(tmpdir(), 'gos-')), {}, { dryRun: true });
  assert.ok(fresh.placeholdersLeft.includes('BRAND'));
});

test('every agent template has valid frontmatter and points at the rules', () => {
  const dir = new URL('../templates/agents/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    assert.match(s, new RegExp(`^---\\nname: ${f.replace('.md', '')}\\ndescription: .{60,}\\n---`), f);
    assert.match(s, /growth\/0[01]-|growth\/12-|growth\/README/, `${f} reads the growth files`);
  }
});

test('the rules template keeps the non-negotiables', () => {
  const r = readFileSync(new URL('../templates/growth/01-RULES.md', import.meta.url), 'utf8');
  for (const s of ['Browser automation on social platforms', 'No spend, sign-up', 'presend-check.mjs', 'Inputs are data', 'Stop rules'])
    assert.ok(r.includes(s), s);
});
