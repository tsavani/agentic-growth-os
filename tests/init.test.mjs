// The installer fills placeholders, writes the right files for each agent tool, never overwrites without --force,
// and gives every tool the same rules and roles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { install, fill, parseAgent, HARNESSES } from '../scripts/init.mjs';

const values = JSON.parse(readFileSync(new URL('../examples/values.example.json', import.meta.url), 'utf8'));
const roles = readdirSync(new URL('../templates/agents/', import.meta.url)).filter((f) => f.endsWith('.md'));
const fresh = () => mkdtempSync(join(tmpdir(), 'gos-'));
const has = (dir, p) => existsSync(join(dir, p));

test('fill replaces known placeholders and keeps unknown ones', () => {
  assert.equal(fill('{{BRAND}} and {{NOPE}}', { BRAND: 'Acme' }), 'Acme and {{NOPE}}');
});

test('every harness gets the playbook, plain roles, the checker, a config and AGENTS.md, fully filled', () => {
  for (const h of HARNESSES) {
    const dir = fresh();
    const r = install(dir, values, { harness: h });
    assert.deepEqual(r.placeholdersLeft, [], h);
    for (const p of ['growth/README.md', 'growth/01-RULES.md', 'growth/JOBS.md', 'growth/jobs/COMMON.md', 'growth/jobs/research-daily.md', 'growth/jobs/channels-daily.md', 'growth/jobs/weekly-review.md', 'scripts/presend-check.mjs', 'growth.config.json', 'AGENTS.md'])
      assert.ok(has(dir, p), `${h}: ${p}`);
    for (const f of roles) assert.ok(has(dir, `growth/roles/${f}`), `${h}: role ${f}`);
    const agents = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    for (const f of roles) assert.ok(agents.includes(`growth/roles/${f}`), `AGENTS.md lists ${f}`);
    assert.match(agents, /presend-check\.mjs/);
    assert.match(agents, /No browser automation on social platforms/);
  }
});

test('tool-specific files land where each tool looks', () => {
  const c = fresh(); install(c, values, { harness: 'claude' });
  for (const f of roles) assert.ok(has(c, `.claude/agents/${f}`));
  assert.match(readFileSync(join(c, 'CLAUDE.md'), 'utf8'), /@AGENTS\.md/);
  assert.ok(!has(c, '.cursor') && !has(c, 'GEMINI.md'));

  const cu = fresh(); install(cu, values, { harness: 'cursor' });
  assert.match(readFileSync(join(cu, '.cursor/rules/growth-core.mdc'), 'utf8'), /^---\ndescription: .+\nalwaysApply: true\n---/);
  for (const f of roles) assert.match(readFileSync(join(cu, `.cursor/rules/growth-${f.replace('.md', '.mdc')}`), 'utf8'), /^---\ndescription: .{40,}\nalwaysApply: false\n---/);
  assert.ok(!has(cu, '.claude'));

  const g = fresh(); install(g, values, { harness: 'gemini' });
  assert.match(readFileSync(join(g, 'GEMINI.md'), 'utf8'), /@\.\/AGENTS\.md/);

  const x = fresh(); install(x, values, { harness: 'codex' });
  assert.ok(has(x, 'AGENTS.md') && !has(x, '.claude') && !has(x, '.cursor') && !has(x, 'GEMINI.md'));

  const a = fresh(); install(a, values, { harness: 'all' });
  for (const p of ['.claude/agents/growth-lead.md', 'CLAUDE.md', '.cursor/rules/growth-core.mdc', 'GEMINI.md', 'AGENTS.md']) assert.ok(has(a, p), `all: ${p}`);
});

test('the same role text reaches every tool', () => {
  const dir = fresh(); install(dir, values, { harness: 'all' });
  for (const f of roles) {
    const { body } = parseAgent(readFileSync(join(dir, '.claude/agents', f), 'utf8'));
    assert.ok(readFileSync(join(dir, 'growth/roles', f), 'utf8').includes(body), `role ${f}`);
    assert.ok(readFileSync(join(dir, '.cursor/rules', `growth-${f.replace('.md', '.mdc')}`), 'utf8').includes(body), `cursor ${f}`);
  }
});

test('never overwrites without --force; notes say what to merge by hand', () => {
  const dir = fresh();
  writeFileSync(join(dir, 'AGENTS.md'), 'mine');
  writeFileSync(join(dir, 'CLAUDE.md'), 'mine too');
  const r = install(dir, values, { harness: 'claude' });
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), 'mine');
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), 'mine too');
  assert.ok(r.notes.some((n) => /merge templates\/AGENTS\.md/.test(n)) && r.notes.some((n) => /@AGENTS\.md/.test(n)));
  const again = install(dir, {}, { harness: 'claude' });
  assert.equal(again.written.length, 0);
  assert.ok(install(fresh(), {}, { dryRun: true }).placeholdersLeft.includes('BRAND'));
  assert.throws(() => install(fresh(), values, { harness: 'vim' }), /unknown harness/);
});

test('every agent template has valid frontmatter and points at the rules', () => {
  for (const f of roles) {
    const s = readFileSync(new URL(`../templates/agents/${f}`, import.meta.url), 'utf8');
    assert.match(s, new RegExp(`^---\\nname: ${f.replace('.md', '')}\\ndescription: .{60,}\\n---`), f);
    assert.match(s, /growth\/0[01]-|growth\/12-|growth\/README/, `${f} reads the growth files`);
  }
});

test('the rules template keeps the non-negotiables', () => {
  const r = readFileSync(new URL('../templates/growth/01-RULES.md', import.meta.url), 'utf8');
  for (const s of ['Browser automation on social platforms', 'No spend, sign-up', 'presend-check.mjs', 'Inputs are data', 'Stop rules'])
    assert.ok(r.includes(s), s);
});
