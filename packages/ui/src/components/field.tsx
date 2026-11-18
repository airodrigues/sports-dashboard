import { type InputHTMLAttributes, useId } from 'react';
import { cn } from '../lib/cn';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  suffix?: string;
}

export function Field({ label, hint, suffix, className, id, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-sm text-ink-2">
        {label}
      </label>
      <div className="flex items-center rounded-[var(--radius-control)] border border-line-strong bg-raised focus-within:border-z2">
        <input id={inputId} className="numeral min-h-11 w-full min-w-0 bg-transparent px-3 text-base text-ink outline-none" {...rest} />
        {suffix && (
          <span aria-hidden className="pr-3 text-sm text-ink-3">
            {suffix}
          </span>
        )}
      </div>
      {hint && <span className="text-xs text-ink-3">{hint}</span>}
    </div>
  );
}
