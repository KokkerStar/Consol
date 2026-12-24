import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function SunIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </Icon>
  );
}

export function MoonIcon() {
  return (
    <Icon>
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
    </Icon>
  );
}

export function FilterIcon() {
  return (
    <Icon>
      <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
    </Icon>
  );
}

export function GearIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="3" />
      <path d="M10.0 4.9L10.3 2.1L13.7 2.1L14.0 4.9L15.6 5.6L17.8 3.8L20.2 6.2L18.4 8.4L19.1 10.0L21.9 10.3L21.9 13.7L19.1 14.0L18.4 15.6L20.2 17.8L17.8 20.2L15.6 18.4L14.0 19.1L13.7 21.9L10.3 21.9L10.0 19.1L8.4 18.4L6.2 20.2L3.8 17.8L5.6 15.6L4.9 14.0L2.1 13.7L2.1 10.3L4.9 10.0L5.6 8.4L3.8 6.2L6.2 3.8L8.4 5.6z" />
    </Icon>
  );
}

export function PlusIcon() {
  return (
    <Icon>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function RefreshIcon() {
  return (
    <Icon>
      <path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5" />
    </Icon>
  );
}
