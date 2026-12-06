import type { Checklist, Requirement } from './lib/requirements';
import { formatYears } from './lib/requirements';
import { useState } from 'react';
import type { Term } from './lib/match';
import type { Analysis } from './lib/analyze';
import { shareOf } from './lib/analyze';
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
                <span key={t.name} className={`pill ${kind}${t.skillsOnly ? ' skills-only' : ''}`} title={`In posting ${t.jdCount}× · in resume ${t.resumeCount}×${t.skillsOnly ? ' · only in your Skills list' : ''}`}>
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

// ---------- Requirements checklist ----------

const STATUS_LABEL = { met: 'Met', partial: 'Partly met', missing: 'Missing' } as const;
const STATUS_ICON = { met: '✓', partial: '!', missing: '✕' } as const;

export function RequirementsCard({ checklist, onPick, collapsible = false }: {
  checklist: Checklist;
  onPick?: (skill: string) => void; // click a missing skill to see where it fits
  collapsible?: boolean;
}) {
  const { items, met, partial, missing, yearsYou } = checklist;
  if (!items.length) return null;
  const required = items.filter(i => !i.preferred);
  const preferred = items.filter(i => i.preferred);
  const summary = `${met} of ${items.length} met${partial ? ` · ${partial} partly` : ''}${missing ? ` · ${missing} missing` : ''}`;

  const body = (
    <>
      <div className="req-bar" aria-hidden="true">
        <span className="met" style={{ flex: met }} />
        <span className="partial" style={{ flex: partial }} />
        <span className="missing" style={{ flex: missing }} />
      </div>
      {yearsYou !== null && <p className="muted small">Your resume's job dates add up to about {formatYears(yearsYou)} of experience.</p>}
      {required.length > 0 && <ReqGroup title={preferred.length ? 'Required' : ''} items={required} onPick={onPick} />}
      {preferred.length > 0 && <ReqGroup title="Nice to have" items={preferred} onPick={onPick} />}
    </>
  );

  if (collapsible) {
    return (
      <details className="card req-card" open>
        <summary><span className="summary-title">Requirements checklist</span> <span className="muted small">{summary}</span></summary>
        {body}
      </details>
    );
  }
  return (
    <div className="card req-card">
      <h3>Requirements checklist</h3>
      <p className="muted">{summary}</p>
      {body}
    </div>
  );
}

function ReqGroup({ title, items, onPick }: { title: string; items: Requirement[]; onPick?: (s: string) => void }) {
  return (
    <div className="req-group">
      {title && <span className="group-name">{title}</span>}
      <ul className="req-list">
        {items.map((r, i) => (
          <li key={i} className={`req-item ${r.status}`}>
            <span className="req-icon" aria-label={STATUS_LABEL[r.status]} title={STATUS_LABEL[r.status]}>{STATUS_ICON[r.status]}</span>
            <div className="req-body">
              <p className="req-text">{r.text}</p>
              {(r.found.length > 0 || r.missing.length > 0) && (
                <p className="req-skills">
                  {r.found.map(s => <span key={s} className="mini have">✓ {s}</span>)}
                  {r.missing.map(s =>
                    onPick
                      ? <button key={s} className="mini lack" onClick={() => onPick(s)} title="See where it fits">+ {s}</button>
                      : <span key={s} className="mini lack">✕ {s}</span>,
                  )}
                </p>
              )}
              {r.note && <p className="req-note">{r.note}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// "Started at 52% · now 81% (+29)". Shown once the score has moved from where it started.
export function Progress({ before, after, onShare }: { before: number | null; after: number; onShare?: () => void }) {
  if (before === null || before === after) return null;
  const diff = after - before;
  return (
    <div className={`progress ${diff > 0 ? 'up' : 'down'}`}>
      <span>Started at {before}%</span>
      <span aria-hidden="true">→</span>
      <strong>now {after}%</strong>
      <span className="delta">{diff > 0 ? '+' : ''}{diff}</span>
      {onShare && diff >= 5 && <button className="link small share-link" onClick={onShare}>Share your progress</button>}
    </div>
  );
}

// ---------- Score breakdown and ATS checks ----------

// Where the score's points come from: one row per part, with its share of the total.
export function ScoreBreakdown({ analysis }: { analysis: Analysis }) {
  const { parts } = analysis;
  return (
    <div className="breakdown">
      {parts.map(p => (
        <div key={p.id} className="bd-row" title={`${shareOf(p, parts)}% of the score`}>
          <span className="bd-label">{p.label}</span>
          <span className="bd-bar" aria-hidden="true"><span style={{ width: `${p.score}%` }} className={p.score >= 70 ? 'good' : p.score >= 45 ? 'mid' : 'low'} /></span>
          <span className="bd-value">{p.score}%</span>
          <span className="bd-detail muted small">{p.detail} · counts for {shareOf(p, parts)}% of the score</span>
        </div>
      ))}
    </div>
  );
}

const CHECK_ICON = { pass: '✓', warn: '!', fail: '✕' } as const;

export function AtsChecksCard({ analysis, collapsible = false }: { analysis: Analysis; collapsible?: boolean }) {
  const rows = [
    ...(analysis.title ? [{ id: 'title', label: 'Job title', status: analysis.title.status, detail: analysis.title.detail }] : []),
    ...(analysis.education ? [{ id: 'education', label: 'Education', status: analysis.education.status, detail: analysis.education.detail }] : []),
    ...analysis.checks,
  ];
  const order = { fail: 0, warn: 1, pass: 2 } as const;
  const sorted = [...rows].sort((a, b) => order[a.status] - order[b.status]);
  const issues = rows.filter(r => r.status !== 'pass').length;
  const summary = issues ? `${issues} to fix · ${rows.length - issues} passed` : `All ${rows.length} passed`;
  const body = (
    <ul className="checks">
      {sorted.map(r => (
        <li key={r.id} className={r.status}>
          <span className="check-icon" aria-label={r.status}>{CHECK_ICON[r.status]}</span>
          <span><strong>{r.label}</strong> <span className="small">{r.detail}</span></span>
        </li>
      ))}
    </ul>
  );
  if (collapsible) {
    return (
      <details className="card checks-card" open={issues > 0}>
        <summary><h3>ATS checks</h3> <span className="muted small">{summary}</span></summary>
        {body}
      </details>
    );
  }
  return (
    <div className="card checks-card">
      <div className="label-row"><h3>ATS checks</h3><span className="muted small">{summary}</span></div>
      {body}
    </div>
  );
}
