import { History } from 'lucide-react';
import { formatIsoDate, formatPaiseToINR } from '../../utils/formatters.js';
import { formatStrategyLabel, getPlanStatusMeta } from '../../utils/plannerUtils.js';
import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function PlanHistory({ plans = [], selectedPlanId, onSelectPlan }) {
  if (plans.length === 0) return null;

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2 border-b border-line/70 pb-3">
        <History className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-ink">Plan history</h2>
          <p className="text-xs text-ink-secondary">
            Select a saved plan to review its actions and recorded repayments.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {plans.map((plan) => {
          const statusMeta = getPlanStatusMeta(plan.status);
          const isSelected = plan.id === selectedPlanId;
          const savedDate = plan.createdAt ? plan.createdAt.slice(0, 10) : null;

          return (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => onSelectPlan(plan.id)}
                className={cn(
                  'flex w-full flex-col gap-2 rounded-control border px-3.5 py-2.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between',
                  isSelected
                    ? 'border-forest bg-[#F2F7F4]'
                    : 'border-line bg-canvas/60 hover:border-line-strong hover:bg-canvas'
                )}
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">
                      {formatStrategyLabel(plan.strategy)}
                    </span>
                    <StatusBadge tone={statusMeta.tone} label={statusMeta.label} showIcon={false} />
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {savedDate ? `Saved ${formatIsoDate(savedDate)}` : 'Saved plan'} ·{' '}
                    {plan.progress?.completedActionCount ?? 0} of{' '}
                    {plan.progress?.totalActionCount ?? 0} actions completed
                  </p>
                </div>

                <div className="cp-tabular text-xs sm:text-right">
                  <p className="font-semibold text-ink">
                    {formatPaiseToINR(plan.totalAllocated)} planned
                  </p>
                  <p className="text-ink-muted">
                    {formatPaiseToINR(plan.progress?.completedAmountTotal ?? 0)} recorded
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
