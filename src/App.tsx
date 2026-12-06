import { useMemo, useState } from 'react';
import { cleanJD, type Section } from './lib/cleanJD';
import { match, type Term } from './lib/match';
import { SAMPLE_JD, SAMPLE_RESUME } from './lib/samples';

export default function App() {
  const [jd, setJd] = useState('');
  const [resume, setResume] = useState('');
  // Sections the user switched back on or off, keyed by heading so edits to the text keep the choice.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});

  const cleaned = useMemo(() => {
    const c = cleanJD(jd);
    for (const s of c.sections) {
      const key = sectionKey(s);
      if (key in overrides) s.keep = overrides[key];
    }
    return c;
  }, [jd, overrides]);

  const result = useMemo(
    () => (jd.trim() && resume.trim() ? match(cleaned, resume) : null),
    [cleaned, resume, jd],
  );

  const toggle = (s: Section) => setOverrides(o => ({ ...o, [sectionKey(s)]: !s.keep }));

  const loadSample = () => {
    setJd(SAMPLE_JD);
    setResume(SAMPLE_RESUME);
    setOverrides({});
  };

  const removedCount = cleaned.sections.filter(s => !s.keep).length + cleaned.removedLines.length;

  return (
    <div className="page">
      <header className="top">
        <div className="brand">
          <span className="logo">snip<b>fit</b></span>
          <span className="tag">Free, unlimited resume match checks</span>
        </div>
        <span className="privacy">Runs in your browser. Nothing is uploaded.</span>
      </header>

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
            <div className="card">
              <h3>What we kept from the posting</h3>
              <p className="muted">
                {removedCount
                  ? `Removed ${removedCount} part${removedCount > 1 ? 's' : ''} that aren't about the job. Click any part to switch it back on or off.`
                  : 'Everything looks like part of the job.'}
              </p>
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
                <details>
                  <summary>{cleaned.removedLines.length} single lines removed</summary>
                  <ul className="lines">
                    {cleaned.removedLines.map((l, i) => (
                      <li key={i}><span className="why">{l.reason}:</span> {l.text}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          <div className="field">
            <label htmlFor="resume">2. Paste your resume</label>
            <textarea
              id="resume"
              value={resume}
              onChange={e => setResume(e.target.value)}
              placeholder="Paste your resume text. The score updates as you edit."
            />
          </div>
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
                    <p className="muted">Add these only if you really have the skill. ★ = listed in the requirements.</p>
                    <TermList terms={result.missing} kind="missing" />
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

function TermList({ terms, kind }: { terms: Term[]; kind: 'missing' | 'matched' }) {
  const groups = GROUP_ORDER.map(g => ({ g, items: terms.filter(t => t.group === g) })).filter(x => x.items.length);
  return (
    <div className="groups">
      {groups.map(({ g, items }) => (
        <div key={g} className="group">
          <span className="group-name">{g === 'Keyword' ? 'Other keywords' : g}</span>
          <div>
            {items.map(t => (
              <span key={t.name} className={`pill ${kind}`} title={`In posting ${t.jdCount}× · in resume ${t.resumeCount}×`}>
                {t.inRequirements && <span className="star">★</span>}
                {t.name}
              </span>
            ))}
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
