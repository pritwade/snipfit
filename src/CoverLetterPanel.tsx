import { useEffect, useMemo, useState } from 'react';
import type { Analysis } from './lib/analyze';
import type { Checklist } from './lib/requirements';
import { draftCoverLetter, evidenceFor, placeholders } from './lib/coverLetter';
import { buildLetterDocx, buildLetterPdf } from './lib/exportLetter';
import { parseResume } from './lib/resumeModel';
import type { ResumeStyle } from './lib/style';

interface Props {
  letter: string;
  setLetter: (t: string) => void;
  resume: string;
  jd: string;
  analysis: Analysis;
  checklist: Checklist | null;
  style: ResumeStyle;
  jobTitle: string;
}

// Cover letter: a draft from the posting and the resume, then the user's own edits.
export default function CoverLetterPanel({ letter, setLetter, resume, jd, analysis, checklist, style, jobTitle }: Props) {
  const evidence = useMemo(() => evidenceFor(resume, [...analysis.matched, ...analysis.missing]).slice(0, 8), [resume, analysis]);
  const [picks, setPicks] = useState<string[]>(() => evidence.slice(0, 3).map(e => e.key));
  const [lastDraft, setLastDraft] = useState('');
  const [busy, setBusy] = useState<'' | 'pdf' | 'docx'>('');
  const edited = !!letter && letter !== lastDraft;
  const todo = placeholders(letter);

  const draft = (keys = picks) => draftCoverLetter({ resume, jd, analysis, checklist, picks: keys });

  // First visit for this job: write the draft straight away.
  useEffect(() => {
    if (!letter.trim()) {
      const t = draft();
      setLetter(t);
      setLastDraft(t);
    } else {
      setLastDraft(letter);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rebuild = (keys = picks) => {
    if (edited && !window.confirm('Rebuild the letter? Your edits to it will be replaced.')) return false;
    const t = draft(keys);
    setLetter(t);
    setLastDraft(t);
    return true;
  };

  const toggle = (key: string) => {
    const next = picks.includes(key) ? picks.filter(k => k !== key) : [...picks, key];
    if (rebuild(next)) setPicks(next);
  };

  const fileName = (ext: string) => {
    const name = parseResume(resume).name || 'Cover';
    return `${`${name} Cover Letter${jobTitle ? ` - ${jobTitle}` : ''}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)}.${ext}`;
  };
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const download = async (kind: 'pdf' | 'docx') => {
    if (todo.length && !window.confirm(`${todo.length} part${todo.length > 1 ? 's' : ''} in [brackets] still need${todo.length > 1 ? '' : 's'} your words. Download anyway?`)) return;
    setBusy(kind);
    try {
      if (kind === 'pdf') save(new Blob([(await buildLetterPdf(letter, style, parseResume(resume).name)) as BlobPart], { type: 'application/pdf' }), fileName('pdf'));
      else save(await buildLetterDocx(letter, style), fileName('docx'));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="letter">
      <div className="letter-bar">
        <p className="muted small">
          Built from this posting and your resume. The examples are your own bullets, word for word. Snipfit doesn't make anything up.
        </p>
        <div className="preview-actions">
          <button className="btn" onClick={() => download('pdf')} disabled={!!busy}>{busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</button>
          <button className="btn ghost" onClick={() => download('docx')} disabled={!!busy}>{busy === 'docx' ? 'Preparing…' : 'Download Word'}</button>
        </div>
      </div>

      {evidence.length > 0 && (
        <details className="card letter-picks" open>
          <summary><strong>Examples to use</strong> <span className="muted small">{picks.length} picked · best matches for this job first</span></summary>
          <ul>
            {evidence.map(e => (
              <li key={e.key}>
                <label>
                  <input type="checkbox" checked={picks.includes(e.key)} onChange={() => toggle(e.key)} />
                  <span>
                    {e.bullet}
                    <span className="muted small">{[e.where, e.skills.slice(0, 4).join(', ')].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {todo.length > 0 && (
        <p className="note warn small">
          Still yours to write: {todo.map(t => <span key={t} className="pill warn">{t.length > 50 ? `${t.slice(0, 48)}…` : t}</span>)} Replace the [bracketed] text before you send it.
        </p>
      )}

      <textarea className="editor letter-editor" value={letter} onChange={e => setLetter(e.target.value)} spellCheck aria-label="Cover letter" />
      <div className="letter-foot">
        <span className="muted small">{letter.split(/\s+/).filter(Boolean).length} words · aim for 250–400</span>
        <button className="link small" onClick={() => rebuild()}>Rebuild from scratch</button>
      </div>
    </div>
  );
}
