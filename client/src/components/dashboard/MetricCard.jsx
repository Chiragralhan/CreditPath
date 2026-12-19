import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';

export function MetricCard({ label, value, helper, tone = 'default', className }) {
  return (
    <Card padding="sm" className={cn('flex flex-col justify-between gap-1.5', className)}>
      <span className="text-xs font-medium text-ink-secondary">{label}</span>
      <span
        className={cn(
          'cp-tabular text-xl font-semibold tracking-tight',
          tone === 'error'
            ? 'text-status-errorText'
            : tone === 'success'
              ? 'text-action'
              : 'text-ink'
        )}
      >
        {value}
      </span>
      {helper && <span className="text-[11px] leading-4 text-ink-muted">{helper}</span>}
    </Card>
  );
}
