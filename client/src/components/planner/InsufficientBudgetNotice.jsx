import { AlertTriangle } from 'lucide-react';
import { formatPaiseToINR } from '../../utils/formatters.js';

export function InsufficientBudgetNotice({ plan }) {
  if (!plan || !plan.insufficientBudget) return null;

  const uncoveredCards = (plan.recommendations ?? []).filter(
    (rec) => rec.remainingRequiredObligation > 0
  );

  return (
    <section
      role="alert"
      aria-label="Insufficient budget notice"
      className="rounded-card border border-status-warningBorder bg-status-warningBg p-5 space-y-3"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-status-warningText"
          aria-hidden="true"
        />
        <div className="space-y-1.5 flex-1">
          <h2 className="text-sm font-semibold text-ink">
            Your {formatPaiseToINR(plan.budget)} budget is{' '}
            {formatPaiseToINR(plan.requiredPaymentShortfall)} short of your required payments.
          </h2>
          <p className="text-xs leading-5 text-[#5E441A]">
            CreditPath has prioritized urgent overdue and minimum obligations first, so discretionary
            strategy optimization is paused. All three strategies produce the same allocation while
            required payments remain uncovered.
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-3 rounded-control border border-status-warningBorder/80 bg-white/80 p-3.5 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-ink-muted">Required payments</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatPaiseToINR(plan.totalRequiredObligations)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Covered by budget</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatPaiseToINR(plan.requiredObligationsCovered)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Remaining shortfall</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-status-errorText">
            {formatPaiseToINR(plan.requiredPaymentShortfall)}
          </dd>
        </div>
      </dl>

      {uncoveredCards.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-ink">Uncovered obligations by card:</p>
          <ul className="grid gap-1.5 text-xs text-[#5E441A] sm:grid-cols-2">
            {uncoveredCards.map((rec) => (
              <li
                key={rec.cardId}
                className="flex items-center justify-between rounded-md bg-white/70 px-3 py-1.5 border border-status-warningBorder/60"
              >
                <span className="font-medium text-ink">{rec.cardName}</span>
                <span className="cp-tabular font-semibold text-status-errorText">
                  {formatPaiseToINR(rec.remainingRequiredObligation)} uncovered
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] leading-4 text-[#5E441A]">
        Partial payments may not prevent late fees, penalty interest, or negative credit reporting.
        Consider contacting the relevant lender(s) to discuss available repayment options.
      </p>
    </section>
  );
}
