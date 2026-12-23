import { parseProjects } from './parseProjects';
import type { Project } from './project';

export type ConsolBackup = {
  format: 'consol-backup';
  version: 1;
  exportedAt: number;
  projects: Project[];
};

export type BackupError = 'notBackup' | 'newerVersion' | 'invalidData';
export type ParseBackupResult =
  | { ok: true; backup: ConsolBackup }
  | { ok: false; error: BackupError };

const FORMAT = 'consol-backup';
const VERSION = 1;
/** Największa wartość bezwzględna, którą przyjmuje `Date`. */
const MAX_DATE_MS = 8.64e15;

/** Treść pliku: JSON z wcięciem 2 spacji. */
export function serializeBackup(projects: readonly Project[], exportedAt: number): string {
  const backup: ConsolBackup = {
    format: FORMAT,
    version: VERSION,
    exportedAt,
    projects: [...projects],
  };
  return JSON.stringify(backup, null, 2);
}

/** 'consol-kopia-YYYY-MM-DD.json' */
export function backupFileName(today: string): string {
  return `consol-kopia-${today}.json`;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function parseBackup(text: string): ParseBackupResult {
  const raw = parseJson(text);
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, error: 'notBackup' };
  }

  const { format, version, exportedAt, projects } = raw as Record<string, unknown>;
  if (
    format !== FORMAT ||
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return { ok: false, error: 'notBackup' };
  }
  if (version > VERSION) {
    return { ok: false, error: 'newerVersion' };
  }

  // JSON.parse zamienia np. 1e400 na Infinity, więc zakres sprawdza też skończoność.
  if (typeof exportedAt !== 'number' || Math.abs(exportedAt) > MAX_DATE_MS) {
    return { ok: false, error: 'invalidData' };
  }
  const parsed = parseProjects(projects);
  if (parsed === null) {
    return { ok: false, error: 'invalidData' };
  }
  return { ok: true, backup: { format: FORMAT, version: VERSION, exportedAt, projects: parsed } };
}
