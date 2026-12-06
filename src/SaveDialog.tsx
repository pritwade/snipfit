import { useEffect, useRef, useState } from 'react';
import { STATUSES, type Status } from './lib/storage';

export interface SaveFields {
  company: string;
  position: string;
  status: Status;
  postingUrl: string;
}

// Save the tailored resume as an application: company and position are filled in from the posting.
export default function SaveDialog({ initial, isUpdate, onSave, onClose }: {
  initial: SaveFields;
  isUpdate: boolean;
  onSave: (f: SaveFields) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState(initial);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const set = <K extends keyof SaveFields>(k: K, v: SaveFields[K]) => setF(x => ({ ...x, [k]: v }));

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-title"
        onSubmit={e => { e.preventDefault(); onSave(f); }}
      >
        <h3 id="save-title">{isUpdate ? 'Update application' : 'Save application'}</h3>
        <p className="muted small">Saves this tailored resume with the job, so you can track it in My applications.</p>
        <label>
          Company
          <input ref={first} value={f.company} onChange={e => set('company', e.target.value)} placeholder="e.g. Shopify" />
        </label>
        <label>
          Position
          <input value={f.position} onChange={e => set('position', e.target.value)} placeholder="e.g. Data Analyst" required />
        </label>
        <label>
          Status
          <select value={f.status} onChange={e => set('status', e.target.value as Status)}>
            {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label>
          Link to the posting <span className="muted">(optional)</span>
          <input value={f.postingUrl} onChange={e => set('postingUrl', e.target.value)} placeholder="https://..." />
        </label>
        <div className="modal-actions">
          <button type="button" className="link" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn">{isUpdate ? 'Update' : 'Save'}</button>
        </div>
        <p className="muted small">Saved in this browser only.</p>
      </form>
    </div>
  );
}
