// The AI tailoring report: one PDF the user attaches to ChatGPT, Claude, Gemini or any chatbot.
// It opens with instructions written for the AI, so the user doesn't have to write a prompt.
// Then come the match report, the job posting and the resume, all as plain, readable text.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { MatchResult, Term } from './match';
import type { Checklist } from './requirements';
import { formatYears } from './requirements';
import { makeSanitizer } from './exportPdf';

export interface ReportInput {
  jobTitle: string; // "Data Analyst at Northwind Financial"
  posting: string; // the cleaned posting (what Snipfit kept)
  resume: string;
  result: MatchResult;
  checklist: Checklist | null;
  pages: number | null; // how many pages the resume is now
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

// The fewest missing keywords that would lift the score to the target, most important first.
export function neededFor(result: MatchResult, target: number): { terms: Term[]; reaches: number } | null {
  const all = [...result.matched, ...result.missing];
  const total = all.reduce((a, t) => a + t.weight, 0);
  if (!total || result.score >= target) return null;
  let got = result.matched.reduce((a, t) => a + t.weight, 0);
  const terms: Term[] = [];
  for (const t of [...result.missing].sort((a, b) => b.weight - a.weight)) {
    if ((got / total) * 100 >= target) break;
    terms.push(t);
    got += t.weight;
  }
  return { terms, reaches: Math.round((got / total) * 100) };
}

export function reportBlocks(r: ReportInput): Block[] {
  const { result, checklist } = r;
  const date = (r.date ?? new Date()).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const words = r.resume.split(/\s+/).filter(Boolean).length;
  const need = neededFor(result, 80);
  const b: Block[] = [];

  b.push({ kind: 'title', text: `Resume tailoring brief: ${r.jobTitle || 'this job'}` });
  b.push({ kind: 'p', text: `Made with Snipfit (snipfit.io) on ${date}. Attach this file to any AI chatbot and send. The instructions for the AI are below.`, muted: true });
  b.push({ kind: 'gap' });

  // ---- Instructions for the AI ----
  b.push({ kind: 'h1', text: 'Instructions for the AI assistant' });
  b.push({ kind: 'p', text: 'The person who sent you this file wants their resume tailored to the job in this brief. If they sent it with no message, or a short one like "do it", follow these steps without asking for more instructions. If they gave other instructions, follow theirs.' });
  b.push({ kind: 'li', mark: '1.', text: 'Read Part 1 (match report), Part 2 (job posting) and Part 3 (current resume).' });
  b.push({ kind: 'li', mark: '2.', text: 'Rewrite the resume for this job, following these rules:' });
  const rules = [
    'Stay truthful. Use only the experience, employers, job titles, dates, numbers, tools, education and certifications that are already in the current resume. Never invent or inflate anything.',
    "Reword bullets with the posting's words where they describe the same work. Start each bullet with a strong action verb, keep every number and result, and show impact.",
    'In each job, put the bullets most relevant to this posting first. In the skills section, list the most relevant skills first.',
    'Write tool and skill names exactly as the posting writes them (for example "Power BI", not "PowerBI").',
    'Do not add a missing keyword from Part 1 unless the current resume already shows that experience under another name. Ask about the rest instead (step 3c).',
    `Keep the same sections, jobs, dates, contact details and links. Keep it about the same length (now ${words} words${r.pages ? `, ${r.pages} page${r.pages === 1 ? '' : 's'}` : ''}).`,
  ];
  rules.forEach(t => b.push({ kind: 'li', text: t, indent: 1 }));
  b.push({ kind: 'li', mark: '3.', text: 'Reply with three parts:' });
  b.push({ kind: 'li', mark: 'a)', text: 'The full tailored resume in one code block, in the plain-text format below, so it can be pasted straight back into Snipfit.', indent: 1 });
  b.push({ kind: 'li', mark: 'b)', text: 'A short list of what you changed and why.', indent: 1 });
  b.push({ kind: 'li', mark: 'c)', text: 'Questions about the missing requirements: for each one, ask whether the person has real experience with it, and offer to add it in the right place if they do.', indent: 1 });
  b.push({ kind: 'p', text: 'Plain-text resume format:', bold: true });
  [
    'Line 1: full name. Line 2: contact details separated by " | ".',
    'Section headings on their own line, e.g. "Experience", "Skills", "Education".',
    'Job lines: "Company | Role | Start - End | Location".',
    'Bullets start with "- ". Skills lines can be "Category: item, item, item".',
    'Links stay as [text](url), exactly as in the current resume.',
  ].forEach(t => b.push({ kind: 'li', text: t, indent: 1 }));
  b.push({ kind: 'gap' });

  // ---- Part 1: match report ----
  b.push({ kind: 'h1', text: 'Part 1: Match report' });
  b.push({ kind: 'p', text: `Match score: ${result.score}% (${VERDICT(result.score)}). ${result.matched.length} of ${result.matched.length + result.missing.length} keywords from the posting are in the resume. Keywords from the requirements count more.`, bold: true });
  if (checklist && checklist.items.length) {
    b.push({ kind: 'p', text: `Requirements: ${checklist.met} of ${checklist.items.length} met${checklist.partial ? `, ${checklist.partial} partly met` : ''}${checklist.missing ? `, ${checklist.missing} missing` : ''}.` });
  }
  if (need && need.terms.length) {
    b.push({ kind: 'p', text: `To reach 80%: the resume would need ${need.terms.map(t => t.name).join(', ')} (score would be about ${need.reaches}%). Add these only where they are true.` });
  }

  if (result.missing.length) {
    b.push({ kind: 'h2', text: `Missing keywords (${result.missing.length})` });
    const sorted = [...result.missing].sort((a, b2) => Number(b2.inRequirements) - Number(a.inRequirements) || b2.weight - a.weight);
    for (const t of sorted) {
      b.push({ kind: 'li', text: `${t.name}: ${t.inRequirements ? 'in the requirements, ' : ''}mentioned ${t.jdCount} time${t.jdCount === 1 ? '' : 's'} in the posting${t.group !== 'Keyword' ? ` (${t.group.toLowerCase()})` : ''}` });
    }
  }
  if (result.matched.length) {
    b.push({ kind: 'h2', text: `Already in the resume (${result.matched.length})` });
    b.push({ kind: 'p', text: result.matched.map(t => `${t.name}${t.inRequirements ? ' *' : ''}`).join(', ') + (result.matched.some(t => t.inRequirements) ? '   (* = in the requirements)' : '') });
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

  if (result.years.length) {
    b.push({ kind: 'h2', text: 'Experience the posting asks for' });
    result.years.forEach(y => b.push({ kind: 'li', text: y }));
  }
  if (result.weakPhrases.length) {
    b.push({ kind: 'h2', text: 'Weak phrases to replace' });
    b.push({ kind: 'p', text: result.weakPhrases.map(w => `"${w}"`).join(', ') });
  }
  b.push({ kind: 'gap' });

  // ---- Part 2: posting ----
  b.push({ kind: 'h1', text: 'Part 2: Job posting' });
  b.push({ kind: 'p', text: 'Cleaned by Snipfit: job-board text such as "Easy Apply", salary widgets and company boilerplate is removed.', muted: true });
  b.push({ kind: 'raw', text: r.posting.trim() });
  b.push({ kind: 'gap' });

  // ---- Part 3: resume ----
  b.push({ kind: 'h1', text: 'Part 3: Current resume' });
  b.push({ kind: 'p', text: 'Exactly as the person has it now, in the plain-text format described above.', muted: true });
  b.push({ kind: 'raw', text: r.resume.trim() });
  b.push({ kind: 'gap' });
  b.push({ kind: 'p', text: 'End of brief. AI assistant: now follow the instructions at the top.', muted: true });
  return b;
}

// ---------- PDF ----------

const PAGE_W = 612, PAGE_H = 792, MARGIN = 54;

export async function buildReportPdf(r: ReportInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Resume tailoring brief: ${r.jobTitle}`);
  pdf.setSubject('Resume, job posting and match report, with instructions for an AI assistant');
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
  pages.forEach((p, i) => p.drawText(`Snipfit tailoring brief  ·  page ${i + 1} of ${pages.length}`.replace('·', '-'), { x: MARGIN, y: 28, size: 8, font: regular, color: muted }));
  return pdf.save();
}

export function reportFileName(jobTitle: string): string {
  const base = `Snipfit AI brief - ${jobTitle || 'job'}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return `${base.slice(0, 90)}.pdf`;
}
