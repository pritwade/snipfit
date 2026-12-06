// Auto-tailor: changes Snipfit can make to a resume by itself, without AI.
// It never writes new sentences. It only
//   - adds skills the user confirms they have (Light and Strong),
//   - changes a skill's spelling to the posting's spelling, e.g. "PowerBI" → "Power BI" (Light and Strong),
//   - moves the bullets and skills that matter for this job to the top (Strong).
// Each change is listed so the user can untick it before applying.

import { lineHas, type MatchResult, type Term } from './match';
import { addToSkills, SKILLS_HEADING, whereItFits } from './tailor';
import { isHeading } from './resumeModel';

export type Level = 'light' | 'strong';
export type ChangeKind = 'order-bullets' | 'spelling' | 'add' | 'order-skills';

export interface Change {
  id: string;
  kind: ChangeKind;
  label: string;
  detail?: string;
  defaultOn: boolean;
  term?: string; // for 'add': the skill added; for 'spelling': the new spelling
  from?: string; // for 'spelling': the old spelling
}

const BULLET = /^\s*([•\-*–·▪●◦➢►✓]|\d+[.)])\s+/;
const SKILLS_SECTION = /skill|competenc|tools|technolog|tech stack|expertise/i;
// Applied in this order so each step sees the text the step before produced.
const ORDER: ChangeKind[] = ['order-bullets', 'spelling', 'add', 'order-skills'];

const compact = (s: string) => s.toLowerCase().replace(/[\s.\-_/]+/g, '');
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const short = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const bulletText = (l: string) => l.replace(BULLET, '').trim();

// ---------- Where things are in the resume ----------

interface Run { start: number; end: number; under: string } // bullet lines [start, end), and the line above them

// Lines inside a Skills section, plus "Skills: a, b" lines anywhere.
function skillLines(lines: string[]): number[] {
  const out: number[] = [];
  let inSkills = false;
  lines.forEach((l, i) => {
    const inline = l.match(SKILLS_HEADING);
    if (inline && inline[3]?.trim() && l.trim().split(/\s+/).length <= 40) { out.push(i); return; }
    if (isHeading(l) || (inline && !inline[3]?.trim())) { inSkills = SKILLS_SECTION.test(l); return; }
    if (inSkills && l.trim()) out.push(i);
  });
  return out;
}

// A line that continues the bullet above it (pasted text wraps long bullets), not a new job line.
const ENTRY_LIKE = /\||\b(19|20)\d{2}\b|present/i;
const isContinuation = (l: string) => !!l.trim() && !BULLET.test(l) && !isHeading(l) && !ENTRY_LIKE.test(l);

// Groups of bullets one after another, outside the Skills section (a job, a project).
// A bullet's wrapped lines stay with it.
function bulletRuns(lines: string[]): Run[] {
  const skip = new Set(skillLines(lines));
  const runs: Run[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!BULLET.test(lines[i]) || skip.has(i)) { i++; continue; }
    const start = i;
    while (i < lines.length && !skip.has(i) && (BULLET.test(lines[i]) || (i > start && isContinuation(lines[i])))) i++;
    let k = start - 1;
    while (k >= 0 && !lines[k].trim()) k--;
    runs.push({ start, end: i, under: k >= 0 ? lines[k].trim() : '' });
  }
  return runs;
}

// The bullets of a run, each with its wrapped lines.
function bulletsOf(lines: string[], run: Run): string[][] {
  const out: string[][] = [];
  for (let i = run.start; i < run.end; i++) {
    if (BULLET.test(lines[i]) || !out.length) out.push([lines[i]]);
    else out[out.length - 1].push(lines[i]);
  }
  return out;
}

// ---------- Relevance ----------

function relevance(text: string, terms: Term[]): number {
  return terms.reduce((sum, t) => sum + (lineHas(text, t) ? t.weight : 0), 0);
}

// Highest relevance first; equal ones keep their order.
function sortByRelevance<T>(items: T[], score: (x: T) => number): T[] {
  return items.map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).map(o => o.x);
}

function reorderRun(lines: string[], run: Run, terms: Term[]): string[] {
  return sortByRelevance(bulletsOf(lines, run), b => relevance(b.join(' '), terms)).flat();
}

// "Tools: Excel, SQL, Power BI" → the items after the colon, split at top-level commas, ; or |.
function splitItems(line: string): { prefix: string; items: string[]; sep: string } | null {
  const m = line.match(/^(\s*(?:[•\-*–·▪●◦]\s*)?(?:[A-Za-z][A-Za-z0-9 &/+()-]{0,40}:\s*)?)(.*)$/);
  if (!m) return null;
  const body = m[2];
  const sep = body.includes(',') ? ',' : body.includes('|') ? '|' : body.includes(';') ? ';' : '';
  if (!sep) return null;
  const items: string[] = [];
  let depth = 0, cur = '';
  for (const ch of body) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) { items.push(cur.trim()); cur = ''; } else cur += ch;
  }
  items.push(cur.trim());
  const clean = items.filter(Boolean);
  return clean.length >= 2 ? { prefix: m[1], items: clean, sep: sep === ',' ? ', ' : ` ${sep} ` } : null;
}

function reorderSkills(resume: string, terms: Term[]): string {
  const lines = resume.split('\n');
  for (const i of skillLines(lines)) {
    const parts = splitItems(lines[i]);
    if (!parts) continue;
    const sorted = sortByRelevance(parts.items, it => relevance(it, terms));
    lines[i] = parts.prefix + sorted.join(parts.sep);
  }
  return lines.join('\n');
}

// ---------- Spelling ----------

interface Spelling { from: string; to: string; term: string }

// Every way a term is written in some text, with how often.
function spellingsIn(text: string, t: Term): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of t.aliases) {
    const flags = /[A-Z]/.test(a) ? 'g' : 'gi';
    const re = new RegExp(`(?<![A-Za-z0-9#+])${escapeRe(a).replace(/ /g, '[\\s-]?')}(?![A-Za-z0-9#+])`, flags);
    for (const m of text.matchAll(re)) out.set(m[0], (out.get(m[0]) ?? 0) + 1);
  }
  return out;
}

// Spans of link addresses in "[text](url)", which must never change.
function urlSpans(text: string): [number, number][] {
  return [...text.matchAll(/\]\([^)]*\)/g)].map(m => [m.index!, m.index! + m[0].length]);
}

function findSpellings(resume: string, posting: string, terms: Term[]): Spelling[] {
  const out: Spelling[] = [];
  for (const t of terms) {
    if (t.group !== 'Tools & tech' && t.group !== 'Certifications') continue; // names of tools, not ordinary words
    const inPosting = [...spellingsIn(posting, t)].sort((a, b) => b[1] - a[1]);
    if (!inPosting.length) continue;
    const to = inPosting[0][0];
    if (to === to.toLowerCase() && /[a-z]/.test(to)) continue; // the posting wrote it in lowercase mid-sentence; not a reliable spelling
    for (const from of spellingsIn(resume, t).keys()) {
      // Only spelling differences (space, hyphen, dot, capitals), never a different name: "MySQL" stays "MySQL".
      if (from !== to && compact(from) === compact(to) && !out.some(s => s.from === from)) out.push({ from, to, term: t.name });
    }
  }
  return out;
}

function applySpelling(resume: string, s: Spelling): string {
  const spans = urlSpans(resume);
  const re = new RegExp(`(?<![A-Za-z0-9#+])${escapeRe(s.from)}(?![A-Za-z0-9#+])`, 'g');
  return resume.replace(re, (m, offset: number) => (spans.some(([a, b]) => offset >= a && offset < b) ? m : s.to));
}

// ---------- Plan and apply ----------

export interface Plan { changes: Change[]; apply: (resume: string, on: Set<string>) => string }

export function planTailor(resume: string, result: MatchResult, posting: string, level: Level): Plan {
  const terms = [...result.matched, ...result.missing];
  const changes: Change[] = [];
  const spellings = findSpellings(resume, posting, terms);
  const toAdd = result.missing.filter(t => whereItFits(t).canAddToSkills);

  // Strong: bullets.
  const runs = level === 'strong' ? bulletRuns(resume.split('\n')) : [];
  const lines = resume.split('\n');
  runs.forEach((run, n) => {
    const before = bulletsOf(lines, run).map(b => b.join(' '));
    const after = sortByRelevance(before, b => relevance(b, terms));
    if (after.every((l, i) => l === before[i])) return;
    const moved = after.filter((l, i) => before.indexOf(l) > i).map(bulletText);
    changes.push({
      id: `order-bullets:${n}`,
      kind: 'order-bullets',
      label: `Move the most relevant bullets up${run.under ? ` under “${short(run.under, 50)}”` : ''}`,
      detail: moved.length ? `Moves up: ${moved.map(m => `“${short(m, 60)}”`).join(', ')}` : undefined,
      defaultOn: true,
    });
  });

  for (const s of spellings) {
    changes.push({ id: `spelling:${s.from}`, kind: 'spelling', label: `“${s.from}” → “${s.to}”`, detail: 'Written the way the posting writes it', defaultOn: true, term: s.to, from: s.from });
  }

  for (const t of toAdd) {
    changes.push({
      id: `add:${t.name}`,
      kind: 'add',
      label: t.name,
      detail: t.inRequirements ? 'In the requirements' : undefined,
      defaultOn: false, // only skills the person ticks as theirs
      term: t.name,
    });
  }

  if (level === 'strong') {
    if (reorderSkills(resume, terms) !== resume) {
      changes.push({ id: 'order-skills', kind: 'order-skills', label: 'Put the skills this job asks for first in each Skills line', defaultOn: true });
    }
  }

  const apply = (text: string, on: Set<string>): string => {
    let out = text;
    for (const kind of ORDER) {
      for (const c of changes.filter(c => c.kind === kind && on.has(c.id))) {
        if (kind === 'order-bullets') {
          const n = Number(c.id.split(':')[1]);
          const ls = out.split('\n');
          const run = bulletRuns(ls)[n];
          if (run) { ls.splice(run.start, run.end - run.start, ...reorderRun(ls, run, terms)); out = ls.join('\n'); }
        } else if (kind === 'spelling') {
          const s = spellings.find(x => `spelling:${x.from}` === c.id);
          if (s) out = applySpelling(out, s);
        } else if (kind === 'add') {
          const t = toAdd.find(x => `add:${x.name}` === c.id);
          if (t) out = addToSkills(out, t.name, t.group);
        } else {
          out = reorderSkills(out, terms);
        }
      }
      // Strong, with the skills already in order: skills just added still take their place by relevance.
      if (kind === 'order-skills' && level === 'strong' && !changes.some(c => c.kind === 'order-skills')
        && changes.some(c => c.kind === 'add' && on.has(c.id))) out = reorderSkills(out, terms);
    }
    return out;
  };

  return { changes, apply };
}

// ---------- Highlights ----------

// A word to mark on the page. With spots, only in text that holds every piece of one spot,
// so a respelled word is marked where it changed and not where it was already right.
export interface Highlight { word: string; spots?: string[][] }

export const pieces = (text: string) =>
  text.replace(BULLET, '').replace(/^\s*[A-Za-z][A-Za-z0-9 &/+()-]{0,40}:\s+/, '')
    .split(/[,;|]/).map(p => p.trim().toLowerCase()).filter(Boolean);

// Where the given spelling changes land, worked out on the resume before any change.
export function spellingHighlights(resume: string, changes: Change[]): Highlight[] {
  const sp = changes.filter(c => c.kind === 'spelling' && c.from && c.term);
  const all = (l: string) => sp.reduce((t, c) => applySpelling(t, { from: c.from!, to: c.term!, term: '' }), l);
  return sp.map(c => ({
    word: c.term!,
    spots: resume.split('\n')
      .filter(l => applySpelling(l, { from: c.from!, to: c.term!, term: '' }) !== l)
      .map(l => pieces(all(l)).filter(p => p.includes(c.term!.toLowerCase()))),
  }));
}

// ---------- Bullets, for AI rewriting ----------

export interface BulletRef { lines: string[]; text: string; marker: string; under: string }

// Every bullet outside the Skills section, with its wrapped lines joined into one text.
export function listBullets(resume: string): BulletRef[] {
  const lines = resume.split('\n');
  return bulletRuns(lines).flatMap(run => bulletsOf(lines, run).map(b => ({
    lines: b,
    text: bulletText(b.map(l => l.trim()).join(' ')),
    marker: (b[0].match(BULLET)?.[0] ?? '- ').replace(/\s+$/, ' '),
    under: run.under,
  })));
}

// Replaces one bullet (all of its wrapped lines) with new text on one line. Unchanged if the bullet is gone.
export function replaceBullet(resume: string, b: BulletRef, text: string): string {
  const lines = resume.split('\n');
  for (let i = 0; i + b.lines.length <= lines.length; i++) {
    if (b.lines.every((l, k) => lines[i + k] === l)) {
      lines.splice(i, b.lines.length, b.marker + text);
      return lines.join('\n');
    }
  }
  return resume;
}
