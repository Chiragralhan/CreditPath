import { formatPaiseToINR } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';

export function BudgetBreakdown({ plan }) {
  if (!plan) return null;

  const budget = plan.budget;
  const overdueCovered = (plan.recommendations ?? []).reduce(
    (sum, rec) => sum + (rec.overdueRepaymentAllocation ?? 0),
    0
  );
  const remainingRequiredCovered = Math.max(
    0,
    (plan.requiredObligationsCovered ?? 0) - overdueCovered
  );
  const discretionaryAllocated = (plan.recommendations ?? []).reduce(
    (sum, rec) => sum + (rec.totalDiscretionaryAllocation ?? 0),
    0
  );
  const unusedBudget = plan.unusedBudget ?? 0;

  const segments = [
    {
      key: 'overdue',
      label: 'Overdue covered',
      amount: overdueCovered,
      colorClass: 'bg-[#B54747]',
      dotClass: 'bg-[#B54747]',
    },
    {
      key: 'minimum',
      label: overdueCovered > 0 ? 'Remaining minimum' : 'Required payments',
      amount: remainingRequiredCovered,
      colorClass: 'bg-forest',
      dotClass: 'bg-forest',
    },
    {
      key: 'discretionary',
      label: 'Discretionary repayment',
      amount: discretionaryAllocated,
      colorClass: 'bg-action',
      dotClass: 'bg-action',
    },
    {
      key: 'unused',
      label: 'Unused budget',
      amount: unusedBudget,
      colorClass: 'bg-line-strong',
      dotClass: 'bg-line-strong',
    },
  ].filter((segment) => segment.amount > 0);

  return (
    <Card className="space-y-3.5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">How your budget is allocated</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Overdue and minimum obligations are covered first, then the rest follows your chosen strategy.
          </p>
        </div>
        <span className="cp-tabular text-sm font-semibold text-ink">
          {formatPaiseToINR(budget)} total
        </span>
      </div>

      {budget > 0 && segments.length > 0 ? (
        <div
          role="img"
          aria-label={`Budget breakdown of ${formatPaiseToINR(budget)}: ${segments
            .map((s) => `${s.label} ${formatPaiseToINR(s.amount)}`)
            .join(', ')}.`}
          className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface-subtle"
        >
          {segments.map((segment) => {
            const widthPct = (segment.amount / budget) * 100;
            return (
              <div
                key={segment.key}
                className={`${segment.colorClass} transition-[width] duration-300 first:rounded-l-full last:rounded-r-full`}
                style={{ width: `${widthPct}%` }}
                title={`${segment.label}: ${formatPaiseToINR(segment.amount)}`}
              />
            );
          })}
        </div>
      ) : (
        <div className="h-3.5 w-full rounded-full bg-surface-subtle" aria-hidden="true" />
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-forest" aria-hidden="true" />
          <span className="text-ink-secondary">Required payments:</span>
          <strong className="cp-tabular font-semibold text-ink">
            {formatPaiseToINR(plan.requiredObligationsCovered)}
          </strong>
          {overdueCovered > 0 && (
            <span className="cp-tabular text-[11px] text-status-errorText">
              (incl. {formatPaiseToINR(overdueCovered)} overdue)
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-action" aria-hidden="true" />
          <span className="text-ink-secondary">Discretionary repayment:</span>
          <strong className="cp-tabular font-semibold text-ink">
            {formatPaiseToINR(discretionaryAllocated)}
          </strong>
        </div>
        {unusedBudget > 0 && (
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" aria-hidden="true" />
            <span className="text-ink-secondary">Unused budget:</span>
            <strong className="cp-tabular font-semibold text-ink">
              {formatPaiseToINR(unusedBudget)}
            </strong>
          </div>
        )}
      </div>
    </Card>
  );
}
