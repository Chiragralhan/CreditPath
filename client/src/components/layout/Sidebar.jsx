import {
  CheckSquare,
  CreditCard,
  LayoutDashboard,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '../../utils/cn.js';
import { BrandMark } from '../ui/BrandMark.jsx';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/cards', label: 'My Cards', icon: CreditCard },
  { to: '/planner', label: 'Repayment Planner', icon: SlidersHorizontal },
  { to: '/action-plan', label: 'My Action Plan', icon: CheckSquare },
  { to: '/goals', label: 'Borrowing Goals', icon: Target },
  { to: '/progress', label: 'My Progress', icon: TrendingUp },
  { to: '/credit-score', label: 'Credit Score', icon: ShieldCheck },
];

export function Sidebar({
  customerName,
  isDemoProfile,
  onOpenDemoReset,
  mobileOpen,
  onCloseMobile,
}) {
  const content = (
    <div className="flex h-full flex-col bg-surface border-r border-line">
      <div className="flex h-[60px] items-center justify-between border-b border-line px-5">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 focus-visible:rounded-md"
        >
          <BrandMark className="h-8 w-8" />
          <div className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-forest">
              CreditPath
            </span>
            <span className="block text-[11px] text-ink-muted">Credit health workspace</span>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-forest text-white shadow-sm'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                  )
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-line p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            onOpenDemoReset();
          }}
          className="flex w-full items-center gap-2.5 rounded-control border border-line bg-surface-subtle/60 px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-subtle hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Demo Reset</span>
        </button>

        <div className="flex items-center gap-2.5 rounded-control px-2 py-1.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-soft text-xs font-semibold text-forest"
          >
            {(customerName || 'R').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-semibold text-ink">
              {customerName || 'Demo Profile'}
            </p>
            <p className="truncate text-[11px] text-ink-muted">
              {isDemoProfile ? 'Synthetic demo data' : 'Local prototype'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sticky sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[var(--cp-sidebar-width)]">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
          <div
            className="absolute inset-0 bg-[#123C32]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 h-full w-[264px] max-w-[85vw] shadow-elevated"
          >
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
