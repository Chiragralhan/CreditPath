import { AlertTriangle, CreditCard, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CardFormModal } from '../components/cards/CardFormModal.jsx';
import { CreditCardItem } from '../components/cards/CreditCardItem.jsx';
import { MetricCard } from '../components/dashboard/MetricCard.jsx';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { archiveCard, createCard, fetchCards, updateCard } from '../services/api.js';
import { formatPaiseToINR, formatUtilization } from '../utils/formatters.js';

export function MyCardsPage() {
  const { dashboard, refreshTick, refreshAll, showToast } = useAppData();

  const [cardsData, setCardsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalState, setModalState] = useState({ open: false, mode: 'create', card: null });
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState(null);

  const hasActivePendingPlan = (dashboard?.pendingActionsSummary?.pendingActionCount ?? 0) > 0;

  const loadCards = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCards(signal);
      setCardsData(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load credit cards.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadCards(controller.signal);
    return () => controller.abort();
  }, [loadCards, refreshTick]);

  const cards = cardsData?.cards ?? [];
  const totalLimit = cards.reduce((sum, c) => sum + c.creditLimit, 0);
  const totalOutstanding = cards.reduce((sum, c) => sum + c.outstandingBalance, 0);
  const availableCredit = Math.max(0, totalLimit - totalOutstanding);
  const overallUtilization = totalLimit > 0 ? (totalOutstanding / totalLimit) * 100 : null;

  async function handleSaveCard(payload) {
    if (modalState.mode === 'edit' && modalState.card) {
      const result = await updateCard(modalState.card.id, payload);
      setModalState({ open: false, mode: 'create', card: null });
      refreshAll();
      const staleNote =
        result.invalidatedPendingActionCount > 0
          ? ` ${result.invalidatedPendingActionCount} pending plan action(s) marked stale.`
          : '';
      showToast({
        type: 'success',
        title: `${result.card.cardName} updated`,
        message: `Balances saved.${staleNote}`,
      });
    } else {
      const result = await createCard(payload);
      setModalState({ open: false, mode: 'create', card: null });
      refreshAll();
      showToast({
        type: 'success',
        title: `${result.card.cardName} added`,
        message: 'Your portfolio utilization and insights have been refreshed.',
      });
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      await archiveCard(archiveTarget.id);
      const archivedName = archiveTarget.cardName;
      setArchiveTarget(null);
      refreshAll();
      showToast({
        type: 'success',
        title: `${archivedName} archived`,
        message: 'Historical repayment records remain preserved.',
      });
    } catch (err) {
      setArchiveError(err.message || 'Could not archive this credit card.');
    } finally {
      setArchiving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="My Cards"
        description="Manage active credit card profiles used to calculate utilization and repayment plans. No card numbers or CVVs are ever collected."
        action={
          <Button
            onClick={() => setModalState({ open: true, mode: 'create', card: null })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add card
          </Button>
        }
      />

      {hasActivePendingPlan && (
        <div className="flex items-start gap-2.5 rounded-card border border-status-warningBorder bg-status-warningBg px-4 py-3 text-xs leading-5 text-status-warningText">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            You have {dashboard.pendingActionsSummary.pendingActionCount} pending repayment action(s) in your active plan. Adding, archiving, or changing a card&apos;s financial details will mark those recommendations as stale.
          </span>
        </div>
      )}

      {loading && !cardsData && (
        <div className="space-y-5" aria-busy="true" aria-label="Loading credit cards">
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-[88px] rounded-card" />
            <Skeleton className="h-[88px] rounded-card" />
            <Skeleton className="h-[88px] rounded-card" />
            <Skeleton className="h-[88px] rounded-card" />
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-[320px] rounded-card" />
            <Skeleton className="h-[320px] rounded-card" />
            <Skeleton className="h-[320px] rounded-card" />
          </div>
        </div>
      )}

      {error && !cardsData && (
        <ErrorState
          title="Unable to load credit cards"
          message={error}
          onRetry={() => loadCards()}
          retrying={loading}
        />
      )}

      {cardsData && (
        <>
          <section
            aria-label="Portfolio summary"
            className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <MetricCard
              label="Active cards"
              value={String(cards.length)}
              helper="Excluded once archived"
            />
            <MetricCard
              label="Total outstanding"
              value={formatPaiseToINR(totalOutstanding)}
              helper={`Available: ${formatPaiseToINR(availableCredit)}`}
            />
            <MetricCard
              label="Total credit limit"
              value={formatPaiseToINR(totalLimit)}
              helper="Combined active limit"
            />
            <MetricCard
              label="Overall utilization"
              value={overallUtilization !== null ? formatUtilization(overallUtilization) : '—'}
              helper="Credit used across all your active cards."
            />
          </section>

          {cards.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No active credit cards yet"
              description="Add a credit card profile with its limit, balance, minimum due, APR, and due date to start planning."
              action={
                <Button
                  onClick={() => setModalState({ open: true, mode: 'create', card: null })}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add your first card
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {cards.map((card) => (
                <CreditCardItem
                  key={card.id}
                  card={card}
                  onEdit={(target) =>
                    setModalState({ open: true, mode: 'edit', card: target })
                  }
                  onArchive={(target) => {
                    setArchiveError(null);
                    setArchiveTarget(target);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      <CardFormModal
        open={modalState.open}
        mode={modalState.mode}
        card={modalState.card}
        hasActivePendingPlan={hasActivePendingPlan}
        onClose={() => setModalState({ open: false, mode: 'create', card: null })}
        onSubmit={handleSaveCard}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => {
          if (!archiving) {
            setArchiveTarget(null);
            setArchiveError(null);
          }
        }}
        onConfirm={handleConfirmArchive}
        title={`Archive ${archiveTarget?.cardName ?? 'card'}?`}
        description="This removes the card from your active portfolio and future repayment simulations. Historical repayment records are preserved."
        note={
          hasActivePendingPlan
            ? 'Archiving this card may fail if it has pending actions in your active plan, and can mark other pending recommendations stale.'
            : undefined
        }
        confirmLabel="Archive card"
        cancelLabel="Cancel"
        confirmVariant="dangerSolid"
        loading={archiving}
        error={archiveError}
      />
    </div>
  );
}
