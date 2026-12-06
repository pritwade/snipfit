import { describe, expect, it } from 'vitest';
import { cleanJD } from './cleanJD';
import { buildChecklist, estimateYears } from './requirements';

const JD = `Data Analyst
Responsibilities
- Build dashboards for the sales team
Requirements
- 3+ years of experience in data analysis
- Advanced SQL and Excel
- Experience with Power BI and Snowflake
- Experience with dbt
- Excellent written communication
Nice to have
- Familiarity with Airflow`;

const RESUME = `Jane Doe
Toronto | jane@example.com
Experience
Acme | Data Analyst | Jan 2023 – Dec 2024
• Built Power BI dashboards and wrote SQL; automated Excel reports
Beta | Analyst Intern | Jun 2022 – Dec 2022
• Data analysis for operations
Education
College | Diploma | Sep 2019 – Apr 2022
Skills
SQL, Excel, Power BI, Communication`;

describe('estimateYears', () => {
  it('adds job ranges and leaves out education', () => {
    expect(estimateYears(RESUME)).toBe(2.6); // 24 months + 7 months = 31 months
  });

  it('counts Present up to today and merges overlaps', () => {
    const r = 'Name\nExperience\nA | Analyst | Jan 2024 – Present\nB | Analyst | Jun 2024 – Dec 2024';
    expect(estimateYears(r, new Date(2026, 0, 15))).toBe(2.1); // Jan 2024 to Jan 2026
  });

  it('returns null without dates', () => {
    expect(estimateYears('Name\nExperience\nA | Analyst')).toBeNull();
  });
});

describe('buildChecklist', () => {
  const c = buildChecklist(cleanJD(JD), RESUME);
  const find = (s: string) => c.items.find(i => i.text.includes(s))!;

  it('only lists requirement lines', () => {
    expect(c.items.map(i => i.text)).not.toContain('Build dashboards for the sales team');
    expect(c.items).toHaveLength(6);
  });

  it('marks fully covered lines as met', () => {
    expect(find('Advanced SQL').status).toBe('met');
  });

  it('marks half-covered lines as partly met and names the gap', () => {
    const r = find('Power BI and Snowflake');
    expect(r.status).toBe('partial');
    expect(r.found).toContain('Power BI');
    expect(r.missing).toContain('Snowflake');
  });

  it('marks uncovered lines as missing', () => {
    expect(find('dbt').status).toBe('missing');
  });

  it('checks years against resume dates', () => {
    const r = find('3+ years');
    expect(r.yearsAsked).toBe(3);
    expect(r.status).toBe('partial'); // data analysis is there, but 2.6 years < 3
  });

  it('marks nice-to-have lines as preferred', () => {
    expect(find('Airflow').preferred).toBe(true);
    expect(find('dbt').preferred).toBe(false);
  });
});

describe('either/or requirements', () => {
  it('counts "A or B" as met when the resume has one of them', () => {
    const c = buildChecklist(cleanJD('Requirements\n- Experience with Tableau or Power BI'), 'Name\nSkills\nPower BI');
    expect(c.items[0].status).toBe('met');
  });
});

describe('preferred wording', () => {
  it('a required line that mentions an ideal industry stays required', () => {
    const c = buildChecklist(cleanJD('Requirements\n- 3+ years of experience in data analysis, ideally in financial services'), 'Name');
    expect(c.items[0].preferred).toBe(false);
  });
});
