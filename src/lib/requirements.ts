// Requirements checklist: each requirement line in the posting, checked against the resume.
// This mirrors how recruiter tools show "required and preferred qualifications met / not met".
import type { CleanResult } from './cleanJD';
import { countPhrase, isContentWord, norm, skillCount, tokens } from './match';
import { SKILLS } from './skills';
import { parseResume, toEditDoc } from './resumeModel';
import { stripLinks } from './links';

export type ReqStatus = 'met' | 'partial' | 'missing';

export interface Requirement {
  text: string;
  preferred: boolean; // "nice to have", "asset", "preferred", "bonus"
  status: ReqStatus;
  found: string[]; // skills from this line that the resume has
  missing: string[]; // skills from this line that the resume lacks
  yearsAsked?: number;
  yearsYou?: number; // estimated from the dates on the resume
  note?: string;
}

export interface Checklist {
  items: Requirement[];
  met: number;
  partial: number;
  missing: number;
  yearsYou: number | null;
}

const PREFERRED = /\b(nice to have|nice-to-have|asset|assets|preferred|bonus|a plus|desirable|advantage)\b/i;
const PREFERRED_HEADING = /nice to have|nice-to-have|preferred|asset|bonus/i;
// Lines in a job section that read like requirements even without a "Requirements" heading.
const REQUIREMENT_LIKE = /\b(\d+\+?\s*years?|experience (with|in)|proficien|knowledge of|familiar|degree|bachelor|diploma|certif|ability to|strong .* skills|must have|required)\b/i;

export function buildChecklist(clean: CleanResult, resumeText: string): Checklist {
  const resume = stripLinks(resumeText);
  const kept = clean.sections.filter(s => s.keep);
  let lines: { text: string; preferred: boolean }[] = kept
    .filter(s => s.kind === 'requirements')
    .flatMap(s => s.lines.map(text => ({ text, preferred: PREFERRED_HEADING.test(s.heading) })));
  if (!lines.length) {
    lines = kept.flatMap(s => s.lines.filter(l => REQUIREMENT_LIKE.test(l)).map(text => ({ text, preferred: false })));
  }

  const resNorm = norm(resume);
  const yearsYou = estimateYears(resume);
  const items: Requirement[] = [];

  for (const { text: raw, preferred } of lines) {
    const text = raw.replace(/^\s*([•\-*–·▪●◦]|\d+[.)])\s*/, '').trim();
    if (text.split(/\s+/).length < 3) continue; // fragments like "Remote" or a lone word
    const lineNorm = norm(text);

    const found: string[] = [];
    const missing: string[] = [];
    for (const skill of SKILLS) {
      if (!skillCount(text, lineNorm, skill)) continue;
      (skillCount(resume, resNorm, skill) ? found : missing).push(skill.name);
    }

    const yearsMatch = text.match(/(\d+)\s*\+?\s*(?:(?:-|–|to)\s*\d+\s*)?\+?\s*years?/i);
    const yearsAsked = yearsMatch ? Number(yearsMatch[1]) : undefined;

    let status: ReqStatus;
    let note: string | undefined;
    if (found.length || missing.length) {
      // "dbt or Airflow": having one of them is enough.
      const either = found.length > 0 && /\b(or|either|such as|e\.g\.?|like)\b/i.test(text);
      status = !missing.length || either ? 'met' : found.length ? 'partial' : 'missing';
    } else {
      // No known skills in the line: compare its meaningful words with the resume.
      const words = [...new Set(tokens(lineNorm).filter(isContentWord))];
      const hits = words.filter(w => countPhrase(resNorm, w) > 0 || countPhrase(resNorm, w.replace(/s$/, '')) > 0);
      const share = words.length ? hits.length / words.length : 0;
      status = share >= 0.6 ? 'met' : share >= 0.3 ? 'partial' : 'missing';
      note = 'Checked by wording, so treat it as a rough guide.';
    }

    if (yearsAsked !== undefined && yearsYou !== null) {
      const enough = yearsYou + 0.25 >= yearsAsked;
      if (!enough) status = status === 'met' ? 'partial' : status;
      note = `Asks for ${yearsAsked}+ years. Your resume dates add up to about ${formatYears(yearsYou)}.`;
    }

    items.push({ text, preferred: preferred || PREFERRED.test(text), status, found, missing, yearsAsked, yearsYou: yearsYou ?? undefined, note });
  }

  return {
    items,
    met: items.filter(i => i.status === 'met').length,
    partial: items.filter(i => i.status === 'partial').length,
    missing: items.filter(i => i.status === 'missing').length,
    yearsYou,
  };
}

// ---------- Years of experience from resume dates ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const POINT = String.raw`(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d{2})`;
const RANGE = new RegExp(String.raw`${POINT}\s*(?:-|–|—|to)\s*(?:${POINT}|(present|current|now|today))`, 'i');

function toMonthIndex(mon: string | undefined, year: string, isEnd: boolean): number {
  const m = mon ? MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) : isEnd ? 11 : 0;
  return Number(year) * 12 + Math.max(0, m);
}

// Adds up the date ranges of jobs (Experience sections), merging overlaps. Education is left out.
export function estimateYears(resume: string, today = new Date()): number | null {
  const sections = toEditDoc(parseResume(resume)).sections;
  const isWork = (h: string | null) => !!h && /experience|employment|work history|career/i.test(h);
  const isSchool = (h: string | null) => !!h && /education|certif|training|course/i.test(h);
  const useAll = !sections.some(s => isWork(s.heading));
  const ranges: [number, number][] = [];
  const nowIdx = today.getFullYear() * 12 + today.getMonth();

  for (const s of sections) {
    if (useAll ? isSchool(s.heading) : !isWork(s.heading)) continue;
    for (const it of s.items) {
      if (it.kind !== 'entry') continue;
      const m = `${it.left} | ${it.right}`.match(RANGE);
      if (!m) continue;
      const start = toMonthIndex(m[1], m[2], false);
      const end = m[5] ? nowIdx : toMonthIndex(m[3], m[4], true);
      if (end >= start) ranges.push([start, end + 1]);
    }
  }
  if (!ranges.length) return null;

  ranges.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [cs, ce] = ranges[0];
  for (const [s, e] of ranges.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e);
    else { total += ce - cs; [cs, ce] = [s, e]; }
  }
  total += ce - cs;
  return Math.round((total / 12) * 10) / 10;
}

export function formatYears(y: number): string {
  return `${y} year${y === 1 ? '' : 's'}`;
}
