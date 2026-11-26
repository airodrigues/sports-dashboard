import { type InputHTMLAttributes, useId } from 'react';
import { cn } from '../lib/cn';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  suffix?: string;
  /** What to fix, in a sentence. Replaces the hint and flags the input while present. */
  error?: string;
}

export function Field({ label, hint, suffix, error, className, id, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const errorId = `${inputId}-error`;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-sm text-ink-2">
        {label}
      </label>
      <div className={cn('flex items-center rounded-[var(--radius-control)] border bg-raised focus-within:border-focus', error ? 'border-bad-ink' : 'border-line-strong')}>
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="numeral min-h-11 w-full min-w-0 bg-transparent px-3 text-base text-ink outline-none"
          {...rest}
        />
        {suffix && (
          <span aria-hidden className="pr-3 text-sm text-ink-3">
            {suffix}
          </span>
        )}
      </div>
      {error ? (
        <span id={errorId} role="alert" className="text-xs text-bad-ink">
          {error}
        </span>
      ) : (
        hint && <span className="text-xs text-ink-3">{hint}</span>
      )}
    </div>
  );
}
