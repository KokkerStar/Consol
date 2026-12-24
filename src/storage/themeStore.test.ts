import { describe, expect, it } from 'vitest';
import { createMemoryStorage, openStorage } from './projectRepository';
import { createThemeStore, THEME_KEY } from './themeStore';

describe('themeStore', () => {
  it.each(['light', 'dark'] as const)('keeps the choice: %s', (theme) => {
    const storage = createMemoryStorage();
    expect(createThemeStore(storage).save(theme)).toBe(true);
    expect(storage.getItem(THEME_KEY)).toBe(theme);
    expect(createThemeStore(storage).load()).toBe(theme);
  });

  it('ignores a missing and an unknown value', () => {
    expect(createThemeStore(createMemoryStorage()).load()).toBeNull();
    expect(createThemeStore(createMemoryStorage({ [THEME_KEY]: 'blue' })).load()).toBeNull();
  });

  it('survives a blocked storage', () => {
    const store = createThemeStore(
      openStorage(() => {
        throw new Error('blocked');
      }),
    );
    expect(store.load()).toBeNull();
    expect(store.save('dark')).toBe(false);
  });
});
