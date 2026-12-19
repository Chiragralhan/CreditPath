import { ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatIsoDate, formatPaiseToINR } from '../../utils/formatters.js';
import { formatStrategyLabel } from '../../utils/plannerUtils.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function RepaymentActivityList({ completedActions = [], hasActivePlan = false }) {
  const ordered = [...completedActions].sort((a, b) =>
    (b.completedAt ?? '').localeCompare(a.completedAt ?? '')
  );

  return (
    <Card className="space-y-4">
      <div className="border-b border-line/70 pb-3">
        <h2 className="text-base font-semibold tracking-tight text-ink">
          Recorded repayment activity
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          User-confirmed external repayments (not a bank transaction feed).
        </p>
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No repayments recorded yet"
          description={
            hasActivePlan
              ? 'Head to My Action Plan to confirm payments you have completed outside CreditPath.'
              : 'Build a repayment plan first, then confirm external payments as you complete them.'
          }
          action={
            <Link to={hasActivePlan ? '/action-plan' : '/planner'}>
              <Button variant="secondary" size="sm">
                {hasActivePlan ? 'Open My Action Plan' : 'Build my repayment plan'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          }
          className="border-none bg-canvas py-8"
        />
      ) : (
        <ul className="divide-y divide-line/70">
          {ordered.map((action) => {
            const dateIso = action.completedAt ? action.completedAt.slice(0, 10) : null;
            return (
              <li
                key={action.id}
                className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-action"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium text-ink">
                      Recorded{' '}
                      <span className="cp-tabular font-semibold">
                        {formatPaiseToINR(action.completedAmount)}
                      </span>{' '}
                      repayment towards {action.cardName}.
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {dateIso ? formatIsoDate(dateIso) : 'Recorded'} ·{' '}
                      {formatStrategyLabel(action.strategy)}
                      {action.cardIsArchived ? ' · Card archived' : ''}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  tone="success"
                  label="Completed"
                  showIcon={false}
                  className="self-start sm:self-center"
                />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
