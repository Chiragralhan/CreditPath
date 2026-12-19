import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppData } from '../../context/AppContext.jsx';
import { Header } from './Header.jsx';
import { NAV_ITEMS, Sidebar } from './Sidebar.jsx';

export function AppShell({ children }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { dashboard, openDemoReset } = useAppData();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) ?? NAV_ITEMS[0];

  const customerName = dashboard?.customer?.name ?? '';
  const isDemoProfile = dashboard?.isDemoProfile ?? true;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Sidebar
        customerName={customerName}
        isDemoProfile={isDemoProfile}
        onOpenDemoReset={openDemoReset}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-h-screen flex-col lg:pl-[var(--cp-sidebar-width)]">
        <Header
          pageTitle={currentNav.label}
          customerName={customerName}
          isDemoProfile={isDemoProfile}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="border-t border-line/80 bg-surface/60 px-4 py-3.5 text-[11px] text-ink-muted sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>
              CreditPath is a local prototype using synthetic data. It does not initiate real banking transactions.
            </span>
            <span>Projections are estimates, not guaranteed score or loan outcomes.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
