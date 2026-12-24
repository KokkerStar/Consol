import type { ThemeStore } from '../storage/themeStore';

export type Theme = 'light' | 'dark';
export type SystemTheme = { get(): Theme; subscribe(listener: () => void): () => void };

export type ThemeService = {
  getState(): Theme;
  subscribe(listener: () => void): () => void;
  setTheme(theme: Theme): void;
  /** Po zmianie zapisu w innym oknie. */
  reload(): void;
};

export function createThemeService(deps: { store: ThemeStore; system: SystemTheme }): ThemeService {
  const listeners = new Set<() => void>();
  /** Wybór użytkownika; w pamięci, więc działa też po nieudanym zapisie. */
  let choice = deps.store.load();
  let state = choice ?? deps.system.get();

  function update(): void {
    const next = choice ?? deps.system.get();
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  }

  deps.system.subscribe(update);

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setTheme(theme) {
      choice = theme;
      deps.store.save(theme);
      update();
    },

    reload() {
      choice = deps.store.load();
      update();
    },
  };
}
