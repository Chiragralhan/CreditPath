import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { formatIsoDate, formatPaiseToINR } from '../../utils/formatters.js';
import { getActionStatusMeta } from '../../utils/plannerUtils.js';
import { cn } from '../../utils/cn.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function RepaymentActionCard({
  action,
  planStatus,
  dueDate,
  onMarkPaid,
  disabled = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const statusMeta = getActionStatusMeta(action);

  const isCompleted = action.status === 'completed';
  const isStale = action.status === 'stale' || action.isStale;
  const isActionable =
    planStatus === 'active' && action.status === 'pending' && !isStale && !action.cardIsArchived;

  const completedDateIso = action.completedAt ? action.completedAt.slice(0, 10) : null;

  return (
    <Card
      padding="sm"
      className={cn(
        'space-y-3 transition-colors',
        isCompleted && 'border-status-successBorder bg-status-successBg/25',
        isStale && 'border-status-warningBorder bg-status-warningBg/25',
        action.status === 'skipped' && 'bg-canvas/70 opacity-80'
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-ink">{action.cardName}</h3>
            <StatusBadge tone={statusMeta.tone} label={statusMeta.label} />
            {action.cardIsArchived && (
              <StatusBadge tone="neutral" label="Archived card" showIcon={false} />
            )}
          </div>

          <p className="text-xs text-ink-secondary">
            {isCompleted && completedDateIso
              ? `Recorded as paid on ${formatIsoDate(completedDateIso)}`
              : isStale
                ? 'Card details changed since this recommendation was created.'
                : action.status === 'skipped'
                  ? 'Cancelled when a replacement plan was saved.'
                  : dueDate
                    ? `Due ${formatIsoDate(dueDate)} · Make this payment externally outside CreditPath`
                    : 'Make this payment externally outside CreditPath'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:shrink-0">
          <div className="sm:text-right">
            <p className="text-[11px] text-ink-muted">
              {isCompleted ? 'Recorded repayment' : 'Recommended amount'}
            </p>
            <p
              className={cn(
                'cp-tabular text-xl font-semibold tracking-tight',
                isCompleted ? 'text-action' : isActionable ? 'text-forest' : 'text-ink-muted'
              )}
            >
              {formatPaiseToINR(isCompleted ? action.completedAmount : action.recommendedAmount)}
            </p>
          </div>

          {isCompleted ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-control border border-status-successBorder bg-status-successBg px-3 text-xs font-medium text-status-successText">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Paid &amp; recorded
            </span>
          ) : isActionable ? (
            <Button
              variant="primary"
              size="sm"
              disabled={disabled}
              onClick={() => onMarkPaid(action)}
            >
              Mark as paid
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-xs font-medium text-action hover:text-forest"
        >
          {expanded ? (
            <>
              Hide details
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              Why this amount?
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          )}
        </button>
        <div className="cp-tabular flex flex-wrap gap-3 text-[11px] text-ink-muted">
          {action.overdueAllocated > 0 && (
            <span>Overdue {formatPaiseToINR(action.overdueAllocated)}</span>
          )}
          {action.remainingMinimumAllocated > 0 && (
            <span>Min due {formatPaiseToINR(action.remainingMinimumAllocated)}</span>
          )}
          {action.creditHealthDiscretionary > 0 && (
            <span>Utilization share {formatPaiseToINR(action.creditHealthDiscretionary)}</span>
          )}
          {action.interestSavingsDiscretionary > 0 && (
            <span>Interest share {formatPaiseToINR(action.interestSavingsDiscretionary)}</span>
          )}
        </div>
      </div>

      {expanded && (
        <p className="rounded-control border border-line bg-surface-subtle/60 px-3.5 py-2.5 text-xs leading-5 text-ink-secondary">
          {action.reason}
        </p>
      )}
    </Card>
  );
}
