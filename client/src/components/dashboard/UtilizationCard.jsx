import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { getUtilizationTone, ProgressBar } from '../ui/ProgressBar.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function UtilizationCard({
  overallUtilization,
  totalOutstanding,
  totalCreditLimit,
  highestIndividualUtilization,
  targetUtilization = 30,
  requiredBalanceReduction = null,
  activeCardCount = 0,
}) {
  const hasCards = activeCardCount > 0 && overallUtilization !== null;
  const tone = hasCards ? getUtilizationTone(overallUtilization) : 'neutral';
  const badgeLabel = !hasCards
    ? 'No cards'
    : overallUtilization > 65
      ? 'High'
      : overallUtilization > 30
        ? 'Elevated'
        : 'Healthy range';

  return (
    <Card className="flex h-full flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Credit Utilization</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Combined balance across {activeCardCount} active card{activeCardCount === 1 ? '' : 's'}
          </p>
        </div>
        <StatusBadge tone={tone === 'neutral' ? 'neutral' : tone} label={badgeLabel} showIcon={false} />
      </div>

      <div className="my-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="cp-tabular text-[38px] font-semibold leading-none tracking-tight text-ink">
            {hasCards ? formatUtilization(overallUtilization) : '—'}
          </span>
          {hasCards && highestIndividualUtilization !== null && (
            <span className="cp-tabular text-xs text-ink-secondary">
              Highest card: <strong className="font-semibold text-ink">{formatUtilization(highestIndividualUtilization)}</strong>
            </span>
          )}
        </div>

        <p className="cp-tabular mt-2 text-xs text-ink-secondary">
          {hasCards ? (
            <>
              <strong className="font-medium text-ink">{formatPaiseToINR(totalOutstanding)}</strong>{' '}
              used of {formatPaiseToINR(totalCreditLimit)} total limit
            </>
          ) : (
            'Add a credit card profile to calculate overall utilization.'
          )}
        </p>

        {hasCards && requiredBalanceReduction !== null && requiredBalanceReduction > 0 && (
          <p className="cp-tabular mt-1 text-xs font-medium text-forest">
            {formatPaiseToINR(requiredBalanceReduction)} reduction needed to reach your{' '}
            {formatUtilization(targetUtilization)} utilization target.
          </p>
        )}

        <div className="mt-5">
          <ProgressBar
            value={hasCards ? overallUtilization : 0}
            targetMarker={hasCards ? targetUtilization : null}
            height="lg"
            label={`Overall credit utilization ${hasCards ? formatUtilization(overallUtilization) : 'unavailable'}`}
          />
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
            <span>0%</span>
            {hasCards && (
              <span className="font-medium text-forest">
                {formatUtilization(targetUtilization)} reference target
              </span>
            )}
            <span>100%</span>
          </div>
        </div>
      </div>

      <p className="border-t border-line/70 pt-2.5 text-[11px] leading-4 text-ink-muted">
        {formatUtilization(targetUtilization)} utilization is a general planning reference, not a guaranteed credit-scoring threshold.
      </p>
    </Card>
  );
}
