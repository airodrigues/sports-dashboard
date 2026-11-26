import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const styles: Record<Variant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-hover',
  ghost: 'border border-line-strong text-ink hover:bg-raised',
  danger: 'border border-bad/40 text-bad-ink hover:bg-bad-tint',
};

/** 40, 44 and 48 px tall: the top bar, the default, the login. */
const sizes: Record<Size, string> = {
  sm: 'min-h-10 px-3 text-sm font-semibold',
  md: 'min-h-11 px-4 text-sm font-medium',
  lg: 'min-h-12 px-4 text-base font-bold',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** A 40 px square for a lone icon. Needs an `aria-label`. */
  icon?: boolean;
}

export function Button({ variant = 'ghost', size = 'md', icon = false, className, ...rest }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] transition-colors disabled:pointer-events-none disabled:opacity-50',
        styles[variant],
        icon ? 'size-10 shrink-0' : sizes[size],
        className,
      )}
      {...rest}
    />
  );
}
