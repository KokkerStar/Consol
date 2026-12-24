import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import css from './ui/App.css?raw';
import applyThemeSource from './ui/applyTheme.ts?raw';

describe('theme script in index.html', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? '';

  function run(getItem: () => string | null, systemDark: boolean) {
    const root = { dataset: {} as Record<string, string> };
    const matchMedia = (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' && systemDark,
    });
    const localStorage = { getItem };
    new Function('document', 'localStorage', 'matchMedia', 'window', script)(
      { documentElement: root },
      localStorage,
      matchMedia,
      { localStorage, matchMedia },
    );
    return root.dataset.theme;
  }

  it.each([
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    [null, true, 'dark'],
    [null, false, 'light'],
    ['blue', true, 'dark'],
  ])('saved %s, dark system %s: %s', (saved, systemDark, expected) => {
    expect(run(() => saved, systemDark)).toBe(expected);
  });

  it('follows the system when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    expect(run(blocked, false)).toBe('light');
    expect(run(blocked, true)).toBe('dark');
  });

  it('reads the key used by the app, before the app starts', () => {
    expect(script).toContain("'consol.theme.v1'");
    expect(indexHtml.indexOf('<script>')).toBeLessThan(indexHtml.indexOf('</head>'));
  });
});

describe('theme colors', () => {
  const colorsOf = (block: string) =>
    Object.fromEntries(
      [...block.matchAll(/--(?:color|status)-([\w-]+):\s*(#[0-9a-f]{6})/g)].map(
        ([, name, value]) => [name, value],
      ),
    ) as Record<string, string>;
  const light = colorsOf(/:root \{([^}]*)\}/.exec(css)?.[1] ?? '');
  const dark = colorsOf(/:root\[data-theme='dark'\] \{([^}]*)\}/.exec(css)?.[1] ?? '');

  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a: string, b: string): number {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
    return (high + 0.05) / (low + 0.05);
  }

  /** [tekst, tła, na których stoi] */
  const texts: [string, string[]][] = [
    ['text', ['bg', 'surface', 'link-hover', 'error-bg']],
    ['text-muted', ['bg', 'surface', 'border']],
    ['link-text', ['surface', 'link-bg', 'link-hover']],
    ['error', ['surface', 'link-bg', 'error-bg']],
    ['on-accent', ['focus', 'focus-hover', 'error', 'error-hover']],
    ['active-text', ['active-bg']],
    ['almostDone-text', ['almostDone-bg']],
    ['done-text', ['done-bg', 'surface']],
    ['idea-text', ['idea-bg']],
  ];

  it.each([
    ['light', light],
    ['dark', dark],
  ])('are readable: %s', (_, colors) => {
    for (const [text, backgrounds] of texts) {
      for (const background of backgrounds) {
        const ratio = contrast(colors[text]!, colors[background]!);
        expect(ratio, `${text} na ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const [line, background] of [
      ['focus', 'bg'],
      ['focus', 'surface'],
      ['input-border', 'surface'],
    ] as const) {
      const ratio = contrast(colors[line]!, colors[background]!);
      expect(ratio, `${line} na ${background}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('defines every color in both themes and only as variables', () => {
    expect(Object.keys(light)).toHaveLength(25);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    const rules = css.replace(/:root(?:\[[^\]]*\])? \{[^}]*\}/g, '');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b(?=[^{}]*;)|rgba?\(/i);
  });

  it('matches the browser bar with the page background', () => {
    expect(applyThemeSource).toContain(`light: '${light.bg}'`);
    expect(applyThemeSource).toContain(`dark: '${dark.bg}'`);
  });
});
