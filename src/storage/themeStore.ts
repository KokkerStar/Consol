import type { StorageLike } from './projectRepository';

export const THEME_KEY = 'consol.theme.v1';

export type ThemeStore = {
  /** Nigdy nie rzuca; brak zapisu, obca wartość i błąd odczytu to null. */
  load(): 'light' | 'dark' | null;
  /** false, gdy zapis się nie udał. */
  save(theme: 'light' | 'dark'): boolean;
};

export function createThemeStore(storage: StorageLike): ThemeStore {
  return {
    load() {
      try {
        const saved = storage.getItem(THEME_KEY);
        return saved === 'light' || saved === 'dark' ? saved : null;
      } catch {
        return null;
      }
    },

    save(theme) {
      try {
        storage.setItem(THEME_KEY, theme);
        return true;
      } catch {
        return false;
      }
    },
  };
}
