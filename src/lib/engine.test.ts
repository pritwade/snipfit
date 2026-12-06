import { describe, expect, it } from 'vitest';
import { cleanJD, keptText } from './cleanJD';
import { match } from './match';

// A posting pasted the way people really paste it: page chrome, company blurb, benefits, legal text.
const MESSY_JD = `Data Analyst
Northwind Financial · Toronto, ON (Hybrid)
Posted 3 days ago · 214 applicants
Easy Apply
Save

About us
Northwind Financial is one of Canada's fastest-growing wealth platforms. We believe in transparency, inclusion and putting
clients first. Since 2012 we have helped more than 400,000 Canadians invest with confidence, and we are proud to be
recognized as a Great Place to Work three years running. Our culture is collaborative, curious and kind.

What you'll do
- Build and maintain Power BI dashboards for the wealth management team
- Write SQL queries to pull and validate data from Snowflake
- Partner with stakeholders to gather business requirements and define KPIs
- Automate recurring reporting with Python
- Investigate data quality issues and run root cause analysis

What you bring
- 3+ years of experience in data analysis, ideally in financial services
- Advanced SQL and strong Excel skills
- Experience with Power BI and DAX
- Familiarity with dbt or Airflow is an asset
- Excellent communication skills and attention to detail

What we offer
- Competitive salary: $75,000 - $90,000
- Health and dental benefits from day one
- RRSP matching and a learning budget

Northwind Financial is an equal opportunity employer. We welcome applicants regardless of race, colour, religion, gender or age.
Accommodations are available on request for candidates taking part in all aspects of the selection process.

Show more
`;

const RESUME = `Prit Example
Data Analyst | Toronto

Experience
- Built Power BI dashboards and DAX measures used by 40 users across finance
- Wrote SQL to clean and validate data; reduced reporting errors by 30%
- Automated weekly Excel reports with Python and Pandas
- Worked on data pipelines in Databricks with PySpark
- Responsible for stakeholder updates

Skills
SQL, Python, Power BI, DAX, Excel, Tableau, PySpark, Databricks`;

describe('cleanJD', () => {
  const result = cleanJD(MESSY_JD);
  const text = keptText(result);

  it('keeps the job sections', () => {
    expect(text).toContain("What you'll do");
    expect(text).toContain('Build and maintain Power BI dashboards');
    expect(text).toContain('Advanced SQL and strong Excel skills');
  });

  it('removes the company blurb, benefits and legal text', () => {
    expect(text).not.toContain('Great Place to Work');
    expect(text).not.toContain('dental benefits');
    expect(text).not.toContain('equal opportunity employer');
    expect(text).not.toContain('Accommodations are available');
    expect(text).not.toContain('$75,000');
  });

  it('removes page text like applicant counts and buttons', () => {
    expect(text).not.toContain('214 applicants');
    expect(text).not.toContain('Easy Apply');
    expect(text).not.toContain('Show more');
  });

  it('labels sections so the user can restore them', () => {
    const removed = result.sections.filter(s => !s.keep);
    expect(removed.map(s => s.reason)).toEqual(
      expect.arrayContaining(['Company description', 'Benefits and perks']),
    );
  });
});

describe('match', () => {
  const result = match(cleanJD(MESSY_JD), RESUME);
  const names = (ts: { name: string }[]) => ts.map(t => t.name);

  it('finds skills the resume has', () => {
    expect(names(result.matched)).toEqual(expect.arrayContaining(['SQL', 'Power BI', 'DAX', 'Excel', 'Python']));
  });

  it('finds skills the resume is missing', () => {
    expect(names(result.missing)).toEqual(expect.arrayContaining(['Snowflake', 'dbt', 'KPIs', 'Root Cause Analysis']));
  });

  it('does not count benefits or company words as keywords', () => {
    const all = [...names(result.matched), ...names(result.missing)];
    expect(all).not.toContain('dental');
    expect(all).not.toContain('inclusion');
  });

  it('marks requirement skills', () => {
    const excel = result.matched.find(t => t.name === 'Excel');
    expect(excel?.inRequirements).toBe(true);
  });

  it('gives a score between 0 and 100', () => {
    expect(result.score).toBeGreaterThan(30);
    expect(result.score).toBeLessThan(90);
  });

  it('flags weak phrases and finds years of experience', () => {
    expect(result.weakPhrases).toEqual(expect.arrayContaining(['responsible for', 'worked on']));
    expect(result.years.some(y => y.includes('3+ years'))).toBe(true);
  });
});

describe('company names', () => {
  it('does not list the company name as a missing keyword', () => {
    const jd = `Data Analyst\nUline · Pleasant Prairie, WI\nResponsibilities\n- Partner with Uline buyers on reporting\n- Build reports that help Uline teams\n- Share findings with Uline leaders\nRequirements\n- SQL and Excel`;
    const r = match(cleanJD(jd), 'Skills: SQL');
    expect([...r.missing, ...r.matched].map(t => t.name.toLowerCase())).not.toContain('uline');
  });
});

import { norm, stem, withoutSkillsSection } from './match';

describe('word forms', () => {
  it('reduces word forms to one root', () => {
    const same = [['dashboards', 'dashboard'], ['automated', 'automate'], ['automating', 'automate'], ['analyzed', 'analyze'],
      ['policies', 'policy'], ['planned', 'plan'], ['modeling', 'model'], ['reports', 'report'], ['kpis', 'kpi']];
    for (const [a, b] of same) expect(stem(a), `${a} vs ${b}`).toBe(stem(b));
    expect(stem('marketing')).not.toBe(stem('market'));
    expect(stem('analysis')).toBe('analysis');
    expect(norm('node.js c++ ga4')).toBe('node.js c++ ga4');
  });

  it('matches a plural or past tense in the resume', () => {
    const jd = 'Requirements\n- Experience with reconciliations and forecasting\n- Strong dashboard skills';
    const r = match(cleanJD(jd), 'Experience\n- Reconciled accounts and built dashboards; forecasted demand');
    expect(r.matched.map(t => t.name)).toEqual(expect.arrayContaining(['Dashboards', 'Forecasting']));
  });
});

describe('skills only in the Skills section', () => {
  const jd = 'Requirements\n- SQL and Tableau\n- Python';
  const resume = 'Sam\n\nExperience\n- Wrote SQL reports\n\nSkills\nSQL, Tableau, Python';
  it('removes the Skills section', () => {
    expect(withoutSkillsSection(resume)).not.toContain('Tableau');
    expect(withoutSkillsSection('Me\nSkills: SQL, Excel\n\nExperience\n- Built SQL')).not.toContain('Excel');
  });
  it('flags skills that no bullet shows', () => {
    const r = match(cleanJD(jd), resume);
    expect(r.matched.filter(t => t.skillsOnly).map(t => t.name).sort()).toEqual(['Python', 'Tableau']);
    expect(r.matched.find(t => t.name === 'SQL')?.skillsOnly).toBeFalsy();
  });
});
