import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { formatPaiseToINR } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';

export function GoalTimeline({ goal }) {
  if (!goal) return null;

  const { progress } = goal;
  const budget = progress.monthlyRepaymentBudget;
  const months = progress.estimatedMonthsToTarget;

  // Build simple illustrative month-by-month reduction steps strictly from backend values
  const steps = [];
  if (progress.hasActiveCards && months !== null && months > 0 && budget > 0) {
    const visibleMonths = Math.min(months, 6);
    let remaining = progress.requiredBalanceReduction;
    for (let m = 1; m <= visibleMonths; m += 1) {
      const payment = Math.min(remaining, budget);
      remaining = Math.max(0, remaining - payment);
      steps.push({
        month: m,
        plannedReduction: payment,
        remainingAfter: remaining,
      });
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Estimated repayment timeline
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Simplified projection at {formatPaiseToINR(budget)}/month assuming steady repayments
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] font-medium text-ink-muted">Estimated time</p>
          <p className="cp-tabular text-xl font-semibold text-forest">
            {months === null
              ? '—'
              : months === 0
                ? 'Achieved'
                : `~${months} month${months === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>

      {!progress.hasActiveCards ? (
        <div className="flex items-center gap-2.5 rounded-control border border-line bg-canvas p-4 text-xs text-ink-secondary">
          <CalendarClock className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          <span>Timeline estimates appear once at least one active credit card is added.</span>
        </div>
      ) : progress.isTargetAchieved ? (
        <div className="flex items-center gap-2.5 rounded-control border border-status-successBorder bg-status-successBg p-4 text-xs text-status-successText">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No additional balance reduction is currently needed to reach your target utilization.</span>
        </div>
      ) : months === null ? (
        <div className="flex items-center gap-2.5 rounded-control border border-status-warningBorder bg-status-warningBg p-4 text-xs text-status-warningText">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Cannot estimate a timeline while your saved monthly repayment budget is ₹0.
          </span>
        </div>
      ) : (
        <div className="space-y-2.5">
          <ol className="grid gap-2.5 sm:grid-cols-3">
            {steps.map((step) => (
              <li
                key={step.month}
                className="rounded-control border border-line bg-canvas p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-forest">Month {step.month}</span>
                  <span className="cp-tabular font-medium text-action">
                    -{formatPaiseToINR(step.plannedReduction)}
                  </span>
                </div>
                <p className="cp-tabular mt-1.5 text-ink-secondary">
                  {step.remainingAfter === 0
                    ? 'Target reached (₹0 gap)'
                    : `${formatPaiseToINR(step.remainingAfter)} gap remaining`}
                </p>
              </li>
            ))}
          </ol>
          {months > 6 && (
            <p className="text-[11px] text-ink-muted">
              Showing first 6 of ~{months} estimated months.
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] leading-4 text-ink-muted">
        Simplified estimate assuming no additional card spending, interest charges, or fees, unchanged
        credit limits, and consistent monthly repayments. Not a guaranteed completion date or score timeline.
      </p>
    </Card>
  );
}
