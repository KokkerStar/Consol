import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useReturnFocusToMain } from './useReturnFocusToMain';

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
  /** Numer otwarcia: treść znika dopiero po animacji, a każde otwarcie zaczyna od nowej. */
  const [openCount, setOpenCount] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const open = state === 'open';

  function close() {
    setState('closing');
  }

  function toggle() {
    if (!open) setOpenCount((count) => count + 1);
    setState(open ? 'closing' : 'open');
  }

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const panel = panelRef.current;
    if (button === null || panel === null) return;
    if (state === 'open') {
      // Panel wyrasta z ikony, która go otworzyła, i do niej wraca.
      const originX = button.offsetLeft + button.offsetWidth / 2 - panel.offsetLeft;
      panel.style.transformOrigin = `${originX}px top`;
      panel.focus({ preventScroll: true });
    }
    if (state === 'closing') button.focus({ preventScroll: true });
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

  useReturnFocusToMain(rootRef);

  return (
    <div ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-button${active ? ' icon-button--active' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggle}
      >
        {icon}
        {badge === undefined ? null : <span className="icon-button__badge">{badge}</span>}
      </button>
      {openCount > 0 ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="icon-panel"
          hidden={!open}
          inert={!open}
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
          <Fragment key={openCount}>{children(close)}</Fragment>
        </div>
      ) : null}
    </div>
  );
}
