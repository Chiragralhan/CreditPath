import { CheckCircle2, Circle } from 'lucide-react';
import { formatIsoDate } from '../../utils/formatters.js';
import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';

export function FinancialMilestones({ milestones = [] }) {
  return (
    <Card className="space-y-3">
      <div className="border-b border-line/70 pb-3">
        <h2 className="text-sm font-semibold text-ink">Milestones</h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Derived solely from persisted actions — never from simulations.
        </p>
      </div>
      <ul className="space-y-2.5">
        {milestones.map((item) => (
          <li
            key={item.id}
            className={cn(
              'flex items-start gap-2.5 rounded-control border p-3',
              item.achieved
                ? 'border-status-successBorder bg-status-successBg/35'
                : 'border-line bg-canvas/60'
            )}
          >
            {item.achieved ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-action" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className={cn('text-xs font-semibold', item.achieved ? 'text-ink' : 'text-ink-secondary')}>
                  {item.title}
                </p>
                {item.achieved && item.date && (
                  <span className="text-[10px] text-action font-medium">
                    {formatIsoDate(item.date)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-4 text-ink-muted">{item.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
