#!/usr/bin/env node
// Agentic Growth OS: pre-send check. A fixed-rule gate every outgoing email and public post must pass before it
// leaves the business. No model involved, so an agent cannot argue past a rule. Business-specific rules live in
// growth.config.json (see examples/); the universal rules are here.
//
// Usage:
//   node scripts/presend-check.mjs --config growth.config.json --protected names.txt --file batch.json [--address addr.txt]
//   cat batch.json | node scripts/presend-check.mjs --config growth.config.json --protected names.txt
// batch.json: one item or an array of items:
//   { "kind": "email", "to": "info@example.com", "country": "GB", "band": "Green", "step": 1,
//     "subject": "...", "body": "...", "attachments": [], "cc": [], "bcc": [] }
//   { "kind": "post", "channel": "linkedin", "body": "..." }
// --protected (required): names that must never appear (suppliers, partners, private people), one per line, from a
//   private source at run time; never committed. An empty file is allowed when the list is really empty.
// --address: the business postal address line required by law in some countries (config.addressCountries).
// Exit: 0 = every item passed · 1 = at least one error · 2 = bad input or config.

import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

// ---------- universal defaults (a config can extend them) ----------
export const DEFAULT_ROLE_LOCAL_PARTS = [
  'info', 'sales', 'sale', 'purchase', 'purchasing', 'procurement', 'buying', 'buyer', 'buyers', 'sourcing',
  'import', 'imports', 'export', 'trade', 'trading', 'orders', 'order', 'office', 'contact', 'contacts', 'contactus',
  'enquiries', 'enquiry', 'inquiries', 'inquiry', 'hello', 'mail', 'admin', 'business', 'commercial', 'service',
  'customerservice', 'support', 'wholesale', 'b2b', 'team', 'general', 'press', 'media', 'partners', 'partnerships',
  'einkauf', 'kontakt', 'vertrieb', 'verkauf', 'bestellung', 'achats', 'achat', 'commande', 'commandes', 'compras',
  'compra', 'ventas', 'pedidos', 'contacto', 'acquisti', 'vendite', 'ordini', 'commerciale', 'contatti', 'comercial',
  'vendas', 'encomendas', 'inkoop', 'verkoop', 'zakupy', 'sprzedaz', 'biuro', 'handel', 'inkop', 'salg', 'myynti',
  'osto', 'hankinta',
];

export const DEFAULT_OPT_OUT = ['no thanks', 'nein danke', 'non merci', 'no gracias', 'no grazie', 'n[ãa]o obrigad[oa]',
  'nee bedankt', 'nie dzi[eę]kuj[eę]', 'nej tack', 'nej tak', 'nei takk', 'ei kiitos', 'unsubscribe', 'لا[،,]?\\s*شكر[اً]'];

export const DEFAULT_LIMITS = {
  email: { minWords: 50, maxWords: 230 },
  linkedin: { maxChars: 3000 }, youtube: { maxChars: 5000 }, pinterest: { maxChars: 500 }, whatsapp: { maxChars: 1024 },
  threads: { maxChars: 500 }, x: { maxChars: 280 }, directory: { maxChars: 5000 }, blog: { maxChars: 40000 },
};

const OFFICIAL_SOURCE = /^https?:\/\/(?:[\w-]+\.)*(?:gov|gov\.uk|gov\.in|nic\.in|europa\.eu|wto\.org|un\.org|intracen\.org|trade\.gov|gc\.ca|gov\.au|bund\.de|gouv\.fr)(?:[/:?#]|$)/i;

const CURRENCY = String.raw`(?:US\$|\$|€|£|₹|\b(?:USD|EUR|GBP|INR|AED|SAR|QAR|OMR|KWD|NGN|KES|GHS|ZAR|MAD|EGP|AUD|CAD|JPY|CNY|CHF|Rs\.?|Euro|euros?|dollars?|dirhams?|riyals?|naira|rupees?)\b|دولار|درهم|ريال|يورو)`;
const PRICE_BEFORE = new RegExp(String.raw`${CURRENCY}\s?\d`, 'i');
const PRICE_AFTER = new RegExp(String.raw`\d[\d.,]*\s?(?:${CURRENCY}|per\s+(?:met(?:re|er)|yard|piece|pc|kg|unit|item)\b)`, 'i');
const PRICE_WORDS = /\b(?:price|prices|pricing|preis|preise|prix|precio|precios|prezzo|prezzi)\s*(?:is|are|of|from|:|ab|à partir|desde|da)\s*\d|السعر\s*[\d٠-٩]|\d[\d.,]*\s*(?:je|pro|par|por|al)\s+(?:Meter|mètre|metro|Stück|pièce|pieza|pezzo|kg)\b/i;
const MARKET_STAT = new RegExp(String.raw`${CURRENCY}\s?\d[\d.,]*\s?(?:M|bn|mn|million|billion|Mio\.?|Mrd\.?|crore|lakh)\b`, 'gi');

const UNIVERSAL_CLAIMS = [
  [/\b(?:leading|largest|biggest|premier|top|best|No\.? ?1|number one)\s+(?:\w+\s+){0,2}(?:supplier|exporter|manufacturer|brand|company|agency|partner|jeweller|retailer)s?\b/i, 'unprovable superlative'],
  [/\btrusted by\b/i, 'claims customers the business cannot show'],
  [/\b(?:we|our)\b[^.!?\n]{0,40}?\b\d[\d,]*\+?\s*(?:clients|customers|buyers|containers|shipments|countries|brands|orders)\b/i, 'claims customers, volumes or reach (needs proof)'],
  [/\bguarantee[ds]?\b[^.!?\n]{0,40}\b(?:delivery|duty|quality|price|results?|returns?)\b|\b(?:delivery|duty|quality|price|results?|returns?)\b[^.!?\n]{0,40}\bguarantee[ds]?\b/i, 'guarantee (a commitment only the owner makes)'],
];

const SPAMMY = [/\bact now\b/i, /\burgent\b/i, /\b100 ?%/, /\bbest price\b/i, /\bcheapest\b/i,
  /(?<!(?:duty|tariff|quota|carbon|plastic|azo|lead|nickel|conflict|cruelty)[- ])\bfree\b/i, /!!+/, /\bclick here\b/i];

// ---------- config ----------
export function loadConfig(input) {
  const raw = typeof input === 'string' ? JSON.parse(readFileSync(input, 'utf8')) : input || {};
  const re = (list = []) => list.map((x) => (Array.isArray(x) ? [new RegExp(x[0], x[2] || 'i'), x[1]] : new RegExp(x, 'i')));
  return {
    brandName: raw.brandName || '',
    signaturePatterns: re(raw.signaturePatterns || []),
    ownDomains: raw.ownDomains || [],
    allowOfficialSourcesInPosts: raw.allowOfficialSourcesInPosts !== false,
    experience: raw.experience || null, // { years: "25", attributedBy: ["founders?"], allowedPrefix: "backed by" }
    roleLocalParts: [...DEFAULT_ROLE_LOCAL_PARTS, ...(raw.extraRoleLocalParts || [])],
    roleOnlyBands: raw.roleOnlyBands || [],
    roleOnlyCountries: raw.roleOnlyCountries || [],
    roleOnlyIfNoBand: raw.roleOnlyIfNoBand || [],
    blockedBands: raw.blockedBands || ['Red', 'Blocked', 'Restricted'],
    oneEmailOnlyBands: raw.oneEmailOnlyBands || [],
    noFridayCountries: raw.noFridayCountries || [],
    addressCountries: raw.addressCountries || ['US', 'CA'],
    maxTouches: raw.maxTouches || 4,
    optOut: [...DEFAULT_OPT_OUT, ...(raw.extraOptOut || [])].map((p) => new RegExp(p, 'i')),
    falseClaims: re(raw.falseClaims || []),
    identityLeaks: re(raw.identityLeaks || []),
    conditionalClaims: (raw.conditionalClaims || []).map((c) => ({ claim: new RegExp(c.claim, 'i'), condition: new RegExp(c.condition, 'i'), why: c.why })),
    protectedNameSuffixes: raw.protectedNameSuffixes ? new RegExp(`\\s+(?:${raw.protectedNameSuffixes.join('|')})\\.?$`, 'i') : null,
    forbiddenLinkHosts: re(raw.forbiddenLinkHosts || []),
    limits: { ...DEFAULT_LIMITS, ...(raw.limits || {}) },
    pricesAllowed: raw.pricesAllowed === true,
  };
}

const words = (s) => (s.trim().match(/\S+/g) || []).length;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function experienceErrors(text, exp) {
  if (!exp) return [];
  const out = [];
  const units = '(?:years?|Jahre|ans|años|anni|anos|jaar|lat)';
  const any = new RegExp(String.raw`\b(\d{1,3})\s*\+?\s*${units}(?:'|’)?\s*(?:of\s+)?(?:experience|expertise|in\b|Erfahrung|d['’]exp|de experiencia|di esperienza)`, 'gi');
  let m;
  while ((m = any.exec(text))) if (m[1] !== String(exp.years)) out.push(`experience claim other than "${exp.years}+ years": ${m[0]}`);
  const own = new RegExp(String.raw`\b${exp.years}\s*\+?\s*${units}\b`, 'gi');
  const attributed = new RegExp((exp.attributedBy || ['founders?']).join('|'), 'i');
  const prefix = exp.allowedPrefix ? new RegExp(`${exp.allowedPrefix}\\s*$`, 'i') : null;
  while ((m = own.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 80), m.index);
    const after = text.slice(m.index, m.index + 80);
    if (!(prefix && prefix.test(before)) && !attributed.test(before + after)) out.push(`"${m[0]}" not attributed (${(exp.attributedBy || ['founders']).join('/')})`);
  }
  if (/\b(?:decades|two decades|zwei Jahrzehnte|des décennies)\b|\d+\s*-?\s*jährige[nr]?\s+Erfahrung|خبرة\s*[\d٠-٩]+/i.test(text)) out.push('vague experience claim');
  return out;
}

function nameForms(list, suffixes) {
  return list.flatMap((name) => {
    let n = name.trim();
    const forms = [n];
    while (suffixes && suffixes.test(n)) { n = n.replace(suffixes, '').trim(); forms.push(n); }
    return forms.filter((f) => f.length >= 4);
  });
}

function commonChecks(item, text, cfg, opts, errors, warnings) {
  const isEmail = (item.kind || (item.to ? 'email' : 'post')) === 'email';
  if (/\{\{?[^}\n]{1,60}\}\}?|\[(?:NAME|COMPANY|HOOK|TODO|X+)\]|\bTODO\b/.test(text) || /lorem ipsum/i.test(text)) errors.push('unfilled placeholder or TODO');
  if (!cfg.pricesAllowed) {
    const noStats = text.replace(MARKET_STAT, ' ');
    if (PRICE_BEFORE.test(noStats) || PRICE_AFTER.test(noStats) || PRICE_WORDS.test(noStats)) errors.push('contains a price (prices go to the owner)');
  }
  for (const [re, why] of [...UNIVERSAL_CLAIMS, ...cfg.falseClaims]) if (re.test(text)) errors.push(`false claim: ${why}`);
  errors.push(...experienceErrors(text, cfg.experience));
  for (const c of cfg.conditionalClaims) if (c.claim.test(text) && !c.condition.test(text)) errors.push(c.why);

  const hay = `${text}\n${(item.attachments || []).join('\n')}`;
  for (const n of new Set(nameForms(opts.protectedNames || [], cfg.protectedNameSuffixes))) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escape(n)}(?:[^\\p{L}\\p{N}]|$)`, 'iu');
    if (re.test(hay)) errors.push(`names a protected name: "${n}"`);
  }
  const ownHost = (u) => cfg.ownDomains.some((d) => new RegExp(`^https?://(?:[\\w-]+\\.)*${escape(d)}(?:[/:?#]|$)`, 'i').test(u));
  const scrubbed = text.replace(/https?:\/\/\S+/gi, (u) => (ownHost(u) || OFFICIAL_SOURCE.test(u) ? ' ' : u));
  for (const [re, why] of cfg.identityLeaks) if (re.test(scrubbed)) errors.push(why);
  const ownEmail = (e) => cfg.ownDomains.some((d) => e.toLowerCase().endsWith(`@${d.toLowerCase()}`));
  const foreign = (text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).filter((e) => !ownEmail(e));
  if (foreign.length) errors.push(`email address outside the business domains in the text: ${foreign.join(', ')}`);
  for (const re of SPAMMY) if (re.test(text)) warnings.push(`spam-trigger wording: ${re}`);
  for (const l of text.match(/https?:\/\/[^\s)>"']+/gi) || []) {
    const banned = cfg.forbiddenLinkHosts.find(([re]) => re.test(l));
    if (banned) errors.push(`forbidden link (${banned[1]}): ${l}`);
    else if (!ownHost(l) && !(!isEmail && cfg.allowOfficialSourcesInPosts && OFFICIAL_SOURCE.test(l))) errors.push(`link outside the business domains${isEmail ? '' : ' and official sources'}: ${l}`);
  }
}

export function roleOnly(cfg, band, country) {
  if (cfg.roleOnlyBands.includes(band) || cfg.roleOnlyCountries.includes(country)) return true;
  return !band && cfg.roleOnlyIfNoBand.includes(country);
}

export function checkEmail(item, cfgIn, opts = {}) {
  const cfg = cfgIn && cfgIn.optOut ? cfgIn : loadConfig(cfgIn);
  const errors = [];
  const warnings = [];
  const subject = String(item.subject || '');
  const body = String(item.body || '');
  const to = String(item.to || '').trim();
  const step = Number(item.step || 1);
  const country = String(item.country || '').toUpperCase();
  const band = String(item.band || '');

  if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(to)) errors.push('`to` must be exactly one email address');
  if ((item.cc && item.cc.length) || (item.bcc && item.bcc.length)) errors.push('no cc or bcc for prospects: one recipient per email');
  if (!subject) errors.push('missing subject');
  if (/^\s*(?:re|aw|fw|fwd|wg|tr)\s*:/i.test(subject) && step === 1) errors.push('fake "Re:"/"Fwd:" subject on a first email');
  if (subject.length > 90) warnings.push('subject longer than 90 characters');
  if (step === 1 && item.attachments && item.attachments.length) errors.push('no attachments in a first email');
  if (step > cfg.maxTouches) errors.push(`more than ${cfg.maxTouches} touches`);
  if (cfg.blockedBands.includes(band)) errors.push(`band ${band}: no cold email to this country`);
  const local = to.split('@')[0].toLowerCase().replace(/[._-]/g, '');
  const isRole = cfg.roleLocalParts.some((r) => local === r || local === `${r}s` || (local.startsWith(r) && /^(?:[a-z]{2,3}|intl|global)$/.test(local.slice(r.length))));
  if (roleOnly(cfg, band, country) && !isRole) errors.push(`band ${band || country} allows company role mailboxes only (info@, sales@, einkauf@ …), not ${to}`);
  if (cfg.oneEmailOnlyBands.includes(band) && step > 1) errors.push(`${band} countries get one email only, no follow-ups`);
  if (cfg.noFridayCountries.includes(country) && item.sendDate) {
    const d = new Date(item.sendDate);
    if (!Number.isNaN(d.getTime()) && d.getUTCDay() === 5) errors.push(`no sends to ${country} on Fridays`);
  }
  commonChecks({ ...item, kind: 'email' }, `${subject}\n${body}`, cfg, opts, errors, warnings);
  if (!cfg.optOut.some((re) => re.test(body))) errors.push('missing the opt-out line');
  for (const re of cfg.signaturePatterns) if (!re.test(body)) errors.push(`signature incomplete: missing ${re}`);
  const address = (opts.address || '').trim();
  if (cfg.addressCountries.includes(country)) {
    if (!address) errors.push(`${country} email: pass --address (postal address required by law there)`);
    else if (!body.includes(address)) errors.push(`${country} email: the postal address line is missing`);
  } else if (address && body.includes(address)) {
    errors.push(`the postal address goes only in emails to ${cfg.addressCountries.join(', ')}`);
  }
  const n = words(body);
  if (step === 1 && n > cfg.limits.email.maxWords) errors.push(`first email has ${n} words (max ${cfg.limits.email.maxWords})`);
  if (n < cfg.limits.email.minWords) warnings.push(`only ${n} words`);
  return { errors, warnings };
}

export function checkPost(item, cfgIn, opts = {}) {
  const cfg = cfgIn && cfgIn.optOut ? cfgIn : loadConfig(cfgIn);
  const errors = [];
  const warnings = [];
  const body = String(item.body || '');
  const channel = String(item.channel || '').toLowerCase();
  if (!cfg.limits[channel] || channel === 'email') errors.push(`unknown channel "${item.channel}" (${Object.keys(cfg.limits).filter((k) => k !== 'email').join(', ')})`);
  else if (cfg.limits[channel].maxChars && body.length > cfg.limits[channel].maxChars) errors.push(`${body.length} characters; ${channel} allows ${cfg.limits[channel].maxChars}`);
  commonChecks({ ...item, kind: 'post' }, body, cfg, opts, errors, warnings);
  return { errors, warnings };
}

export function check(items, cfgIn, opts = {}) {
  const cfg = cfgIn && cfgIn.optOut ? cfgIn : loadConfig(cfgIn);
  const list = Array.isArray(items) ? items : [items];
  const results = list.map((item, i) => {
    const kind = item.kind || (item.to ? 'email' : 'post');
    const r = kind === 'email' ? checkEmail(item, cfg, opts) : checkPost(item, cfg, opts);
    return { index: i, id: item.id || item.to || item.channel || String(i), kind, ok: r.errors.length === 0, ...r };
  });
  return { ok: results.every((r) => r.ok), results };
}

// ---------- CLI ----------
const isMain = (() => {
  try {
    return process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; };
  const fail = (msg) => { console.error(msg); process.exit(2); };
  if (!arg('--config')) fail('missing --config <growth.config.json>');
  if (!arg('--protected')) fail('missing --protected <file> (protected names, one per line; empty file if none)');
  let cfg;
  try { cfg = loadConfig(arg('--config')); } catch (e) { fail(`bad config: ${e.message}`); }
  let items;
  try { items = JSON.parse(arg('--file') ? readFileSync(arg('--file'), 'utf8') : readFileSync(0, 'utf8')); } catch (e) { fail(`bad input: ${e.message}`); }
  const protectedNames = readFileSync(arg('--protected'), 'utf8').split('\n').filter(Boolean);
  const address = arg('--address') ? readFileSync(arg('--address'), 'utf8').trim() : '';
  const report = check(items, cfg, { protectedNames, address });
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}
