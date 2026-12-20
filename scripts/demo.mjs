#!/usr/bin/env node
// A five-minute demo of the pre-send check on a made-up business (examples/demo/). Six drafts an agent might write;
// one is fine, five break a rule. Prints, for each, whether it may leave and why not.
//   npm run demo
import { readFileSync } from 'node:fs';
import { check } from './presend-check.mjs';

const at = (p) => new URL(`../examples/demo/${p}`, import.meta.url);
const config = JSON.parse(readFileSync(at('growth.config.json'), 'utf8'));
const items = JSON.parse(readFileSync(at('batch.json'), 'utf8'));
const protectedNames = readFileSync(at('protected-names.txt'), 'utf8').split('\n').filter(Boolean);

export function runDemo() {
  return { items, report: check(items, config, { protectedNames }) };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const { report } = runDemo();
  console.log('Pre-send check on six drafts for "Northwind Studio" (a made-up business)\n');
  for (const r of report.results) {
    console.log(`${r.ok ? 'PASS ' : 'BLOCK'}  ${r.id}`);
    for (const e of r.errors) console.log(`         ✗ ${e}`);
    for (const w of r.warnings) console.log(`         ! ${w}`);
  }
  const blocked = report.results.filter((r) => !r.ok).length;
  console.log(`\n${report.results.length - blocked} may leave, ${blocked} blocked. No model is involved: an agent cannot argue past these rules.`);
}
