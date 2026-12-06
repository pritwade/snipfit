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
