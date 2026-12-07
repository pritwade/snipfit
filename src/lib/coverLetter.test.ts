import { describe, expect, it } from 'vitest';
import { cleanJD } from './cleanJD';
import { analyze } from './analyze';
import { buildChecklist } from './requirements';
import { SAMPLE_JD, SAMPLE_RESUME } from './samples';
import { draftCoverLetter, evidenceFor, evidenceSentence, placeholders } from './coverLetter';

function input() {
  const clean = cleanJD(SAMPLE_JD);
  return { resume: SAMPLE_RESUME, jd: SAMPLE_JD, analysis: analyze(clean, SAMPLE_JD, SAMPLE_RESUME), checklist: buildChecklist(clean, SAMPLE_RESUME), date: new Date(2026, 11, 6) };
}

describe('cover letter', () => {
  it('drafts a letter with the job, the company and the person', () => {
    const t = draftCoverLetter(input());
    expect(t.startsWith('Prit Example\nToronto, ON | prit@example.com')).toBe(true);
    expect(t).toContain('December 6, 2026');
    expect(t).toContain("I'm applying for the Data Analyst position at Northwind Financial.");
    expect(t).toContain('Dear Hiring Manager,');
    expect(t.trim().endsWith('Sincerely,\nPrit Example')).toBe(true);
  });

  it("uses the person's own bullets as evidence, best for this job first", () => {
    const t = draftCoverLetter(input());
    expect(t).toContain('- At Maple Retail, I built Power BI dashboards and DAX measures used by 40 users across finance.');
    expect(t).not.toContain('Responsible for stakeholder updates');
  });

  it("leaves only the 'why this company' part for the person", () => {
    expect(placeholders(draftCoverLetter(input()))).toHaveLength(1);
    expect(placeholders('See [LinkedIn](https://x.com) and [fill me]')).toEqual(['fill me']);
  });

  it('uses the bullets the person picks', () => {
    const i = input();
    const ev = evidenceFor(i.resume, [...i.analysis.matched, ...i.analysis.missing]);
    const pick = ev.find(e => e.bullet.startsWith('Automated'))!;
    const t = draftCoverLetter({ ...i, picks: [pick.key] });
    expect(t).toContain('At Maple Retail, I automated weekly Excel reports with Python and Pandas.');
    expect(t).not.toContain('Power BI dashboards and DAX');
  });

  it('writes bullets that do not start with a verb as a plain example', () => {
    expect(evidenceSentence({ key: '', bullet: 'Top seller in Q3 2024', where: 'Best Buy', skills: [], score: 0 })).toBe('At Best Buy: Top seller in Q3 2024.');
  });
});
