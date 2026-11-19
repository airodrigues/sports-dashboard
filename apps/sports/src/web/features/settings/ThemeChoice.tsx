import { Segmented } from '@hub/ui';
import { Moon, Snowflake } from 'lucide-react';
import { type Theme, useTheme } from '../../lib/theme';

const OPTIONS: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Escuro' },
  { value: 'light', label: 'Gelo (claro)' },
];

/** Dark or Gelo, chosen per device. */
export function ThemeChoice() {
  const [theme, setTheme] = useTheme();
  return <Segmented label="Tema" value={theme} options={OPTIONS} onChange={setTheme} />;
}

/** One-tap switch: shows the theme it switches to (snowflake = Gelo, moon = dark). */
export function ThemeToggle({ className = '', variant = 'icon' }: { className?: string; variant?: 'icon' | 'bar' }) {
  const [theme, setTheme] = useTheme();
  const next: Theme = theme === 'light' ? 'dark' : 'light';
  const Icon = next === 'light' ? Snowflake : Moon;
  const label = next === 'light' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro';
  if (variant === 'bar') {
    // Bottom bar item (phones): same shape as the section links.
    return (
      <button type="button" onClick={() => setTheme(next)} aria-label={label} className="flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] text-ink-3 hover:text-ink">
        <Icon size={20} aria-hidden />
        {next === 'light' ? 'Gelo' : 'Escuro'}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={next === 'light' ? 'Tema claro (Gelo)' : 'Tema escuro'}
      className={`inline-grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-2 hover:bg-raised hover:text-ink ${className}`}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}
