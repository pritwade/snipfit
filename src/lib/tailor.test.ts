import { describe, expect, it } from 'vitest';
import { addToSkills, guessJobTitle } from './tailor';

describe('addToSkills', () => {
  it('adds to a skills line with items on the same line', () => {
    const r = 'Experience\n- Did things\n\nSkills: SQL, Python';
    expect(addToSkills(r, 'Snowflake')).toBe('Experience\n- Did things\n\nSkills: SQL, Python, Snowflake');
  });

  it('adds to the line under a Skills heading', () => {
    const r = 'Skills\nSQL, Python, Power BI\n\nEducation\nHumber';
    expect(addToSkills(r, 'dbt')).toBe('Skills\nSQL, Python, Power BI, dbt\n\nEducation\nHumber');
  });

  it('keeps the separator the resume uses', () => {
    expect(addToSkills('Technical Skills: SQL | Python', 'Airflow')).toBe('Technical Skills: SQL | Python | Airflow');
  });

  it('creates a Skills section when there is none', () => {
    expect(addToSkills('Experience\n- Did things', 'Tableau')).toBe('Experience\n- Did things\n\nSkills\nTableau');
  });
});

describe('guessJobTitle', () => {
  it('uses the first line, without the company part', () => {
    expect(guessJobTitle('Data Analyst · Northwind\nToronto')).toBe('Data Analyst');
  });
});

describe('addToSkills with categories', () => {
  const r = [
    'Technical Skills',
    '• Data Analytics & SQL: Advanced SQL, Window Functions',
    '• Data Engineering & Platforms: Databricks, DuckDB',
    '• Business & Professional Skills: Stakeholder Communication, Agile Methodology',
    'Education',
    'Humber Polytechnic',
  ].join('\n');

  it('puts a tool on the platforms line', () => {
    expect(addToSkills(r, 'Snowflake', 'Tools & tech')).toContain('• Data Engineering & Platforms: Databricks, DuckDB, Snowflake');
  });

  it('puts a method on the analytics line', () => {
    expect(addToSkills(r, 'A/B Testing', 'Methods')).toContain('• Data Analytics & SQL: Advanced SQL, Window Functions, A/B Testing');
  });

  it('puts a business skill on the business line', () => {
    expect(addToSkills(r, 'Requirements Gathering', 'Business')).toContain('Agile Methodology, Requirements Gathering');
  });

  it('leaves the next section alone', () => {
    expect(addToSkills(r, 'Snowflake', 'Tools & tech')).toContain('Education\nHumber Polytechnic');
  });
});

describe('guessJobTitle on pasted job-site pages', () => {
  it('skips pay and job type lines', () => {
    expect(guessJobTitle('Pay from $90,000 to $120,000 per year\nFull-time\nData Analyst\nUline · Pleasant Prairie, WI')).toBe('Data Analyst');
  });
  it('prefers a line with a role word', () => {
    expect(guessJobTitle('Uline\nPleasant Prairie, WI\nSenior Business Intelligence Analyst\nAbout the job')).toBe('Senior Business Intelligence Analyst');
  });
});
