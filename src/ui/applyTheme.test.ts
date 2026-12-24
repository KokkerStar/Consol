// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { applyTheme, fadeTheme } from './applyTheme';

afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
});

it('marks the page and colors the browser bar', () => {
  document.head.innerHTML = '<meta name="theme-color" content="#f4f6f9" />';
  const color = () => document.querySelector('meta')!.getAttribute('content');
  applyTheme('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(color()).toBe('#0f172a');
  applyTheme('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(color()).toBe('#f4f6f9');
});

it('changes the theme at once when the browser cannot fade', () => {
  fadeTheme('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('fades the theme and survives a skipped animation', async () => {
  const start = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.reject(new Error('skipped')) };
  });
  Object.assign(document, { startViewTransition: start });
  fadeTheme('light');
  expect(start).toHaveBeenCalledTimes(1);
  expect(document.documentElement.dataset.theme).toBe('light');
  await Promise.resolve();
});
