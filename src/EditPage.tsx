import { useEffect, useMemo, useState } from 'react';
import type { Term } from './lib/match';
import type { Analysis } from './lib/analyze';
import { mentions } from './lib/match';
import { loadStyle, saveStyle, type ResumeStyle } from './lib/style';
import { listLinks } from './lib/links';
import { AtsChecksCard, RequirementsCard, ScoreBreakdown, ScoreRing, TailorPanel, TermList, verdict, wordCount } from './components';
import type { Checklist } from './lib/requirements';
import ResumePreview, { DownloadButtons } from './ResumePreview';
import PageEditor from './PageEditor';
import StylePanel from './StylePanel';
import LinksCard from './LinksCard';
import ReportCard from './ReportCard';
import CoverLetterPanel from './CoverLetterPanel';

interface Props {
  jobTitle: string;
  resume: string;
  setResume: (r: string) => void;
  result: Analysis;
  checklist: Checklist | null;
  keptLines: string[];
  lastAdded: string[];
  onAddTerm: (t: Term) => void;
  canUndo: boolean;
  onUndo: () => void;
  onBack: () => void;
  onSave: () => void;
  isSaved: boolean;
  startScore: number | null;
  onShare: () => void;
  postingText: string; // the cleaned posting with its headings
  jd: string;
  letter: string;
  setLetter: (t: string) => void;
  tab: DocTab;
  setTab: (t: DocTab) => void;
}

export type DocTab = 'page' | 'text' | 'pdf' | 'letter';
type SideTab = 'tailor' | 'design' | 'links';

// The editing page: tools on the left (Tailor, Design, Links), the resume on the right.
export default function EditPage(p: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const { tab, setTab } = p;
  const [side, setSide] = useState<SideTab>('tailor');
  const [style, setStyleState] = useState<ResumeStyle>(loadStyle);
  const setStyle = (s: ResumeStyle) => { setStyleState(s); saveStyle(s); };
  const selectedTerm = p.result.missing.find(t => t.name === selected) ?? null;
  const linkProblems = useMemo(() => listLinks(p.resume).filter(l => l.warnings.length).length, [p.resume]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const required = p.result.missing.filter(t => t.inRequirements).length;

  return (
    <div className="page edit-page">
      <header className="edit-top">
        <div className="edit-left">
          <a className="logo small-logo" href="#/" onClick={e => { e.preventDefault(); p.onBack(); }} aria-label="Snipfit home">snip<b>fit</b></a>
          <button className="link back" onClick={p.onBack}>← Back</button>
        </div>
        <div className="edit-title">
          <span className="muted small">Tailoring your resume for</span>
          <strong>{p.jobTitle || 'this job'}</strong>
        </div>
        <div className="edit-score">
          <ScoreRing score={p.result.score} size={52} />
          <div className="edit-score-text">
            <span className="small">{verdict(p.result.score)}</span>
            {p.startScore !== null && p.startScore !== p.result.score && (
              <span className={`small delta-line ${p.result.score > p.startScore ? 'up' : 'down'}`}>
                {p.result.score > p.startScore ? '+' : ''}{p.result.score - p.startScore} since you started ({p.startScore}%)
                {p.result.score - p.startScore >= 5 && <> · <button className="link small" onClick={p.onShare}>Share</button></>}
              </span>
            )}
          </div>
        </div>
        <button className={`btn ${p.isSaved ? 'ghost' : ''}`} onClick={p.onSave}>{p.isSaved ? 'Saved · Update' : 'Save application'}</button>
      </header>

      <main className="edit-grid">
        <section className="side-col">
          <div className="side-tabs" role="tablist" aria-label="Tools">
            <button role="tab" aria-selected={side === 'tailor'} className={side === 'tailor' ? 'on' : ''} onClick={() => setSide('tailor')}>
              Tailor {p.result.missing.length > 0 && <span className="count">{p.result.missing.length}</span>}
            </button>
            <button role="tab" aria-selected={side === 'design'} className={side === 'design' ? 'on' : ''} onClick={() => setSide('design')}>Design</button>
            <button role="tab" aria-selected={side === 'links'} className={side === 'links' ? 'on' : ''} onClick={() => setSide('links')}>
              Links {linkProblems > 0 && <span className="count warn">{linkProblems}</span>}
            </button>
          </div>

          {side === 'tailor' && (
            <>
              <ReportCard
                jobTitle={p.jobTitle}
                posting={p.postingText}
                resume={p.resume}
                result={p.result}
                checklist={p.checklist}
                letter={p.letter}
                jd={p.jd}
              />

              <div className="card">
                <h3>Keywords to add</h3>
                {p.result.missing.length === 0 ? (
                  <p className="muted">Every keyword from the posting is in your resume.</p>
                ) : (
                  <>
                    <p className="muted small">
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

              <details className="card bd-card">
                <summary><h3>Score breakdown</h3> <span className="muted small">where the {p.result.score}% comes from</span></summary>
                <ScoreBreakdown analysis={p.result} />
              </details>

              <AtsChecksCard analysis={p.result} collapsible />

              {p.checklist && (
                <RequirementsCard
                  checklist={p.checklist}
                  collapsible
                  onPick={name => { if (p.result.missing.some(m => m.name === name)) setSelected(name); }}
                />
              )}

              {(p.result.weakPhrases.length > 0 || p.result.overused.length > 0 || p.result.years.length > 0) && (
                <details className="card tips">
                  <summary>Wording tips and experience asked for</summary>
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
                </details>
              )}
            </>
          )}

          {side === 'design' && <StylePanel style={style} onChange={setStyle} resume={p.resume} />}

          {side === 'links' && <LinksCard resume={p.resume} onChange={p.setResume} />}
        </section>

        <section className="doc-col">
          <div className="doc-bar">
            <div className="tabs" role="tablist" aria-label="How to edit">
              <button role="tab" aria-selected={tab === 'page'} className={tab === 'page' ? 'on' : ''} onClick={() => setTab('page')}>Edit on page</button>
              <button role="tab" aria-selected={tab === 'text'} className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>Edit text</button>
              <button role="tab" aria-selected={tab === 'pdf'} className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>PDF preview</button>
              <button role="tab" aria-selected={tab === 'letter'} className={tab === 'letter' ? 'on' : ''} onClick={() => setTab('letter')}>Cover letter</button>
            </div>
            {tab !== 'letter' && <DownloadButtons resume={p.resume} jobTitle={p.jobTitle} style={style} />}
          </div>

          {tab === 'page' && (
            <>
              <p className="muted small doc-hint">
                Click text to edit · drag ⋮⋮ to move · Enter adds a bullet · blue = link (Ctrl/Cmd-click to open)
              </p>
              <PageEditor resume={p.resume} onChange={p.setResume} style={style} onMargins={m => setStyle({ ...style, margins: m })} />
            </>
          )}

          {tab === 'text' && (
            <>
              <p className="muted small doc-hint">
                {wordCount(p.resume)} words. First line = your name, next = contact details. Short lines like "Experience" become headings.
                "Company | Role | Jan 2024 – Present" puts dates on the right. Lines starting with • or - become bullets.
                Links: [LinkedIn](https://linkedin.com/in/you).
              </p>
              <textarea className="editor" value={p.resume} onChange={e => p.setResume(e.target.value)} spellCheck aria-label="Your resume" />
            </>
          )}

          {tab === 'letter' && (
            <CoverLetterPanel letter={p.letter} setLetter={p.setLetter} resume={p.resume} jd={p.jd} analysis={p.result} checklist={p.checklist} style={style} jobTitle={p.jobTitle} />
          )}

          {tab === 'pdf' && <ResumePreview resume={p.resume} jobTitle={p.jobTitle} style={style} showDownloads={false} />}
        </section>
      </main>
      <footer className="foot"><a className="link small" href="#/privacy">Privacy: your resume never leaves this device</a></footer>
    </div>
  );
}
