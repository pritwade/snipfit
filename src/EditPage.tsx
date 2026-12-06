import { useEffect, useState } from 'react';
import type { MatchResult, Term } from './lib/match';
import { mentions } from './lib/match';
import { loadStyle, saveStyle, type ResumeStyle } from './lib/style';
import { RequirementsCard, ScoreRing, TailorPanel, TermList, verdict, wordCount } from './components';
import type { Checklist } from './lib/requirements';
import ResumePreview, { DownloadButtons } from './ResumePreview';
import PageEditor from './PageEditor';
import StylePanel from './StylePanel';
import LinksCard from './LinksCard';

interface Props {
  jobTitle: string;
  resume: string;
  setResume: (r: string) => void;
  result: MatchResult;
  checklist: Checklist | null;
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

type Tab = 'page' | 'text' | 'pdf';

// The editing page: what to fix on the left, the resume on the right (edit on the page, as text, or check the PDF).
export default function EditPage(p: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('page');
  const [style, setStyleState] = useState<ResumeStyle>(loadStyle);
  const setStyle = (s: ResumeStyle) => { setStyleState(s); saveStyle(s); };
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
        <section className="side-col">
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
            {p.lastAdded.length > 0 && (
              <p className="added small">
                Added for this job: {p.lastAdded.join(', ')}
                {p.canUndo && <> · <button className="link small" onClick={p.onUndo}>Undo</button></>}
              </p>
            )}
          </div>

          {p.checklist && (
            <RequirementsCard
              checklist={p.checklist}
              collapsible
              onPick={name => { if (p.result.missing.some(m => m.name === name)) setSelected(name); }}
            />
          )}

          <LinksCard resume={p.resume} onChange={p.setResume} collapsible />

          <StylePanel style={style} onChange={setStyle} resume={p.resume} />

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

        <section className="doc-col">
          <div className="doc-bar">
            <div className="tabs" role="tablist" aria-label="How to edit">
              <button role="tab" aria-selected={tab === 'page'} className={tab === 'page' ? 'on' : ''} onClick={() => setTab('page')}>Edit on page</button>
              <button role="tab" aria-selected={tab === 'text'} className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>Edit text</button>
              <button role="tab" aria-selected={tab === 'pdf'} className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>PDF preview</button>
            </div>
            <DownloadButtons resume={p.resume} jobTitle={p.jobTitle} style={style} />
          </div>

          {tab === 'page' && (
            <>
              <p className="muted small doc-hint">
                Click any text to edit it. Drag ⋮⋮ to move a section or a line. Enter adds a bullet below.
                Links show in blue: click one to edit it as [text](https://…), or Ctrl/Cmd-click to open it.
              </p>
              <PageEditor resume={p.resume} onChange={p.setResume} style={style} onMargins={m => setStyle({ ...style, margins: m })} />
            </>
          )}

          {tab === 'text' && (
            <>
              <p className="muted small doc-hint">
                {wordCount(p.resume)} words. First line = your name, next = contact details. Short lines like "Experience" become headings.
                "Company | Role | Jan 2024 – Present" puts dates on the right. Lines starting with • or - become bullets.
                Links: [LinkedIn](https://linkedin.com/in/you). Web and email addresses become links on their own.
              </p>
              <textarea className="editor" value={p.resume} onChange={e => p.setResume(e.target.value)} spellCheck aria-label="Your resume" />
            </>
          )}

          {tab === 'pdf' && <ResumePreview resume={p.resume} jobTitle={p.jobTitle} style={style} showDownloads={false} />}
        </section>
      </main>
    </div>
  );
}
