import { useEffect, useState } from 'react';
import type { MatchResult, Term } from './lib/match';
import { mentions } from './lib/match';
import { ScoreRing, TailorPanel, TermList, verdict, wordCount } from './components';
import ResumePreview from './ResumePreview';

interface Props {
  jobTitle: string;
  resume: string;
  setResume: (r: string) => void;
  result: MatchResult;
  keptLines: string[];
  lastAdded: string[];
  onAddTerm: (t: Term) => void;
  canUndo: boolean;
  onUndo: () => void;
  onBack: () => void;
  versionName: string;
  setVersionName: (n: string) => void;
  onSave: () => void;
  savedNote: string;
  isSavedVersion: boolean;
}

// The editing page: the resume on the left, what to fix on the right, score always in view.
export default function EditPage(p: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const selectedTerm = p.result.missing.find(t => t.name === selected) ?? null;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const required = p.result.missing.filter(t => t.inRequirements).length;

  return (
    <div className="page edit-page">
      <header className="edit-top">
        <button className="link back" onClick={p.onBack}>← Back to results</button>
        <div className="edit-title">
          <span className="muted small">Tailoring your resume for</span>
          <strong>{p.jobTitle}</strong>
        </div>
        <div className="edit-score">
          <ScoreRing score={p.result.score} size={56} />
          <span className="small">{verdict(p.result.score)}</span>
        </div>
      </header>

      <main className="edit-grid">
        <section className="editor-pane">
          <div className="card">
            <h3>To add</h3>
            {p.result.missing.length === 0 ? (
              <p className="muted">Every keyword from the posting is in your resume.</p>
            ) : (
              <>
                <p className="muted">
                  {p.result.missing.length} missing{required ? `, ${required} from the requirements (★)` : ''}. Click one to see where it fits.
                </p>
                <TermList terms={p.result.missing} kind="missing" selected={selected} onSelect={n => setSelected(selected === n ? null : n)} />
                {selectedTerm && (
                  <TailorPanel
                    term={selectedTerm}
                    context={mentions(p.keptLines, selectedTerm)}
                    onAdd={() => { p.onAddTerm(selectedTerm); setSelected(null); }}
                    onClose={() => setSelected(null)}
                  />
                )}
              </>
            )}
            {p.lastAdded.length > 0 && <p className="added small">Added for this job: {p.lastAdded.join(', ')}</p>}
          </div>

          {(p.result.weakPhrases.length > 0 || p.result.overused.length > 0 || p.result.years.length > 0 || p.result.matched.length > 0) && (
            <details className="card tips">
              <summary>More tips: wording, experience asked for, keywords you have</summary>
              {p.result.weakPhrases.length > 0 && (
                <p className="small">Replace weak phrases with what you achieved: {p.result.weakPhrases.map(w => <span key={w} className="pill warn">{w}</span>)}</p>
              )}
              {p.result.overused.length > 0 && (
                <p className="small">Repeated a lot: {p.result.overused.map(o => <span key={o.word} className="pill warn">{o.word} ×{o.count}</span>)}</p>
              )}
              {p.result.years.length > 0 && (
                <>
                  <p className="small"><strong>Experience the posting asks for</strong></p>
                  <ul className="plain small">{p.result.years.map((y, i) => <li key={i}>{y}</li>)}</ul>
                </>
              )}
              <p className="small"><strong>Already in your resume</strong></p>
              <TermList terms={p.result.matched} kind="matched" />
            </details>
          )}

          <div className="editor-bar">
            <span className="muted small">Resume text · {wordCount(p.resume)} words · the score and preview update as you type</span>
            {p.canUndo && <button className="link" onClick={p.onUndo}>Undo last add</button>}
          </div>
          <textarea
            className="editor"
            value={p.resume}
            onChange={e => p.setResume(e.target.value)}
            spellCheck
            aria-label="Your resume"
          />
          <p className="muted small format-hint">
            Formatting: first line = your name, next line = contact details. Short lines like "Experience" or "SKILLS" become headings.
            "Company | Role | Jan 2024 – Present" puts the dates on the right. Lines starting with • or - become bullets.
          </p>
          <div className="save-row">
            <input
              value={p.versionName}
              onChange={e => p.setVersionName(e.target.value)}
              placeholder={`Name, e.g. ${p.jobTitle}`}
              aria-label="Version name"
            />
            <button className="btn" onClick={p.onSave}>{p.isSavedVersion ? 'Update version' : 'Save as version'}</button>
            {p.savedNote && <span className="saved-note">{p.savedNote}</span>}
          </div>
        </section>

        <aside className="preview-pane">
          <ResumePreview resume={p.resume} jobTitle={p.jobTitle} />
        </aside>
      </main>
    </div>
  );
}
