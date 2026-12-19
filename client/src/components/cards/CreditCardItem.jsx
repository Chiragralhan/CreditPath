import { Archive, Pencil } from 'lucide-react';
import {
  formatApr,
  formatDueCountdown,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
} from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { getPaymentStatusMeta, StatusBadge } from '../ui/StatusBadge.jsx';

export function CreditCardItem({ card, onEdit, onArchive }) {
  const statusMeta = getPaymentStatusMeta(card.paymentStatus);
  const hasBalance = card.outstandingBalance > 0;

  return (
    <Card className="flex flex-col justify-between gap-4 hover:border-line-strong transition-colors">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-ink">{card.cardName}</h3>
            <p className="cp-tabular mt-0.5 text-xs text-ink-secondary">
              {formatApr(card.annualInterestRate)} · Due {formatIsoDate(card.dueDate)}
            </p>
          </div>
          <StatusBadge tone={statusMeta.tone} label={statusMeta.label} />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                Outstanding balance
              </p>
              <p className="cp-tabular mt-0.5 text-2xl font-semibold tracking-tight text-ink">
                {formatPaiseToINR(card.outstandingBalance)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                Utilization
              </p>
              <p className="cp-tabular mt-0.5 text-base font-semibold text-ink">
                {formatUtilization(card.utilization)}
              </p>
            </div>
          </div>
          <ProgressBar
            value={card.utilization}
            height="md"
            label={`${card.cardName} utilization ${formatUtilization(card.utilization)}`}
            className="mt-3"
          />
          {card.utilization > 100 && (
            <p className="mt-1.5 text-[11px] font-medium text-status-errorText">
              Balance exceeds credit limit by {formatPaiseToINR(card.outstandingBalance - card.creditLimit)}.
            </p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-control border border-line bg-canvas p-3 text-xs">
          <div>
            <dt className="text-ink-muted">Credit limit</dt>
            <dd className="cp-tabular mt-0.5 font-semibold text-ink">
              {formatPaiseToINR(card.creditLimit)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Available credit</dt>
            <dd className="cp-tabular mt-0.5 font-semibold text-ink">
              {formatPaiseToINR(card.availableCredit)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Minimum due</dt>
            <dd className="cp-tabular mt-0.5 font-semibold text-ink">
              {formatPaiseToINR(card.minimumDue)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Overdue amount</dt>
            <dd
              className={`cp-tabular mt-0.5 font-semibold ${
                card.overdueAmount > 0 ? 'text-status-errorText' : 'text-ink'
              }`}
            >
              {formatPaiseToINR(card.overdueAmount)}
            </dd>
          </div>
        </dl>

        {card.minimumDue > 0 && (
          <p className="text-[11px] text-ink-secondary">
            {formatDueCountdown(card.daysUntilDue)}
            {card.overdueAmount > 0
              ? ' · Overdue amount is already included in minimum due.'
              : ''}
          </p>
        )}
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onEdit(card)}
            className="flex-1"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit card
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={hasBalance}
            onClick={() => onArchive(card)}
            title={
              hasBalance
                ? 'Clear the outstanding balance before archiving this card.'
                : 'Archive this card'
            }
            aria-label={
              hasBalance
                ? `Archive ${card.cardName} unavailable while outstanding balance remains`
                : `Archive ${card.cardName}`
            }
            className="flex-1 border border-line text-ink-secondary hover:text-status-errorText hover:border-status-errorBorder hover:bg-status-errorBg"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            Archive
          </Button>
        </div>
        {hasBalance && (
          <p className="text-[11px] text-ink-muted">
            Clear the {formatPaiseToINR(card.outstandingBalance)} balance before archiving so debt stays tracked.
          </p>
        )}
      </div>
    </Card>
  );
}
