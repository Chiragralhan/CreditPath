import {
  Briefcase,
  Car,
  GraduationCap,
  Home,
  Pencil,
  Target,
  Wallet,
} from 'lucide-react';
import {
  formatCompactINR,
  formatGoalTypeLabel,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
} from '../../utils/formatters.js';
import { formatTimeRemaining } from '../../utils/goalsProgressUtils.js';
import { Button } from '../ui/Button.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

const GOAL_ICONS = {
  car_loan: Car,
  home_loan: Home,
  personal_loan: Wallet,
  education_loan: GraduationCap,
  business_loan: Briefcase,
  other: Target,
};

export function BorrowingGoalHero({ goal, onEdit }) {
  if (!goal) return null;

  const { progress } = goal;
  const Icon = GOAL_ICONS[goal.goalType] ?? Target;
  const statusBadge =
    progress.status === 'achieved'
      ? { tone: 'success', label: 'Target reached' }
      : progress.status === 'expired'
        ? { tone: 'warning', label: 'Target date passed' }
        : { tone: 'info', label: 'Personal planning goal' };

  return (
    <section
      aria-label="Active borrowing goal"
      className="rounded-card bg-forest p-5 text-white shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-white/10 text-[#CFE8DA]">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B6DEC9]">
                Active borrowing goal
              </p>
              <StatusBadge
                tone={statusBadge.tone}
                label={statusBadge.label}
                showIcon={false}
                className="border-white/20 bg-white/10 text-white"
              />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
              {formatCompactINR(goal.targetLoanAmount)} {formatGoalTypeLabel(goal.goalType).toLowerCase()}
            </h2>
            <p className="text-xs text-[#DCECE3]">
              Intended application date: {formatIsoDate(goal.targetDate)} ·{' '}
              {formatTimeRemaining(progress.daysUntilTargetDate)}
            </p>
          </div>
        </div>

        <Button
          variant="onDark"
          size="sm"
          onClick={onEdit}
          className="self-start shrink-0"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit goal
        </Button>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-[#B6DEC9]">Target loan amount</dt>
          <dd className="cp-tabular mt-0.5 text-base font-semibold text-white">
            {formatPaiseToINR(goal.targetLoanAmount)}
          </dd>
        </div>
        <div>
          <dt className="text-[#B6DEC9]">Target utilization</dt>
          <dd className="cp-tabular mt-0.5 text-base font-semibold text-white">
            {formatUtilization(goal.targetUtilization)}
          </dd>
        </div>
        <div>
          <dt className="text-[#B6DEC9]">Planned loan tenure</dt>
          <dd className="cp-tabular mt-0.5 text-base font-semibold text-white">
            {goal.loanTenureMonths} month{goal.loanTenureMonths === 1 ? '' : 's'}
          </dd>
        </div>
        <div>
          <dt className="text-[#B6DEC9]">Saved monthly budget</dt>
          <dd className="cp-tabular mt-0.5 text-base font-semibold text-white">
            {formatPaiseToINR(progress.monthlyRepaymentBudget)}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-[11px] text-[#B6DEC9]">
        This is a personal credit-health planning goal, not an approved or submitted loan application.
      </p>
    </section>
  );
}
