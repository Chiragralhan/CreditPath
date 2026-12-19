import { CalendarCheck2 } from 'lucide-react';
import {
  formatDueCountdown,
  formatIsoDate,
  formatPaiseToINR,
} from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { getPaymentStatusMeta, StatusBadge } from '../ui/StatusBadge.jsx';

export function UpcomingPaymentsList({ obligations = [] }) {
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/70">
        <div>
          <h2 className="text-sm font-semibold text-ink">Upcoming Payments</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">Required minimum dues by due date</p>
        </div>
      </div>

      {obligations.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <CalendarCheck2 className="h-7 w-7 text-action" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">No upcoming minimum dues</p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Active cards currently have no required payments due.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/70">
          {obligations.map((item) => {
            const statusMeta = getPaymentStatusMeta(item.paymentStatus);
            return (
              <li
                key={item.cardId}
                className="flex items-center justify-between gap-3 py-3 first:pt-3.5 last:pb-1"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-ink">{item.cardName}</span>
                    {(item.paymentStatus === 'overdue' ||
                      item.paymentStatus === 'past_due' ||
                      item.paymentStatus === 'due_soon') && (
                      <StatusBadge tone={statusMeta.tone} label={statusMeta.label} />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {formatIsoDate(item.dueDate)} · {formatDueCountdown(item.daysUntilDue)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="cp-tabular text-sm font-semibold text-ink">
                    {formatPaiseToINR(item.minimumDue)}
                  </p>
                  {item.overdueAmount > 0 && (
                    <p className="cp-tabular text-[11px] font-medium text-status-errorText">
                      Incl. {formatPaiseToINR(item.overdueAmount)} overdue
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
