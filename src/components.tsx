import { useState } from 'react';
import type { Term } from './lib/match';
import { whereItFits } from './lib/tailor';

export function TailorPanel({ term, context, onAdd, onClose }: { term: Term; context: string[]; onAdd: () => void; onClose: () => void }) {
  const fit = whereItFits(term);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(term.name);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the word is on screen anyway.
    }
  };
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
        <button className="btn ghost" onClick={copy}>{copied ? 'Copied' : 'Copy word'}</button>
        <span className="muted small">Only add skills you really have. Interviewers will ask.</span>
      </div>
    </div>
  );
}

export function resumeTitle(resume: string): string {
  const first = resume.split('\n').map(l => l.trim()).find(Boolean) ?? 'Resume';
  return first.length > 50 ? first.slice(0, 47) + '…' : first;
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function verdict(score: number): string {
  if (score >= 80) return 'Strong match';
  if (score >= 60) return 'Good match, a few gaps';
  if (score >= 40) return 'Partial match';
  return 'Weak match';
}

const GROUP_ORDER = ['Tools & tech', 'Methods', 'Business', 'Certifications', 'Soft skills', 'Keyword'];

export function TermList({ terms, kind, selected, onSelect }: {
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

export function ScoreRing({ score, size = 110 }: { score: number; size?: number }) {
  const r = 42, c = 2 * Math.PI * r;
  const color = score >= 70 ? 'var(--good)' : score >= 45 ? 'var(--warn)' : 'var(--bad)';
  return (
    <svg width={size} height={size} viewBox="0 0 110 110" role="img" aria-label={`Match score ${score} percent`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
      <circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 55 55)" />
      <text x="55" y="62" textAnchor="middle" fontSize="24" fontWeight="700" fill="var(--ink)">{score}%</text>
    </svg>
  );
}
