// Cover letter draft, built from the posting and the resume. No AI: it doesn't write claims of its own.
// Evidence comes word for word from the person's own bullets, and the one part it can't know
// ("why this company") is left as a [bracketed] note for them to write.

import type { Analysis } from './analyze';
import type { Checklist } from './requirements';
import { lineHas, withoutSkillsSection, type Term } from './match';
import { isHeading, parseResume } from './resumeModel';
import { guessCompany, guessJobTitle } from './tailor';
import { stripLinks } from './links';

export interface Evidence {
  key: string; // the bullet text, used to remember the user's picks
  bullet: string;
  where: string; // "Maple Retail", from the job line above the bullet
  skills: string[]; // posting skills the bullet shows
  score: number;
}

const BULLET = /^\s*([•\-*–·▪●◦➢►✓]|\d+[.)])\s+/;
const IRREGULAR = new Set(['built', 'wrote', 'led', 'ran', 'made', 'grew', 'cut', 'won', 'taught', 'drove', 'sold', 'set', 'brought', 'began', 'gave', 'kept', 'found', 'took', 'held', 'met', 'spent', 'oversaw', 'drew', 'chose', 'rebuilt', 'rewrote', 'saw', 'spoke', 'stood', 'thought', 'understood', 'shipped', 'put', 'sent', 'got']);

// Bullets from the experience and projects, best evidence for this posting first.
export function evidenceFor(resume: string, terms: Term[]): Evidence[] {
  const lines = withoutSkillsSection(stripLinks(resume)).split('\n');
  const out: Evidence[] = [];
  let where = '';
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (isHeading(l)) { where = ''; continue; }
    if (!BULLET.test(l)) {
      // "Company | Role | Jan 2023 – Present" or "Company - City": the first part names the place.
      where = l.split(/\s+\|\s+|\s+[–-]\s+|,\s+/)[0].trim();
      continue;
    }
    const bullet = l.replace(BULLET, '').trim();
    if (bullet.split(/\s+/).length < 4) continue;
    const skills = terms.filter(t => lineHas(bullet, t));
    const score = skills.reduce((a, t) => a + t.weight, 0) + (/\d|%|\$/.test(bullet) ? 2 : 0) - (/^responsible for|^worked on|^helped with/i.test(bullet) ? 3 : 0);
    out.push({ key: bullet, bullet, where: where.length <= 60 ? where : '', skills: skills.map(t => t.name), score });
  }
  return out.sort((a, b) => b.score - a.score);
}

// One sentence from a bullet: "At Maple Retail, I reduced reporting errors by 30%."
export function evidenceSentence(e: Evidence): string {
  const text = e.bullet.replace(/[.;:,\s]+$/, '');
  const first = text.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '');
  const isVerb = /ed$/.test(first) || IRREGULAR.has(first);
  const body = isVerb ? `I ${text[0].toLowerCase()}${text.slice(1)}` : text;
  if (e.where) return isVerb ? `At ${e.where}, ${body}.` : `At ${e.where}: ${body}.`;
  return isVerb ? `${body[0].toUpperCase()}${body.slice(1)}.` : `${body}.`;
}

const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export interface LetterInput {
  resume: string;
  jd: string;
  analysis: Analysis;
  checklist: Checklist | null;
  picks?: string[]; // evidence keys the user chose; default: the best three
  date?: Date;
}

export function draftCoverLetter(r: LetterInput): string {
  const doc = parseResume(r.resume);
  const name = doc.name || '[Your name]';
  const contact = doc.contact.map(c => stripLinks(c)).join(' | ');
  const title = guessJobTitle(r.jd);
  const role = title && title !== 'Untitled job' ? title : '[job title]';
  const company = guessCompany(r.jd) || '[Company name]';
  const date = (r.date ?? new Date()).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });

  const terms = [...r.analysis.matched, ...r.analysis.missing];
  const all = evidenceFor(r.resume, terms);
  const chosen = r.picks?.length ? all.filter(e => r.picks!.includes(e.key)) : all.slice(0, 3);

  // Skills the posting asks for that the resume shows, requirements first.
  const skills = r.analysis.matched
    .filter(t => t.group !== 'Keyword' && t.group !== 'Soft skills')
    .sort((a, b) => Number(b.inRequirements) - Number(a.inRequirements) || b.weight - a.weight)
    .slice(0, 3)
    .map(t => t.name);
  const years = r.checklist?.yearsYou ?? null;
  // "3 years", "over 3 years": never more than the dates show.
  const yearsText = (y: number) => { const w = Math.floor(y); return `${y - w >= 0.25 ? 'over ' : ''}${w} year${w === 1 ? '' : 's'}`; };
  const fit = skills.length
    ? `${years && years >= 1 ? `I have ${yearsText(years)} of experience, with hands-on work in ` : 'I bring hands-on experience with '}${listOf(skills)}, which this role asks for.`
    : '[One sentence on the experience you bring to this role.]';

  const lines = [
    name,
    contact,
    '',
    date,
    '',
    'Hiring Manager',
    company,
    '',
    'Dear Hiring Manager,',
    '',
    `I'm applying for the ${role} position at ${company}. ${fit}`,
    '',
  ];
  if (chosen.length) {
    lines.push("Here is how my experience matches what you're looking for:");
    chosen.forEach(e => lines.push(`- ${evidenceSentence(e)}`));
    lines.push('');
  }
  lines.push(
    `[Why ${company === '[Company name]' ? 'this company' : company}? Write one or two sentences about what draws you to it: its product, its mission, or something specific in the posting.]`,
    '',
    "I'd welcome the chance to talk about how I can help your team. Thank you for your time and consideration.",
    '',
    'Sincerely,',
    name,
  );
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').replace(/^\n+/, '');
}

// Notes in [brackets] the person still has to replace. Markdown links "[text](url)" don't count.
export function placeholders(letter: string): string[] {
  return [...letter.matchAll(/\[([^\]]+)\](?!\()/g)].map(m => m[1]);
}
