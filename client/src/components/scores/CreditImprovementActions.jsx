import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function CreditImprovementActions({ actions = [], onOpenRecordScore }) {
  if (actions.length === 0) return null;

  return (
    <Card className="space-y-3">
      <div className="border-b border-line/70 pb-3">
        <h2 className="text-sm font-semibold text-ink">Recommended next steps</h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Conditional actions based on your current recorded data.
        </p>
      </div>

      <ul className="space-y-2.5">
        {actions.map((action) => (
          <li
            key={action.id}
            className={cn(
              'flex flex-col gap-2.5 rounded-control border p-3.5 sm:flex-row sm:items-center sm:justify-between',
              action.priority === 'high'
                ? 'border-status-warningBorder bg-status-warningBg/50'
                : 'border-line bg-canvas/70'
            )}
          >
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">{action.title}</p>
              <p className="text-xs leading-5 text-ink-secondary">{action.description}</p>
            </div>

            {action.actionType === 'open_record_score' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenRecordScore}
                className="self-start sm:self-center shrink-0"
              >
                {action.cta}
              </Button>
            ) : (
              <Link to={action.to} className="self-start sm:self-center shrink-0">
                <Button variant={action.priority === 'high' ? 'forest' : 'secondary'} size="sm">
                  {action.cta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
