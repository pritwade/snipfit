import { describe, expect, it } from 'vitest';
import { cleanJD, keptText } from './cleanJD';
import { match } from './match';
import { buildChecklist } from './requirements';
import { SAMPLE_JD, SAMPLE_RESUME } from './samples';
import { buildReportPdf, neededFor, reportBlocks, reportFileName } from './aiReport';

function input() {
  const clean = cleanJD(SAMPLE_JD);
  return {
    jobTitle: 'Data Analyst at Northwind Financial',
    posting: keptText(clean),
    resume: SAMPLE_RESUME,
    result: match(clean, SAMPLE_RESUME),
    checklist: buildChecklist(clean, SAMPLE_RESUME),
    pages: 1,
    date: new Date(2026, 11, 6),
  };
}

describe('AI report', () => {
  it('puts the instructions first, then the report, posting and resume', () => {
    const blocks = reportBlocks(input());
    const heads = blocks.filter(b => b.kind === 'h1').map(b => (b as { text: string }).text);
    expect(heads).toEqual(['Instructions for the AI assistant', 'Part 1: Match report', 'Part 2: Job posting', 'Part 3: Current resume']);
    const all = blocks.map(b => ('text' in b ? b.text : '')).join('\n');
    expect(all).toContain('Never invent');
    expect(all).toContain(SAMPLE_RESUME.trim());
    expect(all).toMatch(/Match score: \d+%/);
  });

  it('lists the fewest missing keywords to reach 80%', () => {
    const r = input().result;
    const need = neededFor(r, 80)!;
    expect(need.reaches).toBeGreaterThanOrEqual(80);
    expect(need.terms.length).toBeLessThanOrEqual(r.missing.length);
  });

  it('builds a PDF and a safe file name', async () => {
    const bytes = await buildReportPdf(input());
    expect(bytes.length).toBeGreaterThan(2000);
    expect(reportFileName('Data Analyst at Northwind Financial')).toBe('Snipfit AI brief - Data Analyst at Northwind Financial.pdf');
    expect(reportFileName('Analyst (BI) & Ops / #2')).toBe('Snipfit AI brief - Analyst BI Ops 2.pdf');
  });
});
