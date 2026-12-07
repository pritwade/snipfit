// Cover letter as PDF and Word, in the same font and margins as the resume so the two look like a set.
// The first line (the name) is bold and a little larger; lines starting with "- " become bullets.

import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { makeSanitizer } from './exportPdf';
import { stripLinks } from './links';
import { DEFAULT_STYLE, FONT_NAMES, type ResumeStyle } from './style';

const PAGE_W = 612, PAGE_H = 792;

function paragraphs(text: string): { kind: 'name' | 'line' | 'bullet' | 'gap'; text: string }[] {
  const lines = stripLinks(text).replace(/\r/g, '').split('\n');
  const first = lines.findIndex(l => l.trim());
  return lines.map((l, i) => {
    const t = l.trim();
    if (!t) return { kind: 'gap' as const, text: '' };
    if (i === first) return { kind: 'name' as const, text: t };
    if (/^[-•]\s+/.test(t)) return { kind: 'bullet' as const, text: t.replace(/^[-•]\s+/, '') };
    return { kind: 'line' as const, text: t };
  });
}

export async function buildLetterPdf(text: string, style: ResumeStyle = DEFAULT_STYLE, name = ''): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${name || 'Cover'} Cover Letter`.trim());
  pdf.setCreator('Snipfit');
  const serif = style.font === 'serif';
  const regular = await pdf.embedFont(serif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await pdf.embedFont(serif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const clean = makeSanitizer(regular);
  const size = Math.max(10, style.size), lead = size * 1.4;
  const { top, bottom, left, right } = style.margins;
  const width = PAGE_W - left - right;
  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - top;

  const wrap = (t: string, font: PDFFont, s: number, w: number) => {
    const out: string[] = [];
    let line = '';
    for (const word of t.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, s) <= w || !line) line = next;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out;
  };
  const draw = (t: string, font: PDFFont, s: number, x: number, w: number, l: number) => {
    for (const ln of wrap(clean(t), font, s, w)) {
      if (y - l < bottom) { page = pdf.addPage([PAGE_W, PAGE_H]); y = PAGE_H - top; }
      y -= l;
      page.drawText(ln, { x, y, size: s, font, color: rgb(0.08, 0.08, 0.08) });
    }
  };

  for (const p of paragraphs(text)) {
    if (p.kind === 'gap') y -= lead * 0.6;
    else if (p.kind === 'name') draw(p.text, bold, size + 4, left, width, (size + 4) * 1.3);
    else if (p.kind === 'bullet') {
      const before = y;
      draw(p.text, regular, size, left + 14, width - 14, lead);
      page.drawText('•', { x: left + 3, y: before - lead, size, font: regular });
    } else draw(p.text, regular, size, left, width, lead);
  }
  return pdf.save();
}

export async function buildLetterDocx(text: string, style: ResumeStyle = DEFAULT_STYLE): Promise<Blob> {
  const font = FONT_NAMES[style.font].word;
  const size = Math.round(Math.max(10, style.size) * 2);
  const twips = (pt: number) => Math.round(pt * 20);
  const children = paragraphs(text)
    .filter((p, i, a) => !(p.kind === 'gap' && a[i - 1]?.kind === 'gap'))
    .map(p =>
      p.kind === 'gap'
        ? new Paragraph({ children: [] })
        : new Paragraph({
            bullet: p.kind === 'bullet' ? { level: 0 } : undefined,
            spacing: { after: 0 },
            children: [new TextRun({ text: p.text, font, size: p.kind === 'name' ? size + 8 : size, bold: p.kind === 'name' })],
          }),
    );
  const doc = new Document({
    sections: [{
      properties: { page: { margin: { top: twips(style.margins.top), bottom: twips(style.margins.bottom), left: twips(style.margins.left), right: twips(style.margins.right) } } },
      children,
    }],
  });
  return Packer.toBlob(doc);
}
