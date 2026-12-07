// Match engine: compares a cleaned job posting with a resume.
// Pure text analytics in the browser. No AI, no network.

import type { CleanResult } from './cleanJD';
import { SKILLS, type SkillGroup } from './skills';
import { stripLinks } from './links';
import { isHeading } from './resumeModel';

export interface Term {
  name: string;
  group: SkillGroup | 'Keyword';
  inRequirements: boolean; // appears in a requirements section of the posting
  jdCount: number;
  resumeCount: number;
  weight: number;
  aliases: string[]; // spellings searched for, used to show where a term appears
  skillsOnly?: boolean; // in the resume, but only in the Skills section, not shown in any bullet or summary
}

export interface MatchResult {
  score: number; // 0-100
  matched: Term[];
  missing: Term[];
  overused: { word: string; count: number }[];
  weakPhrases: string[];
  years: string[]; // "3+ years of experience with SQL"
}

const STOPWORDS = new Set(`a about above after again against all am an and any are as at be because been before being below
between both but by can could did do does doing down during each few for from further had has have having he her here hers
herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or
other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these
they this those through to too under until up very was we were what when where which while who whom why will with you your
yours yourself yourselves also may must etc e.g i.e via within across per well using use used including include includes
able ability abilities strong excellent good great proven solid demonstrated working work works worked role job position
candidate candidates team teams company companies opportunity opportunities experience experienced years year plus knowledge
skills skill understanding related relevant required requirements requirement preferred qualifications qualification
responsibilities responsibility duties new key based level high environment one two three various ensure support help
provide provides providing make makes making across wide range time day based like need needs needed looking successful
within within business across ideal following other others areas area applicable equivalent minimum least combination
degree bachelor bachelors master masters diploma field fields hands hands-on`.split(/\s+/));

const WEAK_PHRASES = [
  'responsible for', 'duties included', 'team player', 'hard working', 'hardworking', 'go-getter', 'results-driven',
  'results driven', 'think outside the box', 'synergy', 'helped with', 'worked on', 'various tasks', 'dynamic',
  'self-starter', 'self starter', 'best of breed', 'go to person',
];

// Lowercase, plain-punctuation version of a text, used to show phrases to people.
export function normPlain(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[–—-]/g, ' ')
    .replace(/[^a-z0-9#+./\s']/g, ' ')
    .replace(/(\w)\.(\s|$)/g, '$1 $2') // end-of-sentence dots, keep node.js and .net
    .replace(/\s+/g, ' ')
    .trim();
}

// Words whose short form means something else ("marketing" is not "market").
const NO_STEM = new Set(['marketing', 'accounting', 'networking', 'programming', 'analytics', 'logistics', 'statistics', 'business', 'sales', 'news', 'series', 'process']);

// Reduces a word to a common root so word forms match: dashboards/dashboard, automated/automating/automate,
// analyzed/analyze, policies/policy, planned/planning/plan. Tokens with digits or symbols (c++, ga4, node.js) stay.
export function stem(word: string): string {
  let w = word;
  if (!/^[a-z]+$/.test(w) || w.length < 4 || NO_STEM.has(w)) return w;
  if (w.endsWith('ies') && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (w.endsWith('sses')) w = w.slice(0, -2);
  else if (/(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith('s') && !/(ss|us|sis|xis)$/.test(w)) w = w.slice(0, -1);

  const hasVowel = (s: string) => /[aeiouy]/.test(s);
  let cut = false;
  if (w.endsWith('ing') && w.length - 3 >= 3 && hasVowel(w.slice(0, -3))) { w = w.slice(0, -3); cut = true; }
  else if (w.endsWith('ied') && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (w.endsWith('ed') && !w.endsWith('eed') && w.length - 2 >= 3 && hasVowel(w.slice(0, -2))) { w = w.slice(0, -2); cut = true; }
  if (cut && /([b-df-hj-np-tv-z])\1$/.test(w) && !/(ss|zz)$/.test(w)) w = w.slice(0, -1); // planned → plan
  if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1); // automate → automat, like automated
  return w;
}

// Same normalisation for posting, resume and skill spellings, so they line up: plain text with every word stemmed.
export function norm(text: string): string {
  return normPlain(text).split(' ').map(stem).join(' ');
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function countPhrase(normText: string, phrase: string): number {
  const p = norm(phrase);
  if (!p) return 0;
  const re = new RegExp(`(?<![a-z0-9#+])${escapeRe(p)}(?![a-z0-9#+])`, 'g');
  return (normText.match(re) || []).length;
}

function countExact(raw: string, word: string): number {
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(word)}(?![A-Za-z0-9&])`, 'g');
  return (raw.match(re) || []).length;
}

// Ambiguous short names (R, Go, Swift) are only matched in their exact case, never as a lowercase word.
const exactOnly = (skill: (typeof SKILLS)[number], a: string) => (skill.caseSensitive ?? []).some(w => w.toLowerCase() === a);

export function skillCount(raw: string, normText: string, skill: (typeof SKILLS)[number]): number {
  let n = 0;
  for (const a of new Set(skill.aliases)) {
    if (exactOnly(skill, a)) continue;
    n += countPhrase(normText, a);
  }
  for (const w of skill.caseSensitive ?? []) n += countExact(raw, w);
  // Aliases can overlap ("power bi" inside "power bi data analyst"); one hit per occurrence is enough for scoring.
  return n;
}

// How often each skill appears, longest spellings first. A match inside a longer skill's match is not counted
// again: "clinical documentation" counts for Clinical Documentation, not also for Documentation.
let spellings: { skill: (typeof SKILLS)[number]; a: string; re: RegExp }[] | null = null;
export function skillCounts(raw: string, normText: string): Map<string, number> {
  const out = new Map<string, number>();
  let text = ` ${normText} `;
  spellings ??= SKILLS.flatMap(skill => [...new Set(skill.aliases)].filter(a => !exactOnly(skill, a)).map(a => ({ skill, a: norm(a) })))
    .filter(x => x.a)
    .sort((x, y) => y.a.length - x.a.length)
    .map(x => ({ ...x, re: new RegExp(`(?<![a-z0-9#+])${escapeRe(x.a)}(?![a-z0-9#+])`, 'g') }));
  for (const { skill, re } of spellings) {
    let n = 0;
    text = text.replace(re, m => { n++; return '¦'.repeat(m.length); });
    if (n) out.set(skill.name, (out.get(skill.name) ?? 0) + n);
  }
  for (const skill of SKILLS) {
    for (const w of skill.caseSensitive ?? []) {
      const n = countExact(raw, w);
      if (n) out.set(skill.name, (out.get(skill.name) ?? 0) + n);
    }
  }
  return out;
}

export function tokens(normText: string): string[] {
  return normText.split(' ').map(t => t.replace(/^[./']+|[./']+$/g, '')).filter(Boolean);
}

const STOP_STEMS = new Set([...STOPWORDS].map(stem));

// A word worth counting: not a filler word in any of its forms, not a number.
export function isContentWord(t: string): boolean {
  return t.length > 2 && !STOPWORDS.has(t) && !STOP_STEMS.has(t) && !STOP_STEMS.has(stem(t)) && !/^\d+$/.test(t);
}

// Words and two-word phrases repeated in the posting that are not in the skills list.
// Counted by stem (so "dashboard" and "dashboards" are one), shown in the form the posting uses most.
function extraKeywords(jdRaw: string, skillAliasSet: Set<string>): { term: string; count: number }[] {
  const plain = tokens(normPlain(jdRaw));
  const counts = new Map<string, number>();
  const shown = new Map<string, Map<string, number>>();
  const see = (key: string, form: string) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const m = shown.get(key) ?? new Map<string, number>();
    m.set(form, (m.get(form) ?? 0) + 1);
    shown.set(key, m);
  };
  for (let i = 0; i < plain.length; i++) {
    const a = plain[i];
    if (isContentWord(a)) see(stem(a), a);
    const b = plain[i + 1];
    if (b && isContentWord(a) && isContentWord(b)) see(`${stem(a)} ${stem(b)}`, `${a} ${b}`);
  }
  const out: { term: string; key: string; count: number }[] = [];
  for (const [key, count] of counts) {
    const isBigram = key.includes(' ');
    if (count < (isBigram ? 2 : 3)) continue;
    if (skillAliasSet.has(key)) continue;
    if ([...skillAliasSet].some(a => a.includes(' ') && (a.includes(key) || key.includes(a)))) continue;
    const term = [...shown.get(key)!].sort((x, y) => y[1] - x[1])[0][0];
    out.push({ term, key, count });
  }
  // Prefer bigrams; drop single words already inside a kept bigram.
  out.sort((x, y) => y.count - x.count || y.term.length - x.term.length);
  const kept: { term: string; key: string; count: number }[] = [];
  for (const k of out) {
    if (!k.key.includes(' ') && kept.some(b => b.key.split(' ').includes(k.key))) continue;
    kept.push(k);
    if (kept.length >= 12) break;
  }
  return kept.map(({ term, count }) => ({ term, count }));
}

export function match(clean: CleanResult, resumeText: string): MatchResult {
  const resume = stripLinks(resumeText); // match on what a reader sees, not link addresses
  const kept = clean.sections.filter(s => s.keep);
  const reqRaw = kept.filter(s => s.kind === 'requirements').map(s => s.lines.join('\n')).join('\n');
  const jdRaw = kept.map(s => [s.heading, ...s.lines].join('\n')).join('\n');
  const jdNorm = norm(jdRaw);
  const reqNorm = norm(reqRaw);
  const resNorm = norm(resume);

  const terms: Term[] = [];
  const aliasSet = new Set<string>();
  for (const skill of SKILLS) skill.aliases.forEach(a => aliasSet.add(norm(a)));

  const jdCounts = skillCounts(jdRaw, jdNorm);
  const reqCounts = reqRaw ? skillCounts(reqRaw, reqNorm) : new Map<string, number>();
  const resCounts0 = skillCounts(resume, resNorm);
  for (const skill of SKILLS) {
    const jdCount = jdCounts.get(skill.name) ?? 0;
    if (!jdCount) continue;
    const inReq = (reqCounts.get(skill.name) ?? 0) > 0;
    const resumeCount = resCounts0.get(skill.name) ?? 0;
    const weight = (inReq ? 3 : 2) + Math.min(jdCount - 1, 2) * 0.5;
    terms.push({ name: skill.name, group: skill.group, inRequirements: inReq, jdCount, resumeCount, weight, aliases: skill.caseSensitive
        ? [...skill.aliases.filter(a => !exactOnly(skill, a)), ...skill.caseSensitive]
        : skill.aliases });
  }

  for (const { term, count } of extraKeywords(jdRaw, aliasSet)) {
    if (!term.includes(' ') && isProperNoun(jdRaw, term)) continue; // company or place names, e.g. "Uline", "Toronto"

    const inReq = reqNorm ? countPhrase(reqNorm, term) > 0 : false;
    const resumeCount = countPhrase(resNorm, term);
    const weight = 1 + Math.min(count - 2, 2) * 0.25;
    terms.push({ name: term, group: 'Keyword', inRequirements: inReq, jdCount: count, resumeCount, weight, aliases: [term] });
  }

  // Skills listed in a Skills section but never shown in the experience, projects or summary.
  const rest = withoutSkillsSection(resume);
  const restCounts = skillCounts(rest, norm(rest));
  for (const t of terms) {
    if (!t.resumeCount || t.group === 'Keyword' || t.group === 'Certifications') continue;
    if (rest.trim() !== resume.trim() && !restCounts.get(t.name)) t.skillsOnly = true;
  }

  const total = terms.reduce((a, t) => a + t.weight, 0);
  const got = terms.filter(t => t.resumeCount > 0).reduce((a, t) => a + t.weight, 0);
  const score = total ? Math.round((got / total) * 100) : 0;

  const byWeight = (a: Term, b: Term) => b.weight - a.weight || a.name.localeCompare(b.name);
  const matched = terms.filter(t => t.resumeCount > 0).sort(byWeight);
  const missing = terms.filter(t => t.resumeCount === 0).sort(byWeight);

  // Overused: content words the resume repeats a lot (skills excluded; repeating a skill is fine).
  const resCounts = new Map<string, number>();
  for (const t of tokens(resNorm)) if (isContentWord(t) && !aliasSet.has(t)) resCounts.set(t, (resCounts.get(t) ?? 0) + 1);
  const overused = [...resCounts]
    .filter(([, c]) => c >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  const weakPhrases = WEAK_PHRASES.filter(p => countPhrase(resNorm, p) > 0);

  const years: string[] = [];
  const yearRe = /[^.\n]*?\b\d+\s*\+?\s*(?:(?:-|–|to)\s*\d+\s*)?\+?\s*years?\b[^.\n]*/gi;
  for (const m of jdRaw.matchAll(yearRe)) {
    const line = m[0].replace(/^\s*([•\-*–·▪●◦]|\d+[.)])\s*/, '').trim();
    if (line && !years.includes(line)) years.push(line.length > 140 ? line.slice(0, 137) + '…' : line);
  }

  return { score, matched, missing, overused, weakPhrases, years };
}

// Whether a line mentions a term, in any of its spellings.
export function lineHas(line: string, term: Term): boolean {
  const n = norm(line);
  return term.aliases.some(a => (/[A-Z]/.test(a) ? countExact(line, a) > 0 : countPhrase(n, a) > 0)); // uppercase = exact-case spelling
}

// Lines of the posting that mention a term, so the user sees the context before adding it.
export function mentions(lines: string[], term: Term): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const n = norm(line);
    const hit = term.aliases.some(a =>
      /[A-Z]/.test(a) ? countExact(line, a) > 0 : countPhrase(n, a) > 0, // uppercase = exact-case spelling
    );
    if (hit) out.push(line.replace(/^\s*([•\-*–·▪●◦]|\d+[.)])\s*/, '').trim());
    if (out.length >= 3) break;
  }
  return out;
}

// A single word the posting always capitalises, even mid-sentence, is a name (company, city), not a skill.
function isProperNoun(raw: string, word: string): boolean {
  const re = new RegExp(`(^|[^A-Za-z0-9])(${escapeRe(word)})(?![A-Za-z0-9])`, 'gi');
  let midSentence = false;
  for (const m of raw.matchAll(re)) {
    const found = m[2];
    if (found[0] !== found[0].toUpperCase()) return false; // written in lowercase somewhere
    const before = raw.slice(Math.max(0, (m.index ?? 0) - 3), (m.index ?? 0) + m[1].length);
    if (/[a-z,]\s*$/.test(before)) midSentence = true;
  }
  return midSentence;
}

// The resume without its Skills section (and without "Skills: a, b" lines), to see where skills are proven.
const SKILLS_HEAD = /^\s*(technical\s+|core\s+|key\s+)?(skills|competencies|core competencies|tools|technologies|tech stack|expertise|skills (and|&) tools)\b\s*[:|-]?/i;
export function withoutSkillsSection(resume: string): string {
  const out: string[] = [];
  let inSkills = false;
  for (const l of resume.split('\n')) {
    const head = l.match(SKILLS_HEAD);
    if (head && l.slice(head[0].length).trim() && l.split(/\s+/).length <= 60) continue; // "Skills: SQL, Python"
    if (isHeading(l) || (head && !l.slice(head[0].length).trim())) { inSkills = !!head || /skill|competenc|technolog|tools/i.test(l); if (!inSkills) out.push(l); continue; }
    if (!inSkills) out.push(l);
  }
  return out.join('\n');
}
