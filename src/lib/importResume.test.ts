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
