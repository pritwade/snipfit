import { describe, expect, it } from 'vitest';
import { fileBaseName, parseResume } from './resumeModel';

const TEXT = `JANE DOE
Toronto, ON | +1 (416) 555-0100 | jane@example.com
Professional Summary
Data analyst with three years of experience.
Professional Experience
Acme Corp | Data Analyst | Jan 2024 – Present | Remote
• Built Power BI dashboards for finance
• Wrote SQL to validate data
Technical Skills
• Data Engineering & Platforms: Databricks, DuckDB
EDUCATION
Humber Polytechnic | Toronto | 2024 – 2026`;

describe('parseResume', () => {
  const doc = parseResume(TEXT);

  it('reads the name and contact line', () => {
    expect(doc.name).toBe('JANE DOE');
    expect(doc.contact).toEqual(['Toronto, ON | +1 (416) 555-0100 | jane@example.com']);
  });

  it('finds headings, including ALL CAPS ones', () => {
    expect(doc.blocks.filter(b => b.kind === 'heading').map(b => b.kind === 'heading' && b.text)).toEqual([
      'Professional Summary', 'Professional Experience', 'Technical Skills', 'EDUCATION',
    ]);
  });

  it('puts dates on the right of entry lines', () => {
    expect(doc.blocks).toContainEqual({ kind: 'entry', left: 'Acme Corp | Data Analyst', right: 'Jan 2024 – Present | Remote' });
    expect(doc.blocks).toContainEqual({ kind: 'entry', left: 'Humber Polytechnic | Toronto', right: '2024 – 2026' });
  });

  it('reads bullets and skill categories', () => {
    expect(doc.blocks).toContainEqual({ kind: 'bullet', text: 'Built Power BI dashboards for finance' });
    expect(doc.blocks).toContainEqual({ kind: 'bullet', label: 'Data Engineering & Platforms', text: 'Databricks, DuckDB' });
  });

  it('makes a clean file name', () => {
    expect(fileBaseName(doc, 'Data Analyst')).toBe('JANE_DOE_Resume_Data_Analyst');
  });
});

import { fromEditDoc, toEditDoc, toText } from './resumeModel';

describe('round trip', () => {
  it('text -> structure -> text keeps the structure', () => {
    const doc = parseResume(TEXT);
    const again = parseResume(toText(doc));
    expect(again).toEqual(doc);
  });

  it('editing model keeps blocks and sections', () => {
    const doc = parseResume(TEXT);
    const e = toEditDoc(doc);
    expect(e.sections.map(s => s.heading)).toEqual(['Professional Summary', 'Professional Experience', 'Technical Skills', 'EDUCATION']);
    expect(fromEditDoc(e)).toEqual(doc);
  });

  it('moving a section changes the text order', () => {
    const e = toEditDoc(parseResume(TEXT));
    e.sections = [e.sections[3], ...e.sections.slice(0, 3)];
    const text = toText(fromEditDoc(e));
    expect(text.indexOf('EDUCATION')).toBeLessThan(text.indexOf('Professional Summary'));
  });
});
