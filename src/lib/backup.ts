// Backup file: everything saved in this browser, in one file the user keeps.
// Made and read entirely in the browser; nothing is sent anywhere.
import type { Application } from './storage';
import { STATUSES } from './storage';
import type { ResumeStyle } from './style';

export interface Backup {
  app: 'snipfit';
  version: 1;
  exportedAt: string;
  applications: Application[];
  style?: ResumeStyle;
}

export function makeBackup(applications: Application[], style: ResumeStyle | null, now = new Date()): Backup {
  return { app: 'snipfit', version: 1, exportedAt: now.toISOString(), applications, ...(style ? { style } : {}) };
}

export function backupFileName(now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `snipfit-backup-${d}.json`;
}

export interface ImportResult {
  merged: Application[];
  added: number;
  updated: number;
  unchanged: number;
  style?: ResumeStyle;
}

const STATUS_IDS = new Set(STATUSES.map(s => s.id));

// Reads a backup file and merges it with what's already saved.
// New applications are added; for one that exists in both, the more recently updated copy wins. Nothing is deleted.
export function readBackup(text: string, existing: Application[]): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file isn\'t a Snipfit backup. Choose the .json file you downloaded from My applications.');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'snipfit' || !Array.isArray(b.applications)) {
    throw new Error('This file isn\'t a Snipfit backup. Choose the .json file you downloaded from My applications.');
  }
  if (typeof b.version === 'number' && b.version > 1) {
    throw new Error('This backup comes from a newer version of Snipfit. Refresh the page and try again.');
  }

  const incoming = b.applications.map(clean).filter((a): a is Application => a !== null);
  const byId = new Map(existing.map(a => [a.id, a]));
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  for (const a of incoming) {
    const have = byId.get(a.id);
    if (!have) { byId.set(a.id, a); added++; }
    else if (a.updatedAt > have.updatedAt) { byId.set(a.id, a); updated++; }
    else unchanged++;
  }
  const merged = [...byId.values()].sort((x, y) => y.updatedAt - x.updatedAt);
  return { merged, added, updated, unchanged, style: b.style };
}

// Keeps only well-formed applications, filling gaps with safe defaults.
function clean(x: unknown): Application | null {
  if (!x || typeof x !== 'object') return null;
  const a = x as Record<string, unknown>;
  if (typeof a.id !== 'string' || typeof a.resume !== 'string') return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const now = Date.now();
  return {
    id: a.id,
    company: str(a.company),
    position: str(a.position),
    status: STATUS_IDS.has(a.status as never) ? (a.status as Application['status']) : 'not_applied',
    appliedAt: num(a.appliedAt),
    notes: str(a.notes),
    postingUrl: str(a.postingUrl),
    resume: a.resume,
    jd: str(a.jd),
    score: num(a.score),
    startScore: num(a.startScore),
    ...(typeof a.coverLetter === 'string' && a.coverLetter ? { coverLetter: a.coverLetter } : {}),
    createdAt: num(a.createdAt) ?? now,
    updatedAt: num(a.updatedAt) ?? now,
  };
}
