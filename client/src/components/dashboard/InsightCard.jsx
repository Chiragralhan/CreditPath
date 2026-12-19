import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn.js';

const SEVERITY_CONFIG = {
  high: {
    container: 'border-status-warningBorder bg-status-warningBg/50',
    iconColor: 'text-status-warningText',
    Icon: AlertTriangle,
  },
  medium: {
    container: 'border-line bg-surface-subtle/60',
    iconColor: 'text-forest',
    Icon: Info,
  },
  info: {
    container: 'border-line bg-surface-subtle/40',
    iconColor: 'text-action',
    Icon: AlertCircle,
  },
};

function getInsightAction(code) {
  switch (code) {
    case 'ELEVATED_OVERALL_UTILIZATION':
    case 'HIGH_INDIVIDUAL_UTILIZATION':
    case 'OVERDUE_OBLIGATIONS':
    case 'INSUFFICIENT_BUDGET':
      return { to: '/planner', label: 'Explore repayment options' };
    case 'NO_ACTIVE_CARDS':
      return { to: '/cards', label: 'Add a card' };
    case 'GOAL_EXPIRED':
      return { to: '/goals', label: 'Review goal' };
    default:
      return null;
  }
}

export function InsightCard({ insight }) {
  const cfg = SEVERITY_CONFIG[insight.severity] ?? SEVERITY_CONFIG.info;
  const Icon = cfg.Icon;
  const action = getInsightAction(insight.code);

  return (
    <div className={cn('flex items-start gap-3 rounded-control border p-3.5', cfg.container)}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', cfg.iconColor)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{insight.title}</p>
        <p className="mt-0.5 text-xs leading-5 text-ink-secondary">{insight.message}</p>
        {action && (
          <Link
            to={action.to}
            className="mt-1.5 inline-block text-xs font-medium text-action hover:text-forest hover:underline"
          >
            {action.label} →
          </Link>
        )}
      </div>
    </div>
  );
}
