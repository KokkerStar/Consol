import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './copyText';

afterEach(() => vi.unstubAllGlobals());

describe('copyText', () => {
  it('writes the exact text at once, within the click', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const result = copyText('a\n„b”');
    expect(writeText).toHaveBeenCalledWith('a\n„b”');
    expect(await result).toBe(true);
  });

  it.each([
    ['refused', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
    [
      'broken',
      {
        clipboard: {
          writeText: () => {
            throw new Error('broken');
          },
        },
      },
    ],
    ['missing', {}],
  ])('returns false when the clipboard is %s', async (_, navigator) => {
    vi.stubGlobal('navigator', navigator);
    expect(await copyText('a')).toBe(false);
  });
});
