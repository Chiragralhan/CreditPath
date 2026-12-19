import { Menu } from 'lucide-react';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function Header({ pageTitle, customerName, isDemoProfile, onOpenMobileMenu }) {
  return (
    <header className="sticky top-0 z-20 flex h-[60px] items-center justify-between gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg border border-line p-2 text-ink-secondary hover:bg-surface-subtle hover:text-ink lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="truncate text-sm font-semibold text-ink">{pageTitle}</p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {isDemoProfile && (
          <StatusBadge
            tone="info"
            label="Synthetic demo"
            showIcon={false}
            className="hidden sm:inline-flex"
          />
        )}
        <div className="flex items-center gap-2 rounded-full border border-line bg-canvas px-2.5 py-1">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-forest text-[11px] font-semibold text-white"
          >
            {(customerName || 'R').slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden text-xs font-medium text-ink sm:inline">
            {customerName || 'Loading…'}
          </span>
        </div>
      </div>
    </header>
  );
}
