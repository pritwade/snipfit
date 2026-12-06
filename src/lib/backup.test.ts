import { describe, expect, it } from 'vitest';
import { backupFileName, makeBackup, readBackup } from './backup';
import { migrateVersion, type Application } from './storage';
import { DEFAULT_STYLE } from './style';

const app = (id: string, updatedAt: number, extra: Partial<Application> = {}): Application => ({
  ...migrateVersion({ id, resume: 'r', jd: '', score: 50, savedAt: 1 }),
  updatedAt,
  ...extra,
});

describe('backup', () => {
  it('round-trips applications and design settings', () => {
    const apps = [app('a', 10, { company: 'Acme', notes: 'Call Sam' })];
    const file = JSON.stringify(makeBackup(apps, DEFAULT_STYLE));
    const r = readBackup(file, []);
    expect(r.merged).toEqual(apps);
    expect(r.added).toBe(1);
    expect(r.style).toEqual(DEFAULT_STYLE);
  });

  it('merges: adds new ones, keeps the newer copy, deletes nothing', () => {
    const existing = [app('a', 50, { status: 'interview' }), app('b', 20), app('only-here', 5)];
    const file = JSON.stringify(makeBackup([app('a', 10, { status: 'applied' }), app('b', 30, { notes: 'newer' }), app('c', 40)], null));
    const r = readBackup(file, existing);
    expect(r.added).toBe(1);
    expect(r.updated).toBe(1);
    expect(r.unchanged).toBe(1);
    expect(r.merged.find(a => a.id === 'a')!.status).toBe('interview'); // local copy was newer
    expect(r.merged.find(a => a.id === 'b')!.notes).toBe('newer');
    expect(r.merged.map(a => a.id).sort()).toEqual(['a', 'b', 'c', 'only-here']);
  });

  it('rejects files that are not Snipfit backups', () => {
    expect(() => readBackup('not json', [])).toThrow(/isn't a Snipfit backup/);
    expect(() => readBackup('{"hello":1}', [])).toThrow(/isn't a Snipfit backup/);
  });

  it('skips broken entries and fixes unknown statuses', () => {
    const file = JSON.stringify({ app: 'snipfit', version: 1, applications: [{ id: 'x', resume: 'r', status: 'weird' }, { nope: true }] });
    const r = readBackup(file, []);
    expect(r.merged).toHaveLength(1);
    expect(r.merged[0].status).toBe('not_applied');
  });

  it('names the file with the date', () => {
    expect(backupFileName(new Date(2026, 11, 6))).toBe('snipfit-backup-2026-12-06.json');
  });
});
