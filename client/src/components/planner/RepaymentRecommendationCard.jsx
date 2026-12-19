import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import {
  formatApr,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
} from '../../utils/formatters.js';
import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function RepaymentRecommendationCard({ recommendation, strategy }) {
  const [expanded, setExpanded] = useState(false);

  const requiredAllocated =
    recommendation.overdueRepaymentAllocation + recommendation.remainingMinimumRepaymentAllocation;
  const hasRepayment = recommendation.totalRecommendedRepayment > 0;
  const isBalancedSplit =
    strategy === 'balanced' &&
    recommendation.creditHealthFirstDiscretionaryAllocation > 0 &&
    recommendation.interestSavingsFirstDiscretionaryAllocation > 0;

  return (
    <Card padding="sm" className={cn('space-y-3', !hasRepayment && 'bg-canvas/70')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-ink">{recommendation.cardName}</h3>
            <span className="cp-tabular text-xs text-ink-muted">
              {formatApr(recommendation.annualInterestRate)} · Due{' '}
              {formatIsoDate(recommendation.dueDate)}
            </span>
            {recommendation.remainingRequiredObligation > 0 && (
              <StatusBadge
                tone="error"
                label={`${formatPaiseToINR(recommendation.remainingRequiredObligation)} uncovered`}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {recommendation.overdueRepaymentAllocation > 0 && (
              <StatusBadge
                tone="error"
                label={`Overdue ${formatPaiseToINR(recommendation.overdueRepaymentAllocation)}`}
                showIcon={false}
              />
            )}
            {recommendation.remainingMinimumRepaymentAllocation > 0 && (
              <StatusBadge
                tone="info"
                label={`Min due ${formatPaiseToINR(recommendation.remainingMinimumRepaymentAllocation)}`}
                showIcon={false}
              />
            )}
            {recommendation.creditHealthFirstDiscretionaryAllocation > 0 && (
              <StatusBadge
                tone="success"
                label={
                  strategy === 'balanced'
                    ? `Utilization share ${formatPaiseToINR(recommendation.creditHealthFirstDiscretionaryAllocation)}`
                    : `Extra ${formatPaiseToINR(recommendation.creditHealthFirstDiscretionaryAllocation)}`
                }
                showIcon={false}
              />
            )}
            {recommendation.interestSavingsFirstDiscretionaryAllocation > 0 && (
              <StatusBadge
                tone="success"
                label={
                  strategy === 'balanced'
                    ? `Interest share ${formatPaiseToINR(recommendation.interestSavingsFirstDiscretionaryAllocation)}`
                    : `Extra ${formatPaiseToINR(recommendation.interestSavingsFirstDiscretionaryAllocation)}`
                }
                showIcon={false}
              />
            )}
            {!hasRepayment && recommendation.remainingRequiredObligation === 0 && (
              <StatusBadge tone="neutral" label="No repayment allocated" showIcon={false} />
            )}
          </div>
        </div>

        <div className="shrink-0 sm:text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
            Recommended repayment
          </p>
          <p
            className={cn(
              'cp-tabular mt-0.5 text-2xl font-semibold tracking-tight',
              hasRepayment ? 'text-forest' : 'text-ink-muted'
            )}
          >
            {formatPaiseToINR(recommendation.totalRecommendedRepayment)}
          </p>
          {hasRepayment && recommendation.estimatedMonthlyInterestSavings > 0 && (
            <p className="cp-tabular text-[11px] text-action">
              ~{formatPaiseToINR(recommendation.estimatedMonthlyInterestSavings)}/mo est. interest saved
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-3 rounded-control border border-line bg-canvas p-3 sm:grid-cols-3">
        <div>
          <p className="text-[11px] text-ink-muted">Outstanding (current → projected)</p>
          <p className="cp-tabular mt-0.5 flex flex-wrap items-center gap-1 text-xs font-semibold text-ink">
            <span>{formatPaiseToINR(recommendation.currentOutstanding)}</span>
            <ArrowRight className="h-3 w-3 text-ink-muted" aria-hidden="true" />
            <span className="text-forest">
              {formatPaiseToINR(recommendation.projectedOutstanding)}
            </span>
          </p>
        </div>

        <div className="sm:col-span-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>Utilization (current → projected)</span>
            <span className="cp-tabular font-semibold text-ink">
              {formatUtilization(recommendation.currentUtilization, { maxDecimals: 2 })} →{' '}
              <span className="text-forest">
                {formatUtilization(recommendation.projectedUtilization, { maxDecimals: 2 })}
              </span>
            </span>
          </div>
          <ProgressBar
            value={recommendation.projectedUtilization}
            tone={hasRepayment ? 'forest' : 'neutral'}
            height="sm"
            label={`${recommendation.cardName} projected utilization`}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-xs font-medium text-action hover:text-forest"
        >
          {expanded ? (
            <>
              Hide explanation
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              Why this amount?
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          )}
        </button>
        {hasRepayment && (
          <span className="cp-tabular text-[11px] text-ink-muted">
            Required {formatPaiseToINR(requiredAllocated)} + Discretionary{' '}
            {formatPaiseToINR(recommendation.totalDiscretionaryAllocation)}
          </span>
        )}
      </div>

      {expanded && (
        <div className="space-y-1.5 rounded-control border border-line bg-surface-subtle/60 px-3.5 py-2.5 text-xs leading-5 text-ink-secondary">
          <ul className="list-disc space-y-1 pl-4">
            {(recommendation.explanations ?? []).map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
          {isBalancedSplit && (
            <p className="pt-1 text-[11px] text-ink-muted">
              Balanced splits discretionary funds between Credit Health First and Interest Savings First, recalculating balances between stages.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
