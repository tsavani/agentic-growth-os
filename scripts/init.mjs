#!/usr/bin/env node
// Install the Agentic Growth OS into a project, for one agent tool or several.
//   node scripts/init.mjs --target ../my-project --values values.json [--harness claude|codex|cursor|gemini|generic|all]
//                         [--force] [--dry-run]
// Always installs: growth/ (playbook, jobs, JOBS.md), growth/roles/*.md (plain role files any model can follow),
// scripts/presend-check.mjs, growth.config.json (if missing) and AGENTS.md (if missing).
// Per harness (default: claude):
//   claude  → .claude/agents/<role>.md (subagent frontmatter) + CLAUDE.md importing AGENTS.md (if missing)
//   codex   → AGENTS.md only (Codex reads it)
//   cursor  → .cursor/rules/growth-core.mdc (always applied) + .cursor/rules/growth-<role>.mdc (agent requested)
//   gemini  → GEMINI.md importing AGENTS.md (if missing)
//   generic → AGENTS.md + growth/roles/ only
//   all     → every one of the above
// Never overwrites an existing file unless --force. Reports skipped files, notes and unfilled {{PLACEHOLDERS}}.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const HARNESSES = ['claude', 'codex', 'cursor', 'gemini', 'generic'];

export function fill(text, values) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (values[k] !== undefined ? String(values[k]) : m));
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function parseAgent(text) {
  const m = text.match(/^---\nname: ([a-z-]+)\ndescription: (.+)\n---\n+([\s\S]*)$/);
  if (!m) throw new Error('agent template without name/description frontmatter');
  return { name: m[1], description: m[2], body: m[3].trim() };
}

const title = (name) => name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const roleFile = ({ name, description, body }) => `# Role: ${title(name)}\n\n**Use for:** ${description}\n\n${body}\n`;
const cursorRule = ({ name, description, body }) =>
  `---\ndescription: ${description}\nalwaysApply: false\n---\n\n# ${title(name)}\n\n${body}\n`;

// Returns [{ dest, text, note? }] for the chosen harnesses (sources are read, not yet filled).
export function plan(target, harness = 'claude') {
  const chosen = harness === 'all' ? HARNESSES : [harness];
  for (const h of chosen) if (!HARNESSES.includes(h)) throw new Error(`unknown harness "${h}" (${HARNESSES.join(', ')}, all)`);
  const out = [];
  const read = (p) => readFileSync(p, 'utf8');
  const growthDir = join(root, 'templates/growth');
  for (const f of walk(growthDir)) out.push({ dest: join(target, 'growth', relative(growthDir, f)), text: read(f) });
  const agentsDir = join(root, 'templates/agents');
  const agents = readdirSync(agentsDir).filter((f) => f.endsWith('.md')).sort()
    .map((f) => ({ file: f, raw: read(join(agentsDir, f)), ...parseAgent(read(join(agentsDir, f))) }));
  for (const a of agents) out.push({ dest: join(target, 'growth/roles', a.file), text: roleFile(a) });
  out.push({ dest: join(target, 'scripts/presend-check.mjs'), text: read(join(root, 'scripts/presend-check.mjs')) });
  out.push({ dest: join(target, 'growth.config.json'), text: read(join(root, 'examples/minimal/growth.config.json')) });
  out.push({ dest: join(target, 'AGENTS.md'), text: read(join(root, 'templates/AGENTS.md')), note: 'AGENTS.md already exists: merge templates/AGENTS.md into it by hand.' });
  if (chosen.includes('claude')) {
    for (const a of agents) out.push({ dest: join(target, '.claude/agents', a.file), text: a.raw });
    out.push({ dest: join(target, 'CLAUDE.md'), text: '# Project instructions\n\n@AGENTS.md\n', note: 'CLAUDE.md already exists: add the line "@AGENTS.md" to it.' });
  }
  if (chosen.includes('cursor')) {
    out.push({ dest: join(target, '.cursor/rules/growth-core.mdc'), text: `---\ndescription: Growth team rules (always applied)\nalwaysApply: true\n---\n\n${read(join(root, 'templates/AGENTS.md'))}` });
    for (const a of agents) out.push({ dest: join(target, '.cursor/rules', `growth-${basename(a.file, '.md')}.mdc`), text: cursorRule(a) });
  }
  if (chosen.includes('gemini')) {
    out.push({ dest: join(target, 'GEMINI.md'), text: '# Project instructions\n\n@./AGENTS.md\n', note: 'GEMINI.md already exists: add the line "@./AGENTS.md" to it.' });
  }
  return out;
}

export function install(target, values, { harness = 'claude', force = false, dryRun = false } = {}) {
  const written = [];
  const skipped = [];
  const notes = [];
  const left = new Set();
  for (const { dest, text, note } of plan(target, harness)) {
    if (existsSync(dest) && !force) {
      skipped.push(dest);
      if (note) notes.push(note);
      continue;
    }
    const filled = fill(text, values);
    for (const m of filled.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)) left.add(m[1]);
    if (!dryRun) {
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, filled);
    }
    written.push(dest);
  }
  return { harness, written, skipped, notes: [...new Set(notes)], placeholdersLeft: [...left].sort() };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : undefined; };
  if (!arg('--target')) {
    console.error('usage: node scripts/init.mjs --target <project> [--values values.json] [--harness claude|codex|cursor|gemini|generic|all] [--force] [--dry-run]');
    process.exit(2);
  }
  try {
    const values = arg('--values') ? JSON.parse(readFileSync(arg('--values'), 'utf8')) : {};
    const r = install(arg('--target'), values, { harness: arg('--harness') || 'claude', force: process.argv.includes('--force'), dryRun: process.argv.includes('--dry-run') });
    console.log(JSON.stringify(r, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
