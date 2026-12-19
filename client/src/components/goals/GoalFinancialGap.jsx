import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function GoalFinancialGap({ goal }) {
  if (!goal) return null;

  const { progress } = goal;
  const hasCards = progress.hasActiveCards;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Current vs target position
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            How far your recorded balances are from your chosen planning target
          </p>
        </div>
        <StatusBadge
          tone={progress.isTargetAchieved ? 'success' : hasCards ? 'warning' : 'neutral'}
          label={
            !hasCards
              ? 'No active cards'
              : progress.isTargetAchieved
                ? 'Target achieved'
                : 'Target not yet achieved'
          }
          showIcon={false}
        />
      </div>

      {!hasCards ? (
        <p className="text-sm text-ink-secondary">
          Add active credit cards to calculate your target outstanding balance and required reduction.
        </p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-control border border-line bg-canvas p-4">
              <p className="text-xs font-semibold text-ink">Utilization comparison</p>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">Current overall</span>
                  <span className="cp-tabular font-semibold text-ink">
                    {formatUtilization(progress.currentOverallUtilization, { maxDecimals: 2 })}
                  </span>
                </div>
                <ProgressBar
                  value={progress.currentOverallUtilization ?? 0}
                  targetMarker={goal.targetUtilization}
                  height="md"
                  label="Current overall utilization"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">Planning target</span>
                  <span className="cp-tabular font-semibold text-forest">
                    {formatUtilization(goal.targetUtilization)}
                  </span>
                </div>
                <ProgressBar
                  value={goal.targetUtilization}
                  tone="forest"
                  height="md"
                  label="Target utilization"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-control border border-line bg-canvas p-4">
              <div>
                <p className="text-xs font-semibold text-ink">Remaining financial gap</p>
                <p
                  className={`cp-tabular mt-1.5 text-3xl font-semibold tracking-tight ${
                    progress.isTargetAchieved ? 'text-action' : 'text-forest'
                  }`}
                >
                  {formatPaiseToINR(progress.requiredBalanceReduction)}
                </p>
                <p className="mt-1 text-xs leading-5 text-ink-secondary">
                  {progress.isTargetAchieved
                    ? `Your current outstanding balance is already at or below your ${formatUtilization(goal.targetUtilization)} target.`
                    : `Reducing your recorded outstanding balance by ${formatPaiseToINR(progress.requiredBalanceReduction)} would bring your overall utilization to your selected ${formatUtilization(goal.targetUtilization)} planning target, assuming your credit limits remain unchanged.`}
                </p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
                <div>
                  <dt className="text-ink-muted">Current outstanding</dt>
                  <dd className="cp-tabular mt-0.5 font-semibold text-ink">
                    {formatPaiseToINR(progress.currentTotalOutstanding)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Target outstanding</dt>
                  <dd className="cp-tabular mt-0.5 font-semibold text-forest">
                    {formatPaiseToINR(progress.targetOutstanding)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <p className="text-[11px] leading-4 text-ink-muted">
            {formatUtilization(goal.targetUtilization)} utilization is a personal planning reference, not a guaranteed credit score threshold. No starting balance is assumed — only your current gap to target is shown.
          </p>
        </>
      )}
    </Card>
  );
}
