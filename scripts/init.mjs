#!/usr/bin/env node
// Install the Agentic Growth OS into a project.
//   node scripts/init.mjs --target ../my-project --values values.json [--force] [--dry-run]
// Copies templates/growth → <target>/growth, templates/agents → <target>/.claude/agents, scripts/presend-check.mjs →
// <target>/scripts/, and examples/minimal/growth.config.json → <target>/growth.config.json (if missing), filling
// {{PLACEHOLDERS}} from values.json. Never overwrites an existing file unless --force. Lists every placeholder left.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function fill(text, values) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (values[k] !== undefined ? String(values[k]) : m));
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function plan(target) {
  const out = [];
  for (const f of walk(join(root, 'templates/growth'))) out.push([f, join(target, 'growth', relative(join(root, 'templates/growth'), f))]);
  for (const f of walk(join(root, 'templates/agents'))) out.push([f, join(target, '.claude/agents', relative(join(root, 'templates/agents'), f))]);
  out.push([join(root, 'scripts/presend-check.mjs'), join(target, 'scripts/presend-check.mjs')]);
  out.push([join(root, 'examples/minimal/growth.config.json'), join(target, 'growth.config.json')]);
  return out;
}

export function install(target, values, { force = false, dryRun = false } = {}) {
  const written = [];
  const skipped = [];
  const left = new Set();
  for (const [src, dest] of plan(target)) {
    if (existsSync(dest) && !force) { skipped.push(dest); continue; }
    const text = fill(readFileSync(src, 'utf8'), values);
    for (const m of text.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)) left.add(m[1]);
    if (!dryRun) {
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, text);
    }
    written.push(dest);
  }
  return { written, skipped, placeholdersLeft: [...left].sort() };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : undefined; };
  if (!arg('--target')) { console.error('usage: node scripts/init.mjs --target <project> [--values values.json] [--force] [--dry-run]'); process.exit(2); }
  const values = arg('--values') ? JSON.parse(readFileSync(arg('--values'), 'utf8')) : {};
  const r = install(arg('--target'), values, { force: process.argv.includes('--force'), dryRun: process.argv.includes('--dry-run') });
  console.log(JSON.stringify(r, null, 2));
}
