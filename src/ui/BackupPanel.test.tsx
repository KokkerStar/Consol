// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExportResult, ImportResult } from '../app/projectService';
import { serializeBackup } from '../domain/backup';
import type { Project } from '../domain/project';
import { seedProjects } from '../domain/seedProjects';
import { BackupPanel } from './BackupPanel';

afterEach(cleanup);

const exportedAt = new Date(2026, 11, 23, 12).getTime();
const projects = seedProjects.slice(0, 3);
const validText = serializeBackup(projects, exportedAt);
const file = (text: string, name = 'kopia.json') => new File([text], name);
const button = (name: string) => screen.getByRole('button', { name });
const input = () => screen.getByLabelText<HTMLInputElement>('Plik kopii');

function setup({
  boardCount = 5 as number | null,
  editing = false,
  exportResult = { ok: true, fileName: 'k.json', text: '' } as ExportResult,
  importResult = { ok: true } as ImportResult,
} = {}) {
  const onExport = vi.fn(() => exportResult);
  const onImport = vi.fn<(projects: readonly Project[]) => ImportResult>(() => importResult);
  const onAttempt = vi.fn();
  render(<BackupPanel {...{ boardCount, editing, onExport, onImport, onAttempt }} />);
  return { user: userEvent.setup(), onExport, onImport, onAttempt };
}

describe('BackupPanel', () => {
  it('previews a valid file and imports only after confirmation', async () => {
    const { user, onImport } = setup();
    await user.upload(input(), file(validText));
    await screen.findByRole('group', {
      name: 'Kopia z 2026-12-23, liczba projektów: 3. Import zastąpi wszystkie projekty na tablicy (teraz: 5). Tej operacji nie można cofnąć.',
    });
    expect(document.activeElement).toBe(button('Anuluj'));
    expect(onImport).not.toHaveBeenCalled();
    await user.click(button('Zastąp projekty'));
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onImport).toHaveBeenCalledWith(projects);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('cancels with the button and Escape, and accepts the same file again', async () => {
    const { user, onImport } = setup();
    const same = file(validText);
    for (const cancel of [() => user.click(button('Anuluj')), () => user.keyboard('{Escape}')]) {
      await user.upload(input(), same);
      await screen.findByRole('group');
      expect(input().value).toBe('');
      await cancel();
      expect(screen.queryByRole('group')).toBeNull();
      expect(document.activeElement).toBe(button('Importuj kopię'));
    }
    expect(onImport).not.toHaveBeenCalled();
  });

  it.each([
    ['{', 'To nie jest plik kopii Consola.'],
    [
      '{"format":"consol-backup","version":2}',
      'Ta kopia pochodzi z nowszej wersji Consola. Odśwież stronę i spróbuj ponownie.',
    ],
    ['{"format":"consol-backup","version":1}', 'Kopia jest uszkodzona. Nic nie zaimportowano.'],
  ])('explains why the file %s is rejected', async (text, message) => {
    const { user } = setup();
    await user.upload(input(), file(text));
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.queryByRole('group')).toBeNull();
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports a file that cannot be read', async () => {
    const { user } = setup();
    const broken = file(validText);
    broken.text = () => Promise.reject(new Error('read'));
    await user.upload(input(), broken);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się odczytać pliku. Spróbuj ponownie.',
    );
  });

  it('uses the last chosen file when an earlier read finishes later', async () => {
    const { user } = setup();
    let finishSlow: (text: string) => void = () => {};
    const slow = file('');
    slow.text = () => new Promise((resolve) => (finishSlow = resolve));
    await user.upload(input(), slow);
    await user.upload(input(), file(validText));
    await screen.findByRole('group', { name: /liczba projektów: 3\./ });
    finishSlow(serializeBackup([], exportedAt));
    await Promise.resolve();
    expect(screen.getByRole('group', { name: /liczba projektów: 3\./ })).toBeDefined();
  });

  it('keeps the preview when saving fails', async () => {
    const { user } = setup({ importResult: { ok: false, reason: 'saveFailed' } });
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    await user.click(button('Zastąp projekty'));
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się zapisać kopii w przeglądarce. Spróbuj ponownie.',
    );
    expect(screen.getByRole('group')).toBeDefined();
  });

  it('reports a failed export', async () => {
    const { user } = setup({ exportResult: { ok: false, reason: 'readFailed' } });
    await user.click(button('Eksportuj kopię'));
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się utworzyć kopii, bo zapis w przeglądarce jest nieczytelny.',
    );
  });

  it('offers only the import when stored data is unreadable', async () => {
    const { user, onExport } = setup({ boardCount: null });
    expect(button('Eksportuj kopię').getAttribute('aria-disabled')).toBe('true');
    await user.click(button('Eksportuj kopię'));
    expect(onExport).not.toHaveBeenCalled();
    await user.upload(input(), file(validText));
    await screen.findByRole('group', {
      name: 'Kopia z 2026-12-23, liczba projektów: 3. Import zastąpi nieczytelny zapis w tej przeglądarce. Tej operacji nie można cofnąć.',
    });
  });

  it('reports every import attempt that replaces an earlier message', async () => {
    const { user, onAttempt } = setup({ editing: true });
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    expect(onAttempt).toHaveBeenCalledTimes(1);
    await user.click(button('Zastąp projekty'));
    expect(onAttempt).toHaveBeenCalledTimes(2);
  });
});
