import { describe, expect, it } from 'vitest';
import { builderGaps, builderToText, emptyBuilder, emptyJob, emptyProject, emptySchool, formatMonth } from './builder';
import { parseResume } from './resumeModel';
import { formatChecks } from './atsChecks';

function filled() {
  const d = emptyBuilder();
  Object.assign(d, { name: 'Maya Singh', email: 'maya@mail.com', phone: '647-555-0199', city: 'Brampton, ON', linkedin: 'linkedin.com/in/maya' });
  d.jobs = [{ ...emptyJob(), title: 'Sales Associate', company: 'Best Buy', location: 'Brampton, ON', start: '2023-05', current: true, bullets: '• Helped 40+ customers a day\nHit 110% of monthly sales target' }];
  d.schools = [{ ...emptySchool(), credential: 'Diploma', field: 'Business Administration', school: 'Sheridan College', start: '2021-09', end: '2023-04' }];
  d.skills = 'Customer service, POS, Excel';
  d.certifications = 'Smart Serve';
  return d;
}

describe('resume builder', () => {
  it('formats month inputs', () => {
    expect(formatMonth('2023-05')).toBe('May 2023');
    expect(formatMonth('Summer 2022')).toBe('Summer 2022');
  });

  it('writes resume text the editor reads back', () => {
    const text = builderToText(filled());
    expect(text).toBe(`Maya Singh
Brampton, ON | maya@mail.com | 647-555-0199 | [LinkedIn](https://linkedin.com/in/maya)

Experience
Best Buy | Sales Associate | May 2023 – Present | Brampton, ON
- Helped 40+ customers a day
- Hit 110% of monthly sales target

Education
Sheridan College | Diploma, Business Administration | Sep 2021 – Apr 2023

Skills
Customer service, POS, Excel

Certifications
- Smart Serve`);
    const doc = parseResume(text);
    expect(doc.name).toBe('Maya Singh');
    expect(doc.blocks.filter(b => b.kind === 'heading').map(b => (b as { text: string }).text)).toEqual(['Experience', 'Education', 'Skills', 'Certifications']);
  });

  it('passes the ATS checks for contact, sections and dates', () => {
    const bad = formatChecks(builderToText(filled())).filter(c => c.status === 'fail');
    expect(bad).toEqual([]);
  });

  it('puts Education first when there is no work experience', () => {
    const d = filled();
    d.jobs = [emptyJob()];
    d.projects = [{ ...emptyProject(), name: 'Budget app', link: 'github.com/maya/budget', bullets: 'Built with React' }];
    const text = builderToText(d);
    expect(text.indexOf('Education')).toBeLessThan(text.indexOf('Projects'));
    expect(text).not.toContain('Experience\n');
    expect(text).toContain('Budget app | [Link](https://github.com/maya/budget)');
  });

  it('lists what is still missing', () => {
    expect(builderGaps(emptyBuilder())).toContain('Add your name.');
    expect(builderGaps(filled())).toEqual([]);
  });
});
