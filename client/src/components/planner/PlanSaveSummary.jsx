import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function PlanSaveSummary({
  plan,
  canSave,
  saveBlockReason,
  shortfallAcknowledged,
  onToggleShortfallAck,
  onSave,
  isSaving,
  saveError,
}) {
  if (!plan) return null;

  const actionCount = (plan.recommendations ?? []).filter(
    (rec) => rec.totalRecommendedRepayment > 0
  ).length;

  return (
    <Card className="border-forest/25 bg-[#F4F8F5] space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-forest shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Ready to save your repayment plan?</h2>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
            <div>
              <dt className="text-ink-muted">Strategy</dt>
              <dd className="font-semibold text-ink">{plan.strategyLabel}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Total repayment</dt>
              <dd className="cp-tabular font-semibold text-forest">
                {formatPaiseToINR(plan.totalAllocatedRepayment)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Actions</dt>
              <dd className="cp-tabular font-semibold text-ink">
                {actionCount} card{actionCount === 1 ? '' : 's'}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Required covered</dt>
              <dd className="cp-tabular font-semibold text-ink">
                {formatPaiseToINR(plan.requiredObligationsCovered)}
                {plan.requiredPaymentShortfall > 0 && (
                  <span className="ml-1 text-status-errorText">
                    ({formatPaiseToINR(plan.requiredPaymentShortfall)} short)
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Projected utilization</dt>
              <dd className="cp-tabular font-semibold text-ink">
                {plan.projectedOverallUtilization !== null
                  ? formatUtilization(plan.projectedOverallUtilization, { maxDecimals: 2 })
                  : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <Button
          variant="forest"
          size="lg"
          onClick={onSave}
          disabled={!canSave}
          loading={isSaving}
          className="shrink-0 self-start lg:self-center"
        >
          Save my repayment plan
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {plan.insufficientBudget && actionCount > 0 && (
        <label className="flex items-start gap-2.5 rounded-control border border-status-warningBorder bg-status-warningBg px-3.5 py-2.5 text-xs text-[#5E441A] cursor-pointer">
          <input
            type="checkbox"
            checked={shortfallAcknowledged}
            onChange={(e) => onToggleShortfallAck(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-status-warningBorder accent-[#123C32]"
          />
          <span>
            I acknowledge that this plan leaves{' '}
            <strong className="cp-tabular font-semibold text-ink">
              {formatPaiseToINR(plan.requiredPaymentShortfall)}
            </strong>{' '}
            in required payments uncovered and does not eliminate potential lender fees or credit reporting impacts.
          </span>
        </label>
      )}

      {saveError && (
        <div
          role="alert"
          className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-2.5 text-xs text-status-errorText"
        >
          {saveError}
        </div>
      )}

      <p className="text-[11px] leading-4 text-ink-muted">
        Saving a plan does not reduce your balances. You will make repayments outside CreditPath and confirm them on My Action Plan.
        {saveBlockReason === 'acknowledge_shortfall' &&
          ' Acknowledge the remaining shortfall above to enable saving.'}
        {saveBlockReason === 'no_actions' &&
          ' Increase the budget above ₹0 to create actionable repayments.'}
      </p>
    </Card>
  );
}
