// The demo stays honest: the good draft passes and each bad draft is blocked for the rule it is named after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDemo } from '../scripts/demo.mjs';

test('demo: one draft passes, five are blocked for the right reason', () => {
  const { report } = runDemo();
  const [good, price, proof, leak, sloppy, post] = report.results;
  assert.equal(good.ok, true, JSON.stringify(good.errors));
  assert.ok(price.errors.some((e) => /price/.test(e)));
  assert.ok(proof.errors.some((e) => /superlative/.test(e)) && proof.errors.some((e) => /ISO 9001/.test(e)));
  assert.ok(leak.errors.some((e) => /protected name/.test(e)));
  for (const re of [/Re:/, /attachments/, /role mailboxes/, /opt-out/]) assert.ok(sloppy.errors.some((e) => re.test(e)), String(re));
  assert.ok(post.errors.some((e) => /link outside/.test(e)));
  assert.equal(report.ok, false);
});
