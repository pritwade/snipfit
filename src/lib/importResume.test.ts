import { describe, expect, it } from 'vitest';
import { unwrap } from './importResume';

describe('unwrap', () => {
  const pdfText = [
    'JANE DOE',
    'Professional Experience',
    'Acme Corp | Data Analyst | Jan 2024 – Present',
    '• Improved reporting accuracy by 25% by analyzing and reconciling multi-source business datasets using',
    'SQL and Python, investigating data discrepancies, and validating business metrics to ensure reliable',
    'performance insights',
    '• Reduced prep time by 25%, supporting project monitoring and decision-',
    'making',
    'Beta Inc | Analyst | 2022 – 2023',
    '• Built reports for the operations team and presented findings to managers every single week here',
    'Technical Skills',
    '• Analytics: Customer Segmentation, RFM Analysis, Promotional Analysis,',
    'Customer Engagement, Revenue Drivers',
  ].join('\n');
  const out = unwrap(pdfText).split('\n');

  it('joins a bullet split over several lines', () => {
    expect(out).toContain(
      '• Improved reporting accuracy by 25% by analyzing and reconciling multi-source business datasets using SQL and Python, investigating data discrepancies, and validating business metrics to ensure reliable performance insights',
    );
  });

  it('joins a word split by a hyphen at the line end', () => {
    expect(out).toContain('• Reduced prep time by 25%, supporting project monitoring and decision-making');
  });

  it('keeps company lines and headings on their own line', () => {
    expect(out).toContain('Beta Inc | Analyst | 2022 – 2023');
    expect(out).toContain('Technical Skills');
  });

  it('joins a list that continues after a comma', () => {
    expect(out).toContain('• Analytics: Customer Segmentation, RFM Analysis, Promotional Analysis, Customer Engagement, Revenue Drivers');
  });
});

describe('unwrap inside skill bullets', () => {
  const pdfText = [
    'Technical Skills',
    '• Data Analysis & Statistics: Exploratory Data Analysis (EDA), Descriptive Statistics, Statistical Analysis,',
    'Hypothesis Testing, Trend Analysis, Cohort Analysis, Customer Segmentation, Variance Analysis, Root-',
    'Cause Analysis, KPI',
    'Monitoring',
    '• SQL & Databases: SQL, Joins, CTEs, Window Functions, Subqueries, Aggregations, Data Extraction, Data',
    'Transformation, Data Reconciliation, Relational Databases',
    '• Programming & Automation: Python, Pandas, NumPy, Data Cleaning, Data Validation, Data Manipulation,',
    'Reporting Automation, Jupyter Notebook',
    'Professional Experience',
  ].join('\n');
  const out = unwrap(pdfText).split('\n');

  it('keeps a one-word wrap like "Monitoring" in its bullet', () => {
    expect(out.find(l => l.includes('KPI'))).toMatch(/KPI Monitoring$/);
    expect(out).not.toContain('Monitoring');
  });

  it('keeps a Title Case wrap with commas in its bullet', () => {
    expect(out).toContain('• SQL & Databases: SQL, Joins, CTEs, Window Functions, Subqueries, Aggregations, Data Extraction, Data Transformation, Data Reconciliation, Relational Databases');
  });

  it('still starts a new section at a real heading', () => {
    expect(out.at(-1)).toBe('Professional Experience');
  });
});

import { htmlToResumeText } from './importResume';

describe('htmlToResumeText (Word files)', () => {
  const html = '<p><strong>Jane Doe</strong></p><p>Toronto | <a href="https://www.linkedin.com/in/jane">LinkedIn</a> | <a href="mailto:jane@x.com">jane@x.com</a></p><h2>Experience</h2><ul><li>Built &amp; shipped dashboards</li><li>Wrote SQL</li></ul>';
  const out = htmlToResumeText(html).split('\n').filter(Boolean);

  it('keeps hidden links as [text](url) and plain ones as they are', () => {
    expect(out[1]).toBe('Toronto | [LinkedIn](https://www.linkedin.com/in/jane) | jane@x.com');
  });

  it('turns list items into bullets', () => {
    expect(out).toContain('• Built & shipped dashboards');
    expect(out).toContain('• Wrote SQL');
  });
});
