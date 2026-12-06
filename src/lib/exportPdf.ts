// Builds an ATS-friendly PDF from the resume structure: one column, real selectable text,
// standard fonts, no images or tables. The editor's preview renders this same file.
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { parseLinks, stripLinks } from './links';
import type { ResumeDoc } from './resumeModel';
import { DEFAULT_STYLE, GAP_FACTOR, LINE_FACTOR, type ResumeStyle } from './style';

const PAGE_W = 612; // US Letter, points
const PAGE_H = 792;
const INK = rgb(0.1, 0.1, 0.1);
const SOFT = rgb(0.3, 0.3, 0.3);

interface Run { text: string; bold: boolean; url?: string; glue?: boolean } // glue = no space before this word
type LinkFn = (page: PDFPage, rect: [number, number, number, number], url: string) => void;
const LINK = rgb(0.1, 0.31, 0.55);

export async function buildPdf(doc: ResumeDoc, style: ResumeStyle = DEFAULT_STYLE): Promise<Uint8Array> {
  return (await layout(doc, style)).pdf.save();
}

// Lays out the resume. Also reports the page count and how many body lines spill onto the last page.
async function layout(doc: ResumeDoc, style: ResumeStyle) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${doc.name} Resume`);
  pdf.setAuthor(doc.name);
  pdf.setCreator('Snipfit');
  const serif = style.font === 'serif';
  const regular = await pdf.embedFont(serif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await pdf.embedFont(serif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);

  const { top: MT, bottom: MB, left: ML, right: MR } = style.margins;
  const TEXT_W = PAGE_W - ML - MR;
  const centreX = (w: number) => ML + (TEXT_W - w) / 2; // centred within the text area
  const body = style.size;
  const SIZE = { name: style.nameSize, contact: Math.max(8, body - 1), heading: style.headingSize, entry: style.entrySize, body };
  const ENTRY_LEAD = SIZE.entry * LINE_FACTOR[style.spacing];
  const LEAD = body * LINE_FACTOR[style.spacing];
  const G = GAP_FACTOR[style.spacing];
  const safe = makeSanitizer(regular);
  // A clickable area over linked text that opens its web address.
  const addLink: LinkFn = (pg, rect, url) => {
    const annot = pdf.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) },
    });
    pg.node.addAnnot(pdf.context.register(annot));
  };

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MT;

  const newPage = () => { page = pdf.addPage([PAGE_W, PAGE_H]); y = PAGE_H - MT; };
  const need = (h: number) => { if (y - h < MB) newPage(); };

  // Name and contact, centred.
  if (doc.name) {
    const t = safe(stripLinks(doc.name));
    const w = bold.widthOfTextAtSize(t, SIZE.name);
    y -= SIZE.name;
    page.drawText(t, { x: style.nameAlign === 'center' ? centreX(w) : ML, y, size: SIZE.name, font: bold, color: INK });
    y -= 6;
  }
  for (const c of doc.contact) {
    for (const line of wrapRuns(linkRuns(c, false, safe), TEXT_W, SIZE.contact, regular, bold)) {
      const w = lineWidth(line, SIZE.contact, regular, bold);
      y -= SIZE.contact + 3;
      drawRuns(page, line, style.nameAlign === 'center' ? centreX(w) : ML, y, SIZE.contact, regular, bold, SOFT, addLink);
    }
  }
  y -= 4;

  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      need(SIZE.heading + 10 * G + LEAD * 2); // keep a heading with at least two lines of its section
      y -= 12 * G + SIZE.heading;
      page.drawText(safe(stripLinks(b.text).toUpperCase()), { x: ML, y, size: SIZE.heading, font: bold, color: INK });
      y -= 4;
      if (style.headingRule) page.drawLine({ start: { x: ML, y }, end: { x: PAGE_W - MR, y }, thickness: 0.75, color: SOFT });
      y -= 3;
    } else if (b.kind === 'entry') {
      const right = safe(stripLinks(b.right));
      const rw = right ? regular.widthOfTextAtSize(right, SIZE.entry) : 0;
      const lines = wrapRuns(linkRuns(b.left, true, safe), TEXT_W - (rw ? rw + 12 : 0), SIZE.entry, regular, bold);
      need(ENTRY_LEAD * lines.length + LEAD + 5 * G); // keep a job line with the line after it
      y -= 5 * G;
      lines.forEach((line, i) => {
        y -= ENTRY_LEAD;
        drawRuns(page, line, ML, y, SIZE.entry, regular, bold, INK, addLink);
        if (i === 0 && right) page.drawText(right, { x: PAGE_W - MR - rw, y, size: SIZE.entry, font: regular, color: SOFT });
      });
    } else {
      const runs: Run[] = b.label
        ? [{ text: safe(stripLinks(b.label)) + ': ', bold: true }, ...linkRuns(b.text, false, safe)]
        : linkRuns(b.text, false, safe);
      const indent = b.kind === 'bullet' ? 13 : 0;
      const lines = wrapRuns(runs, TEXT_W - indent, SIZE.body, regular, bold);
      y -= (b.kind === 'bullet' ? 1.5 : 3) * G;
      if (lines.length <= 6) need(LEAD * lines.length); // keep a short bullet or paragraph on one page, like the editor
      lines.forEach((line, i) => {
        need(LEAD);
        y -= LEAD;
        if (i === 0 && b.kind === 'bullet') page.drawText('•', { x: ML + 3, y, size: SIZE.body, font: regular, color: INK });
        drawRuns(page, line, ML + indent, y, SIZE.body, regular, bold, INK, addLink);
      });
    }
  }

  const lastPageLines = Math.ceil((PAGE_H - MT - y) / LEAD);
  return { pdf, pages: pdf.getPageCount(), lastPageLines };
}

// Text with [label](url) links or bare addresses -> runs, made safe for the standard fonts.
function linkRuns(text: string, bold: boolean, safe: (s: string) => string): Run[] {
  return parseLinks(text).map(s => ({ text: safe(s.text), bold, url: s.url }));
}

// Word-wrap runs of regular and bold text to a width.
function wrapRuns(runs: Run[], width: number, size: number, regular: PDFFont, bold: PDFFont): Run[][] {
  const words: Run[] = [];
  let prevEndsWithSpace = true;
  for (const r of runs) {
    const parts = r.text.split(/\s+/);
    parts.forEach((w, k) => {
      if (!w) return;
      // A word glues to the one before when nothing separated them, e.g. "LinkedIn" + ",".
      const glue = k === 0 && !/^\s/.test(r.text) && !prevEndsWithSpace && words.length > 0;
      words.push({ text: w, bold: r.bold, url: r.url, glue });
    });
    if (r.text) prevEndsWithSpace = /\s$/.test(r.text);
  }
  const lines: Run[][] = [];
  let line: Run[] = [];
  let lw = 0;
  const space = regular.widthOfTextAtSize(' ', size);
  for (const w of words) {
    const ww = (w.bold ? bold : regular).widthOfTextAtSize(w.text, size);
    const gap = line.length && !w.glue ? space : 0;
    if (line.length && lw + gap + ww > width && !w.glue) {
      lines.push(line);
      line = [];
      lw = 0;
    }
    lw += (line.length && !w.glue ? space : 0) + ww;
    line.push(line.length ? w : { ...w, glue: false });
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

function lineWidth(line: Run[], size: number, regular: PDFFont, bold: PDFFont): number {
  const space = regular.widthOfTextAtSize(' ', size);
  return line.reduce((a, w, i) => a + (i && !w.glue ? space : 0) + (w.bold ? bold : regular).widthOfTextAtSize(w.text, size), 0);
}

function drawRuns(page: PDFPage, line: Run[], x: number, y: number, size: number, regular: PDFFont, bold: PDFFont, color: ReturnType<typeof rgb>, addLink?: LinkFn) {
  // Draw consecutive words with the same weight and link as one string, so the PDF text copies cleanly.
  const space = regular.widthOfTextAtSize(' ', size);
  let cx = x;
  let i = 0;
  while (i < line.length) {
    const { bold: isBold, url } = line[i];
    if (i > 0 && !line[i].glue) cx += space;
    let text = line[i++].text;
    while (i < line.length && line[i].bold === isBold && line[i].url === url) text += (line[i].glue ? '' : ' ') + line[i++].text;
    const font = isBold ? bold : regular;
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: cx, y, size, font, color: url ? LINK : color });
    if (url && addLink) addLink(page, [cx, y - size * 0.25, cx + w, y + size * 0.85], url);
    cx += w;
  }
}

// The standard PDF fonts only cover Western European characters. Swap or drop anything else.
const SWAPS: Record<string, string> = {
  '→': '->', '←': '<-', '✓': '-', '✔': '-', '★': '*', '☆': '*', '▪': '-', '●': '-',
  '◦': '-', '➢': '-', '►': '-', '−': '-', '‑': '-', ' ': ' ', ' ': ' ', ' ': ' ',
  '≤': '<=', '≥': '>=', '≈': '~',
};

export function makeSanitizer(font: PDFFont) {
  const ok = new Map<string, boolean>();
  return (s: string) =>
    [...s.normalize('NFC')]
      .map(ch => {
        if (SWAPS[ch] !== undefined) return SWAPS[ch];
        if (!ok.has(ch)) {
          try { font.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); }
        }
        return ok.get(ch) ? ch : '';
      })
      .join('');
}

// How many pages a resume takes with these settings.
export async function countPages(doc: ResumeDoc, style: ResumeStyle): Promise<number> {
  return (await layout(doc, style)).pages;
}

// How far over one page the resume runs at these settings, in body lines (0 if it fits).
export async function overflowLines(doc: ResumeDoc, style: ResumeStyle): Promise<number> {
  const r = await layout(doc, style);
  return r.pages <= 1 ? 0 : (r.pages - 2) * 50 + r.lastPageLines;
}

// Shrinks spacing, margins and sizes one step at a time until the resume fits on one page.
// Stops at readable limits (body 9.5 pt, 0.4 inch margins). Returns null if it still doesn't fit.
export async function fitToOnePage(doc: ResumeDoc, start: ResumeStyle): Promise<ResumeStyle | null> {
  let s = { ...start, margins: { ...start.margins } };
  if ((await countPages(doc, s)) <= 1) return s;
  const steps: ((x: ResumeStyle) => ResumeStyle | null)[] = [
    x => (x.spacing !== 'compact' ? { ...x, spacing: 'compact' } : null),
    x => shrinkMargins(x, 36, 34),
    x => (x.nameSize > 16 ? { ...x, nameSize: 16 } : null),
    x => (x.headingSize > 10.5 ? { ...x, headingSize: 10.5 } : null),
    x => (x.size > 10 || x.entrySize > 10 ? { ...x, size: Math.min(x.size, 10), entrySize: Math.min(x.entrySize, 10) } : null),
    x => shrinkMargins(x, 30, 29),
    x => (x.headingSize > 10 ? { ...x, headingSize: 10 } : null),
    x => (x.size > 9.5 || x.entrySize > 9.5 ? { ...x, size: Math.min(x.size, 9.5), entrySize: Math.min(x.entrySize, 9.5) } : null),
  ];
  for (const step of steps) {
    const next = step(s);
    if (!next) continue;
    s = next;
    if ((await countPages(doc, s)) <= 1) return s;
  }
  return null;
}

// The tightest readable settings fitToOnePage would try, used to say how much is left to cut.
export function tightestStyle(start: ResumeStyle): ResumeStyle {
  const m = start.margins;
  return {
    ...start,
    spacing: 'compact',
    nameSize: Math.min(start.nameSize, 16),
    headingSize: Math.min(start.headingSize, 10),
    size: Math.min(start.size, 9.5),
    entrySize: Math.min(start.entrySize, 9.5),
    margins: { left: Math.min(m.left, 30), right: Math.min(m.right, 30), top: Math.min(m.top, 29), bottom: Math.min(m.bottom, 29) },
  };
}

function shrinkMargins(x: ResumeStyle, side: number, topBottom: number): ResumeStyle | null {
  const m = x.margins;
  if (m.left <= side && m.right <= side && m.top <= topBottom && m.bottom <= topBottom) return null;
  return { ...x, margins: { left: Math.min(m.left, side), right: Math.min(m.right, side), top: Math.min(m.top, topBottom), bottom: Math.min(m.bottom, topBottom) } };
}
