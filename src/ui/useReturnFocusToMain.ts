import { useLayoutEffect, type RefObject } from 'react';

/** Element znikający z DOM z fokusem w środku oddaje go do `main`. */
export function useReturnFocusToMain(ref: RefObject<HTMLElement | null>): void {
  // Layout effect: sprzątanie działa, zanim element zniknie z DOM i zgubi fokus.
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.contains(document.activeElement)) {
        document.querySelector('main')?.focus({ preventScroll: true });
      }
    };
  }, [ref]);
}
