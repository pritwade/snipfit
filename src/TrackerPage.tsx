import { useMemo, useRef, useState } from 'react';
import { STATUSES, appTitle, needsFollowUp, statusLabel, type Application, type Status } from './lib/storage';

// My applications: every job you tailored a resume for, and where each one stands.
export default function TrackerPage({ apps, activeId, onUpdate, onDelete, onOpen, onNewJob, onExport, onImport }: {
  apps: Application[];
  onExport: () => void;
  onImport: (file: File) => void;
  activeId: string | null;
  onUpdate: (a: Application) => void;
  onDelete: (id: string) => void;
  onOpen: (a: Application) => void;
  onNewJob: () => void;
}) {
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [notesOpen, setNotesOpen] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const restoreInput = (
    <input
      ref={fileRef}
      type="file"
      accept=".json,application/json"
      hidden
      onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
    />
  );
  const counts = useMemo(() => Object.fromEntries(STATUSES.map(s => [s.id, apps.filter(a => a.status === s.id).length])), [apps]);
  const shown = apps.filter(a => filter === 'all' || a.status === filter).sort((a, b) => b.updatedAt - a.updatedAt);
  const followUps = apps.filter(a => needsFollowUp(a) !== null).length;

  const change = (a: Application, patch: Partial<Application>) => {
    const next = { ...a, ...patch, updatedAt: Date.now() };
    // Marking a job as applied records the date, if there isn't one yet.
    if (patch.status === 'applied' && !a.appliedAt) next.appliedAt = Date.now();
    onUpdate(next);
  };

  if (!apps.length) {
    return (
      <div className="card empty tracker-empty">
        <h3>No saved applications yet</h3>
        <p className="muted">Paste a job posting, tailor your resume, then click <strong>Save application</strong>. It shows up here so you can track it.</p>
        <div className="empty-actions">
          <button className="btn" onClick={onNewJob}>Start with a job posting</button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>Restore from backup</button>
        </div>
        {restoreInput}
      </div>
    );
  }

  return (
    <div className="tracker">
      <div className="tracker-head">
        <div>
          <h2>My applications</h2>
          <p className="muted small">{apps.length} saved · stored in this browser only</p>
        </div>
        <div className="tracker-actions">
          <button className="link small" onClick={onExport} title="Save all applications to a file on this device">Download backup</button>
          <button className="link small" onClick={() => fileRef.current?.click()} title="Bring back applications from a backup file">Restore from backup</button>
          <button className="btn" onClick={onNewJob}>+ New job, same resume</button>
        </div>
        {restoreInput}
      </div>
      <p className="muted small backup-hint">
        Applications live in this browser only. Download a backup to move them to another device or keep a copy; it contains your resumes and notes, so keep it private.
      </p>

      {followUps > 0 && (
        <p className="followup-banner">
          {followUps === 1 ? '1 application has' : `${followUps} applications have`} been waiting 10+ days. A short, polite follow-up email often gets a reply.
        </p>
      )}

      <div className="status-filter" role="tablist" aria-label="Filter by status">
        <button role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All <span>{apps.length}</span></button>
        {STATUSES.map(s => (
          <button key={s.id} role="tab" aria-selected={filter === s.id} className={filter === s.id ? 'on' : ''} onClick={() => setFilter(s.id)} disabled={!counts[s.id]}>
            {s.label} <span>{counts[s.id]}</span>
          </button>
        ))}
      </div>

      <ul className="app-list">
        {shown.map(a => {
          const waited = needsFollowUp(a);
          return (
            <li key={a.id} className={`app-row ${a.id === activeId ? 'active' : ''}`}>
              <div className="app-main">
                <div className="app-title">
                  <strong>{a.company || 'Company not set'}</strong>
                  <span>{a.position || 'Position not set'}</span>
                  {a.postingUrl && <a className="small" href={a.postingUrl} target="_blank" rel="noopener noreferrer">Posting ↗</a>}
                </div>
                <div className="app-meta">
                  {a.score !== null && (
                    <span className={`score-chip ${a.score >= 70 ? 'good' : a.score >= 45 ? 'ok' : 'low'}`}>
                      {a.startScore !== null && a.startScore !== undefined && a.startScore !== a.score ? `${a.startScore}% → ` : ''}{a.score}% match
                    </span>
                  )}
                  <select
                    className={`status-select ${a.status}`}
                    value={a.status}
                    onChange={e => change(a, { status: e.target.value as Status })}
                    aria-label={`Status for ${appTitle(a)}`}
                  >
                    {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                  <label className="applied-date">
                    Applied
                    <input
                      type="date"
                      value={a.appliedAt ? toDateInput(a.appliedAt) : ''}
                      onChange={e => change(a, { appliedAt: e.target.value ? fromDateInput(e.target.value) : null })}
                      aria-label={`Date applied for ${appTitle(a)}`}
                    />
                  </label>
                </div>
              </div>
              {waited !== null && <p className="followup">Applied {waited} days ago with no answer yet. Consider a follow-up.</p>}
              <div className="app-actions">
                <button className="btn small" onClick={() => onOpen(a)}>Open resume</button>
                <button className="link small" onClick={() => setNotesOpen(notesOpen === a.id ? null : a.id)}>
                  {a.notes ? 'Notes' : 'Add notes'}
                </button>
                <span className="muted small">Updated {new Date(a.updatedAt).toLocaleDateString()}</span>
                <button
                  className="link small danger push-right"
                  onClick={() => { if (window.confirm(`Delete "${appTitle(a)}" and its tailored resume?`)) onDelete(a.id); }}
                >
                  Delete
                </button>
              </div>
              {(notesOpen === a.id || (a.notes && notesOpen === a.id)) && (
                <textarea
                  className="app-notes"
                  value={a.notes}
                  onChange={e => change(a, { notes: e.target.value })}
                  placeholder="Recruiter name, interview dates, salary range, what they asked…"
                  autoFocus
                />
              )}
              {a.notes && notesOpen !== a.id && <p className="notes-preview small">{a.notes.split('\n')[0]}</p>}
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="muted">No applications with the status "{statusLabel(filter as Status)}".</p>}
    </div>
  );
}

function toDateInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fromDateInput(s: string): number {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime(); // noon local time, so time zones never shift the day
}
