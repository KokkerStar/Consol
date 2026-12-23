import { describe, expect, it } from 'vitest';
import { backupFileName, parseBackup, serializeBackup } from './backup';
import { seedProjects } from './seedProjects';

/** Poprawna kopia z podmienionymi polami. */
function backupText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'consol-backup',
    version: 1,
    exportedAt: 1000,
    projects: seedProjects,
    ...overrides,
  });
}
const [first, ...rest] = seedProjects;
const httpLink = { ...first!, links: { ...first!.links, repo: 'http://x.pl' } };

describe('serializeBackup', () => {
  it.each([[seedProjects], [[]]])('round-trips through parseBackup', (projects) => {
    expect(parseBackup(serializeBackup(projects, 1000))).toEqual({
      ok: true,
      backup: { format: 'consol-backup', version: 1, exportedAt: 1000, projects },
    });
  });
});

describe('backupFileName', () => {
  it('contains the local date', () => {
    expect(backupFileName('2026-12-23')).toBe('consol-kopia-2026-12-23.json');
  });
});

describe('parseBackup', () => {
  it.each([
    ['broken JSON', '{'],
    ['a list', '[]'],
    ['null', 'null'],
    ['the localStorage value', JSON.stringify({ version: 1, projects: seedProjects })],
    ['version 0', backupText({ version: 0 })],
    ['a text version', backupText({ version: '1' })],
  ])('rejects %s as notBackup', (_, text) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'notBackup' });
  });

  it('recognizes a newer version before checking its content', () => {
    const text = JSON.stringify({ format: 'consol-backup', version: 2, items: {} });
    expect(parseBackup(text)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it.each([
    ['a text exportedAt', { exportedAt: 'x' }],
    ['exportedAt outside the Date range', { exportedAt: 9e15 }],
    ['missing projects', { projects: undefined }],
    ['one http link', { projects: [httpLink, ...rest] }],
    ['duplicate ids', { projects: [first, first] }],
  ])('rejects the whole file with %s as invalidData', (_, overrides) => {
    expect(parseBackup(backupText(overrides))).toEqual({ ok: false, error: 'invalidData' });
  });
});
