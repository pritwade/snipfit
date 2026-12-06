import { useEffect, useMemo, useRef, useState } from 'react';
import { cleanJD, type Section } from './lib/cleanJD';
import { match, mentions, type Term } from './lib/match';
import { SAMPLE_JD, SAMPLE_RESUME } from './lib/samples';
import { readResumeFile } from './lib/importResume';
import { addToSkills, guessJobTitle, whereItFits } from './lib/tailor';
import { loadDraft, loadVersions, newId, saveDraft, saveVersions, type Version } from './lib/storage';

export default function App() {
  const draft = useMemo(loadDraft, []);
  const [jd, setJd] = useState(draft.jd);
  const [resume, setResume] = useState(draft.resume);
  // Sections the user switched back on or off, keyed by heading so edits to the text keep the choice.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>(loadVersions);
  const [activeVersion, setActiveVersion] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ state: 'idle' | 'reading' | 'done' | 'error'; msg?: string }>({ state: 'idle' });
  const [versionName, setVersionName] = useState('');
  const [savedNote, setSavedNote] = useState('');
  // The resume box is open while the resume is empty or the user chose to edit; otherwise a compact card shows.
  const [editing, setEditing] = useState(false);
  const [fileName, setFileName] = useState('');
  const [lastAdded, setLastAdded] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // Keep the current text in this browser so a refresh doesn't lose it.
  useEffect(() => {
    const t = setTimeout(() => saveDraft(jd, resume), 400);
    return () => clearTimeout(t);
  }, [jd, resume]);

  const cleaned = useMemo(() => {
    const c = cleanJD(jd);
    for (const s of c.sections) {
      const key = sectionKey(s);
      if (key in overrides) s.keep = overrides[key];
    }
    return c;
  }, [jd, overrides]);

  const keptLines = useMemo(() => cleaned.sections.filter(s => s.keep).flatMap(s => s.lines), [cleaned]);

  const result = useMemo(
    () => (jd.trim() && resume.trim() ? match(cleaned, resume) : null),
    [cleaned, resume, jd],
  );

  const toggle = (s: Section) => setOverrides(o => ({ ...o, [sectionKey(s)]: !s.keep }));

  const loadSample = () => {
    setJd(SAMPLE_JD);
    setResume(SAMPLE_RESUME);
    setFileName('Sample resume');
    setEditing(false);
    setLastAdded([]);
    setOverrides({});
    setSelected(null);
    setActiveVersion(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUpload({ state: 'reading' });
    try {
      const text = await readResumeFile(file);
      setResume(text);
      setFileName(file.name);
      setEditing(false);
      setLastAdded([]);
      setUpload({ state: 'done', msg: `Read ${file.name}. Open the editor to check the text; layouts with columns can come out in a different order.` });
    } catch (e) {
      setUpload({ state: 'error', msg: e instanceof Error ? e.message : 'Could not read that file.' });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const saveVersion = () => {
    const name = (versionName || guessJobTitle(jd)).trim() || 'Untitled job';
    const existing = versions.find(v => v.id === activeVersion);
    const v: Version = {
      id: existing?.id ?? newId(),
      name,
      resume,
      jd,
      score: result?.score ?? null,
      savedAt: Date.now(),
    };
    const list = [v, ...versions.filter(x => x.id !== v.id)];
    if (saveVersions(list)) {
      setVersions(list);
      setActiveVersion(v.id);
      setVersionName(name);
      setSavedNote(existing ? 'Updated' : 'Saved');
    } else {
      setSavedNote('Could not save: browser storage is full or blocked');
    }
    setTimeout(() => setSavedNote(''), 2500);
  };

  const openVersion = (v: Version) => {
    setJd(v.jd);
    setResume(v.resume);
    setOverrides({});
    setSelected(null);
    setActiveVersion(v.id);
    setVersionName(v.name);
    setEditing(false);
    setFileName('');
    setLastAdded([]);
  };

  const deleteVersion = (id: string) => {
    const list = versions.filter(v => v.id !== id);
    if (saveVersions(list)) setVersions(list);
    if (activeVersion === id) setActiveVersion(null);
  };

  const newJob = () => {
    setJd('');
    setOverrides({});
    setSelected(null);
    setActiveVersion(null);
    setVersionName('');
  };

  const removedCount = cleaned.sections.filter(s => !s.keep).length + cleaned.removedLines.length;
  const selectedTerm = result?.missing.find(t => t.name === selected) ?? null;

  return (
    <div className="page">
      <header className="top">
        <div className="brand">
          <span className="logo">snip<b>fit</b></span>
          <span className="tag">Free, unlimited resume match checks</span>
        </div>
        <span className="privacy">Runs in your browser. Nothing is uploaded.</span>
      </header>

      {versions.length > 0 && (
        <div className="card versions">
          <div className="versions-head">
            <h3>Your saved versions</h3>
            <button className="link" onClick={newJob}>+ New job, same resume</button>
          </div>
          <ul>
            {versions.map(v => (
              <li key={v.id} className={v.id === activeVersion ? 'active' : ''}>
                <button className="version" onClick={() => openVersion(v)}>
                  <span className="name">{v.name}</span>
                  <span className="meta">{v.score !== null ? `${v.score}% · ` : ''}{new Date(v.savedAt).toLocaleDateString()}</span>
                </button>
                <button className="icon" title="Delete" aria-label={`Delete ${v.name}`} onClick={() => deleteVersion(v.id)}>×</button>
              </li>
            ))}
          </ul>
          <p className="muted small">Saved in this browser only. Clearing your browser data removes them.</p>
        </div>
      )}

      <main className="grid">
        <section className="col">
          <div className="field">
            <div className="label-row">
              <label htmlFor="jd">1. Paste the job posting</label>
              <button className="link" onClick={loadSample}>Try a sample</button>
            </div>
            <textarea
              id="jd"
              value={jd}
              onChange={e => { setJd(e.target.value); setOverrides({}); }}
              placeholder="Paste the whole posting. Snipfit removes the company blurb, benefits and legal text for you."
            />
          </div>

          {jd.trim() && (
            <details className="card cleaner">
              <summary>
                <span className="summary-title">What we kept from the posting</span>
                <span className="muted">
                  {removedCount ? `Removed ${removedCount} part${removedCount > 1 ? 's' : ''} that aren't about the job` : 'Nothing removed'}
                </span>
              </summary>
              <p className="muted">Click any part to switch it back on or off.</p>
              <ul className="sections">
                {cleaned.sections.map(s => (
                  <li key={s.id}>
                    <button className={`chip ${s.keep ? 'on' : 'off'}`} onClick={() => toggle(s)} title={s.keep ? 'Click to remove' : 'Click to restore'}>
                      <span className="state">{s.keep ? 'Kept' : 'Removed'}</span>
                      <span className="name">{s.heading || 'Intro'}</span>
                      <span className="why">{s.reason}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {cleaned.removedLines.length > 0 && (
                <details className="inner">
                  <summary>{cleaned.removedLines.length} single lines removed</summary>
                  <ul className="lines">
                    {cleaned.removedLines.map((l, i) => (
                      <li key={i}><span className="why">{l.reason}:</span> {l.text}</li>
                    ))}
                  </ul>
                </details>
              )}
            </details>
          )}

          <div className="field">
            <div className="label-row">
              <label htmlFor="resume">2. {resume.trim() ? 'Your resume' : 'Upload or paste your resume'}</label>
              <button className={`btn small ${resume.trim() ? 'ghost' : ''}`} onClick={() => fileInput.current?.click()} disabled={upload.state === 'reading'}>
                {upload.state === 'reading' ? 'Reading…' : resume.trim() ? 'Replace file' : 'Upload PDF or Word'}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                hidden
                onChange={e => onFile(e.target.files?.[0])}
              />
            </div>
            {upload.state === 'error' && <p className="note error">{upload.msg}</p>}

            {resume.trim() && !editing ? (
              <div className="card resume-card">
                <div className="resume-info">
                  <span className="resume-name">{resumeTitle(resume)}</span>
                  <span className="muted small">
                    {fileName ? `${fileName} · ` : ''}{wordCount(resume)} words
                  </span>
                  {lastAdded.length > 0 && (
                    <span className="added small">Added for this job: {lastAdded.join(', ')}</span>
                  )}
                </div>
                <button className="btn" onClick={() => setEditing(true)}>Edit your resume for this job</button>
              </div>
            ) : (
              <>
                <textarea
                  id="resume"
                  className="resume"
                  value={resume}
                  onChange={e => { setResume(e.target.value); if (!editing) setEditing(true); }}
                  placeholder="Upload your resume file, or paste the text here. The score updates as you edit."
                  autoFocus={editing}
                />
                {resume.trim() && (
                  <div className="editor-actions">
                    <span className="muted small">Changes update the score as you type.</span>
                    <button className="btn" onClick={() => setEditing(false)}>Done editing</button>
                  </div>
                )}
              </>
            )}
          </div>

          {result && (
            <div className="save-row">
              <input
                value={versionName}
                onChange={e => setVersionName(e.target.value)}
                placeholder={`Name, e.g. ${guessJobTitle(jd)}`}
                aria-label="Version name"
              />
              <button className="btn" onClick={saveVersion}>{activeVersion ? 'Update version' : 'Save as version'}</button>
              {savedNote && <span className="saved-note">{savedNote}</span>}
            </div>
          )}
        </section>

        <section className="col">
          {!result ? (
            <div className="card empty">
              <h3>Your match will show here</h3>
              <p className="muted">Paste a job posting and your resume. You'll see a match score, the keywords you're missing, and where to add them.</p>
            </div>
          ) : (
            <>
              <div className="card score-card">
                <ScoreRing score={result.score} />
                <div>
                  <h3>{verdict(result.score)}</h3>
                  <p className="muted">
                    {result.matched.length} of {result.matched.length + result.missing.length} keywords found.
                    Keywords from the requirements count more.
                  </p>
                </div>
              </div>

              <div className="card">
                <h3>Missing keywords</h3>
                {result.missing.length === 0 ? (
                  <p className="muted">None. Nice work.</p>
                ) : (
                  <>
                    <p className="muted">Click one to see where it fits. ★ = listed in the requirements.</p>
                    <TermList terms={result.missing} kind="missing" selected={selected} onSelect={n => setSelected(selected === n ? null : n)} />
                    {selectedTerm && (
                      <TailorPanel
                        term={selectedTerm}
                        context={mentions(keptLines, selectedTerm)}
                        onAdd={() => {
                          setResume(r => addToSkills(r, selectedTerm.name, selectedTerm.group));
                          setLastAdded(a => [...a.filter(x => x !== selectedTerm.name), selectedTerm.name]);
                          setSelected(null);
                        }}
                        onClose={() => setSelected(null)}
                      />
                    )}
                  </>
                )}
              </div>

              <div className="card">
                <h3>Matched keywords</h3>
                <TermList terms={result.matched} kind="matched" />
              </div>

              {result.years.length > 0 && (
                <div className="card">
                  <h3>Experience the posting asks for</h3>
                  <ul className="plain">{result.years.map((y, i) => <li key={i}>{y}</li>)}</ul>
                </div>
              )}

              {(result.weakPhrases.length > 0 || result.overused.length > 0) && (
                <div className="card">
                  <h3>Wording to tighten</h3>
                  {result.weakPhrases.length > 0 && (
                    <p>Weak phrases: {result.weakPhrases.map(p => <span key={p} className="pill warn">{p}</span>)}</p>
                  )}
                  {result.overused.length > 0 && (
                    <p>Repeated a lot: {result.overused.map(o => <span key={o.word} className="pill warn">{o.word} ×{o.count}</span>)}</p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="foot">Prototype · Snipfit checks keyword and skill matches. No tool can see exactly how an employer's ATS ranks resumes.</footer>
    </div>
  );
}

function TailorPanel({ term, context, onAdd, onClose }: { term: Term; context: string[]; onAdd: () => void; onClose: () => void }) {
  const fit = whereItFits(term);
  return (
    <div className="tailor">
      <div className="tailor-head">
        <strong>{term.name}</strong>
        {term.inRequirements && <span className="req">In the requirements</span>}
        <button className="icon" onClick={onClose} aria-label="Close">×</button>
      </div>
      {context.length > 0 && (
        <div className="context">
          <span className="label">The posting says</span>
          {context.map((c, i) => <p key={i}>“{c}”</p>)}
        </div>
      )}
      <p><span className="label">Where it fits</span> {fit.place}</p>
      <p className="muted">{fit.tip}</p>
      <div className="tailor-actions">
        {fit.canAddToSkills && <button className="btn" onClick={onAdd}>I have this: add to Skills</button>}
        <span className="muted small">Only add skills you really have. Interviewers will ask.</span>
      </div>
    </div>
  );
}

function resumeTitle(resume: string): string {
  const first = resume.split('\n').map(l => l.trim()).find(Boolean) ?? 'Resume';
  return first.length > 50 ? first.slice(0, 47) + '…' : first;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function sectionKey(s: Section): string {
  return `${s.heading.toLowerCase()}|${s.lines[0] ?? ''}`;
}

function verdict(score: number): string {
  if (score >= 80) return 'Strong match';
  if (score >= 60) return 'Good match, a few gaps';
  if (score >= 40) return 'Partial match';
  return 'Weak match';
}

const GROUP_ORDER = ['Tools & tech', 'Methods', 'Business', 'Certifications', 'Soft skills', 'Keyword'];

function TermList({ terms, kind, selected, onSelect }: {
  terms: Term[];
  kind: 'missing' | 'matched';
  selected?: string | null;
  onSelect?: (name: string) => void;
}) {
  const groups = GROUP_ORDER.map(g => ({ g, items: terms.filter(t => t.group === g) })).filter(x => x.items.length);
  return (
    <div className="groups">
      {groups.map(({ g, items }) => (
        <div key={g} className="group">
          <span className="group-name">{g === 'Keyword' ? 'Other keywords' : g}</span>
          <div>
            {items.map(t =>
              onSelect ? (
                <button
                  key={t.name}
                  className={`pill ${kind} clickable ${selected === t.name ? 'selected' : ''}`}
                  onClick={() => onSelect(t.name)}
                  title={`In posting ${t.jdCount}×`}
                >
                  {t.inRequirements && <span className="star">★</span>}
                  {t.name}
                </button>
              ) : (
                <span key={t.name} className={`pill ${kind}`} title={`In posting ${t.jdCount}× · in resume ${t.resumeCount}×`}>
                  {t.inRequirements && <span className="star">★</span>}
                  {t.name}
                </span>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 42, c = 2 * Math.PI * r;
  const color = score >= 70 ? 'var(--good)' : score >= 45 ? 'var(--warn)' : 'var(--bad)';
  return (
    <svg width="110" height="110" viewBox="0 0 110 110" role="img" aria-label={`Match score ${score} percent`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
      <circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 55 55)" />
      <text x="55" y="62" textAnchor="middle" fontSize="24" fontWeight="700" fill="var(--ink)">{score}%</text>
    </svg>
  );
}
