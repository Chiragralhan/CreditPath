import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load financial data from the backend.',
  onRetry,
  retrying = false,
}) {
  return (
    <div
      role="alert"
      className="rounded-card border border-status-errorBorder bg-status-errorBg p-6 text-status-errorText"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm text-status-errorText">{message}</p>
          {onRetry && (
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetry}
                loading={retrying}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
