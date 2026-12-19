import { ArrowRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatCompactINR,
  formatGoalTypeLabel,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
} from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function GoalPreviewCard({ goal }) {
  if (!goal) {
    return (
      <Card className="flex h-full flex-col justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Borrowing Goal</h2>
          <p className="mt-1 text-xs text-ink-secondary">No active borrowing goal configured yet.</p>
        </div>
        <Link
          to="/goals"
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-action hover:text-forest hover:underline"
        >
          View borrowing goals <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </Card>
    );
  }

  const { progress } = goal;
  const statusTone =
    progress.status === 'achieved'
      ? 'success'
      : progress.status === 'expired'
        ? 'warning'
        : 'info';
  const statusLabel =
    progress.status === 'achieved'
      ? 'Target reached'
      : progress.status === 'expired'
        ? 'Target date passed'
        : 'In progress';

  return (
    <Card className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-forest-soft text-forest">
              <Target className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">
                {formatCompactINR(goal.targetLoanAmount)} {formatGoalTypeLabel(goal.goalType).toLowerCase()}
              </h2>
              <p className="text-xs text-ink-secondary">
                Target date: {formatIsoDate(goal.targetDate)}
              </p>
            </div>
          </div>
          <StatusBadge tone={statusTone} label={statusLabel} showIcon={false} />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-control border border-line bg-canvas p-3">
          <div>
            <dt className="text-[11px] text-ink-muted">Current utilization</dt>
            <dd className="cp-tabular mt-0.5 text-sm font-semibold text-ink">
              {progress.currentOverallUtilization !== null
                ? formatUtilization(progress.currentOverallUtilization)
                : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-muted">Target utilization</dt>
            <dd className="cp-tabular mt-0.5 text-sm font-semibold text-forest">
              {formatUtilization(goal.targetUtilization)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-muted">Reduction needed</dt>
            <dd className="cp-tabular mt-0.5 text-sm font-semibold text-ink">
              {progress.hasActiveCards ? formatPaiseToINR(progress.requiredBalanceReduction) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-muted">Estimated timeline</dt>
            <dd className="cp-tabular mt-0.5 text-sm font-semibold text-ink">
              {progress.estimatedMonthsToTarget === null
                ? '—'
                : progress.estimatedMonthsToTarget === 0
                  ? 'Achieved'
                  : `~${progress.estimatedMonthsToTarget} month${progress.estimatedMonthsToTarget === 1 ? '' : 's'}`}
            </dd>
          </div>
        </dl>

        {progress.utilizationProgressPercent !== null && (
          <div className="mt-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Target-to-current ratio</span>
              <span className="cp-tabular font-medium text-ink">
                {formatUtilization(progress.utilizationProgressPercent, { maxDecimals: 0 })}
              </span>
            </div>
            <ProgressBar
              value={progress.utilizationProgressPercent}
              tone="forest"
              height="sm"
              label="Target-to-current utilization ratio"
            />
            <p className="mt-1 text-[10px] leading-3.5 text-ink-muted">
              Reflects proximity to your target utilization, not repayment progress from a starting balance.
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2.5 border-t border-line/70 pt-3">
        <p className="text-[11px] leading-4 text-ink-muted">
          Simplified estimate at {formatPaiseToINR(progress.monthlyRepaymentBudget)}/month assuming no new spending, interest, or fees. Does not guarantee loan approval.
        </p>
        <Link
          to="/goals"
          className="inline-flex items-center gap-1 self-start text-xs font-medium text-action hover:text-forest hover:underline"
        >
          View borrowing goal <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
