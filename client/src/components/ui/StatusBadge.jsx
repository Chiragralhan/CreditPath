import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
} from 'lucide-react';
import { cn } from '../../utils/cn.js';

const TONE_MAP = {
  success: {
    classes: 'bg-status-successBg text-status-successText border-status-successBorder',
    Icon: CheckCircle2,
  },
  warning: {
    classes: 'bg-status-warningBg text-status-warningText border-status-warningBorder',
    Icon: AlertTriangle,
  },
  error: {
    classes: 'bg-status-errorBg text-status-errorText border-status-errorBorder',
    Icon: AlertCircle,
  },
  info: {
    classes: 'bg-status-infoBg text-status-infoText border-status-infoBorder',
    Icon: Info,
  },
  due: {
    classes: 'bg-status-warningBg text-status-warningText border-status-warningBorder',
    Icon: Clock,
  },
  neutral: {
    classes: 'bg-surface-subtle text-ink-secondary border-line',
    Icon: null,
  },
};

export function StatusBadge({ tone = 'neutral', label, showIcon = true, className }) {
  const config = TONE_MAP[tone] ?? TONE_MAP.neutral;
  const Icon = config.Icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap',
        config.classes,
        className
      )}
    >
      {showIcon && Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {label}
    </span>
  );
}

export function getPaymentStatusMeta(paymentStatus) {
  switch (paymentStatus) {
    case 'paid_off':
      return { tone: 'success', label: 'Paid off' };
    case 'overdue':
      return { tone: 'error', label: 'Overdue' };
    case 'past_due':
      return { tone: 'error', label: 'Past due' };
    case 'due_soon':
      return { tone: 'due', label: 'Due soon' };
    default:
      return { tone: 'neutral', label: 'No overdue payments' };
  }
}
