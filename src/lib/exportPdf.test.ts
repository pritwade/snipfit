import { describe, expect, it } from 'vitest';
import { countPages, fitToOnePage } from './exportPdf';
import { parseResume } from './resumeModel';
import { DEFAULT_STYLE } from './style';

const bullet = '• Built and maintained Power BI dashboards and SQL pipelines that cut reporting time for the finance team by 30 percent';
const resume = (n: number) => ['Jane Doe', 'Toronto | jane@example.com', 'Experience', 'Acme | Analyst | Jan 2023 – Present', ...Array(n).fill(bullet)].join('\n');

describe('fitToOnePage', () => {
  it('leaves a one-page resume alone', async () => {
    const doc = parseResume(resume(5));
    expect(await fitToOnePage(doc, DEFAULT_STYLE)).toEqual(DEFAULT_STYLE);
  });

  it('shrinks a slightly long resume onto one page', async () => {
    const doc = parseResume(resume(30));
    expect(await countPages(doc, DEFAULT_STYLE)).toBe(2);
    const s = await fitToOnePage(doc, DEFAULT_STYLE);
    expect(s).not.toBeNull();
    expect(await countPages(doc, s!)).toBe(1);
    expect(s!.size).toBeGreaterThanOrEqual(9.5);
  });

  it('gives up on a resume that is far too long', async () => {
    expect(await fitToOnePage(parseResume(resume(90)), DEFAULT_STYLE)).toBeNull();
  });
});
