import { useMemo, useState } from 'react';
import type { MatchResult } from './lib/match';
import AIRewrite from './AIRewrite';
import { planTailor, spellingHighlights, type Change, type Highlight, type Level } from './lib/autoTailor';

interface Props {
  resume: string;
  result: MatchResult;
  posting: string;
  scoreOf: (resume: string) => number;
  onApply: (resume: string, added: string[], marks: Highlight[]) => void; // marks: new or respelled words, to highlight
  canUndo: boolean;
  onUndo: () => void;
  justDone: { level: Level; labels: string[] } | null; // from the one-click button on the main page
  onDismiss: () => void;
  jobTitle: string;
  highlighted: number; // how many words are marked on the page
  onClearHighlights: () => void;
}

const LEVEL_NOTE: Record<Level, string> = {
  light: 'Adds the skills you tick and writes tool names the way the posting does. Nothing else moves.',
  strong: 'Light, plus moves your most relevant bullets and skills to the top so they are read first.',
};

// One card that tailors the resume in one go. Every change is listed and can be unticked first.
export default function AutoTailor({ resume, result, posting, scoreOf, onApply, canUndo, onUndo, justDone, onDismiss, jobTitle, highlighted, onClearHighlights }: Props) {
  const [mode, setMode] = useState<Level | 'ai'>(justDone?.level ?? 'light');
  const level: Level = mode === 'ai' ? 'strong' : mode;
  const [ticked, setTicked] = useState<Set<string>>(new Set()); // skills the user says they have
  const [unticked, setUnticked] = useState<Set<string>>(new Set()); // suggested changes the user turned off
  const [done, setDone] = useState('');

  const plan = useMemo(() => planTailor(resume, result, posting, level), [resume, result, posting, level]);
  const isOn = (c: Change) => (c.kind === 'add' ? ticked.has(c.id) : !unticked.has(c.id));
  const on = new Set(plan.changes.filter(isOn).map(c => c.id));
  const onKey = [...on].join('|');
  const preview = useMemo(() => (onKey ? plan.apply(resume, new Set(onKey.split('|'))) : resume), [plan, resume, onKey]);
  const after = useMemo(() => (preview === resume ? result.score : scoreOf(preview)), [preview, resume, result.score, scoreOf]);

  const flip = (c: Change) => {
    const [set, setSet] = c.kind === 'add' ? [ticked, setTicked] : [unticked, setUnticked];
    const next = new Set(set);
    if (next.has(c.id)) next.delete(c.id); else next.add(c.id);
    setSet(next);
  };

  const adds = plan.changes.filter(c => c.kind === 'add');
  const others = plan.changes.filter(c => c.kind !== 'add');
  const changed = preview !== resume;

  const apply = () => {
    const added = adds.filter(isOn).map(c => c.term!);
    const respelled = spellingHighlights(resume, others.filter(c => c.kind === 'spelling' && isOn(c)));
    onApply(preview, added, [...added.map(word => ({ word })), ...respelled]);
    setDone(`Applied ${on.size} change${on.size === 1 ? '' : 's'}.`);
    setTicked(new Set());
    setUnticked(new Set());
  };

  return (
    <div className="card auto-tailor">
      <div className="at-head">
        <h3>Auto-tailor</h3>
        <div className="seg" role="radiogroup" aria-label="How much to change">
          {(['light', 'strong', 'ai'] as const).map(l => (
            <button key={l} role="radio" aria-checked={mode === l} className={mode === l ? 'on' : ''} onClick={() => { setMode(l); setDone(''); }}>
              {l === 'light' ? 'Light' : l === 'strong' ? 'Strong' : 'AI rewrite'}
            </button>
          ))}
        </div>
      </div>
      {justDone && (
        <div className="at-done" role="status">
          <button className="icon" onClick={onDismiss} aria-label="Close">×</button>
          {justDone.labels.length ? (
            <>
              <strong>Auto-tailored ({justDone.level === 'light' ? 'Light' : 'Strong'}): {justDone.labels.length} change{justDone.labels.length === 1 ? '' : 's'} made</strong>
              <ul>{justDone.labels.map(l => <li key={l}>{l}</li>)}</ul>
            </>
          ) : (
            <strong>Your resume already had the order and spelling this job wants.</strong>
          )}
          <p className="small">
            {adds.length > 0 ? 'Last step: tick the skills below that you really have, then Apply.' : 'Check the page on the right.'}
            {justDone.labels.length > 0 && canUndo && <> <button className="link small" onClick={() => { onUndo(); onDismiss(); }}>Undo all</button></>}
          </p>
        </div>
      )}
      {highlighted > 0 && (
        <p className="small hl-note">
          New and changed words are <span className="hl-key">highlighted</span> on the page.{' '}
          <button className="link small" onClick={onClearHighlights}>Clear highlights</button>
        </p>
      )}
      {mode === 'ai' ? (
        <AIRewrite
          resume={resume}
          jobTitle={jobTitle}
          keywords={[...result.missing, ...result.matched].sort((a, b) => b.weight - a.weight).map(t => t.name)}
          onApply={onApply}
        />
      ) : <>
      <p className="muted small">{LEVEL_NOTE[level]} It never writes new sentences.</p>

      {plan.changes.length === 0 ? (
        <p className="small">
          {done || 'Nothing to change automatically for this job.'}
          {done && canUndo && <> <button className="link small" onClick={() => { onUndo(); setDone(''); }}>Undo</button></>}
        </p>
      ) : (
        <>
          {adds.length > 0 && (
            <div className="at-group">
              <span className="label">Skills from the posting: tick the ones you have</span>
              <div>
                {adds.map(c => (
                  <button key={c.id} className={`pill clickable at-skill ${ticked.has(c.id) ? 'ticked' : 'missing'}`} aria-pressed={ticked.has(c.id)} onClick={() => flip(c)} title={c.detail}>
                    {ticked.has(c.id) ? '✓ ' : '+ '}{c.label}{c.detail ? ' ★' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {others.length > 0 && (
            <div className="at-group">
              <span className="label">Changes</span>
              <ul className="at-list">
                {others.map(c => (
                  <li key={c.id}>
                    <label>
                      <input type="checkbox" checked={isOn(c)} onChange={() => flip(c)} />
                      <span>
                        {c.label}
                        {c.detail && <span className="muted small at-detail">{c.detail}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="at-foot">
            <button className="btn" disabled={!changed} onClick={apply}>
              {changed ? `Apply ${on.size} change${on.size === 1 ? '' : 's'}` : 'Tick something to apply'}
            </button>
            {changed && (
              <span className="small">
                {after === result.score
                  ? <>Score stays {after}%. The order helps the person reading, not the score.</>
                  : <>Score {result.score}% → <strong className={after > result.score ? 'up' : ''}>{after}%</strong></>}
              </span>
            )}
          </div>
          {done && (
            <p className="added small">
              {done}{canUndo && <> <button className="link small" onClick={() => { onUndo(); setDone(''); }}>Undo</button></>}
            </p>
          )}
          <p className="muted small">Only tick skills you really have. Interviewers will ask about them.</p>
        </>
      )}
      </>}
    </div>
  );
}
