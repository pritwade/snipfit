// Helpers for tailoring a resume to a posting.
import type { Term } from './match';

export const SKILLS_HEADING = /^\s*(technical\s+|core\s+|key\s+)?(skills|competencies|tools|technologies|tech stack)\b\s*[:|-]?\s*(.*)$/i;

// Which category line a term belongs on, when the Skills section is split into "Category: items" lines.
const CATEGORY_HINTS: Record<string, RegExp> = {
  'Tools & tech': /engineering|platform|tool|technolog|programming|software|cloud|stack|languages|database/i,
  Methods: /analytic|analysis|data|statistic|modell?ing|machine learning|\bai\b/i,
  Business: /business|professional|management|soft|process/i,
  'Soft skills': /professional|soft|interpersonal|business/i,
  Certifications: /certif/i,
};

const CATEGORY_LINE = /^\s*(?:[•\-*–·▪●◦]\s*)?([A-Za-z][A-Za-z &/+-]{1,40}):\s*\S/;

// Adds a term to the resume's Skills section. Returns the new resume text.
// "Skills: a, b" on one line → appended there. A Skills heading with "Category: items" lines under it →
// appended to the category that fits the term's group. A heading with a plain list under it → appended
// to that list. No Skills section → one is added at the end.
export function addToSkills(resume: string, term: string, group?: string): string {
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

  // Lines that belong to the Skills section: until a blank line followed by a heading, or the next heading.
  const body: number[] = [];
  for (let i = idx + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) { if (body.length) break; continue; }
    const isBullet = /^\s*[•\-*–·▪●◦]/.test(l);
    if (!isBullet && !CATEGORY_LINE.test(l) && body.length && /^[A-Z][A-Za-z &]{2,40}$/.test(l.trim())) break; // next heading
    body.push(i);
  }
  if (!body.length) {
    lines.splice(idx + 1, 0, term);
    return lines.join('\n');
  }

  const categories = body.filter(i => CATEGORY_LINE.test(lines[i]));
  let target = body[0];
  if (categories.length) {
    const hint = group ? CATEGORY_HINTS[group] : undefined;
    const byName = hint ? categories.find(i => hint.test(lines[i].match(CATEGORY_LINE)![1])) : undefined;
    target = byName ?? categories[0];
  }
  lines[target] = appendItem(lines[target], term);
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

// A sensible default name for a saved version: the job title near the top of the posting.
// Postings pasted from job sites often start with pay, job type or location, so those lines are skipped.
const ROLE_WORDS = /\b(analyst|engineer|developer|manager|scientist|designer|consultant|specialist|coordinator|associate|administrator|architect|officer|lead|intern|assistant|representative|technician|director|accountant|advisor|strategist|programmer|tester|writer|editor|nurse|teacher|agent|clerk|supervisor|planner|researcher|owner|head of)\b/i;
const NOT_A_TITLE = /\$|\bpay\b|salary|per (year|hour|annum)|\/(yr|hr)\b|full[- ]?time|part[- ]?time|contract|permanent|hybrid|remote|on-?site|applicants?|posted|ago\b|easy apply|^save$|^apply|job description|^about\b|benefits/i;

export function guessJobTitle(jd: string): string {
  // Cut "Data Analyst · Company · City" or "Data Analyst | Company" down to the title part.
  const lines = jd.split('\n').map(l => l.trim().replace(/\s*[·•|].*$/, '').trim()).filter(Boolean).slice(0, 20);
  const usable = lines.filter(l => l.length <= 80 && !NOT_A_TITLE.test(l));
  const role = usable.find(l => ROLE_WORDS.test(l) && l.split(/\s+/).length <= 8);
  const pick = role ?? usable[0] ?? lines[0];
  return pick ? pick.replace(/\s[-–]\s.*$/, '').trim().slice(0, 60) : 'Untitled job';
}

// The company name, from the lines a job site puts at the top ("Uline · Pleasant Prairie, WI"),
// an "About Uline" heading, or the first sentence ("Northwind Financial is one of ...").
export function guessCompany(jd: string): string {
  const lines = jd.split('\n').map(l => l.trim()).filter(Boolean);
  const clean = (s: string) => s.replace(/[.,:;]+$/, '').trim();
  const isLocation = (s: string) => /\b(remote|hybrid|on-?site|[A-Z]{2}\b|ontario|canada|usa|united states)\b/i.test(s) && s.includes(',');
  const looksLikeName = (s: string) =>
    s.length >= 2 && s.length <= 50 && /^[A-Z0-9&]/.test(s) && s.split(/\s+/).length <= 5 &&
    !ROLE_WORDS.test(s) && !NOT_A_TITLE.test(s) && !/^(about|the|our|we|job|position|responsibilities|requirements)\b/i.test(s);

  // "Company · City, ST" or "Company | City" near the top.
  for (const l of lines.slice(0, 12)) {
    const parts = l.split(/\s+[·•|]\s+/);
    if (parts.length >= 2) {
      const first = clean(parts[0]);
      if (looksLikeName(first) && !isLocation(first)) return first;
    }
  }
  // "About Uline" / "About Northwind Financial".
  for (const l of lines) {
    const m = l.match(/^about\s+(.{2,50}?):?$/i);
    if (m && !/^(us|the (job|role|team|company|position)|you|this role)$/i.test(m[1]) && looksLikeName(m[1])) return clean(m[1]);
  }
  // "Northwind Financial is one of ..." / "At Northwind, we ..." / "Join Northwind ...".
  for (const l of lines.slice(0, 30)) {
    const m = l.match(/^(?:at\s+|join\s+)?((?:[A-Z][\w&'.-]*\s?){1,4}?)(?:\s+is\s+(?:a|an|one|the|Canada|North)|,\s+we\b|\s+helps?\b)/);
    if (m && looksLikeName(clean(m[1]))) return clean(m[1]);
  }
  return '';
}
