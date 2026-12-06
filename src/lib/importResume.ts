import { isHeading as isSectionHeading } from './resumeModel';
import { linkMarkup } from './links';

// Reads a resume file in the browser and returns its text. The file never leaves the device.
// The PDF and Word readers are loaded only when someone uploads a file, to keep the page fast.

export async function readResumeFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const data = await file.arrayBuffer();

  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(data);
  if (name.endsWith('.docx')) return readDocx(data);
  if (name.endsWith('.txt') || file.type.startsWith('text/')) return new TextDecoder().decode(data);
  if (name.endsWith('.doc')) throw new Error('Old .doc files aren\'t supported. Save it as .docx or PDF and try again.');
  throw new Error('Upload a PDF, Word (.docx) or text file.');
}

async function readPdf(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Clickable areas on the page. Text that sits inside one becomes a link.
    const links = (await page.getAnnotations())
      .filter((a: { subtype?: string; url?: string }) => a.subtype === 'Link' && a.url)
      .map((a: { rect: number[]; url: string }) => ({ rect: a.rect, url: a.url }));
    const linkAt = (x: number, y: number) =>
      links.find(l => x >= l.rect[0] - 2 && x <= l.rect[2] + 2 && y >= l.rect[1] - 2 && y <= l.rect[3] + 2)?.url;

    const lines: { str: string; url?: string }[][] = [[]];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const [, , , , x, y] = item.transform as number[];
      const sep = item.hasEOL ? '' : item.str && !item.str.endsWith(' ') ? ' ' : '';
      const line = lines[lines.length - 1];
      if (!links.length || !item.str.trim()) {
        line.push({ str: item.str + sep });
      } else {
        // One text piece can hold a whole line ("Toronto | LinkedIn | GitHub"), with a link over just one word.
        // Estimate where each word sits and give each word the link under its middle.
        const perChar = (item.width ?? 0) / Math.max(1, item.str.length);
        let pos = 0;
        for (const tok of item.str.split(/(\s+)/)) {
          if (!tok) continue;
          const mid = x + (pos + tok.length / 2) * perChar;
          // Separators like "|" or "," are never part of a link.
          const linkable = /[A-Za-z0-9]/.test(tok);
          line.push({ str: tok, url: linkable ? linkAt(mid, y + (item.height ?? 0) / 3) : undefined });
          pos += tok.length;
        }
        if (sep) line.push({ str: sep });
      }
      if (item.hasEOL) lines.push([]);
    }
    pages.push(lines.map(joinPieces).join('\n'));
  }
  const text = unwrap(tidy(pages.join('\n')));
  if (text.replace(/\s/g, '').length < 50) {
    throw new Error('This PDF has almost no text. It may be a scanned image. Try the Word version, or paste the text.');
  }
  return text;
}

async function readDocx(data: ArrayBuffer): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  // HTML keeps what plain text loses: links and list bullets.
  const { value } = await mammoth.convertToHtml({ arrayBuffer: data });
  return tidy(htmlToResumeText(value));
}

// Joins the pieces of one PDF line, writing linked runs as [text](url).
function joinPieces(raw: { str: string; url?: string }[]): string {
  // A space between two words of the same link belongs to that link ("My Portfolio").
  const pieces = raw.map((p, k) =>
    !p.url && !p.str.trim() && raw[k - 1]?.url && raw[k - 1]?.url === raw[k + 1]?.url ? { ...p, url: raw[k - 1].url } : p,
  );
  let out = '';
  let i = 0;
  while (i < pieces.length) {
    const url = pieces[i].url;
    let run = '';
    while (i < pieces.length && pieces[i].url === url) run += pieces[i++].str;
    if (!url) { out += run; continue; }
    const lead = run.match(/^\s*/)![0];
    const trail = run.match(/\s*$/)![0];
    out += lead + linkMarkup(run.trim(), url) + trail;
  }
  return out;
}

// Turns Word's HTML (from mammoth) into resume text: paragraphs on their own lines,
// list items as bullets, and links as [text](url).
export function htmlToResumeText(html: string): string {
  const decode = (s: string) =>
    s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  return decode(
    html
      .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, (_, href, inner) => linkMarkup(decode(inner.replace(/<[^>]+>/g, '')), decode(href)))
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/li>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|tr|div|ul|ol)>/gi, '\n')
      .replace(/<\/t[dh]>/gi, ' | ')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map(l => l.replace(/\s*\|\s*$/, '').trim())
    .filter(Boolean) // Word adds space between paragraphs; the resume layout handles spacing itself
    .join('\n');
}

const BULLET = /^\s*([•\-*–·▪●◦]|\d+[.)])\s+/;

// PDFs break every line at the page edge, so one bullet arrives as 2-3 lines.
// Join a line onto the one before it when the one before ran to (nearly) full width,
// or ended mid-sentence, unless the new line starts a bullet or looks like a heading.
export function unwrap(text: string): string {
  const lines = text.split('\n');
  const lengths = lines.map(l => l.trim().length).filter(n => n > 0).sort((a, b) => a - b);
  const fullWidth = lengths.length ? lengths[Math.floor(lengths.length * 0.9)] : 0;

  const out: string[] = [];
  let lastRawLen = 0; // length of the previous line as it was in the PDF, before joining
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    const prev = out.length ? out[out.length - 1] : '';
    let join = false;
    if (line && prev && !BULLET.test(line)) {
      // Strong signs the sentence continues: the line before ended mid-phrase, or this one starts lowercase.
      const strong = /^[a-z(]/.test(line) || /[,\-–&/]$|\b(and|or|of|the|to|for|with|in|across|by)$/i.test(prev);
      // Weak sign: the line before ran to full width. Not for real section headings or "Company | Role | Dates" lines.
      // Inside a bullet, a short Title Case line ("Monitoring", "Transformation, Data Reconciliation") is the
      // rest of that bullet, so only known headings or ALL CAPS lines stop the join there.
      const inBullet = BULLET.test(prev);
      const headingLike = isSectionHeading(line) || (!inBullet && looksLikeHeading(line));
      const weak = lastRawLen >= fullWidth * 0.75 && !/[.:!?]$/.test(prev) && !headingLike && (line.match(/\|/g) ?? []).length < 2;
      // A short leftover fragment between two bullets ("Monitoring") belongs to the bullet above.
      const next = lines.slice(li + 1).find(l => l.trim())?.trim() ?? '';
      const fragment = inBullet && !isSectionHeading(line) && line.split(/\s+/).length <= 3 && !line.includes('|') &&
        (!next || BULLET.test(next) || isSectionHeading(next));
      join = strong || weak || fragment;
    }
    if (join) {
      out[out.length - 1] = /[a-z]-$/i.test(prev) ? prev + line : `${prev} ${line}`;
    } else {
      out.push(line);
    }
    lastRawLen = line.length;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

function looksLikeHeading(line: string): boolean {
  const words = line.split(/\s+/);
  if (words.length > 5 || /[.,:;]/.test(line)) return false; // headings don't contain commas
  if (line === line.toUpperCase() && /[A-Z]/.test(line)) return true;
  return words.every(w => /^[A-Z&]/.test(w) || ['and', 'of', '&'].includes(w));
}

function tidy(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
