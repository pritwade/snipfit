// Job posting cleaner.
// People paste the whole page: company blurb, benefits, legal text, buttons.
// We split the posting into sections by heading and keep only the parts about the job.
// Everything runs locally; nothing is sent anywhere.

export type SectionKind = 'requirements' | 'responsibilities' | 'job' | 'drop' | 'unknown';

export interface Section {
  id: number;
  heading: string; // '' for text before the first heading
  lines: string[];
  kind: SectionKind;
  keep: boolean;
  reason: string; // why it was kept or removed, shown to the user
}

export interface CleanResult {
  sections: Section[];
  removedLines: { text: string; reason: string }[]; // single junk lines removed from kept sections
}

const REQUIREMENT_HEADINGS = [
  'requirement', 'qualification', 'must have', 'must-have', 'nice to have', 'nice-to-have',
  'what you bring', 'what you\'ll bring', 'what you will bring', 'who you are', 'skills',
  'what we\'re looking for', 'what we are looking for', 'you have', 'you bring', 'preferred',
  'assets', 'experience', 'education', 'competencies', 'ideal candidate', 'about you',
  'bonus points', 'knowledge',
];

const RESPONSIBILITY_HEADINGS = [
  'responsibilit', 'what you\'ll do', 'what you will do', 'what you\'ll be doing', 'duties',
  'key accountabilit', 'day to day', 'day-to-day', 'in this role', 'your role', 'the role',
  'about the role', 'role overview', 'your impact', 'what you will be doing', 'tasks',
];

const JOB_HEADINGS = [
  'job description', 'about the job', 'position summary', 'job summary', 'overview',
  'description', 'the opportunity', 'about the position', 'summary',
];

const DROP_HEADINGS: [string, string][] = [
  ['about us', 'Company description'],
  ['about the company', 'Company description'],
  ['about the team', 'Company description'],
  ['who we are', 'Company description'],
  ['our company', 'Company description'],
  ['our story', 'Company description'],
  ['our mission', 'Company description'],
  ['company overview', 'Company description'],
  ['life at', 'Company description'],
  ['benefit', 'Benefits and perks'],
  ['perks', 'Benefits and perks'],
  ['what we offer', 'Benefits and perks'],
  ['why join', 'Benefits and perks'],
  ['why work', 'Benefits and perks'],
  ['why you\'ll love', 'Benefits and perks'],
  ['what\'s in it for you', 'Benefits and perks'],
  ['compensation', 'Pay and compensation'],
  ['salary', 'Pay and compensation'],
  ['pay range', 'Pay and compensation'],
  ['equal opportunit', 'Legal and equal-opportunity text'],
  ['equal employment', 'Legal and equal-opportunity text'],
  ['eeo', 'Legal and equal-opportunity text'],
  ['diversity', 'Legal and equal-opportunity text'],
  ['inclusion', 'Legal and equal-opportunity text'],
  ['accommodation', 'Legal and equal-opportunity text'],
  ['accessibility', 'Legal and equal-opportunity text'],
  ['disclaimer', 'Legal and equal-opportunity text'],
  ['privacy', 'Legal and equal-opportunity text'],
  ['how to apply', 'Application instructions'],
  ['application process', 'Application instructions'],
  ['next steps', 'Application instructions'],
  ['hiring process', 'Application instructions'],
  ['similar jobs', 'Website text'],
  ['people also viewed', 'Website text'],
  ['more jobs', 'Website text'],
  ['about the company', 'Company description'],
];

// Single lines that are website or legal noise wherever they appear.
const JUNK_LINE_PATTERNS: [RegExp, string][] = [
  [/^(apply( now)?|easy apply|save( job)?|share|report( this)? job|show (more|less)|see more|sign in|log in|promoted|actively recruiting|be an early applicant)$/i, 'Website text'],
  [/\b\d+\+?\s*(applicants|clicked apply)\b/i, 'Website text'],
  [/^(posted|reposted)\b.*\bago\b/i, 'Website text'],
  [/\bcookies?\b.*\b(accept|policy|consent)\b/i, 'Website text'],
  [/\bequal opportunity employer\b/i, 'Legal and equal-opportunity text'],
  [/\bregardless of (race|colou?r|religion|gender|sex|age)\b/i, 'Legal and equal-opportunity text'],
  [/\b(accommodations?|AODA)\b.*\b(request|available|provide|applicants?)\b/i, 'Legal and equal-opportunity text'],
  [/\$\s?\d[\d,]*(\.\d+)?\s*(k)?\s*(-|–|to)\s*\$?\s?\d/i, 'Pay and compensation'],
  [/^(full[- ]time|part[- ]time|contract|permanent|hybrid|remote|on-?site)(\s*[·|,]\s*(full[- ]time|part[- ]time|contract|permanent|hybrid|remote|on-?site))*$/i, 'Website text'],
];

function stripBullet(line: string): string {
  return line.replace(/^\s*([•\-*–·▪●◦]|\d+[.)])\s*/, '').trim();
}

function isHeading(raw: string, next: string | undefined): boolean {
  const line = raw.trim();
  if (!line || line.length > 60) return false;
  if (/^\s*([•\-*–·▪●◦]|\d+[.)])\s+/.test(raw)) return false; // bullets are content
  const words = line.replace(/:$/, '').split(/\s+/);
  if (words.length > 8) return false;
  if (/[.!?]$/.test(line)) return false;
  if (line.endsWith(':')) return true;
  const letters = line.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
  // A short line that matches a known heading word counts as a heading.
  if (classifyHeading(line).kind !== 'unknown') return true;
  // Title-case short line followed by content.
  return !!next && words.length <= 5 && /^[A-Z]/.test(line) && words.every(w => /^[A-Z&'’(]/.test(w) || w.length <= 3);
}

function classifyHeading(heading: string): { kind: SectionKind; reason: string } {
  const h = heading.toLowerCase().replace(/[’]/g, '\'');
  for (const [key, reason] of DROP_HEADINGS) if (h.includes(key)) return { kind: 'drop', reason };
  if (RESPONSIBILITY_HEADINGS.some(k => h.includes(k))) return { kind: 'responsibilities', reason: 'Responsibilities' };
  if (REQUIREMENT_HEADINGS.some(k => h.includes(k))) return { kind: 'requirements', reason: 'Requirements' };
  if (JOB_HEADINGS.some(k => h.includes(k))) return { kind: 'job', reason: 'About the job' };
  return { kind: 'unknown', reason: 'Unlabelled section' };
}

export function cleanJD(text: string): CleanResult {
  const rawLines = text.replace(/\r/g, '').split('\n');
  const sections: Section[] = [];
  let current: Section = { id: 0, heading: '', lines: [], kind: 'unknown', keep: true, reason: '' };

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (!raw.trim()) continue;
    const next = rawLines.slice(i + 1).find(l => l.trim());
    // Page buttons like "Easy Apply" or "Save" look like headings; treat them as lines to remove.
    const junk = JUNK_LINE_PATTERNS.some(([re]) => re.test(stripBullet(raw)));
    if (!junk && isHeading(raw, next)) {
      if (current.heading || current.lines.length) sections.push(current);
      const { kind, reason } = classifyHeading(raw.trim().replace(/:$/, ''));
      current = { id: sections.length, heading: raw.trim().replace(/:$/, ''), lines: [], kind, keep: true, reason };
    } else {
      current.lines.push(raw.trim());
    }
  }
  if (current.heading || current.lines.length) sections.push(current);
  sections.forEach((s, i) => (s.id = i));

  const hasJobSections = sections.some(s => ['requirements', 'responsibilities', 'job'].includes(s.kind));

  for (const s of sections) {
    if (s.kind === 'drop') {
      s.keep = false;
    } else if (s.heading === '') {
      // Text before the first heading is usually the company blurb, or a title and location.
      // Drop it only when the posting has clear job sections and the intro is long.
      const words = s.lines.join(' ').split(/\s+/).length;
      if (hasJobSections && words > 40) {
        s.keep = false;
        s.reason = 'Intro text (usually about the company)';
      } else {
        s.reason = 'Intro text';
      }
    } else if (s.kind === 'unknown') {
      s.reason = 'Unlabelled section, kept to be safe';
    }
  }

  // Remove single junk lines from the sections we keep.
  const removedLines: CleanResult['removedLines'] = [];
  for (const s of sections) {
    if (!s.keep) continue;
    s.lines = s.lines.filter(line => {
      const bare = stripBullet(line);
      for (const [re, reason] of JUNK_LINE_PATTERNS) {
        if (re.test(bare)) {
          removedLines.push({ text: line, reason });
          return false;
        }
      }
      return true;
    });
  }

  return { sections, removedLines };
}

export function keptText(result: CleanResult): string {
  return result.sections
    .filter(s => s.keep)
    .map(s => [s.heading, ...s.lines].filter(Boolean).join('\n'))
    .join('\n\n');
}
