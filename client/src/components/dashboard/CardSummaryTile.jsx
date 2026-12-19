import { formatIsoDate, formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { getPaymentStatusMeta, StatusBadge } from '../ui/StatusBadge.jsx';

export function CardSummaryTile({ card }) {
  const statusMeta = getPaymentStatusMeta(card.paymentStatus);

  return (
    <Card padding="sm" className="flex flex-col justify-between gap-3 hover:border-line-strong transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">{card.cardName}</h3>
          <p className="cp-tabular mt-0.5 text-[11px] text-ink-muted">
            Limit {formatPaiseToINR(card.creditLimit)}
          </p>
        </div>
        <StatusBadge tone={statusMeta.tone} label={statusMeta.label} showIcon={false} />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="cp-tabular text-lg font-semibold tracking-tight text-ink">
            {formatPaiseToINR(card.outstandingBalance)}
          </span>
          <span className="cp-tabular text-xs font-semibold text-ink-secondary">
            {formatUtilization(card.utilization)}
          </span>
        </div>
        <ProgressBar
          value={card.utilization}
          height="sm"
          label={`${card.cardName} utilization ${formatUtilization(card.utilization)}`}
          className="mt-2"
        />
      </div>

      <div className="flex items-center justify-between border-t border-line/70 pt-2 text-[11px] text-ink-secondary">
        <span className="cp-tabular">
          Min due: <strong className="font-medium text-ink">{formatPaiseToINR(card.minimumDue)}</strong>
        </span>
        <span>{card.minimumDue > 0 ? formatIsoDate(card.dueDate) : 'No payment due'}</span>
      </div>
    </Card>
  );
}
