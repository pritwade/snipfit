// Links in resume text. A link whose visible text differs from its address is written
// [LinkedIn](https://linkedin.com/in/name). Bare web addresses and emails are links on their own.

export interface Segment {
  text: string;
  url?: string;
}

const MD_LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
// Web addresses (with or without https://, www. or a known site) and email addresses.
const BARE = /\b((?:https?:\/\/|www\.)[^\s|,;()<>]+|(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com|medium\.com|kaggle\.com|tableau\.com|public\.tableau\.com|[a-z0-9-]+\.(?:vercel\.app|netlify\.app|github\.io))\/?[^\s|,;()<>]*|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

// Turns "linkedin.com/in/x" into "https://linkedin.com/in/x" and an email into "mailto:".
export function normalizeUrl(raw: string): string {
  const u = raw.trim().replace(/[.)\]]+$/, '');
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[^\s@/]+@[^\s@]+\.[a-z]{2,}$/i.test(u)) return `mailto:${u}`;
  return `https://${u}`;
}

// Splits text into plain and linked pieces.
export function parseLinks(text: string): Segment[] {
  const out: Segment[] = [];
  const pushPlain = (s: string) => {
    let last = 0;
    for (const m of s.matchAll(BARE)) {
      const raw = m[0].replace(/[.)\]]+$/, ''); // a sentence's full stop is not part of the address
      const i = m.index ?? 0;
      if (i > last) out.push({ text: s.slice(last, i) });
      out.push({ text: raw, url: normalizeUrl(raw) });
      last = i + raw.length;
    }
    if (last < s.length) out.push({ text: s.slice(last) });
  };
  let last = 0;
  for (const m of text.matchAll(MD_LINK)) {
    const i = m.index ?? 0;
    if (i > last) pushPlain(text.slice(last, i));
    out.push({ text: m[1], url: normalizeUrl(m[2]) });
    last = i + m[0].length;
  }
  if (last < text.length) pushPlain(text.slice(last));
  return out.filter(s => s.text);
}

// The text a reader sees: "[LinkedIn](https://...)" becomes "LinkedIn".
export function stripLinks(text: string): string {
  return text.replace(MD_LINK, '$1');
}

// Writes a link in resume text. If the visible text is already the address, no brackets are needed.
export function linkMarkup(text: string, url: string): string {
  const t = text.trim();
  if (!url || !t) return text;
  const bare = (s: string) => s.replace(/^(https?:\/\/|mailto:)/i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();
  if (bare(t) === bare(url)) return text;
  return `[${t}](${url})`;
}

// ---------- Finding and checking the links in a resume ----------

export interface FoundLink {
  text: string; // what the reader sees
  url: string;
  raw: string; // exactly as written in the resume text
  index: number; // where it starts in the resume text
  line: number; // 1-based line number
  warnings: string[];
}

// Every link in the resume, in order, with anything that looks wrong about it.
export function listLinks(resume: string): FoundLink[] {
  const found: FoundLink[] = [];
  const lineStarts = [0];
  for (let i = 0; i < resume.length; i++) if (resume[i] === '\n') lineStarts.push(i + 1);
  const lineOf = (idx: number) => lineStarts.filter(s => s <= idx).length;

  const taken: [number, number][] = [];
  for (const m of resume.matchAll(MD_LINK)) {
    const index = m.index ?? 0;
    taken.push([index, index + m[0].length]);
    found.push({ text: m[1], url: normalizeUrl(m[2]), raw: m[0], index, line: lineOf(index), warnings: [] });
  }
  for (const m of resume.matchAll(BARE)) {
    const index = m.index ?? 0;
    if (taken.some(([a, b]) => index >= a && index < b)) continue; // part of a [text](url) link
    const raw = m[0].replace(/[.)\]]+$/, '');
    found.push({ text: raw, url: normalizeUrl(raw), raw, index, line: lineOf(index), warnings: [] });
  }
  found.sort((a, b) => a.index - b.index);

  const seen = new Map<string, number>();
  for (const l of found) {
    l.warnings = checkLink(l.text, l.url);
    const key = l.url.toLowerCase().replace(/\/$/, '');
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const l of found) {
    if ((seen.get(l.url.toLowerCase().replace(/\/$/, '')) ?? 0) > 1) l.warnings.push('Same address appears more than once.');
  }
  return found;
}

const SITE_WORDS: [RegExp, RegExp, string][] = [
  [/linkedin/i, /linkedin\.com/i, 'LinkedIn'],
  [/github/i, /github\.(com|io)/i, 'GitHub'],
  [/gitlab/i, /gitlab\.com/i, 'GitLab'],
  [/kaggle/i, /kaggle\.com/i, 'Kaggle'],
  [/behance/i, /behance\.net/i, 'Behance'],
  [/tableau/i, /tableau\.com/i, 'Tableau Public'],
];

export function checkLink(text: string, url: string): string[] {
  const w: string[] = [];
  if (url.startsWith('mailto:')) {
    if (!/^mailto:[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(url)) w.push('This email address looks incomplete.');
    return w;
  }
  let host = '';
  let path = '';
  try {
    const u = new URL(url);
    host = u.hostname;
    path = u.pathname;
  } catch {
    return ['This address is not a valid web address.'];
  }
  if (!/\.[a-z]{2,}$/i.test(host)) w.push('The address has no ending like .com, so it probably won\'t open.');
  if (url.startsWith('http://')) w.push('Uses http:// instead of https://. Most sites work with https.');
  for (const [word, site, name] of SITE_WORDS) {
    if (word.test(text) && !site.test(host)) w.push(`Says "${name}" but goes to ${host}.`);
  }
  if (/linkedin\.com$/i.test(host) && !/^\/(in|pub|company)\//i.test(path)) w.push('LinkedIn profile links usually look like linkedin.com/in/your-name.');
  if (/github\.com$/i.test(host) && (path === '/' || path === '')) w.push('Goes to the GitHub home page, not your profile.');
  return w;
}

// Replaces one link in the resume text. Empty url = turn it back into plain text.
export function replaceLink(resume: string, link: FoundLink, text: string, url: string): string {
  const next = url.trim() ? linkMarkup(text || link.text, normalizeUrl(url)) : (text || link.text);
  return resume.slice(0, link.index) + next + resume.slice(link.index + link.raw.length);
}
