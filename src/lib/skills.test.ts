import { describe, expect, it } from 'vitest';
import { SKILLS } from './skills';
import { norm } from './match';

describe('skills list', () => {
  it('has no duplicate names', () => {
    const names = SKILLS.map(s => s.name.toLowerCase());
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it('never gives the same spelling to two skills', () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const s of SKILLS) {
      for (const a of new Set(s.aliases.map(norm))) {
        const other = owner.get(a);
        if (other && other !== s.name) clashes.push(`${a}: ${other} / ${s.name}`);
        owner.set(a, s.name);
      }
    }
    expect(clashes).toEqual([]);
  });
});
