import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import manifestText from '../public/manifest.webmanifest?raw';

const publicFiles = Object.keys(import.meta.glob('../public/**/*.{png,svg}', { query: '?url' }));
const exists = (path: string) => publicFiles.includes(`../public/${path}`);

describe('PWA files', () => {
  it('describes an installable app with relative addresses', () => {
    const manifest = JSON.parse(manifestText);
    expect(manifest).toMatchObject({
      name: 'Consol — panel kontroli projektów',
      short_name: 'Consol',
      description: 'Status, etap i następny krok każdego projektu na jednym ekranie.',
      lang: 'pl',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#f4f6f9',
      theme_color: '#f4f6f9',
    });
    expect(manifest.icons).toEqual([
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ]);
    for (const icon of manifest.icons as { src: string }[]) {
      expect(exists(icon.src), icon.src).toBe(true);
    }
  });

  it('links the manifest and icons from index.html without root addresses', () => {
    const tags = (indexHtml.match(/<(?:link|meta|script)\b[^>]*>/g) ?? []).map((tag) =>
      Object.fromEntries(
        [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
      ),
    );
    const has = (attributes: Record<string, string>) =>
      expect(tags).toContainEqual(expect.objectContaining(attributes));
    has({ rel: 'manifest', href: 'manifest.webmanifest' });
    has({ rel: 'icon', href: 'favicon.svg', type: 'image/svg+xml' });
    has({ rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' });
    has({ name: 'theme-color', content: '#f4f6f9' });
    has({
      name: 'description',
      content: 'Status, etap i następny krok każdego projektu na jednym ekranie.',
    });
    has({ type: 'module', src: './src/main.tsx' });
    expect(exists('favicon.svg')).toBe(true);
    expect(exists('icons/apple-touch-icon.png')).toBe(true);
    expect(indexHtml).not.toMatch(/(?:href|src)="\//);
  });
});
