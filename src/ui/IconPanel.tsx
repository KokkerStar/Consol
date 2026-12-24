import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** `closing` to panel schowany, który oddaje fokus ikonie; `closed` zostawia fokus w spokoju. */
type PanelState = 'closed' | 'open' | 'closing';

export function IconPanel({
  icon,
  label,
  title,
  badge,
  active = false,
  children,
}: {
  icon: ReactNode;
  /** Nazwa dostępna przycisku. */
  label: string;
  /** Widoczny tytuł i nazwa dostępna panelu. */
  title: string;
  badge?: number;
  /** Wyróżnienie przycisku. */
  active?: boolean;
  /** `close` chowa panel i oddaje fokus ikonie. */
  children: (close: () => void) => ReactNode;
}) {
  const [state, setState] = useState<PanelState>('closed');
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const open = state === 'open';

  function close() {
    setState('closing');
  }

  useLayoutEffect(() => {
    if (state === 'open') panelRef.current?.focus();
    if (state === 'closing') buttonRef.current?.focus();
  }, [state]);

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: Event) {
      if (!rootRef.current?.contains(event.target as Node)) setState('closed');
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) setState('closing');
    }

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Layout effect: sprzątanie działa, zanim ikona i panel znikną z DOM i zgubią fokus.
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (root?.contains(document.activeElement)) {
        document.querySelector('main')?.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-button${active ? ' icon-button--active' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setState(open ? 'closing' : 'open')}
      >
        {icon}
        {badge === undefined ? null : <span className="icon-button__badge">{badge}</span>}
      </button>
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="icon-panel"
        >
          <div className="icon-panel__header">
            <p id={titleId} className="icon-panel__title">
              {title}
            </p>
            <button
              type="button"
              className="btn btn--secondary"
              aria-label={`Zamknij: ${title}`}
              onClick={close}
            >
              Zamknij
            </button>
          </div>
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}
