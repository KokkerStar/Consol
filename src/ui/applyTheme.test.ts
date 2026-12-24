// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { applyTheme } from './applyTheme';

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
