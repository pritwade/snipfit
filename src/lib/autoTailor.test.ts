import { describe, expect, it } from 'vitest';
import { cleanJD, keptText } from './cleanJD';
import { match } from './match';
import { planTailor } from './autoTailor';

const JD = `Data Analyst

Requirements
- 3+ years of SQL and Power BI
- Experience with Snowflake and dbt
- Python for automation`;

const RESUME = `Sam Example
sam@example.com

Experience
Acme | Analyst | 2022 – Present
- Organised the team offsite
- Built PowerBI dashboards for finance
- Wrote SQL to clean data

Skills
Excel, Tableau, Python, PowerBI, SQL`;

function plan(resume: string, level: 'light' | 'strong') {
  const clean = cleanJD(JD);
  return planTailor(resume, match(clean, resume), keptText(clean), level);
}

describe('auto-tailor', () => {
  it('light: fixes spelling, offers missing skills unticked, does not reorder', () => {
    const p = plan(RESUME, 'light');
    const kinds = p.changes.map(c => c.kind);
    expect(kinds).toContain('spelling');
    expect(kinds).not.toContain('order-bullets');
    const adds = p.changes.filter(c => c.kind === 'add');
    expect(adds.map(a => a.term)).toEqual(expect.arrayContaining(['Snowflake', 'dbt']));
    expect(adds.every(a => !a.defaultOn)).toBe(true);

    const on = new Set(p.changes.filter(c => c.defaultOn).map(c => c.id));
    const out = p.apply(RESUME, on);
    expect(out).toContain('Built Power BI dashboards');
    expect(out).toContain('Excel, Tableau, Python, Power BI, SQL');
    expect(out).not.toContain('Snowflake'); // not ticked
  });

  it('strong: moves relevant bullets and skills first and adds ticked skills', () => {
    const p = plan(RESUME, 'strong');
    const on = new Set(p.changes.filter(c => c.defaultOn || c.term === 'Snowflake').map(c => c.id));
    const out = p.apply(RESUME, on);
    const bullets = out.split('\n').filter(l => l.startsWith('- '));
    expect(bullets[bullets.length - 1]).toBe('- Organised the team offsite');
    const skills = out.split('\n').at(-1)!;
    expect(skills.startsWith('Excel') || skills.startsWith('Tableau')).toBe(false);
    expect(skills).toContain('Snowflake');
    expect(skills.split(', ').slice(-2).sort()).toEqual(['Excel', 'Tableau']);
  });

  it('never changes one tool into another or touches link addresses', () => {
    const r = 'Me\n[Portfolio](https://powerbi.example.com)\n\nSkills\nMySQL, powerbi';
    const p = plan(r, 'light');
    const out = p.apply(r, new Set(p.changes.map(c => c.id).filter(id => !id.startsWith('add:'))));
    expect(out).toContain('https://powerbi.example.com');
    expect(out).toContain('MySQL');
    expect(out).toContain('Power BI');
  });

  it('keeps a wrapped bullet together when moving it', () => {
    const r = 'Me\n\nExperience\nAcme | Analyst | 2022 – Present\n• Planned the office party for\nthe whole floor\n• Built Snowflake models with dbt and\nPython for finance\n\nSkills\nSQL';
    const p = plan(r, 'strong');
    const out = p.apply(r, new Set(p.changes.filter(c => c.kind === 'order-bullets').map(c => c.id)));
    expect(out).toContain('Acme | Analyst | 2022 – Present\n• Built Snowflake models with dbt and\nPython for finance\n• Planned the office party for\nthe whole floor');
  });

  it('keeps every line when nothing is ticked', () => {
    const p = plan(RESUME, 'strong');
    expect(p.apply(RESUME, new Set())).toBe(RESUME);
  });
});

import { listBullets, replaceBullet } from './autoTailor';
import { checkRewrite } from './chromeAI';

describe('bullets for AI rewriting', () => {
  const r = 'Me\n\nExperience\nAcme | 2022 – Present\n• Built dashboards in Power BI for\nthe finance team\n• Cut errors by 30%\n\nSkills\nSQL, Excel';
  it('lists bullets with wrapped lines joined and skips Skills', () => {
    const b = listBullets(r);
    expect(b.map(x => x.text)).toEqual(['Built dashboards in Power BI for the finance team', 'Cut errors by 30%']);
  });
  it('replaces a wrapped bullet with one line, keeping the marker', () => {
    const b = listBullets(r)[0];
    expect(replaceBullet(r, b, 'Built Power BI dashboards for finance stakeholders')).toContain('Acme | 2022 – Present\n• Built Power BI dashboards for finance stakeholders\n• Cut errors by 30%');
  });
});

describe('checkRewrite', () => {
  const o = 'Built Power BI dashboards that cut reporting time by 30%';
  it('accepts an honest rewrite', () => {
    expect(checkRewrite(o, 'Developed Power BI dashboards for stakeholders, reducing reporting time by 30%')).toBeNull();
  });
  it('rejects new numbers, new tools, and dropped facts', () => {
    expect(checkRewrite(o, 'Built Power BI dashboards that cut reporting time by 45%')).toBe('added a number');
    expect(checkRewrite(o, 'Built Power BI and Tableau dashboards that cut reporting time by 30%')).toBe('added Tableau');
    expect(checkRewrite(o, 'Built dashboards that cut reporting time by 30% for finance')).toBe('dropped Power BI');
    expect(checkRewrite(o, 'Built Power BI dashboards that sped up reporting')).toBe('dropped a number');
  });
});
