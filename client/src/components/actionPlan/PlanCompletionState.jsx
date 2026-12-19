import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function PlanCompletionState({ plan, currentUtilization }) {
  if (!plan || plan.status !== 'completed') return null;

  const totalRepaid = plan.progress?.completedAmountTotal ?? 0;
  const completedCount = plan.progress?.completedActionCount ?? 0;

  return (
    <Card className="border-status-successBorder bg-status-successBg/35 space-y-4">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-action text-white">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            You&apos;ve completed your repayment plan.
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Every recommended repayment in this plan has been recorded. Bureau scores may update
            only after lenders report your new balances — you can record a newly observed score
            once it appears on your credit report.
          </p>
        </div>
      </div>

      <dl className="grid gap-3 rounded-control border border-status-successBorder/80 bg-surface p-4 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-ink-muted">Total recorded repayments</dt>
          <dd className="cp-tabular mt-0.5 text-lg font-semibold text-action">
            {formatPaiseToINR(totalRepaid)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Utilization (initial → current)</dt>
          <dd className="cp-tabular mt-0.5 text-lg font-semibold text-ink">
            {formatUtilization(plan.initialUtilization, { maxDecimals: 2 })} →{' '}
            <span className="text-forest">
              {currentUtilization !== null
                ? formatUtilization(currentUtilization, { maxDecimals: 2 })
                : '—'}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Completed actions</dt>
          <dd className="cp-tabular mt-0.5 text-lg font-semibold text-ink">
            {completedCount}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2.5">
        <Link to="/">
          <Button variant="primary" size="sm">
            Back to Overview
          </Button>
        </Link>
        <Link to="/planner">
          <Button variant="secondary" size="sm">
            Build another repayment plan
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
        <Link to="/progress">
          <Button variant="ghost" size="sm">
            View My Progress
          </Button>
        </Link>
      </div>
    </Card>
  );
}
