import { guessCompany } from './tailor';

// Saved applications and the current draft live in this browser only (localStorage).
// Storage can be full, blocked or cleared, so every call is wrapped and failures are quiet.

export type Status = 'not_applied' | 'applied' | 'interview' | 'offer' | 'rejected' | 'no_response';

export const STATUSES: { id: Status; label: string }[] = [
  { id: 'not_applied', label: 'Not applied yet' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interviewing' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'no_response', label: 'No response' },
];

export const statusLabel = (s: Status) => STATUSES.find(x => x.id === s)?.label ?? s;

// One job you tailored your resume for.
export interface Application {
  id: string;
  company: string;
  position: string;
  status: Status;
  appliedAt: number | null; // when you applied
  notes: string;
  postingUrl: string;
  resume: string; // the tailored resume for this job
  jd: string;
  score: number | null;
  startScore: number | null; // match before tailoring, for the "52% → 81%" view
  coverLetter?: string; // the cover letter for this job, if one was written
  createdAt: number;
  updatedAt: number;
}

export const appTitle = (a: Pick<Application, 'company' | 'position'>) =>
  [a.position, a.company].filter(Boolean).join(' at ') || 'Untitled job';

const APPS_KEY = 'snipfit.applications.v1';
const OLD_VERSIONS_KEY = 'snipfit.versions.v1';
const DRAFT_KEY = 'snipfit.draft.v1';

export function loadApplications(): Application[] {
  try {
    const raw = localStorage.getItem(APPS_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    }
    // First run after the update: bring over versions saved before applications existed.
    const old = JSON.parse(localStorage.getItem(OLD_VERSIONS_KEY) ?? '[]');
    if (!Array.isArray(old) || !old.length) return [];
    const moved = old.map(migrateVersion);
    saveApplications(moved);
    return moved;
  } catch {
    return [];
  }
}

export function migrateVersion(v: { id: string; name?: string; resume: string; jd: string; score: number | null; savedAt: number }): Application {
  return {
    id: v.id,
    company: guessCompany(v.jd ?? ''),
    position: v.name ?? '',
    status: 'not_applied',
    appliedAt: null,
    notes: '',
    postingUrl: '',
    resume: v.resume,
    jd: v.jd,
    score: v.score,
    startScore: null,
    createdAt: v.savedAt,
    updatedAt: v.savedAt,
  };
}

export function saveApplications(list: Application[]): boolean {
  try {
    localStorage.setItem(APPS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): { jd: string; resume: string; letter: string } {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const d = raw ? JSON.parse(raw) : null;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    return { jd: str(d?.jd), resume: str(d?.resume), letter: str(d?.letter) };
  } catch {
    return { jd: '', resume: '', letter: '' };
  }
}

export function saveDraft(jd: string, resume: string, letter = ''): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ jd, resume, letter }));
  } catch {
    // Not saving the draft is fine; the user still has the text on screen.
  }
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Applied more than `days` ago and still waiting: time to follow up.
export function needsFollowUp(a: Application, now = Date.now(), days = 10): number | null {
  if (a.status !== 'applied' || a.appliedAt === null) return null;
  const waited = Math.floor((now - a.appliedAt) / 86_400_000);
  return waited >= days ? waited : null;
}

// Removes everything Snipfit keeps in this browser (all keys start with "snipfit.").
export function deleteAllData(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('snipfit.')) localStorage.removeItem(k);
  } catch {
    // Storage may be blocked; nothing to delete then.
  }
}
