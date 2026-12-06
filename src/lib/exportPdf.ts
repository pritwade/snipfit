// Builds an ATS-friendly PDF from the resume structure: one column, real selectable text,
// standard fonts, no images or tables. The editor's preview renders this same file.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { ResumeDoc } from './resumeModel';

const PAGE_W = 612; // US Letter, points
const PAGE_H = 792;
const MX = 50; // side margins
const MY = 46; // top and bottom margins
const TEXT_W = PAGE_W - 2 * MX;

const SIZE = { name: 18, contact: 9.5, heading: 11, body: 10.5 };
const LEAD = 13.6; // line height for body text
const INK = rgb(0.1, 0.1, 0.1);
const SOFT = rgb(0.3, 0.3, 0.3);

interface Run { text: string; bold: boolean }

export async function buildPdf(doc: ResumeDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${doc.name} Resume`);
  pdf.setAuthor(doc.name);
  pdf.setCreator('Snipfit');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const safe = makeSanitizer(regular);

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MY;

  const newPage = () => { page = pdf.addPage([PAGE_W, PAGE_H]); y = PAGE_H - MY; };
  const need = (h: number) => { if (y - h < MY) newPage(); };

  // Name and contact, centred.
  if (doc.name) {
    const t = safe(doc.name);
    const w = bold.widthOfTextAtSize(t, SIZE.name);
    y -= SIZE.name;
    page.drawText(t, { x: (PAGE_W - w) / 2, y, size: SIZE.name, font: bold, color: INK });
    y -= 6;
  }
  for (const c of doc.contact) {
    for (const line of wrapRuns([{ text: safe(c), bold: false }], TEXT_W, SIZE.contact, regular, bold)) {
      const w = lineWidth(line, SIZE.contact, regular, bold);
      y -= SIZE.contact + 3;
      drawRuns(page, line, (PAGE_W - w) / 2, y, SIZE.contact, regular, bold, SOFT);
    }
  }
  y -= 4;

  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      need(SIZE.heading + 10 + LEAD * 2); // keep a heading with at least two lines of its section
      y -= 12 + SIZE.heading;
      page.drawText(safe(b.text.toUpperCase()), { x: MX, y, size: SIZE.heading, font: bold, color: INK });
      y -= 4;
      page.drawLine({ start: { x: MX, y }, end: { x: PAGE_W - MX, y }, thickness: 0.75, color: SOFT });
      y -= 3;
    } else if (b.kind === 'entry') {
      const right = safe(b.right);
      const rw = right ? regular.widthOfTextAtSize(right, SIZE.body) : 0;
      const lines = wrapRuns([{ text: safe(b.left), bold: true }], TEXT_W - (rw ? rw + 12 : 0), SIZE.body, regular, bold);
      need(LEAD * lines.length + 5);
      y -= 5;
      lines.forEach((line, i) => {
        y -= LEAD;
        drawRuns(page, line, MX, y, SIZE.body, regular, bold, INK);
        if (i === 0 && right) page.drawText(right, { x: PAGE_W - MX - rw, y, size: SIZE.body, font: regular, color: SOFT });
      });
    } else {
      const runs: Run[] = b.label ? [{ text: safe(b.label) + ':', bold: true }, { text: safe(b.text), bold: false }] : [{ text: safe(b.text), bold: false }];
      const indent = b.kind === 'bullet' ? 13 : 0;
      const lines = wrapRuns(runs, TEXT_W - indent, SIZE.body, regular, bold);
      y -= b.kind === 'bullet' ? 1.5 : 3;
      lines.forEach((line, i) => {
        need(LEAD);
        y -= LEAD;
        if (i === 0 && b.kind === 'bullet') page.drawText('•', { x: MX + 3, y, size: SIZE.body, font: regular, color: INK });
        drawRuns(page, line, MX + indent, y, SIZE.body, regular, bold, INK);
      });
    }
  }

  return pdf.save();
}

// Word-wrap runs of regular and bold text to a width.
function wrapRuns(runs: Run[], width: number, size: number, regular: PDFFont, bold: PDFFont): Run[][] {
  const words: Run[] = [];
  for (const r of runs) for (const w of r.text.split(/\s+/).filter(Boolean)) words.push({ text: w, bold: r.bold });
  const lines: Run[][] = [];
  let line: Run[] = [];
  let lw = 0;
  const space = regular.widthOfTextAtSize(' ', size);
  for (const w of words) {
    const ww = (w.bold ? bold : regular).widthOfTextAtSize(w.text, size);
    if (line.length && lw + space + ww > width) {
      lines.push(line);
      line = [];
      lw = 0;
    }
    lw += (line.length ? space : 0) + ww;
    line.push(w);
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

function lineWidth(line: Run[], size: number, regular: PDFFont, bold: PDFFont): number {
  const space = regular.widthOfTextAtSize(' ', size);
  return line.reduce((a, w, i) => a + (i ? space : 0) + (w.bold ? bold : regular).widthOfTextAtSize(w.text, size), 0);
}

function drawRuns(page: PDFPage, line: Run[], x: number, y: number, size: number, regular: PDFFont, bold: PDFFont, color: ReturnType<typeof rgb>) {
  // Draw consecutive words with the same weight as one string, so the PDF text copies cleanly.
  const space = regular.widthOfTextAtSize(' ', size);
  let cx = x;
  let i = 0;
  while (i < line.length) {
    const isBold = line[i].bold;
    const parts: string[] = [];
    while (i < line.length && line[i].bold === isBold) parts.push(line[i++].text);
    const text = parts.join(' ');
    const font = isBold ? bold : regular;
    page.drawText(text, { x: cx, y, size, font, color });
    cx += font.widthOfTextAtSize(text, size) + space;
  }
}

// The standard PDF fonts only cover Western European characters. Swap or drop anything else.
const SWAPS: Record<string, string> = {
  '→': '->', '←': '<-', '✓': '-', '✔': '-', '★': '*', '☆': '*', '▪': '-', '●': '-',
  '◦': '-', '➢': '-', '►': '-', '−': '-', '‑': '-', ' ': ' ', ' ': ' ', ' ': ' ',
  '≤': '<=', '≥': '>=', '≈': '~',
};

function makeSanitizer(font: PDFFont) {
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
