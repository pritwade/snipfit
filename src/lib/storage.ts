// Saved versions and the current draft live in this browser only (localStorage).
// Storage can be full, blocked or cleared, so every call is wrapped and failures are quiet.

export interface Version {
  id: string;
  name: string;
  resume: string;
  jd: string;
  score: number | null;
  savedAt: number;
}

const VERSIONS_KEY = 'snipfit.versions.v1';
const DRAFT_KEY = 'snipfit.draft.v1';

export function loadVersions(): Version[] {
  try {
    const raw = localStorage.getItem(VERSIONS_KEY);
    const list = raw ? (JSON.parse(raw) as Version[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveVersions(list: Version[]): boolean {
  try {
    localStorage.setItem(VERSIONS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): { jd: string; resume: string } {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const d = raw ? JSON.parse(raw) : null;
    return { jd: typeof d?.jd === 'string' ? d.jd : '', resume: typeof d?.resume === 'string' ? d.resume : '' };
  } catch {
    return { jd: '', resume: '' };
  }
}

export function saveDraft(jd: string, resume: string): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ jd, resume }));
  } catch {
    // Not saving the draft is fine; the user still has the text on screen.
  }
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
