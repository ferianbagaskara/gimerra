import type { AiSyncMetadata, GimerraDataFile } from '../../types/game';
import { assertJsonSizeWithinLimit } from '../storage/jsonSafety';
import { AI_SYNC_CONTRACT_VERSION, createAiSyncSession } from './promptBuilder';

export const AI_SYNC_PENDING_KEY = 'ai-sync-pending' as const;
export const DIFFERENT_EXPORT = 'This response belongs to a different export. Use the current prompt and JSON.';
export const STALE_LIBRARY = 'Your library changed since export. Reopen the current browser copy if needed, then start a new export.';
export const UNAVAILABLE_EXPORT = 'The pending AI Sync export could not be verified in browser storage. Reopen the current library and start a new export.';

export class AiSyncStateError extends Error {
  constructor(readonly code: 'different-export' | 'stale-library' | 'storage-unavailable') {
    super(code === 'different-export' ? DIFFERENT_EXPORT : code === 'stale-library' ? STALE_LIBRARY : UNAVAILABLE_EXPORT);
    this.name = 'AiSyncStateError';
  }
}

// One app-scoped record, never the export JSON, prompt, title data, responses,
// approvals or working-copy snapshot. The record is not part of library JSON.
export interface PendingAiSyncRecord {
  id: typeof AI_SYNC_PENDING_KEY;
  metadataVersion: 1;
  fingerprint: string;
  session: AiSyncMetadata;
}

export interface ActiveAiSyncExport {
  record: PendingAiSyncRecord;
  canonical: string; // in memory only, for an exact source check
  durable: boolean;
}

// Sort object member names, retain full array order and every validated value,
// including non-exported fields. Key ordering/whitespace alone is not an edit.
export function canonicalAiSyncDocument(data: GimerraDataFile): string {
  return canonicalJson(data);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.entries(item).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
  });
}

export async function fingerprintDocument(canonical: string): Promise<string> {
  try {
    assertJsonSizeWithinLimit(canonical);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    throw new AiSyncStateError('storage-unavailable');
  }
}

function exactKeys(value: unknown, expected: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key));
}
function validString(value: unknown, max = 128): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim();
}

export function isPendingAiSyncRecord(value: unknown): value is PendingAiSyncRecord {
  if (!exactKeys(value, ['id', 'metadataVersion', 'fingerprint', 'session']) ||
      value.id !== AI_SYNC_PENDING_KEY || value.metadataVersion !== 1 ||
      typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint)) return false;
  const session = value.session;
  return exactKeys(session, ['contractVersion', 'datasetId', 'baseRevision', 'exportId', 'sessionId', 'exportedAt']) &&
    session.contractVersion === AI_SYNC_CONTRACT_VERSION && validString(session.datasetId) &&
    Number.isSafeInteger(session.baseRevision) && Number(session.baseRevision) >= 0 &&
    validString(session.exportId) && session.exportId.startsWith('sync_') &&
    validString(session.sessionId) && session.sessionId.startsWith('sess_') &&
    validString(session.exportedAt, 32) && !Number.isNaN(Date.parse(session.exportedAt)) &&
    new Date(session.exportedAt).toISOString() === session.exportedAt;
}

export function matchesDocument(record: PendingAiSyncRecord, data: GimerraDataFile, fingerprint: string): boolean {
  return record.fingerprint === fingerprint && record.session.datasetId === data.datasetId &&
    record.session.baseRevision === data.revision;
}

export function matchesPendingRecord(value: unknown, expected: PendingAiSyncRecord): boolean {
  return isPendingAiSyncRecord(value) && canonicalJson(value) === canonicalJson(expected);
}

export function createPendingRecord(data: GimerraDataFile, fingerprint: string): PendingAiSyncRecord {
  return { id: AI_SYNC_PENDING_KEY, metadataVersion: 1, fingerprint, session: createAiSyncSession(data) };
}

export async function createMemoryExport(data: GimerraDataFile): Promise<ActiveAiSyncExport> {
  const canonical = canonicalAiSyncDocument(data);
  // A blocked digest cannot identify a persisted record. The zero digest
  // sentinel is never persisted or accepted for apply; exact memory source still
  // protects a temporary export during this page.
  let fingerprint: string;
  try { fingerprint = await fingerprintDocument(canonical); }
  catch { fingerprint = '0'.repeat(64); }
  return { record: createPendingRecord(data, fingerprint), canonical, durable: false };
}

export function assertMemorySource(data: GimerraDataFile, pending: ActiveAiSyncExport): void {
  if (canonicalAiSyncDocument(data) !== pending.canonical ||
      pending.record.session.datasetId !== data.datasetId ||
      pending.record.session.baseRevision !== data.revision) throw new AiSyncStateError('stale-library');
}
