import { describe, expect, it } from 'vitest';
import { cleanJD } from './cleanJD';
import { analyze } from './analyze';
import { educationCheck, formatChecks, titleCheck } from './atsChecks';
import { SAMPLE_JD, SAMPLE_RESUME } from './samples';

const GOOD = `Sam Lee
Toronto, ON | sam@mail.com | 416-555-0100 | linkedin.com/in/sam

Summary
Data Analyst with 4 years of experience.

Experience
Acme | Data Analyst | Jan 2021 – Present
- Built 12 Power BI dashboards used by 80 people
- Cut reporting time by 30% with SQL and Python

Education
Bachelor of Commerce, York University

Skills
SQL, Python, Power BI`;

describe('ATS checks', () => {
  it('passes a well-formed resume', () => {
    const c = formatChecks(GOOD);
    expect(c.filter(x => x.status !== 'pass').map(x => x.id)).toEqual(['length']); // short sample
  });

  it('does not treat a name in capitals as a section heading', () => {
    const c = formatChecks(GOOD.replace('Sam Lee', 'SAM LEE'));
    expect(c.find(x => x.id === 'headings')).toBeUndefined();
  });

  it('flags missing contact details, sections and dates', () => {
    const c = formatChecks('Sam\n\nExperience\n- Did things\n- More things');
    const byId = Object.fromEntries(c.map(x => [x.id, x.status]));
    expect(byId.email).toBe('fail');
    expect(byId.dates).toBe('fail');
    expect(byId.sections).toBe('warn');
  });

  it('checks the job title', () => {
    expect(titleCheck(GOOD, 'Senior Data Analyst\nAcme')?.status).toBe('pass');
    expect(titleCheck('Business Analyst at X', 'Data Analyst\nAcme')?.status).toBe('warn');
    expect(titleCheck('Cook', 'Data Analyst\nAcme')?.status).toBe('fail');
  });

  it('checks the degree asked for', () => {
    expect(educationCheck(GOOD, "Requirements\n- Bachelor's degree in a related field")?.status).toBe('pass');
    expect(educationCheck('College diploma', "Requirements\n- Master's degree required")?.status).toBe('fail');
    expect(educationCheck('No school', "- Bachelor's degree or equivalent experience")?.status).toBe('warn');
    expect(educationCheck(GOOD, '- 3 years of SQL')).toBeNull();
  });
});

describe('analyze', () => {
  it('combines parts into one score', () => {
    const a = analyze(cleanJD(SAMPLE_JD), SAMPLE_JD, SAMPLE_RESUME);
    expect(a.parts.map(p => p.id)).toEqual(expect.arrayContaining(['hard', 'soft', 'title', 'format']));
    const w = a.parts.reduce((s, p) => s + p.weight, 0);
    expect(a.score).toBe(Math.round(a.parts.reduce((s, p) => s + p.weight * p.score, 0) / w));
    expect(a.keywordScore).toBeGreaterThan(0);
  });
});
