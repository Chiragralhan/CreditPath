import { AlertTriangle, ArrowRight, CheckSquare, CreditCard, SlidersHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatPaiseToINR } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';

export function RecommendedActionCard({
  recommendedNextAction,
  monthlyRepaymentBudget,
  pendingActionsSummary,
  totalOverdue,
  totalMinimumDue,
}) {
  const navigate = useNavigate();
  const code = recommendedNextAction?.code ?? 'SIMULATE_PLAN';
  const budgetFormatted = formatPaiseToINR(monthlyRepaymentBudget);

  let isUrgent = false;
  let eyebrow = 'Recommended next step';
  let title = `Make your ${budgetFormatted} repayment work smarter.`;
  let description =
    'CreditPath helps you cover required payments first, then distribute your remaining budget based on your financial priorities.';
  let ctaLabel = 'Build my repayment plan';
  let targetRoute = '/planner';
  let Icon = SlidersHorizontal;

  if (code === 'ADD_CARD') {
    eyebrow = 'Get started';
    title = 'Add your active credit cards to get started.';
    description =
      'Enter card limits, balances, minimum dues, and APRs (never card numbers or CVVs) to unlock tailored repayment plans.';
    ctaLabel = 'Add a credit card';
    targetRoute = '/cards';
    Icon = CreditCard;
  } else if (code === 'CLEAR_OVERDUE') {
    isUrgent = true;
    eyebrow = 'Priority obligation';
    title = `Prioritize ${formatPaiseToINR(totalOverdue)} in overdue obligations first.`;
    description =
      'Reported overdue amounts are included inside minimum dues and should be addressed before discretionary repayment optimization.';
    ctaLabel = 'Build my repayment plan';
    targetRoute = '/planner';
    Icon = AlertTriangle;
  } else if (code === 'REGENERATE_PLAN') {
    isUrgent = true;
    eyebrow = 'Plan needs refresh';
    title = 'Your card details changed — regenerate your plan.';
    description =
      'Pending recommendations from your previous plan are stale. Run a fresh simulation with your updated balances.';
    ctaLabel = 'Rebuild repayment plan';
    targetRoute = '/planner';
    Icon = AlertTriangle;
  } else if (code === 'COMPLETE_PENDING_ACTIONS' && pendingActionsSummary?.pendingActionCount > 0) {
    eyebrow = 'Active repayment plan';
    title = `Continue your plan (${pendingActionsSummary.pendingActionCount} pending action${pendingActionsSummary.pendingActionCount === 1 ? '' : 's'}).`;
    description = `${formatPaiseToINR(pendingActionsSummary.totalPendingAmount)} remains to be confirmed as completed external repayments.`;
    ctaLabel = 'View my action plan';
    targetRoute = '/action-plan';
    Icon = CheckSquare;
  } else if (code === 'REVIEW_BUDGET_SHORTFALL') {
    isUrgent = true;
    eyebrow = 'Budget shortfall';
    title = `Your ${budgetFormatted} budget is below ${formatPaiseToINR(totalMinimumDue)} in minimum dues.`;
    description =
      'CreditPath will prioritize required obligations first, identify uncovered shortfalls, and advise contacting relevant lenders.';
    ctaLabel = 'Review shortfall plan';
    targetRoute = '/planner';
    Icon = AlertTriangle;
  }

  if (isUrgent) {
    return (
      <section
        aria-label="Recommended next action"
        className="flex flex-col gap-4 rounded-card border border-status-warningBorder bg-status-warningBg p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-white/80 text-status-warningText border border-status-warningBorder">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-status-warningText">
              {eyebrow}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-ink">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#5E441A]">{description}</p>
          </div>
        </div>
        <Button
          variant="forest"
          size="lg"
          onClick={() => navigate(targetRoute)}
          className="shrink-0 self-start sm:self-center"
        >
          {ctaLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </section>
    );
  }

  return (
    <section
      aria-label="Recommended next action"
      className="flex flex-col gap-4 rounded-card bg-forest p-5 text-white shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-3.5 max-w-2xl">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-white/10 text-[#CFE8DA]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B6DEC9]">
            {eyebrow}
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-white">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#DCECE3]">{description}</p>
        </div>
      </div>
      <Button
        variant="onDark"
        size="lg"
        onClick={() => navigate(targetRoute)}
        className="shrink-0 self-start sm:self-center"
      >
        {ctaLabel}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </section>
  );
}
