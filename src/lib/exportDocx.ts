// Builds a Word (.docx) file with the same layout as the PDF: one column, real bullets,
// a right tab stop for dates, Arial. Simple structure that ATS systems read well.
import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Packer, Paragraph, TabStopType, TextRun } from 'docx';
import { parseLinks, stripLinks } from './links';
import type { ResumeDoc } from './resumeModel';
import { DEFAULT_STYLE, FONT_NAMES, GAP_FACTOR, LINE_FACTOR, type ResumeStyle } from './style';

const PAGE_W = 12240; // US Letter width in twips
const pt = (n: number) => Math.round(n * 2); // docx sizes are half-points
const twips = (points: number) => Math.round(points * 20);

type Child = TextRun | ExternalHyperlink;

// Text with links -> Word runs, with real clickable hyperlinks.
function linkRuns(text: string, opts: { size: number; font: string; bold?: boolean; color?: string }): Child[] {
  return parseLinks(text).map(s =>
    s.url
      ? new ExternalHyperlink({ link: s.url, children: [new TextRun({ text: s.text, size: opts.size, font: opts.font, bold: opts.bold, color: '1A4F8B', underline: {} })] })
      : new TextRun({ text: s.text, size: opts.size, font: opts.font, bold: opts.bold, color: opts.color }),
  );
}

export async function buildDocx(doc: ResumeDoc, style: ResumeStyle = DEFAULT_STYLE): Promise<Blob> {
  const children: Paragraph[] = [];
  const FONT = FONT_NAMES[style.font].word;
  const M = { top: twips(style.margins.top), bottom: twips(style.margins.bottom), left: twips(style.margins.left), right: twips(style.margins.right) };
  const TEXT_W = PAGE_W - M.left - M.right;
  const body = style.size;
  const G = GAP_FACTOR[style.spacing];
  const line = Math.round(240 * (LINE_FACTOR[style.spacing] / 1.15)); // Word's single spacing is about 1.15 of the font size
  const align = style.nameAlign === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;

  if (doc.name) {
    children.push(new Paragraph({
      alignment: align,
      spacing: { after: 60 },
      children: [new TextRun({ text: stripLinks(doc.name), bold: true, size: pt(style.nameSize), font: FONT })],
    }));
  }
  for (const c of doc.contact) {
    children.push(new Paragraph({
      alignment: align,
      spacing: { after: 40 },
      children: linkRuns(c, { size: pt(Math.max(8, body - 1)), font: FONT, color: '4D4D4D' }),
    }));
  }

  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      children.push(new Paragraph({
        spacing: { before: Math.round(220 * G), after: Math.round(80 * G) },
        keepNext: true,
        ...(style.headingRule ? { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '4D4D4D', space: 2 } } } : {}),
        children: [new TextRun({ text: stripLinks(b.text).toUpperCase(), bold: true, size: pt(style.headingSize), font: FONT })],
      }));
    } else if (b.kind === 'entry') {
      const runs: Child[] = linkRuns(b.left, { size: pt(style.entrySize), font: FONT, bold: true });
      if (b.right) runs.push(new TextRun({ text: `\t${stripLinks(b.right)}`, size: pt(style.entrySize), font: FONT, color: '4D4D4D' }));
      children.push(new Paragraph({
        spacing: { before: Math.round(100 * G), after: 20, line },
        keepNext: true,
        tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }],
        children: runs,
      }));
    } else {
      const runs: Child[] = [];
      if (b.label) runs.push(new TextRun({ text: `${stripLinks(b.label)}: `, bold: true, size: pt(body), font: FONT }));
      runs.push(...linkRuns(b.text, { size: pt(body), font: FONT }));
      children.push(new Paragraph({
        ...(b.kind === 'bullet' ? { bullet: { level: 0 } } : {}),
        spacing: { after: Math.round(40 * G), line },
        children: runs,
      }));
    }
  }

  const file = new Document({
    creator: 'Snipfit',
    title: `${doc.name} Resume`,
    styles: { default: { document: { run: { font: FONT, size: pt(body) } } } },
    sections: [{
      properties: { page: { size: { width: PAGE_W, height: 15840 }, margin: M } },
      children,
    }],
  });
  return Packer.toBlob(file);
}
