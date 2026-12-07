// The match report PDF: the job posting, the current resume, what can be changed and a cover letter draft, in one file.
// Plain, readable text, so it can be attached to an AI chatbot or read by a person.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { neededFor, shareOf, type Analysis } from './analyze';
import type { Checklist } from './requirements';
import { formatYears } from './requirements';
import { makeSanitizer } from './exportPdf';
import { whereItFits } from './tailor';

export interface ReportInput {
  jobTitle: string; // "Data Analyst at Northwind Financial"
  posting: string; // the cleaned posting (what Snipfit kept)
  resume: string;
  result: Analysis;
  checklist: Checklist | null;
  coverLetter?: string;
  date?: Date;
}

export type Block =
  | { kind: 'title'; text: string }
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'p'; text: string; bold?: boolean; muted?: boolean }
  | { kind: 'li'; text: string; mark?: string; indent?: number } // mark: "1.", "a)"; default "-"
  | { kind: 'raw'; text: string } // keeps every line as written (posting, resume)
  | { kind: 'gap' };

const VERDICT = (s: number) => (s >= 80 ? 'strong match' : s >= 60 ? 'good match with a few gaps' : s >= 40 ? 'partial match' : 'weak match');

export function reportBlocks(r: ReportInput): Block[] {
  const { result, checklist } = r;
  const date = (r.date ?? new Date()).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const need = neededFor(result, 80);
  const b: Block[] = [];

  b.push({ kind: 'title', text: r.jobTitle || 'Job match report' });
  b.push({ kind: 'p', text: `Snipfit match report, ${date}`, muted: true });
  b.push({ kind: 'gap' });

  // ---- 1. Job posting ----
  b.push({ kind: 'h1', text: '1. Job posting' });
  b.push({ kind: 'raw', text: r.posting.trim() });
  b.push({ kind: 'gap' });

  // ---- 2. Current resume ----
  b.push({ kind: 'h1', text: '2. Current resume' });
  b.push({ kind: 'raw', text: r.resume.trim() });
  b.push({ kind: 'gap' });

  // ---- 3. Match report: what can be changed ----
  b.push({ kind: 'h1', text: '3. Match report' });
  b.push({ kind: 'p', text: `Match score: ${result.score}% (${VERDICT(result.score)}). ${result.matched.length} of ${result.matched.length + result.missing.length} keywords from the posting are in the resume.`, bold: true });
  if (checklist && checklist.items.length) {
    b.push({ kind: 'p', text: `Requirements: ${checklist.met} of ${checklist.items.length} met${checklist.partial ? `, ${checklist.partial} partly met` : ''}${checklist.missing ? `, ${checklist.missing} missing` : ''}.` });
  }
  if (need && need.terms.length) {
    b.push({ kind: 'p', text: need.reaches >= 80
      ? `To reach 80%: ${need.terms.map(t => t.name).join(', ')} (about ${need.reaches}% with all of these).`
      : `Adding every missing keyword reaches about ${need.reaches}%. The rest comes from the checks below.` });
  }

  b.push({ kind: 'h2', text: 'Score breakdown' });
  for (const p of result.parts) b.push({ kind: 'li', text: `${p.label}: ${p.score}% (${p.detail}), ${shareOf(p, result.parts)}% of the score` });

  const checkRows = [
    ...(result.title ? [{ label: 'Job title', status: result.title.status, detail: result.title.detail }] : []),
    ...(result.education ? [{ label: 'Education', status: result.education.status, detail: result.education.detail }] : []),
    ...result.checks,
  ];
  const fix = checkRows.filter(c => c.status !== 'pass');
  if (fix.length) {
    b.push({ kind: 'h2', text: `ATS checks to fix (${fix.length})` });
    for (const c of fix) b.push({ kind: 'li', text: `[${c.status === 'fail' ? 'FIX' : 'IMPROVE'}] ${c.label}: ${c.detail}` });
  }

  if (result.missing.length) {
    b.push({ kind: 'h2', text: `Missing keywords (${result.missing.length})` });
    const sorted = [...result.missing].sort((a, b2) => Number(b2.inRequirements) - Number(a.inRequirements) || b2.weight - a.weight);
    for (const t of sorted) {
      const fit = whereItFits(t).place;
      b.push({ kind: 'li', text: `${t.name}: ${t.inRequirements ? 'in the requirements, ' : ''}${t.jdCount}x in the posting. Where it fits: ${fit}.` });
    }
  }

  if (checklist && checklist.items.length) {
    b.push({ kind: 'h2', text: 'Requirements checklist' });
    const label = { met: 'MET', partial: 'PARTLY MET', missing: 'MISSING' } as const;
    for (const it of checklist.items) {
      const extra = [
        it.found.length ? `has: ${it.found.join(', ')}` : '',
        it.missing.length ? `missing: ${it.missing.join(', ')}` : '',
        it.note ?? '',
      ].filter(Boolean).join('; ');
      b.push({ kind: 'li', text: `[${label[it.status]}]${it.preferred ? ' (nice to have)' : ''} ${it.text}${extra ? ` (${extra})` : ''}` });
    }
    if (checklist.yearsYou !== null) b.push({ kind: 'p', text: `The job dates on the resume add up to about ${formatYears(checklist.yearsYou)} of experience.`, muted: true });
  }

  if (result.weakPhrases.length) {
    b.push({ kind: 'h2', text: 'Weak phrases to replace' });
    b.push({ kind: 'p', text: result.weakPhrases.map(w => `"${w}"`).join(', ') });
  }
  if (result.overused.length) {
    b.push({ kind: 'h2', text: 'Words repeated a lot' });
    b.push({ kind: 'p', text: result.overused.map(o => `${o.word} (${o.count}x)`).join(', ') });
  }
  if (result.matched.length) {
    b.push({ kind: 'h2', text: `Already in the resume (${result.matched.length})` });
    b.push({ kind: 'p', text: result.matched.map(t => `${t.name}${t.inRequirements ? ' *' : ''}${t.skillsOnly ? ' (only in Skills)' : ''}`).join(', ') + (result.matched.some(t => t.inRequirements) ? '   (* = in the requirements)' : '') });
  }
  // ---- 4. Cover letter ----
  if (r.coverLetter?.trim()) {
    b.push({ kind: 'gap' });
    b.push({ kind: 'h1', text: '4. Cover letter draft' });
    b.push({ kind: 'raw', text: r.coverLetter.trim() });
  }
  return b;
}

// ---------- PDF ----------

const PAGE_W = 612, PAGE_H = 792, MARGIN = 54;

export async function buildReportPdf(r: ReportInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Match report: ${r.jobTitle}`);
  pdf.setSubject('Job posting, resume, match report and cover letter draft');
  pdf.setCreator('Snipfit');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const clean = makeSanitizer(regular);
  const ink = rgb(0.11, 0.11, 0.1), muted = rgb(0.42, 0.42, 0.4), accent = rgb(0.16, 0.42, 0.34);

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;
  const newPage = () => { page = pdf.addPage([PAGE_W, PAGE_H]); y = PAGE_H - MARGIN; };

  const wrap = (text: string, font: PDFFont, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(/ +/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) out.push(line);
        // A single word wider than the line (a long URL) is cut into pieces.
        let w = word;
        while (font.widthOfTextAtSize(w, size) > width) {
          let k = w.length;
          while (k > 1 && font.widthOfTextAtSize(w.slice(0, k), size) > width) k--;
          out.push(w.slice(0, k));
          w = w.slice(k);
        }
        line = w;
      }
      out.push(line);
    }
    return out;
  };

  const write = (text: string, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; lead?: number; before?: number; prefix?: string }) => {
    const font = o.font ?? regular, size = o.size ?? 10, x = o.x ?? MARGIN, lead = o.lead ?? size * 1.4;
    const width = PAGE_W - MARGIN - x;
    y -= o.before ?? 0;
    const lines = wrap(clean(text), font, size, width);
    lines.forEach((ln, i) => {
      if (y - lead < MARGIN) newPage();
      y -= lead;
      if (i === 0 && o.prefix) page.drawText(clean(o.prefix), { x: x - 14, y, size, font, color: o.color ?? ink });
      page.drawText(ln, { x, y, size, font, color: o.color ?? ink });
    });
  };

  for (const blk of reportBlocks(r)) {
    switch (blk.kind) {
      case 'title': write(blk.text, { font: bold, size: 16, lead: 22, color: accent }); break;
      case 'h1': {
        if (y < MARGIN + 80) newPage();
        write(blk.text.toUpperCase(), { font: bold, size: 12, before: 6, lead: 18, color: accent });
        page.drawLine({ start: { x: MARGIN, y: y - 4 }, end: { x: PAGE_W - MARGIN, y: y - 4 }, thickness: 0.7, color: accent });
        y -= 6;
        break;
      }
      case 'h2': if (y < MARGIN + 50) newPage(); write(blk.text, { font: bold, size: 11, before: 8, lead: 16 }); break;
      case 'p': write(blk.text, { font: blk.bold ? bold : regular, color: blk.muted ? muted : ink, before: 3 }); break;
      case 'li': {
        const x = MARGIN + 16 + (blk.indent ?? 0) * 16;
        write(blk.text, { x, prefix: blk.mark ?? '-', before: 1 });
        break;
      }
      case 'raw':
        y -= 4;
        for (const line of blk.text.split('\n')) {
          if (!line.trim()) { y -= 6; continue; }
          write(line, { size: 9.5, lead: 13 });
        }
        break;
      case 'gap': y -= 10; break;
    }
  }

  // Page numbers.
  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(`Snipfit match report - page ${i + 1} of ${pages.length}`, { x: MARGIN, y: 28, size: 8, font: regular, color: muted }));
  return pdf.save();
}

export function reportFileName(jobTitle: string): string {
  const base = `Snipfit report - ${jobTitle || 'job'}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return `${base.slice(0, 90)}.pdf`;
}
