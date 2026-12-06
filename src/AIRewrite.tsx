import { useEffect, useRef, useState } from 'react';
import { aiStatus, checkRewrite, createSession, rewriteBullet, type AIStatus } from './lib/chromeAI';
import { listBullets, replaceBullet, type BulletRef, type Highlight } from './lib/autoTailor';

interface Props {
  resume: string;
  jobTitle: string;
  keywords: string[];
  onApply: (resume: string, added: string[], marks: Highlight[]) => void;
}

interface Suggestion { b: BulletRef; rewrite: string; state: 'open' | 'accepted' | 'skipped' }

// Rewrites bullets with Chrome's built-in AI. Each suggestion is shown next to the original to accept or skip.
export default function AIRewrite({ resume, jobTitle, keywords, onApply }: Props) {
  const [status, setStatus] = useState<AIStatus>('checking');
  const [download, setDownload] = useState<number | null>(null);
  const [run, setRun] = useState<{ done: number; total: number } | null>(null);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [held, setHeld] = useState(0); // rewrites held back by the checks
  const [error, setError] = useState('');
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    aiStatus().then(s => { if (live) setStatus(s); });
    return () => { live = false; stop.current?.abort(); };
  }, []);

  const start = async () => {
    setError('');
    setItems([]);
    setHeld(0);
    const bullets = listBullets(resume);
    if (!bullets.length) { setError('No bullet points found. Bullets are lines that start with • or -.'); return; }
    const ctl = new AbortController();
    stop.current = ctl;
    let session;
    try {
      session = await createSession(f => { setStatus('downloading'); setDownload(f); }, ctl.signal);
      setStatus('available');
      setDownload(null);
    } catch (e) {
      setError(e instanceof Error ? `Chrome could not start its AI: ${e.message}` : 'Chrome could not start its AI.');
      setStatus(await aiStatus());
      return;
    }
    setRun({ done: 0, total: bullets.length });
    try {
      for (let i = 0; i < bullets.length; i++) {
        if (ctl.signal.aborted) break;
        try {
          const rewrite = await rewriteBullet(session, bullets[i].text, { title: jobTitle, keywords }, ctl.signal);
          const problem = checkRewrite(bullets[i].text, rewrite);
          if (!problem) setItems(list => [...list, { b: bullets[i], rewrite, state: 'open' }]);
          else if (problem !== 'same') setHeld(h => h + 1);
        } catch (e) {
          if (ctl.signal.aborted) break;
          console.warn('Rewrite failed', e);
          setHeld(h => h + 1);
        }
        setRun({ done: i + 1, total: bullets.length });
      }
    } finally {
      session.destroy();
      setRun(r => (r ? { ...r, done: r.total } : r));
      stop.current = null;
      setRun(null);
    }
  };

  const accept = (s: Suggestion) => {
    const next = replaceBullet(resume, s.b, s.rewrite);
    if (next === resume) { setItems(list => list.map(x => (x === s ? { ...x, state: 'skipped' } : x))); return; }
    onApply(next, [], [{ word: s.rewrite }]);
    setItems(list => list.map(x => (x === s ? { ...x, state: 'accepted' } : x)));
  };

  const acceptAll = () => {
    const open = items.filter(x => x.state === 'open');
    const next = open.reduce((r, s) => replaceBullet(r, s.b, s.rewrite), resume);
    if (next !== resume) onApply(next, [], open.map(s => ({ word: s.rewrite })));
    setItems(list => list.map(x => (x.state === 'open' ? { ...x, state: 'accepted' } : x)));
  };

  const skip = (s: Suggestion) => setItems(list => list.map(x => (x === s ? { ...x, state: 'skipped' } : x)));
  const open = items.filter(x => x.state === 'open');

  if (status === 'checking') return <p className="muted small">Checking whether this browser has built-in AI…</p>;

  if (status === 'unsupported' || status === 'unavailable') {
    return (
      <div className="ai-note small">
        <strong>AI rewrite isn't available here.</strong>
        <p>
          {status === 'unsupported'
            ? 'It uses the AI built into Google Chrome (version 148 or newer) on a Windows, Mac or Linux computer. It doesn\'t work in other browsers or on phones.'
            : 'Chrome is here, but its built-in AI can\'t run on this computer. It needs about 22 GB of free disk space, and either a graphics card with more than 4 GB of memory or 16 GB of RAM.'}
        </p>
        <p className="muted">Light and Strong work in every browser.</p>
      </div>
    );
  }

  return (
    <div className="ai-rewrite">
      <p className="muted small">
        Rewrites each bullet using the posting's words. It runs on your computer with Chrome's built-in AI, so your resume
        isn't sent anywhere. It can't add numbers or tools you didn't write: rewrites that try are thrown out.
      </p>

      {status === 'downloadable' && !run && (
        <p className="small ai-note">Chrome will download its AI model the first time (a large, one-time download). After that it starts right away.</p>
      )}
      {download !== null && (
        <div className="ai-progress" role="progressbar" aria-valuenow={Math.round(download * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${Math.round(download * 100)}%` }} />
          <em className="small">Chrome is downloading its AI model: {Math.round(download * 100)}%</em>
        </div>
      )}

      {run ? (
        <div className="at-foot">
          <span className="small">Rewriting bullet {Math.min(run.done + 1, run.total)} of {run.total}…</span>
          <button className="btn ghost" onClick={() => stop.current?.abort()}>Stop</button>
        </div>
      ) : (
        <div className="at-foot">
          <button className="btn" onClick={start} disabled={download !== null}>
            {items.length ? 'Rewrite again' : status === 'downloadable' ? 'Turn on AI and rewrite my bullets' : '✨ Rewrite my bullets'}
          </button>
          {open.length > 1 && <button className="btn ghost" onClick={acceptAll}>Accept all {open.length}</button>}
        </div>
      )}

      {error && <p className="note error small">{error}</p>}
      {held > 0 && !run && <p className="muted small">{held} rewrite{held === 1 ? ' was' : 's were'} held back because {held === 1 ? 'it' : 'they'} changed a number or a tool.</p>}

      {items.length > 0 && (
        <p className="small ai-warn">Read each one before accepting. The checks catch new numbers and tools, but the AI can still add a detail that isn't true for you.</p>
      )}
      {items.length > 0 && (
        <ul className="ai-list">
          {items.map((s, i) => (
            <li key={i} className={s.state}>
              <span className="ai-old small">{s.b.text}</span>
              <span className="ai-new">{s.rewrite}</span>
              {s.state === 'open' ? (
                <span className="ai-actions">
                  <button className="btn small-btn" onClick={() => accept(s)}>Accept</button>
                  <button className="link small" onClick={() => skip(s)}>Skip</button>
                </span>
              ) : (
                <span className="muted small">{s.state === 'accepted' ? '✓ Accepted' : 'Skipped'}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!run && items.length === 0 && status === 'available' && !error && held === 0 && (
        <p className="muted small">Check each rewrite before accepting. Small AI models can get things wrong.</p>
      )}
    </div>
  );
}
