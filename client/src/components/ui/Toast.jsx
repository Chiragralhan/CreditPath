import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const TOAST_STYLES = {
  success: {
    container: 'border-status-successBorder bg-surface text-ink',
    iconColor: 'text-action',
    Icon: CheckCircle2,
  },
  error: {
    container: 'border-status-errorBorder bg-surface text-ink',
    iconColor: 'text-status-errorText',
    Icon: AlertCircle,
  },
  info: {
    container: 'border-status-infoBorder bg-surface text-ink',
    iconColor: 'text-forest',
    Icon: Info,
  },
};

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const style = TOAST_STYLES[toast.type] ?? TOAST_STYLES.info;
  const Icon = style.Icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] w-full max-w-sm px-4 sm:px-0"
    >
      <div
        className={cn(
          'flex items-start gap-3 rounded-card border p-4 shadow-elevated',
          style.container
        )}
      >
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconColor)} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{toast.title}</p>
          {toast.message && (
            <p className="mt-0.5 text-xs leading-5 text-ink-secondary">{toast.message}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
