import { ArrowRight, CheckSquare } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ActivePlanSummary } from '../components/actionPlan/ActivePlanSummary.jsx';
import { PlanCompletionState } from '../components/actionPlan/PlanCompletionState.jsx';
import { PlanHistory } from '../components/actionPlan/PlanHistory.jsx';
import { RepaymentActionCard } from '../components/actionPlan/RepaymentActionCard.jsx';
import { RepaymentConfirmationDialog } from '../components/actionPlan/RepaymentConfirmationDialog.jsx';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { completeAction, fetchPlanById, fetchPlans } from '../services/api.js';
import { formatPaiseToINR } from '../utils/formatters.js';

export function ActionPlanPage() {
  const { dashboard, refreshTick, refreshAll, showToast } = useAppData();

  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState(null);

  const [confirmAction, setConfirmAction] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState(null);

  const cardDueDateById = useMemo(() => {
    const map = new Map();
    for (const card of dashboard?.cards ?? []) {
      map.set(card.id, card.dueDate);
    }
    return map;
  }, [dashboard?.cards]);

  const loadPlansAndDetail = useCallback(
    async (preferredPlanId = null, signal) => {
      setLoadingList(true);
      setError(null);
      try {
        const listRes = await fetchPlans(signal);
        const fetchedPlans = listRes.plans ?? [];
        setPlans(fetchedPlans);

        if (fetchedPlans.length === 0) {
          setSelectedPlanId(null);
          setSelectedPlan(null);
          return;
        }

        const stillExists =
          preferredPlanId && fetchedPlans.some((p) => p.id === preferredPlanId);
        const active = fetchedPlans.find((p) => p.status === 'active');
        const nextId = stillExists
          ? preferredPlanId
          : active
            ? active.id
            : fetchedPlans[0].id;

        setSelectedPlanId(nextId);
        setLoadingDetail(true);
        const detail = await fetchPlanById(nextId, signal);
        setSelectedPlan(detail);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Unable to load repayment plans.');
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
          setLoadingDetail(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadPlansAndDetail(selectedPlanId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick, loadPlansAndDetail]);

  async function handleSelectPlan(planId) {
    if (planId === selectedPlanId) return;
    setSelectedPlanId(planId);
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await fetchPlanById(planId);
      setSelectedPlan(detail);
    } catch (err) {
      setError(err.message || 'Unable to load selected plan.');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleConfirmRepayment() {
    if (!confirmAction || completing) return;
    setCompleting(true);
    setCompleteError(null);

    try {
      const result = await completeAction(confirmAction.id);
      setConfirmAction(null);
      showToast({
        type: 'success',
        title: `${result.cardUpdate.cardName} repayment recorded`,
        message: `${formatPaiseToINR(result.action.completedAmount)} deducted from recorded balance.`,
      });
      refreshAll();
      // Refresh authoritative plan detail immediately
      await loadPlansAndDetail(result.plan.id);
    } catch (err) {
      const isConflictOrNetwork =
        err?.code === 'ACTION_ALREADY_COMPLETED' ||
        err?.code === 'ACTION_STALE' ||
        err?.code === 'PLAN_NOT_ACTIVE' ||
        err?.code === 'NETWORK_ERROR';

      if (isConflictOrNetwork) {
        // Refresh authoritative backend state before letting user retry
        refreshAll();
        await loadPlansAndDetail(selectedPlanId);
      }

      if (err?.code === 'ACTION_ALREADY_COMPLETED') {
        setConfirmAction(null);
        showToast({
          type: 'info',
          title: 'Already completed',
          message: 'This repayment was already recorded. No duplicate deduction occurred.',
        });
      } else {
        setCompleteError(err?.message || 'Unable to record this repayment. Plan state refreshed.');
      }
    } finally {
      setCompleting(false);
    }
  }

  const isHistoricalView = selectedPlan && selectedPlan.status !== 'active';

  return (
    <div className="space-y-6">
      <PageHeading
        title="My Action Plan"
        description="Confirm repayments you have completed outside CreditPath to update your recorded balances and track progress."
        action={
          <Link to="/planner">
            <Button variant="secondary" size="sm">
              Repayment Planner
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {loadingList && !selectedPlan && plans.length === 0 && (
        <div className="space-y-4" aria-busy="true" aria-label="Loading action plan">
          <Skeleton className="h-44 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
        </div>
      )}

      {error && (
        <ErrorState
          title="Unable to load repayment plan"
          message={error}
          onRetry={() => loadPlansAndDetail(selectedPlanId)}
          retrying={loadingList || loadingDetail}
        />
      )}

      {!loadingList && !error && plans.length === 0 && (
        <EmptyState
          icon={CheckSquare}
          title="Your next step starts here."
          description="Create a personalized repayment plan based on your available budget and financial priorities."
          action={
            <Link to="/planner">
              <Button>
                Build my repayment plan
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          }
        />
      )}

      {selectedPlan && (
        <div className="space-y-5">
          {selectedPlan.status === 'completed' && (
            <PlanCompletionState
              plan={selectedPlan}
              currentUtilization={dashboard?.summary?.overallUtilization ?? null}
            />
          )}

          <ActivePlanSummary plan={selectedPlan} isHistoricalView={isHistoricalView} />

          <section aria-label="Repayment checklist" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Repayment checklist
              </h2>
              {selectedPlan.progress?.hasStaleActions && (
                <Link
                  to="/planner"
                  className="text-xs font-medium text-action hover:text-forest hover:underline"
                >
                  Rebuild plan in Repayment Planner →
                </Link>
              )}
            </div>

            {loadingDetail ? (
              <div className="space-y-3">
                <Skeleton className="h-24 rounded-card" />
                <Skeleton className="h-24 rounded-card" />
              </div>
            ) : (
              <div className="space-y-3">
                {(selectedPlan.actions ?? []).map((action) => (
                  <RepaymentActionCard
                    key={action.id}
                    action={action}
                    planStatus={selectedPlan.status}
                    dueDate={cardDueDateById.get(action.cardId)}
                    onMarkPaid={(target) => {
                      setCompleteError(null);
                      setConfirmAction(target);
                    }}
                    disabled={completing}
                  />
                ))}
              </div>
            )}
          </section>

          {plans.length > 1 && (
            <PlanHistory
              plans={plans}
              selectedPlanId={selectedPlanId}
              onSelectPlan={handleSelectPlan}
            />
          )}
        </div>
      )}

      <RepaymentConfirmationDialog
        open={Boolean(confirmAction)}
        action={confirmAction}
        loading={completing}
        error={completeError}
        onClose={() => {
          if (!completing) {
            setConfirmAction(null);
            setCompleteError(null);
          }
        }}
        onConfirm={handleConfirmRepayment}
      />
    </div>
  );
}
