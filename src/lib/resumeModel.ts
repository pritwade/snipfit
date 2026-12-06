// Turns plain resume text into a simple document structure that both the PDF and Word exports use.
// The text stays the source of truth: people edit text, and this decides how each line is laid out.

export type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'entry'; left: string; right: string } // "Company | Role | Dates": left part bold, dates right-aligned
  | { kind: 'bullet'; text: string; label?: string } // label = "Category" in "• Category: items"
  | { kind: 'para'; text: string; label?: string };

export interface ResumeDoc {
  name: string;
  contact: string[];
  blocks: Block[];
}

export const KNOWN_HEADINGS = [
  'summary', 'professional summary', 'profile', 'about me', 'objective', 'career objective',
  'experience', 'professional experience', 'work experience', 'employment history', 'relevant experience',
  'projects', 'selected projects', 'personal projects', 'academic projects',
  'skills', 'technical skills', 'core skills', 'key skills', 'core competencies', 'competencies',
  'education', 'certifications', 'certificates', 'licenses and certifications', 'certifications and training',
  'awards', 'achievements', 'publications', 'volunteer experience', 'volunteering', 'languages',
  'interests', 'additional information', 'activities', 'leadership', 'training', 'courses',
];

const BULLET = /^\s*([•\-*–·▪●◦➢►✓]|\d+[.)])\s+/;
const DATE_PART = /((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(19|20)\d{2}|present|current|now/i;
const LABEL = /^([A-Za-z][A-Za-z0-9 &/+\-()]{1,40}):\s+(.+)$/;

export function isHeading(line: string): boolean {
  const t = line.trim().replace(/:$/, '');
  if (!t || t.length > 40 || BULLET.test(line) || t.includes('|')) return false;
  const lower = t.toLowerCase();
  if (KNOWN_HEADINGS.includes(lower)) return true;
  const words = t.split(/\s+/);
  if (words.length > 4) return false;
  // ALL CAPS short line, like "EXPERIENCE" or "TECHNICAL SKILLS".
  return t === t.toUpperCase() && /[A-Z]{3}/.test(t);
}

function isContactLine(line: string): boolean {
  return /@|\+?\d[\d\s().-]{7,}\d|linkedin|github\.com|https?:\/\/|\.com\b|\.io\b|\|/i.test(line);
}

// Splits "Company | Role | Jan 2024 – Present | Remote" so dates sit on the right.
function splitEntry(line: string): { left: string; right: string } {
  const parts = line.split('|').map(p => p.trim()).filter(Boolean);
  const dateIdx = parts.findIndex(p => DATE_PART.test(p) && p.length <= 40);
  if (dateIdx <= 0) return { left: parts.join(' | '), right: '' };
  const right = parts.slice(dateIdx).join(' | ');
  return { left: parts.slice(0, dateIdx).join(' | '), right };
}

export function parseResume(text: string): ResumeDoc {
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, ''));
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const name = (lines[i++] ?? '').trim();

  const contact: string[] = [];
  while (i < lines.length) {
    const l = lines[i].trim();
    if (!l) { i++; continue; }
    if (isHeading(l) || !isContactLine(l) || BULLET.test(l)) break;
    contact.push(l);
    i++;
  }

  const blocks: Block[] = [];
  for (; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trim();
    if (!l) continue;
    if (isHeading(l)) {
      blocks.push({ kind: 'heading', text: l.replace(/:$/, '') });
    } else if (BULLET.test(raw)) {
      const body = raw.replace(BULLET, '').trim();
      const m = body.match(LABEL);
      blocks.push(m && m[1].split(/\s+/).length <= 6 ? { kind: 'bullet', label: m[1], text: m[2] } : { kind: 'bullet', text: body });
    } else if (l.includes('|') && l.length <= 140) {
      blocks.push({ kind: 'entry', ...splitEntry(l) });
    } else {
      const m = l.match(LABEL);
      blocks.push(m && m[1].split(/\s+/).length <= 6 ? { kind: 'para', label: m[1], text: m[2] } : { kind: 'para', text: l });
    }
  }
  return { name, contact, blocks };
}

// File name like "Prit_Wade_Resume_Data_Analyst".
export function fileBaseName(doc: ResumeDoc, jobTitle: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const name = clean(doc.name.split(/\s+/).slice(0, 3).join(' ')) || 'Resume';
  const job = clean(jobTitle).slice(0, 40);
  return [name, 'Resume', job].filter(Boolean).join('_');
}

// ---------- Editing model: sections with stable ids, and back to text ----------

export type Item = Exclude<Block, { kind: 'heading' }> & { id: string };

export interface EditSection {
  id: string;
  heading: string | null; // null = lines before the first heading
  items: Item[];
}

export interface EditDoc {
  name: string;
  contact: string[];
  sections: EditSection[];
}

let counter = 0;
export const uid = (p: string) => `${p}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function toEditDoc(doc: ResumeDoc): EditDoc {
  const sections: EditSection[] = [];
  let current: EditSection = { id: uid('s'), heading: null, items: [] };
  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      if (current.heading !== null || current.items.length) sections.push(current);
      current = { id: uid('s'), heading: b.text, items: [] };
    } else {
      current.items.push({ ...b, id: uid('i') });
    }
  }
  if (current.heading !== null || current.items.length) sections.push(current);
  return { name: doc.name, contact: [...doc.contact], sections };
}

export function fromEditDoc(e: EditDoc): ResumeDoc {
  const blocks: Block[] = [];
  for (const s of e.sections) {
    if (s.heading !== null) blocks.push({ kind: 'heading', text: s.heading });
    for (const { id: _id, ...b } of s.items) blocks.push(b as Block);
  }
  return { name: e.name, contact: e.contact.filter(c => c.trim()), blocks };
}

// Writes the structure back as plain text that parseResume reads the same way.
export function toText(doc: ResumeDoc): string {
  const out: string[] = [doc.name, ...doc.contact];
  for (const b of doc.blocks) {
    switch (b.kind) {
      case 'heading': out.push('', b.text); break;
      case 'entry': out.push(b.right ? `${b.left} | ${b.right}` : b.left.includes('|') ? b.left : `${b.left} |`); break;
      case 'bullet': out.push(`• ${b.label ? `${b.label}: ` : ''}${b.text}`); break;
      case 'para': out.push(b.label ? `${b.label}: ${b.text}` : b.text); break;
    }
  }
  return out.join('\n');
}
