import { AlertTriangle, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getGoalFeasibilityMeta } from '../../utils/goalsProgressUtils.js';
import { cn } from '../../utils/cn.js';
import { Button } from '../ui/Button.jsx';

const TONE_STYLES = {
  success: {
    container: 'border-status-successBorder bg-status-successBg/60',
    iconColor: 'text-action',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'border-status-warningBorder bg-status-warningBg',
    iconColor: 'text-status-warningText',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-status-infoBorder bg-status-infoBg',
    iconColor: 'text-forest',
    Icon: Info,
  },
};

export function GoalFeasibilityNotice({ goal, onEditGoal }) {
  if (!goal) return null;

  const meta = getGoalFeasibilityMeta(goal.progress);
  const style = TONE_STYLES[meta.tone] ?? TONE_STYLES.info;
  const Icon = style.Icon;
  const showAdjustActions =
    meta.key === 'tight_timeframe' || meta.key === 'expired' || meta.key === 'no_budget';

  return (
    <section
      aria-label="Target date feasibility"
      className={cn(
        'flex flex-col gap-4 rounded-card border p-4 sm:flex-row sm:items-center sm:justify-between',
        style.container
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconColor)} aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-ink">{meta.title}</h3>
          <p className="text-xs leading-5 text-ink-secondary">{meta.description}</p>
          {showAdjustActions && (
            <p className="text-[11px] text-ink-muted">
              Only commit what you can comfortably afford. You can explore alternative budgets in the planner or adjust your target date.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {showAdjustActions && onEditGoal && (
          <Button variant="secondary" size="sm" onClick={onEditGoal}>
            Adjust goal
          </Button>
        )}
        <Link to="/planner">
          <Button variant="forest" size="sm">
            Open Repayment Planner
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </div>
    </section>
  );
}
