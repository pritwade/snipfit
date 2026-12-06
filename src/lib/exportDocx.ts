// Builds a Word (.docx) file with the same layout as the PDF: one column, real bullets,
// a right tab stop for dates, Arial. Simple structure that ATS systems read well.
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TabStopType, TextRun } from 'docx';
import type { ResumeDoc } from './resumeModel';

const MARGIN = 1000; // twips (about 0.7 inch)
const PAGE_W = 12240; // US Letter width in twips
const TEXT_W = PAGE_W - 2 * MARGIN;
const FONT = 'Arial';
const pt = (n: number) => Math.round(n * 2); // docx sizes are half-points

export async function buildDocx(doc: ResumeDoc): Promise<Blob> {
  const children: Paragraph[] = [];

  if (doc.name) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [new TextRun({ text: doc.name, bold: true, size: pt(18), font: FONT })],
    }));
  }
  for (const c of doc.contact) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [new TextRun({ text: c, size: pt(9.5), font: FONT, color: '4D4D4D' })],
    }));
  }

  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      children.push(new Paragraph({
        spacing: { before: 220, after: 80 },
        keepNext: true,
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '4D4D4D', space: 2 } },
        children: [new TextRun({ text: b.text.toUpperCase(), bold: true, size: pt(11), font: FONT })],
      }));
    } else if (b.kind === 'entry') {
      const runs = [new TextRun({ text: b.left, bold: true, size: pt(10.5), font: FONT })];
      if (b.right) runs.push(new TextRun({ text: `\t${b.right}`, size: pt(10.5), font: FONT, color: '4D4D4D' }));
      children.push(new Paragraph({
        spacing: { before: 100, after: 20 },
        keepNext: true,
        tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }],
        children: runs,
      }));
    } else {
      const runs: TextRun[] = [];
      if (b.label) runs.push(new TextRun({ text: `${b.label}: `, bold: true, size: pt(10.5), font: FONT }));
      runs.push(new TextRun({ text: b.text, size: pt(10.5), font: FONT }));
      children.push(new Paragraph({
        ...(b.kind === 'bullet' ? { bullet: { level: 0 } } : {}),
        spacing: { after: 40 },
        children: runs,
      }));
    }
  }

  const file = new Document({
    creator: 'Snipfit',
    title: `${doc.name} Resume`,
    styles: { default: { document: { run: { font: FONT, size: pt(10.5) } } } },
    sections: [{
      properties: { page: { size: { width: PAGE_W, height: 15840 }, margin: { top: 920, bottom: 920, left: MARGIN, right: MARGIN } } },
      children,
    }],
  });
  return Packer.toBlob(file);
}
