import { AlertTriangle, Calendar, Layers } from 'lucide-react';
import { formatIsoDate, formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import {
  computePlanCompletionPercent,
  formatStrategyLabel,
  getPlanStatusMeta,
} from '../../utils/plannerUtils.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function ActivePlanSummary({ plan, isHistoricalView = false }) {
  if (!plan) return null;

  const statusMeta = getPlanStatusMeta(plan.status);
  const completedAmount = plan.progress?.completedAmountTotal ?? 0;
  const totalAllocated = plan.totalAllocated ?? 0;
  const remainingAmount = Math.max(0, totalAllocated - completedAmount);
  const completedCount = plan.progress?.completedActionCount ?? 0;
  const pendingCount = plan.progress?.pendingActionCount ?? 0;
  const totalActions = plan.progress?.totalActionCount ?? 0;
  const hasStale = Boolean(plan.progress?.hasStaleActions);
  const completionPct = computePlanCompletionPercent(completedAmount, totalAllocated);

  const createdDateIso = plan.createdAt ? plan.createdAt.slice(0, 10) : null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              {isHistoricalView ? 'Saved repayment plan' : 'Your repayment plan'}
            </h2>
            <StatusBadge tone={statusMeta.tone} label={statusMeta.label} />
            {hasStale && (
              <StatusBadge tone="warning" label="Needs refresh" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {formatStrategyLabel(plan.strategy)}
            </span>
            {createdDateIso && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                Saved {formatIsoDate(createdDateIso)}
              </span>
            )}
          </div>
        </div>

        <div className="sm:text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
            Recorded progress
          </p>
          <p className="cp-tabular mt-0.5 text-sm font-semibold text-ink">
            {formatPaiseToINR(completedAmount)} of {formatPaiseToINR(totalAllocated)} recorded as repaid
          </p>
          <p className="cp-tabular text-xs text-ink-secondary">
            {completedCount} of {totalActions} action{totalActions === 1 ? '' : 's'} completed
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <ProgressBar
          value={completionPct}
          tone={plan.status === 'completed' ? 'success' : 'forest'}
          height="md"
          label="Recorded repayment plan completion"
        />
        <div className="cp-tabular flex items-center justify-between text-[11px] text-ink-muted">
          <span>{Math.round(completionPct)}% recorded</span>
          <span>
            {plan.status === 'active'
              ? `${formatPaiseToINR(remainingAmount)} remaining (${pendingCount} pending)`
              : plan.status === 'completed'
                ? 'All planned repayments recorded'
                : 'Historical plan snapshot'}
          </span>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-control border border-line bg-canvas p-3.5 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-ink-muted">Planned budget</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatPaiseToINR(plan.budget)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Recorded repaid</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-action">
            {formatPaiseToINR(completedAmount)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Initial utilization</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatUtilization(plan.initialUtilization, { maxDecimals: 2 })}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Projected utilization</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-forest">
            {formatUtilization(plan.projectedUtilization, { maxDecimals: 2 })}
          </dd>
        </div>
      </dl>

      {plan.requiredPaymentShortfall > 0 && (
        <div className="flex items-start gap-2 rounded-control border border-status-warningBorder bg-status-warningBg px-3.5 py-2.5 text-xs text-[#5E441A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warningText" aria-hidden="true" />
          <span>
            This plan left <strong className="cp-tabular">{formatPaiseToINR(plan.requiredPaymentShortfall)}</strong> of required payments uncovered. Consider contacting the relevant lender(s).
          </span>
        </div>
      )}

      {hasStale && (
        <div className="flex items-start gap-2 rounded-control border border-status-warningBorder bg-status-warningBg px-3.5 py-2.5 text-xs text-[#5E441A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warningText" aria-hidden="true" />
          <span>
            One or more actions are stale because card details changed after this plan was saved. Create a fresh plan in Repayment Planner to get updated amounts.
          </span>
        </div>
      )}
    </Card>
  );
}
