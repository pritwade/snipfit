// Helpers for tailoring a resume to a posting.
import type { Term } from './match';

const SKILLS_HEADING = /^\s*(technical\s+|core\s+|key\s+)?(skills|competencies|tools|technologies|tech stack)\b\s*[:|-]?\s*(.*)$/i;

// Adds a term to the resume's Skills line. Returns the new resume text.
// Finds a "Skills" heading; adds to the text on that line, or the first line under it.
// With no Skills section, adds one at the end.
export function addToSkills(resume: string, term: string): string {
  const lines = resume.split('\n');
  const idx = lines.findIndex(l => SKILLS_HEADING.test(l) && l.trim().split(/\s+/).length <= 40);

  if (idx === -1) {
    const trimmed = resume.replace(/\s+$/, '');
    return `${trimmed}${trimmed ? '\n\n' : ''}Skills\n${term}`;
  }

  const rest = lines[idx].match(SKILLS_HEADING)?.[3] ?? '';
  if (rest.trim()) {
    lines[idx] = appendItem(lines[idx], term);
    return lines.join('\n');
  }

  // Heading on its own line: add to the first non-empty line below it.
  for (let i = idx + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (/^\s*[A-Z][A-Za-z &]{2,30}:?\s*$/.test(lines[i]) && i > idx + 1) break; // reached the next heading
    lines[i] = appendItem(lines[i], term);
    return lines.join('\n');
  }
  lines.splice(idx + 1, 0, term);
  return lines.join('\n');
}

function appendItem(line: string, term: string): string {
  const trimmed = line.replace(/[\s,;|]+$/, '');
  const sep = trimmed.includes('|') && !trimmed.includes(',') ? ' | ' : trimmed.includes(';') && !trimmed.includes(',') ? '; ' : ', ';
  return `${trimmed}${sep}${term}`;
}

// Where a missing term usually belongs on a resume.
export function whereItFits(term: Term): { place: string; tip: string; canAddToSkills: boolean } {
  switch (term.group) {
    case 'Tools & tech':
      return {
        place: 'Skills section, and a bullet point if you used it on the job',
        tip: `List it under Skills. If you used ${term.name} at work, also name it in a bullet, e.g. "Built … in ${term.name}, cutting … by X%".`,
        canAddToSkills: true,
      };
    case 'Certifications':
      return { place: 'Certifications section', tip: 'Add it only if you hold it or are actively studying for it (write "in progress").', canAddToSkills: true };
    case 'Methods':
      return {
        place: 'A bullet point under your experience',
        tip: `Show it as something you did, e.g. "Used ${term.name.toLowerCase()} to …, resulting in …". You can also add it to Skills.`,
        canAddToSkills: true,
      };
    case 'Business':
      return {
        place: 'A bullet point or your summary',
        tip: `Describe a time you did it, e.g. "Led ${term.name.toLowerCase()} with … to deliver …".`,
        canAddToSkills: true,
      };
    case 'Soft skills':
      return {
        place: 'A bullet point that proves it',
        tip: `Recruiters skim past "${term.name}" in a skills list. Show it instead, e.g. "Presented findings to 5 senior stakeholders…".`,
        canAddToSkills: false,
      };
    default:
      return {
        place: 'Wherever it truthfully fits: summary or a bullet',
        tip: 'The posting repeats this phrase. If it describes your work, use the same wording.',
        canAddToSkills: false,
      };
  }
}

// A sensible default name for a saved version, from the posting's first line.
export function guessJobTitle(jd: string): string {
  const first = jd.split('\n').map(l => l.trim()).find(l => l && l.length <= 80 && !/^(about|job description)/i.test(l));
  return first ? first.replace(/[·|].*$/, '').trim().slice(0, 60) : 'Untitled job';
}
