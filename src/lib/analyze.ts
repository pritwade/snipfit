// The full scan: keywords from match(), plus job title, education and ATS format checks,
// combined into one score with a breakdown that shows where the points come from.

import type { CleanResult } from './cleanJD';
import { keptText } from './cleanJD';
import { match, type MatchResult, type Term } from './match';
import { checksScore, educationCheck, formatChecks, titleCheck, type AtsCheck, type CheckStatus, type EducationCheck, type TitleCheck } from './atsChecks';

export type PartId = 'hard' | 'soft' | 'keywords' | 'title' | 'education' | 'format';
export interface Part { id: PartId; label: string; weight: number; score: number; detail: string }

export interface Analysis extends MatchResult {
  keywordScore: number; // the keyword-only score match() gives
  parts: Part[]; // only the parts that apply to this posting
  checks: AtsCheck[];
  title: TitleCheck | null;
  education: EducationCheck | null;
}

// Share of the overall score. Parts that don't apply (no soft skills asked, no degree asked) drop out
// and the rest scale up.
export const WEIGHTS: Record<PartId, number> = { hard: 50, soft: 10, keywords: 10, title: 10, education: 5, format: 15 };
const LABELS: Record<PartId, string> = {
  hard: 'Hard skills', soft: 'Soft skills', keywords: 'Other keywords', title: 'Job title', education: 'Education', format: 'ATS format',
};

const HARD = new Set(['Tools & tech', 'Methods', 'Business', 'Certifications']);
const statusScore = (s: CheckStatus) => (s === 'pass' ? 100 : s === 'warn' ? 50 : 0);

function termPart(id: PartId, terms: Term[]): Part | null {
  if (!terms.length) return null;
  const total = terms.reduce((a, t) => a + t.weight, 0);
  const got = terms.filter(t => t.resumeCount > 0).reduce((a, t) => a + t.weight, 0);
  const found = terms.filter(t => t.resumeCount > 0).length;
  return { id, label: LABELS[id], weight: WEIGHTS[id], score: Math.round((got / total) * 100), detail: `${found} of ${terms.length} found` };
}

export function analyze(clean: CleanResult, jd: string, resume: string): Analysis {
  const result = match(clean, resume);
  const all = [...result.matched, ...result.missing];
  const title = titleCheck(resume, jd);
  const education = educationCheck(resume, keptText(clean));
  const checks = formatChecks(resume, result.matched);

  const parts = [
    termPart('hard', all.filter(t => HARD.has(t.group))),
    termPart('soft', all.filter(t => t.group === 'Soft skills')),
    termPart('keywords', all.filter(t => t.group === 'Keyword')),
    title && { id: 'title' as const, label: LABELS.title, weight: WEIGHTS.title, score: statusScore(title.status), detail: title.status === 'pass' ? 'In your resume' : title.status === 'warn' ? 'Partly there' : 'Not in your resume' },
    education && { id: 'education' as const, label: LABELS.education, weight: WEIGHTS.education, score: statusScore(education.status), detail: education.status === 'pass' ? 'Meets what is asked' : education.status === 'warn' ? 'Or equivalent experience' : `Asks for ${education.asked}` },
    { id: 'format' as const, label: LABELS.format, weight: WEIGHTS.format, score: checksScore(checks), detail: `${checks.filter(c => c.status === 'pass').length} of ${checks.length} checks passed` },
  ].filter(Boolean) as Part[];

  const w = parts.reduce((a, p) => a + p.weight, 0);
  const score = resume.trim() ? Math.round(parts.reduce((a, p) => a + p.weight * p.score, 0) / w) : 0;
  return { ...result, keywordScore: result.score, score, parts, checks, title, education };
}

// A part's share of the overall score after the parts that don't apply drop out, e.g. "52%".
export function shareOf(part: Part, parts: Part[]): number {
  return Math.round((part.weight / parts.reduce((a, p) => a + p.weight, 0)) * 100);
}

// The overall score if these missing keywords were added (format, title and education stay as they are).
export function scoreWith(a: Analysis, added: Set<string>): number {
  const all = [...a.matched, ...a.missing].map(t => (added.has(t.name) ? { ...t, resumeCount: 1 } : t));
  const parts = a.parts.map(p => {
    const group = p.id === 'hard' ? all.filter(t => HARD.has(t.group)) : p.id === 'soft' ? all.filter(t => t.group === 'Soft skills') : p.id === 'keywords' ? all.filter(t => t.group === 'Keyword') : null;
    return group ? termPart(p.id, group) ?? p : p;
  });
  const w = parts.reduce((x, p) => x + p.weight, 0);
  return Math.round(parts.reduce((x, p) => x + p.weight * p.score, 0) / w);
}

// The fewest missing keywords that lift the overall score to the target, biggest gain first.
export function neededFor(a: Analysis, target: number): { terms: Term[]; reaches: number } | null {
  if (a.score >= target || !a.missing.length) return null;
  const added = new Set<string>();
  const terms: Term[] = [];
  let reaches = a.score;
  while (reaches < target) {
    let best: Term | null = null, bestScore = reaches;
    for (const t of a.missing) {
      if (added.has(t.name)) continue;
      const sc = scoreWith(a, new Set([...added, t.name]));
      if (sc > bestScore || (!best && sc >= bestScore)) { best = t; bestScore = sc; }
    }
    if (!best) break;
    added.add(best.name);
    terms.push(best);
    reaches = bestScore;
  }
  return { terms, reaches };
}
