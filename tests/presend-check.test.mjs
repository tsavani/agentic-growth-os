// The generic pre-send check, run with the ExampleTex example config (the strictest real rule set) and a minimal one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, checkEmail, checkPost, loadConfig } from '../scripts/presend-check.mjs';

const CFG_PATH = new URL('../examples/b2b-export/growth.config.json', import.meta.url).pathname;
const cfg = loadConfig(CFG_PATH);
const minimal = loadConfig(new URL('../examples/minimal/growth.config.json', import.meta.url).pathname);
const opts = { protectedNames: ['Acmeweave Fabrics Pvt Ltd'] };

const SIG = `Kind regards,
A. Sharma
ExampleTex – a brand of Example Trading
Textile sourcing and export · Mumbai, India
a.sharma@exampletex.example · exampletex.example

If this isn't relevant, reply "no thanks" and we won't write again.`;
const BODY = `Dear Purchasing team,

I found Example Home Ltd on the Heimtextil 2027 exhibitor list. Your range of plain-dyed cotton towels is the reason I am writing.

ExampleTex is a newly registered sourcing and export business in Mumbai, backed by 20+ years in the trade. We supply cotton terry towels (HS 6302.60) and bed linen (HS 6302.31) from India's specialist clusters, with every lot checked before shipment. Since July 2026 goods meeting the India–UK CETA rules of origin enter the UK at 0% duty.

Which qualities are you sourcing for the coming season? The catalogue is at https://exampletex.example/catalogue.pdf.

${SIG}`;
const good = { kind: 'email', to: 'info@example.co.uk', country: 'GB', band: 'Green', step: 1, subject: 'Cotton terry towels (HS 6302.60) from India', body: BODY };
const errs = (o, c = cfg, op = opts) => checkEmail({ ...good, ...o }, c, op).errors.join(' | ');

test('a clean first email passes', () => assert.deepEqual(checkEmail(good, cfg, opts).errors, []));

test('universal and configured blocks', () => {
  for (const [line, re] of [
    ['Our price is USD 2.40 per kg.', /price/], ['From €3.10 a metre.', /price/], ['Preis 4,20 je Meter.', /price/],
    ['Our own factory in Mumbai.', /factory/], ['Unsere eigene Weberei.', /factory/], ['We are OEKO-TEX certified.', /certificate/],
    ['Established 2021.', /founding/], ['ExampleTex has 20+ years in textiles.', /not attributed/], ['30 years of experience.', /experience claim/],
    ['Decades of experience.', /vague/], ['Our German office.', /office/], ['We serve 40+ countries.', /volumes/],
    ['Delivery guaranteed in 30 days.', /guarantee/], ['The leading textile exporter.', /superlative/],
    ['GSTIN 27ABCDE1234F1Z5.', /GSTIN/], ['Call 98250 12345.', /phone/], ['Woven at Plot No. 12, GIDC.', /cluster/],
    ['See acmeweavetex.co.in', /Indian website/], ['Write to owner@acmeweave.com', /outside the business domains/],
    ['Our partner Acmeweave does it.', /protected name/], ['Dear {first_name},', /placeholder/], ['See https://example.com/x', /link outside/],
  ]) assert.match(errs({ body: `${line}\n\n${BODY}` }), re, line);
});

test('no false alarms on ordinary words', () => {
  for (const line of ['Buyers in 28 European countries.', 'Silk for 5 sarees.', 'Lots of 500 metres, 3 audits a year.', 'Todo el surtido.'])
    assert.doesNotMatch(errs({ body: `${line}\n\n${BODY}` }), /price|placeholder/, line);
  assert.deepEqual(checkPost({ channel: 'linkedin', body: "UK imported US$199 M of towels in 2024. ExampleTex is backed by 20+ years in the trade. https://www.gov.uk/x" }, cfg, opts).errors, []);
});

test('conditional claims need their condition', () => {
  assert.match(errs({ body: BODY.replace(/Since July 2026 goods meeting .*0% duty\./, 'All duty-free in the UK.') }), /condition/);
});

test('email mechanics: role mailboxes, bands, touches, Friday, opt-out, signature, address', () => {
  assert.match(errs({ band: 'role-only-once', country: 'DE', to: 'max@example.de' }), /role mailboxes/);
  assert.doesNotMatch(errs({ band: 'role-only-once', country: 'DE', to: 'einkauf@example.de' }), /role mailboxes/);
  assert.match(errs({ country: 'AE', to: 'saleh@example.ae' }), /role mailboxes/);
  assert.match(errs({ country: 'NG', band: '', to: 'ahmed@example.ng' }), /role mailboxes/);
  assert.doesNotMatch(errs({ country: 'FR', band: '', to: 'marie@example.fr' }), /role mailboxes/);
  assert.match(errs({ band: 'role-only-once', country: 'IT', to: 'acquisti@example.it', step: 2 }), /one email only/);
  assert.match(errs({ band: 'Red' }), /no cold email/);
  assert.match(errs({ to: 'a@x.com, b@y.com' }), /exactly one/);
  assert.match(errs({ subject: 'Re: towels' }), /Re:/);
  assert.match(errs({ attachments: ['cat.pdf'] }), /attachments/);
  assert.match(errs({ step: 5 }), /touches/);
  assert.match(errs({ country: 'SA', band: 'role-only', to: 'info@x.sa', sendDate: '2027-01-08' }), /Fridays/);
  assert.match(errs({ body: BODY.replace(/If this isn't relevant.*/, '') }), /opt-out/);
  assert.match(errs({ body: BODY.replace('ExampleTex – a brand of Example Trading', 'ExampleTex') }), /signature/);
  const addr = 'Principal place of business: 1 Test Road';
  assert.match(errs({ country: 'CA' }, cfg, { ...opts, address: addr }), /postal address/);
  assert.match(errs({ body: `${BODY}\n${addr}` }, cfg, { ...opts, address: addr }), /only in emails to US, CA/);
});

test('posts: limits and forbidden links', () => {
  assert.match(checkPost({ channel: 'linkedin', body: 'x'.repeat(3001) }, cfg, opts).errors.join(), /3000/);
  assert.match(checkPost({ channel: 'linkedin', body: 'https://instagram.com/exampletex' }, cfg, opts).errors.join(), /Meta/);
  assert.match(checkPost({ channel: 'tiktok', body: 'hi' }, cfg, opts).errors.join(), /unknown channel/);
});

test('the minimal config keeps the universal rules', () => {
  const body = 'Hello team,\n\nAcme makes widgets. Which do you need this quarter? See https://acme.example/widgets for the range, specifications and lead times for each size we make in our workshop.\n\nAcme · acme.example\nIf this is not relevant, reply "no thanks".';
  assert.deepEqual(checkEmail({ to: 'info@x.com', country: 'GB', subject: 'Widgets', body }, minimal, { protectedNames: [] }).errors, []);
  assert.match(checkEmail({ to: 'info@x.com', country: 'GB', subject: 'Widgets', body: `Only USD 5 each!\n${body}` }, minimal, { protectedNames: [] }).errors.join(), /price/);
});

test('CLI: requires config and protected list; gates through symlinks and spaced paths', () => {
  const src = new URL('../scripts/presend-check.mjs', import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), 'pre send '));
  const copy = join(dir, 'p.mjs');
  writeFileSync(copy, readFileSync(src));
  const link = join(dir, 'l.mjs');
  symlinkSync(copy, link);
  const names = join(dir, 'n.txt');
  writeFileSync(names, '');
  const ok = execFileSync('node', [src, '--config', CFG_PATH, '--protected', names], { input: JSON.stringify([good]) }).toString();
  assert.equal(JSON.parse(ok).ok, true);
  for (const p of [copy, link]) assert.throws(() => execFileSync('node', [p, '--config', CFG_PATH, '--protected', names], { input: JSON.stringify({ ...good, body: 'USD 2 per kg' }), stdio: 'pipe' }), (e) => e.status === 1, p);
  assert.throws(() => execFileSync('node', [src, '--config', CFG_PATH], { input: '[]', stdio: 'pipe' }), (e) => e.status === 2);
  assert.throws(() => execFileSync('node', [src, '--protected', names], { input: '[]', stdio: 'pipe' }), (e) => e.status === 2);
  assert.equal(check([good, good], cfg, opts).results.length, 2);
});
