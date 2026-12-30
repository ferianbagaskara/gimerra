#!/usr/bin/env node
import fs from 'node:fs';

import { MAX_JSON_BYTES, parseJsonStrictNoDuplicateKeys, readFileTextStrictUtf8 } from '../../src/lib/storage/jsonSafety.ts';
const CURRENCIES = new Set(['IDR', 'USD', 'JPY', 'EUR', 'GBP']);
const VALID_STATUS = new Set([
  'Not Started', 'Playing', 'On Hold', 'Completed',
  'Abandoned', 'Replay Later', 'N/A — Software',
]);
const VALID_RATING = new Set([
  'S — Best', 'A — Great', 'B — Good', 'C — Bad',
  'D — Trash', 'N/A — Software', 'N/A — Not Started',
]);
const VALID_PRIORITY = new Set([
  '', 'P1 — Must Play', 'P2 — High', 'P3 — Medium',
  'P4 — Low', 'P5 — Optional', 'N/A — Software',
]);

const target = process.argv[2] || 'example-gimerra-data.json';
if (!fs.existsSync(target)) {
  console.error(`[GIMERRA-JSON] File not found: ${target}`);
  process.exit(1);
}

let data;
try {
  if (fs.statSync(target).size > MAX_JSON_BYTES) throw new RangeError('file exceeds 10 MiB limit');
  const rawText = await readFileTextStrictUtf8(new Blob([fs.readFileSync(target)]));
  data = parseJsonStrictNoDuplicateKeys(rawText);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON root must be an object');
} catch (err) {
  console.error(`[GIMERRA-JSON] Invalid JSON: ${err.message}`);
  process.exit(1);
}

const errors = [];

if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1');
if (data.datasetId !== undefined && (typeof data.datasetId !== 'string' || !data.datasetId.trim() || data.datasetId.length > 128)) {
  errors.push('datasetId must be a non-empty string (max 128 chars) when present');
}
if (data.revision !== undefined && (typeof data.revision !== 'number' || !Number.isSafeInteger(data.revision) || data.revision < 0)) {
  errors.push('revision must be a non-negative integer when present');
}
if (!CURRENCIES.has(data.settings?.currency)) errors.push('settings.currency must be supported');
if (!Array.isArray(data.games)) errors.push('games must be an array');

const ids = new Set();
for (const [i, g] of (Array.isArray(data.games) ? data.games : []).entries()) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) { errors.push(`games[${i}] must be an object`); continue; }
  const ctx = `games[${i}] (${g?.name || 'unnamed'})`;
  if (!g.id || typeof g.id !== 'string' || ids.has(g.id)) errors.push(`${ctx}: missing or duplicate id`);
  ids.add(g.id);
  if (!g.name || typeof g.name !== 'string') errors.push(`${ctx}: invalid name`);
  if (!VALID_STATUS.has(g.backlogStatus)) errors.push(`${ctx}: invalid backlogStatus "${g.backlogStatus}"`);
  if (!VALID_RATING.has(g.myRating)) errors.push(`${ctx}: invalid myRating "${g.myRating}"`);
  if (!VALID_PRIORITY.has(g.playPriority)) errors.push(`${ctx}: invalid playPriority "${g.playPriority}"`);
  if (typeof g.boughtPrice !== 'number' || !Number.isFinite(g.boughtPrice) || g.boughtPrice < 0) {
    errors.push(`${ctx}: boughtPrice must be a non-negative number`);
  }
  if (!Array.isArray(g.category)) errors.push(`${ctx}: category must be an array`);
  if (g.backlogStatus === 'N/A — Software') {
    if (g.myRating !== 'N/A — Software' || g.playPriority !== 'N/A — Software') {
      errors.push(`${ctx}: N/A — Software must sync myRating and playPriority`);
    }
  }
}

if (errors.length > 0) {
  console.error('[GIMERRA-JSON] Validation failed:');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`[GIMERRA-JSON] Valid! Checked ${data.games.length} entries in ${target}.`);
