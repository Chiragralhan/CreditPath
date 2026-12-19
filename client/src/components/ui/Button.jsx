import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const VARIANT_CLASSES = {
  primary:
    'bg-action text-white border border-transparent hover:bg-action-hover active:bg-forest shadow-sm',
  forest:
    'bg-forest text-white border border-transparent hover:bg-forest-hover shadow-sm',
  onDark:
    'bg-white text-forest border border-transparent hover:bg-forest-soft shadow-sm font-semibold',
  secondary:
    'bg-surface text-ink border border-line-strong hover:bg-surface-subtle hover:border-ink-muted',
  ghost:
    'bg-transparent text-ink-secondary border border-transparent hover:bg-surface-subtle hover:text-ink',
  danger:
    'bg-status-errorBg text-status-errorText border border-status-errorBorder hover:bg-[#fbdcdc]',
  dangerSolid:
    'bg-[#A93636] text-white border border-transparent hover:bg-[#8E2B2B] shadow-sm',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-control font-medium transition-colors whitespace-nowrap disabled:opacity-55 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] ?? SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
