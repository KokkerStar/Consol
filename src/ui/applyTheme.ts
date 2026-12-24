import type { Theme } from '../app/themeService';

/** Równe `--color-bg` danego motywu w App.css. */
const BROWSER_BAR_COLORS: Record<Theme, string> = {
  light: '#f4f6f9',
  dark: '#0f172a',
};

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', BROWSER_BAR_COLORS[theme]);
}

/** Zmiana motywu z krótkim przenikaniem zamiast skoku jasności. */
export function fadeTheme(theme: Theme): void {
  if (typeof document.startViewTransition !== 'function') {
    applyTheme(theme);
    return;
  }
  // `ready` odrzuca się, gdy przeglądarka pominie animację; motyw i tak się zmienia.
  document.startViewTransition(() => applyTheme(theme)).ready.catch(() => {});
}
