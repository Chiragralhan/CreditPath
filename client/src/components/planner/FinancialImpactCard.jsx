import { ArrowDownRight, ArrowRight } from 'lucide-react';
import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { computePercentagePointReduction } from '../../utils/plannerUtils.js';
import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

function ComparisonBar({ label, current, projected, targetMarker = null }) {
  const deltaPoints = computePercentagePointReduction(current, projected);
  const improved = deltaPoints !== null && deltaPoints > 0;

  return (
    <div className="space-y-2.5 rounded-control border border-line bg-canvas p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-ink">{label}</span>
        {improved ? (
          <span className="cp-tabular inline-flex items-center gap-0.5 text-xs font-semibold text-action">
            <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            {deltaPoints} percentage point{deltaPoints === 1 ? '' : 's'} lower
          </span>
        ) : (
          <span className="text-xs text-ink-muted">No change</span>
        )}
      </div>

      <div className="space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Current</span>
            <span className="cp-tabular font-semibold text-ink">
              {current !== null ? formatUtilization(current, { maxDecimals: 2 }) : '—'}
            </span>
          </div>
          <ProgressBar
            value={current ?? 0}
            targetMarker={targetMarker}
            height="sm"
            label={`Current ${label}`}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Projected</span>
            <span className="cp-tabular font-semibold text-forest">
              {projected !== null ? formatUtilization(projected, { maxDecimals: 2 }) : '—'}
            </span>
          </div>
          <ProgressBar
            value={projected ?? 0}
            tone="forest"
            targetMarker={targetMarker}
            height="sm"
            label={`Projected ${label}`}
          />
        </div>
      </div>
    </div>
  );
}

export function FinancialImpactCard({ plan, targetUtilization = 30, stale = false }) {
  if (!plan) return null;

  return (
    <Card className={cn('space-y-4 transition-opacity', stale && 'opacity-70')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Projected financial impact
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {plan.strategyLabel} · Comparing current recorded state with projected post-repayment balances
          </p>
        </div>
        <StatusBadge tone="info" label="Projected estimate" showIcon={false} />
      </div>

      <div className="grid gap-3.5 md:grid-cols-2">
        <ComparisonBar
          label="Overall credit utilization"
          current={plan.currentOverallUtilization}
          projected={plan.projectedOverallUtilization}
          targetMarker={targetUtilization}
        />
        <ComparisonBar
          label="Highest individual card utilization"
          current={plan.currentHighestUtilization}
          projected={plan.projectedHighestUtilization}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-control border border-line bg-surface p-3.5">
          <p className="text-[11px] font-medium text-ink-muted">Total outstanding</p>
          <div className="cp-tabular mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
            <span>{formatPaiseToINR(plan.currentTotalOutstanding)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            <span className="text-forest">{formatPaiseToINR(plan.projectedTotalOutstanding)}</span>
          </div>
          <p className="cp-tabular mt-1 text-[11px] text-ink-secondary">
            Reduced by {formatPaiseToINR(plan.totalAllocatedRepayment)}
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface p-3.5">
          <p className="text-[11px] font-medium text-ink-muted">Available credit</p>
          <div className="cp-tabular mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
            <span>{formatPaiseToINR(plan.currentAvailableCredit)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            <span className="text-action">{formatPaiseToINR(plan.projectedAvailableCredit)}</span>
          </div>
          <p className="cp-tabular mt-1 text-[11px] text-ink-secondary">
            Of {formatPaiseToINR(plan.totalCreditLimit)} total limit
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface p-3.5">
          <p className="text-[11px] font-medium text-ink-muted">Est. monthly interest saved</p>
          <p className="cp-tabular mt-1 text-lg font-semibold text-action">
            {formatPaiseToINR(plan.estimatedMonthlyInterestSavings)}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Simplified estimate (repayment × APR / 1200)
          </p>
        </div>
      </div>

      <p className="text-[11px] leading-4 text-ink-muted">
        Percentage-point changes measure utilization ratios, not credit score points. Actual credit
        score changes and interest savings depend on lender reporting cycles, billing terms, and fees.
      </p>
    </Card>
  );
}
