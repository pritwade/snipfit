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
