import { describe, expect, it } from 'vitest';
import { cleanJD, keptText } from './cleanJD';
import { analyze } from './analyze';
import { neededFor } from './analyze';
import { buildChecklist } from './requirements';
import { SAMPLE_JD, SAMPLE_RESUME } from './samples';
import { buildReportPdf, reportBlocks, reportFileName } from './report';

function input() {
  const clean = cleanJD(SAMPLE_JD);
  return {
    jobTitle: 'Data Analyst at Northwind Financial',
    posting: keptText(clean),
    resume: SAMPLE_RESUME,
    result: analyze(clean, SAMPLE_JD, SAMPLE_RESUME),
    checklist: buildChecklist(clean, SAMPLE_RESUME),
    date: new Date(2026, 11, 6),
  };
}

describe('AI report', () => {
  it('has the posting, the resume and the match report, and no instructions', () => {
    const blocks = reportBlocks(input());
    const heads = blocks.filter(b => b.kind === 'h1').map(b => (b as { text: string }).text);
    expect(heads).toEqual(['1. Job posting', '2. Current resume', '3. Match report']);
    const withLetter = reportBlocks({ ...input(), coverLetter: 'Dear Hiring Manager,' }).filter(b => b.kind === 'h1').map(b => (b as { text: string }).text);
    expect(withLetter.at(-1)).toBe('4. Cover letter draft');
    const all = blocks.map(b => ('text' in b ? b.text : '')).join('\n');
    expect(all).not.toMatch(/instructions|AI assistant/i);
    expect(all).toContain('Where it fits');
    expect(all).toContain(SAMPLE_RESUME.trim());
    expect(all).toMatch(/Match score: \d+%/);
  });

  it('lists the missing keywords that raise the score most', () => {
    const r = input().result;
    const need = neededFor(r, 80)!;
    expect(need.reaches).toBeGreaterThan(r.score);
    expect(need.terms.length).toBeLessThanOrEqual(r.missing.length);
  });

  it('builds a PDF and a safe file name', async () => {
    const bytes = await buildReportPdf(input());
    expect(bytes.length).toBeGreaterThan(2000);
    expect(reportFileName('Data Analyst at Northwind Financial')).toBe('Snipfit report - Data Analyst at Northwind Financial.pdf');
    expect(reportFileName('Analyst (BI) & Ops / #2')).toBe('Snipfit report - Analyst BI Ops 2.pdf');
  });
});
