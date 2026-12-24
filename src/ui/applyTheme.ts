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
