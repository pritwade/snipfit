import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cleanJD, keptText, type Section } from './lib/cleanJD';
import { mentions, type Term } from './lib/match';
import { analyze } from './lib/analyze';
import { AtsChecksCard, Progress, RequirementsCard, ScoreBreakdown, ScoreRing, TailorPanel, TermList, resumeTitle, verdict, wordCount } from './components';
import Welcome from './Welcome';
import ShareCard from './ShareCard';
import { buildChecklist } from './lib/requirements';
import EditPage, { type DocTab } from './EditPage';
import ReportCard from './ReportCard';
import LinksCard from './LinksCard';
import SaveDialog, { type SaveFields } from './SaveDialog';
import TrackerPage from './TrackerPage';
import PrivacyPage from './PrivacyPage';
import BuilderPage from './BuilderPage';
import AboutPage from './AboutPage';
import { SITE } from './config';
import { SAMPLE_JD, SAMPLE_RESUME } from './lib/samples';
import { readResumeFile } from './lib/importResume';
import { addToSkills, guessCompany, guessJobTitle } from './lib/tailor';
import { backupFileName, makeBackup, readBackup } from './lib/backup';
import { loadStyle, saveStyle } from './lib/style';
import { appTitle, deleteAllData, loadApplications, loadDraft, newId, saveApplications, saveDraft, type Application } from './lib/storage';

type Route = 'home' | 'edit' | 'tracker' | 'privacy' | 'build' | 'about';

export default function App() {
  const draft = useMemo(loadDraft, []);
  const [jd, setJd] = useState(draft.jd);
  const [resume, setResume] = useState(draft.resume);
  // The cover letter for the current job. Empty until the user opens the Cover letter tab.
  const [letter, setLetter] = useState(draft.letter);
  const [editTab, setEditTab] = useState<DocTab>('page');
  // Sections the user switched back on or off, keyed by heading so edits to the text keep the choice.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [apps, setApps] = useState<Application[]>(loadApplications);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ state: 'idle' | 'reading' | 'done' | 'error'; msg?: string }>({ state: 'idle' });
  const [saveOpen, setSaveOpen] = useState(false);
  const [toast, setToast] = useState('');
  // The resume box is open while the resume is empty or the user chose to edit; otherwise a compact card shows.
  const [editing, setEditing] = useState(false);
  const [fileName, setFileName] = useState('');
  const [lastAdded, setLastAdded] = useState<string[]>([]);
  const [undoStack, setUndoStack] = useState<{ resume: string; added: string[] }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  // Score when this resume was first matched to this job, before any tailoring.
  const [baseline, setBaseline] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Pages: results (#/), the editor (#/edit) and My applications (#/applications). The hash keeps Back working.
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const go = (r: Route) => {
    window.location.hash = { home: '#/', edit: '#/edit', tracker: '#/applications', privacy: '#/privacy', build: '#/build', about: '#/about' }[r];
  };

  // Keep the current text in this browser so a refresh doesn't lose it.
  useEffect(() => {
    const t = setTimeout(() => saveDraft(jd, resume, letter), 400);
    return () => clearTimeout(t);
  }, [jd, resume, letter]);

  const cleaned = useMemo(() => {
    const c = cleanJD(jd);
    for (const s of c.sections) {
      const key = sectionKey(s);
      if (key in overrides) s.keep = overrides[key];
    }
    return c;
  }, [jd, overrides]);

  const keptLines = useMemo(() => cleaned.sections.filter(s => s.keep).flatMap(s => s.lines), [cleaned]);
  const result = useMemo(() => (jd.trim() && resume.trim() ? analyze(cleaned, jd, resume) : null), [cleaned, resume, jd]);
  const checklist = useMemo(() => (jd.trim() && resume.trim() ? buildChecklist(cleaned, resume) : null), [cleaned, resume, jd]);
  const active = apps.find(a => a.id === activeId) ?? null;
  const jobTitle = active ? appTitle(active) : [guessJobTitle(jd), guessCompany(jd)].filter(Boolean).join(' at ');

  useEffect(() => {
    if (result && baseline === null) setBaseline(result.score);
    if (!result && baseline !== null) setBaseline(null);
  }, [result, baseline]);

  const toggle = (s: Section) => setOverrides(o => ({ ...o, [sectionKey(s)]: !s.keep }));
  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 4000); };

  const resetJobState = () => {
    setBaseline(null);
    setOverrides({});
    setSelected(null);
    setLastAdded([]);
    setUndoStack([]);
    setLetter('');
  };

  // A resume made in the builder becomes the current resume, ready to match against a posting.
  const takeBuilt = (text: string) => {
    setResume(text);
    setFileName('Built with Snipfit');
    setEditing(false);
    setLastAdded([]);
    setUndoStack([]);
    setBaseline(null);
    go('home');
    setTimeout(() => { if (!jd.trim()) document.getElementById('jd')?.focus(); }, 50);
  };

  const loadSample = () => {
    setJd(SAMPLE_JD);
    setResume(SAMPLE_RESUME);
    setFileName('Sample resume');
    setEditing(false);
    setActiveId(null);
    resetJobState();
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
      setUndoStack([]);
      setBaseline(null);
      setUpload({ state: 'done' });
    } catch (e) {
      setUpload({ state: 'error', msg: e instanceof Error ? e.message : 'Could not read that file.' });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // ---------- Applications ----------
  const persist = (list: Application[]) => {
    if (saveApplications(list)) setApps(list);
    else flash('Could not save: browser storage is full or blocked');
  };

  const saveApplication = (f: SaveFields) => {
    const now = Date.now();
    const base = active ?? { id: newId(), notes: '', appliedAt: null, createdAt: now };
    const app: Application = {
      ...base,
      company: f.company.trim(),
      position: f.position.trim(),
      status: f.status,
      postingUrl: f.postingUrl.trim(),
      appliedAt: f.status === 'applied' && !base.appliedAt ? now : base.appliedAt,
      resume,
      jd,
      score: result?.score ?? null,
      startScore: baseline,
      coverLetter: letter || undefined,
      updatedAt: now,
    } as Application;
    persist([app, ...apps.filter(a => a.id !== app.id)]);
    setActiveId(app.id);
    setSaveOpen(false);
    flash(active ? 'Application updated' : 'Saved to My applications');
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(makeBackup(apps, loadStyle()), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash(`Backup downloaded (${apps.length} application${apps.length === 1 ? '' : 's'})`);
  };

  const importBackup = async (file: File) => {
    try {
      const r = readBackup(await file.text(), apps);
      persist(r.merged);
      if (r.style) saveStyle(r.style);
      const parts = [r.added && `${r.added} added`, r.updated && `${r.updated} updated`, r.unchanged && `${r.unchanged} already up to date`].filter(Boolean);
      flash(`Backup restored: ${parts.join(', ') || 'nothing new'}`);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Could not read that file.');
    }
  };

  const deleteEverything = () => {
    deleteAllData();
    setApps([]);
    setActiveId(null);
    setJd('');
    setResume('');
    setFileName('');
    resetJobState();
  };

  const updateApp = (a: Application) => persist(apps.map(x => (x.id === a.id ? a : x)));

  const deleteApp = (id: string) => {
    persist(apps.filter(a => a.id !== id));
    if (activeId === id) setActiveId(null);
  };

  const openApp = (a: Application) => {
    setJd(a.jd);
    setResume(a.resume);
    setActiveId(a.id);
    setEditing(false);
    setFileName('');
    resetJobState();
    setLetter(a.coverLetter ?? '');
    setBaseline(a.startScore ?? a.score);
    setEditTab('page');
    go('edit');
  };

  const newJob = () => {
    setJd('');
    setActiveId(null);
    resetJobState();
    go('home');
  };

  // Clears the current posting and resume and goes back to the welcome screen.
  // Saved applications are kept; they're only removed from My applications or the Privacy page.
  const startOver = () => {
    if ((jd.trim() || resume.trim()) && !window.confirm('Clear the job posting and resume and start over? Your saved applications stay in My applications.')) return;
    setJd('');
    setResume('');
    setFileName('');
    setEditing(false);
    setActiveId(null);
    setUpload({ state: 'idle' });
    resetJobState();
    saveDraft('', '');
    go('home');
    window.scrollTo(0, 0);
  };

  const saveInitial: SaveFields = active
    ? { company: active.company, position: active.position, status: active.status, postingUrl: active.postingUrl }
    : { company: guessCompany(jd), position: guessJobTitle(jd), status: 'not_applied', postingUrl: '' };

  // ---------- Keywords ----------
  const addTerm = (term: Term) => {
    setUndoStack(s => [...s, { resume, added: lastAdded }].slice(-20));
    setResume(addToSkills(resume, term.name, term.group));
    setLastAdded(a => [...a.filter(x => x !== term.name), term.name]);
  };

  const undo = () => {
    const last = undoStack.at(-1);
    if (!last) return;
    setResume(last.resume);
    setLastAdded(last.added);
    setUndoStack(s => s.slice(0, -1));
  };

  const closeSave = useCallback(() => setSaveOpen(false), []);
  const dialog = saveOpen && <SaveDialog initial={saveInitial} isUpdate={!!active} onSave={saveApplication} onClose={closeSave} />;
  const toastEl = toast && <div className="toast" role="status">{toast}</div>;
  const share = shareOpen && result && baseline !== null && (
    <ShareCard before={baseline} after={result.score} role={active?.position || guessJobTitle(jd)} onClose={() => setShareOpen(false)} />
  );

  // The editor stays open while the resume is emptied (score 0%), as long as there's a job posting.
  const editResult = result ?? (route === 'edit' && jd.trim() ? analyze(cleaned, jd, resume) : null);
  if (route === 'edit' && editResult) {
    return (
      <>
        <EditPage
          jobTitle={jobTitle}
          resume={resume}
          setResume={setResume}
          result={editResult}
          checklist={checklist ?? (resume.trim() ? null : buildChecklist(cleaned, resume))}
          keptLines={keptLines}
          lastAdded={lastAdded}
          onAddTerm={addTerm}
          canUndo={undoStack.length > 0}
          onUndo={undo}
          onBack={() => go('home')}
          onSave={() => setSaveOpen(true)}
          isSaved={!!active}
          startScore={baseline}
          onShare={() => setShareOpen(true)}
          postingText={keptText(cleaned)}
          jd={jd}
          letter={letter}
          setLetter={setLetter}
          tab={editTab}
          setTab={setEditTab}
        />
        {dialog}
        {share}
        {toastEl}
      </>
    );
  }

  const removedCount = cleaned.sections.filter(s => !s.keep).length + cleaned.removedLines.length;
  const selectedTerm = result?.missing.find(t => t.name === selected) ?? null;

  return (
    <div className="page">
      <header className="top">
        <div className="brand">
          <a className="logo" href="#/" onClick={e => { e.preventDefault(); go('home'); }} aria-label="Snipfit home">snip<b>fit</b></a>
          <nav className="nav" aria-label="Main">
            <button className={route === 'home' ? 'on' : ''} onClick={() => go('home')}>Match</button>
            <button className={route === 'build' ? 'on' : ''} onClick={() => go('build')}>Build a resume</button>
            <button className={route === 'tracker' ? 'on' : ''} onClick={() => go('tracker')}>
              My applications {apps.length > 0 && <span className="count">{apps.length}</span>}
            </button>
            <button className={route === 'about' ? 'on' : ''} onClick={() => go('about')}>About</button>
          </nav>
        </div>
        <div className="top-right">
          {(jd.trim() || resume.trim()) && (
            <button className="link small start-over" onClick={startOver} title="Clear the posting and resume and start fresh">
              Start over
            </button>
          )}
          <button className="privacy" onClick={() => go('privacy')} title="How Snipfit keeps your resume private">
            Runs in your browser. Nothing is uploaded.
          </button>
        </div>
      </header>

      {route === 'home' && !jd.trim() && !resume.trim() && (
        <Welcome
          onSample={loadSample}
          onFile={f => onFile(f)}
          onPaste={() => document.getElementById('jd')?.focus()}
          onBuild={() => go('build')}
        />
      )}

      {route === 'about' ? (
        <AboutPage go={go} />
      ) : route === 'build' ? (
        <BuilderPage hasResume={!!resume.trim()} onUse={takeBuilt} />
      ) : route === 'privacy' ? (
        <PrivacyPage onDeleteAll={deleteEverything} />
      ) : route === 'tracker' ? (
        <TrackerPage
          apps={apps}
          activeId={activeId}
          onUpdate={updateApp}
          onDelete={deleteApp}
          onOpen={openApp}
          onNewJob={newJob}
          onExport={exportBackup}
          onImport={importBackup}
        />
      ) : (
        <main className="grid">
          <section className="col">
            {active && (
              <div className="working-on">
                Working on <strong>{appTitle(active)}</strong>
                <button className="link small" onClick={newJob}>Start a new job</button>
              </div>
            )}

            <div className="field">
              <div className="label-row">
                <label htmlFor="jd">1. Paste the job posting</label>
                <button className="link" onClick={loadSample}>Try a sample</button>
              </div>
              <textarea
                id="jd"
                value={jd}
                onChange={e => { setJd(e.target.value); setOverrides({}); setBaseline(null); }}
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

            <div
              className="field"
              onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
              onDrop={e => {
                const f = e.dataTransfer.files?.[0];
                if (f) { e.preventDefault(); onFile(f); }
              }}
            >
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
                    <span className="muted small">{fileName ? `${fileName} · ` : ''}{wordCount(resume)} words</span>
                    {lastAdded.length > 0 && <span className="added small">Added for this job: {lastAdded.join(', ')}</span>}
                  </div>
                  <div className="resume-actions">
                    <button className="btn" onClick={() => { setEditTab('page'); go('edit'); }} disabled={!result} title={result ? '' : 'Paste a job posting first'}>
                      Edit your resume for this job
                    </button>
                    <button className="btn ghost" onClick={() => { setEditTab('letter'); go('edit'); }} disabled={!result} title={result ? '' : 'Paste a job posting first'}>
                      Write a cover letter
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <textarea
                    id="resume"
                    className="resume"
                    value={resume}
                    onChange={e => { setResume(e.target.value); setBaseline(null); if (!editing) setEditing(true); }}
                    placeholder="Upload your resume file, or paste the text here. The score updates as you edit."
                    autoFocus={editing}
                  />
                  {!resume.trim() && (
                    <p className="small build-hint">No resume yet? <button className="link" onClick={() => go('build')}>Build one step by step</button></p>
                  )}
                  {resume.trim() && (
                    <div className="editor-actions">
                      <span className="muted small">Changes update the score as you type.</span>
                      <button className="btn" onClick={() => setEditing(false)}>Done editing</button>
                    </div>
                  )}
                </>
              )}
            </div>

            {resume.trim() && !editing && <LinksCard resume={resume} onChange={setResume} collapsible />}
          </section>

          <section className="col">
            {!result ? (
              <div className="card empty">
                <h3>Your match will show here</h3>
                <p className="muted">Paste a job posting and your resume. You'll see a match score, what you're missing, and where to add it.</p>
              </div>
            ) : (
              <>
                <div className="card score-card">
                  <ScoreRing score={result.score} />
                  <div className="score-text">
                    <h3>{verdict(result.score)}</h3>
                    <p className="muted">
                      {result.matched.length} of {result.matched.length + result.missing.length} keywords found. The score also checks the job title{result.education ? ', education' : ''} and ATS format.
                    </p>
                    <Progress before={baseline} after={result.score} onShare={() => setShareOpen(true)} />
                  </div>
                  <ScoreBreakdown analysis={result} />
                  <button className={`btn ${active ? 'ghost' : ''} save-btn`} onClick={() => setSaveOpen(true)}>
                    {active ? 'Saved · Update' : 'Save application'}
                  </button>
                </div>

                <ReportCard jobTitle={jobTitle} posting={keptText(cleaned)} resume={resume} result={result} checklist={checklist} letter={letter} jd={jd} />

                <AtsChecksCard analysis={result} />

                {checklist && (
                  <RequirementsCard checklist={checklist} onPick={name => { if (result.missing.some(m => m.name === name)) setSelected(name); }} />
                )}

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
                          onAdd={() => { addTerm(selectedTerm); setSelected(null); }}
                          onClose={() => setSelected(null)}
                        />
                      )}
                    </>
                  )}
                </div>

                <details className="card more">
                  <summary>More details: keywords you have, experience asked for, wording</summary>
                  <h4>Already in your resume</h4>
                  <TermList terms={result.matched} kind="matched" />
                  {result.matched.some(t => t.skillsOnly) && <p className="muted small">Dashed = only in your Skills list, not shown in a bullet.</p>}
                  {result.years.length > 0 && (
                    <>
                      <h4>Experience the posting asks for</h4>
                      <ul className="plain">{result.years.map((y, i) => <li key={i}>{y}</li>)}</ul>
                    </>
                  )}
                  {(result.weakPhrases.length > 0 || result.overused.length > 0) && (
                    <>
                      <h4>Wording to tighten</h4>
                      {result.weakPhrases.length > 0 && <p>Weak phrases: {result.weakPhrases.map(p => <span key={p} className="pill warn">{p}</span>)}</p>}
                      {result.overused.length > 0 && <p>Repeated a lot: {result.overused.map(o => <span key={o.word} className="pill warn">{o.word} ×{o.count}</span>)}</p>}
                    </>
                  )}
                </details>
              </>
            )}
          </section>
        </main>
      )}

      <footer className="foot">
        Snipfit checks keywords, job title, education and ATS format. No tool can see exactly how an employer's ATS ranks resumes.
        <span className="foot-links">
          <button className="link small" onClick={() => go('about')}>About &amp; how to use</button>
          <button className="link small" onClick={() => go('privacy')}>Privacy</button>
          {SITE.feedbackUrl && <a className="link small" href={SITE.feedbackUrl} target="_blank" rel="noopener noreferrer">Feedback</a>}
          {SITE.supportUrl && <a className="link small" href={SITE.supportUrl} target="_blank" rel="noopener noreferrer">☕ Buy me a coffee</a>}
        </span>
      </footer>
      {dialog}
      {share}
      {toastEl}
    </div>
  );
}

function readRoute(): Route {
  const h = window.location.hash;
  if (h.startsWith('#/edit')) return 'edit';
  if (h.startsWith('#/privacy')) return 'privacy';
  if (h.startsWith('#/build')) return 'build';
  if (h.startsWith('#/about')) return 'about';
  if (h.startsWith('#/applications')) return 'tracker';
  return 'home';
}

function sectionKey(s: Section): string {
  return `${s.heading.toLowerCase()}|${s.lines[0] ?? ''}`;
}
