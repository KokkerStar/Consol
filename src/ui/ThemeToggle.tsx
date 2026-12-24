import type { Theme } from '../app/themeService';
import { MoonIcon, SunIcon } from './icons';

const OPTIONS = [
  { value: 'light', label: 'Jasny motyw', icon: <SunIcon /> },
  { value: 'dark', label: 'Ciemny motyw', icon: <MoonIcon /> },
] as const;

export function ThemeToggle({
  theme,
  onChange,
}: {
  theme: Theme;
  onChange: (theme: Theme) => void;
}) {
  return (
    <div role="group" aria-label="Motyw" className="theme-toggle">
      {OPTIONS.map(({ value, label, icon }) => (
        <button
          key={value}
          type="button"
          className="theme-toggle__button"
          aria-label={label}
          aria-pressed={value === theme}
          onClick={() => onChange(value)}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}
