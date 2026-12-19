import { AlertTriangle, ArrowRight, CreditCard, Info } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { BudgetBreakdown } from '../components/planner/BudgetBreakdown.jsx';
import { BudgetControl } from '../components/planner/BudgetControl.jsx';
import { FinancialImpactCard } from '../components/planner/FinancialImpactCard.jsx';
import { InsufficientBudgetNotice } from '../components/planner/InsufficientBudgetNotice.jsx';
import { PlanSaveSummary } from '../components/planner/PlanSaveSummary.jsx';
import { RepaymentRecommendationCard } from '../components/planner/RepaymentRecommendationCard.jsx';
import { StrategyComparison } from '../components/planner/StrategyComparison.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { savePlan, simulatePlans } from '../services/api.js';
import {
  formatPaiseToINR,
  formatUtilization,
  paiseToRupeeInput,
} from '../utils/formatters.js';
import {
  buildBudgetShortcuts,
  canSaveSimulatedPlan,
  computeSliderConfig,
  isLatestRequest,
  validateBudgetInput,
} from '../utils/plannerUtils.js';

const DEBOUNCE_MS = 300;

export function RepaymentPlannerPage() {
  const navigate = useNavigate();
  const { dashboard, dashboardLoading, dashboardError, reloadDashboard, refreshAll, showToast } =
    useAppData();

  const [initialized, setInitialized] = useState(false);
  const [rawBudget, setRawBudget] = useState('');
  const [budgetPaise, setBudgetPaise] = useState(null);
  const [budgetError, setBudgetError] = useState(null);

  const [selectedStrategy, setSelectedStrategy] = useState('credit_health_first');
  const [simulation, setSimulation] = useState(null);
  const [simulatedBudgetPaise, setSimulatedBudgetPaise] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationError, setSimulationError] = useState(null);

  const [shortfallAcknowledged, setShortfallAcknowledged] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [replaceDialog, setReplaceDialog] = useState({ open: false, message: null, error: null });

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);
  const debounceTimerRef = useRef(null);

  const savedBudgetPaise = dashboard?.customer?.monthlyRepaymentBudget ?? 0;
  const totalOutstanding = dashboard?.summary?.totalOutstanding ?? 0;
  const totalMinimumDue = dashboard?.summary?.totalMinimumDue ?? 0;
  const totalOverdue = dashboard?.summary?.totalOverdue ?? 0;
  const activeCardCount = dashboard?.summary?.activeCardCount ?? 0;
  const targetUtilization = dashboard?.activeGoal?.targetUtilization ?? 30;
  const pendingActionCount = dashboard?.pendingActionsSummary?.pendingActionCount ?? 0;

  // Initialize budget input once dashboard loads (never clobber user input on later refreshes)
  useEffect(() => {
    if (dashboard && !initialized) {
      const initial = dashboard.customer.monthlyRepaymentBudget;
      setRawBudget(paiseToRupeeInput(initial));
      setBudgetPaise(initial);
      setInitialized(true);
    }
  }, [dashboard, initialized]);

  // Reset shortfall acknowledgement whenever budget changes
  useEffect(() => {
    setShortfallAcknowledged(false);
  }, [budgetPaise, selectedStrategy]);

  const runSimulation = useCallback(async (targetBudgetPaise, evalDate) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;

    setIsSimulating(true);
    setSimulationError(null);
    setSaveError(null);

    try {
      const data = await simulatePlans(
        {
          budget: targetBudgetPaise,
          evaluationDate: evalDate,
        },
        controller.signal
      );

      if (!isLatestRequest(seq, requestSeqRef.current)) {
        return;
      }

      setSimulation(data);
      setSimulatedBudgetPaise(targetBudgetPaise);
    } catch (error) {
      if (error?.name === 'AbortError' || !isLatestRequest(seq, requestSeqRef.current)) {
        return;
      }
      setSimulationError(error.message || 'Unable to simulate repayment plan right now.');
    } finally {
      if (isLatestRequest(seq, requestSeqRef.current)) {
        setIsSimulating(false);
      }
    }
  }, []);

  // Trigger simulation immediately on first load, and debounce subsequent edits
  useEffect(() => {
    if (!initialized || budgetPaise === null || budgetError) {
      return undefined;
    }
    if (activeCardCount === 0 || totalOutstanding === 0) {
      return undefined;
    }

    const evalDate = dashboard?.evaluationDate;
    const isInitialLoad = simulation === null && simulatedBudgetPaise === null;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (isInitialLoad) {
      runSimulation(budgetPaise, evalDate);
      return undefined;
    }

    debounceTimerRef.current = setTimeout(() => {
      runSimulation(budgetPaise, evalDate);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
    // Intentionally omit `simulation` / `simulatedBudgetPaise` so results don't re-trigger effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialized, budgetPaise, budgetError, activeCardCount, totalOutstanding, dashboard?.portfolioVersion, runSimulation]);

  useEffect(() => () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (abortControllerRef.current) abortControllerRef.current.abort();
  }, []);

  function handleBudgetInputChange(nextRaw) {
    setRawBudget(nextRaw);
    const parsed = validateBudgetInput(nextRaw);
    if (!parsed.ok) {
      setBudgetError(parsed.error);
      setBudgetPaise(null);
      return;
    }
    setBudgetError(null);
    setBudgetPaise(parsed.paise);
  }

  function handleSliderOrShortcut(nextPaise) {
    setBudgetError(null);
    setBudgetPaise(nextPaise);
    setRawBudget(paiseToRupeeInput(nextPaise));
  }

  function handleResetBudget() {
    handleSliderOrShortcut(savedBudgetPaise);
  }

  const sliderConfig = useMemo(
    () => computeSliderConfig(savedBudgetPaise, totalOutstanding),
    [savedBudgetPaise, totalOutstanding]
  );

  const shortcuts = useMemo(
    () =>
      buildBudgetShortcuts({
        savedBudgetPaise,
        totalRequiredPaise: totalMinimumDue,
        totalOutstandingPaise: totalOutstanding,
      }),
    [savedBudgetPaise, totalMinimumDue, totalOutstanding]
  );

  const isResultsStale =
    isSimulating || (budgetPaise !== null && simulatedBudgetPaise !== budgetPaise);
  const selectedPlan = simulation?.strategies?.[selectedStrategy] ?? null;

  const saveGate = canSaveSimulatedPlan({
    simulation,
    selectedPlan,
    isSimulating: isResultsStale,
    simulationError,
    isSaving,
    budgetError,
    shortfallAcknowledged,
  });

  async function executeSave({ replaceActivePlan = false } = {}) {
    if (!simulation || budgetPaise === null) return;

    setIsSaving(true);
    setSaveError(null);
    if (replaceActivePlan) {
      setReplaceDialog((prev) => ({ ...prev, error: null }));
    }

    try {
      const saved = await savePlan({
        budget: budgetPaise,
        strategy: selectedStrategy,
        expectedPortfolioVersion: simulation.portfolioVersion,
        replaceActivePlan,
        evaluationDate: simulation.evaluationDate,
      });

      setReplaceDialog({ open: false, message: null, error: null });
      refreshAll();
      showToast({
        type: 'success',
        title: 'Repayment plan saved',
        message: `${saved.actions.length} repayment action(s) are ready to track.`,
      });
      navigate('/action-plan');
    } catch (error) {
      if (error?.code === 'ACTIVE_PLAN_EXISTS' && !replaceActivePlan) {
        setReplaceDialog({
          open: true,
          message:
            error.message ||
            'An active repayment plan still has pending actions. Replacing it will cancel those pending recommendations while preserving completed repayments.',
          error: null,
        });
      } else if (error?.code === 'STALE_PORTFOLIO') {
        const message =
          'Your card details changed since this simulation ran. Refreshing recommendations now — please review before saving.';
        setReplaceDialog({ open: false, message: null, error: null });
        setSaveError(message);
        refreshAll();
        runSimulation(budgetPaise, dashboard?.evaluationDate);
      } else {
        const msg = error?.message || 'Could not save your repayment plan.';
        if (replaceActivePlan) {
          setReplaceDialog((prev) => ({ ...prev, error: msg }));
        } else {
          setSaveError(msg);
        }
      }
    } finally {
      setIsSaving(false);
    }
  }

  // Reconcile displayed recommendation total directly from backend array
  const sumRecommended = useMemo(() => {
    if (!selectedPlan?.recommendations) return 0;
    return selectedPlan.recommendations.reduce(
      (sum, rec) => sum + rec.totalRecommendedRepayment,
      0
    );
  }, [selectedPlan]);

  if (dashboardLoading && !dashboard) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading repayment planner">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-20 rounded-card" />
        <Skeleton className="h-44 rounded-card" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-52 rounded-card" />
          <Skeleton className="h-52 rounded-card" />
          <Skeleton className="h-52 rounded-card" />
        </div>
      </div>
    );
  }

  if (dashboardError && !dashboard) {
    return (
      <ErrorState
        title="Unable to load repayment planner"
        message={dashboardError}
        onRetry={reloadDashboard}
        retrying={dashboardLoading}
      />
    );
  }

  if (!dashboard) return null;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Make every repayment count"
        description="Tell us how much you can repay. CreditPath will help you cover required payments first and allocate the rest according to your financial priorities."
      />

      {/* Existing active plan banner */}
      {pendingActionCount > 0 && (
        <div className="flex flex-col gap-3 rounded-card border border-status-infoBorder bg-status-infoBg px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs leading-5 text-status-infoText">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              You currently have an active plan with{' '}
              <strong className="font-semibold text-ink">
                {pendingActionCount} pending action{pendingActionCount === 1 ? '' : 's'}
              </strong>
              . You can explore simulations freely without affecting your active plan.
            </span>
          </div>
          <Link to="/action-plan" className="shrink-0">
            <Button variant="secondary" size="sm">
              Continue active plan
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      )}

      {/* Compact current financial context */}
      <section
        aria-label="Current financial context"
        className="grid gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <p className="text-[11px] font-medium text-ink-muted">Total outstanding</p>
          <p className="cp-tabular mt-0.5 text-lg font-semibold text-ink">
            {formatPaiseToINR(totalOutstanding)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-ink-muted">Current overall utilization</p>
          <p className="cp-tabular mt-0.5 text-lg font-semibold text-ink">
            {dashboard.summary.overallUtilization !== null
              ? formatUtilization(dashboard.summary.overallUtilization)
              : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-ink-muted">Required payments</p>
          <p className="cp-tabular mt-0.5 text-lg font-semibold text-ink">
            {formatPaiseToINR(totalMinimumDue)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-ink-muted">Overdue obligations</p>
          <p
            className={`cp-tabular mt-0.5 text-lg font-semibold ${
              totalOverdue > 0 ? 'text-status-errorText' : 'text-ink'
            }`}
          >
            {formatPaiseToINR(totalOverdue)}
          </p>
        </div>
      </section>

      {activeCardCount === 0 || totalOutstanding === 0 ? (
        <EmptyState
          icon={CreditCard}
          title={
            activeCardCount === 0
              ? 'No active credit cards to plan for'
              : 'All credit cards are fully paid off'
          }
          description={
            activeCardCount === 0
              ? 'Add your active credit card profiles to compare repayment strategies.'
              : 'Your active cards currently have ₹0 outstanding balance, so no repayment plan is needed.'
          }
          action={
            <Link to="/cards">
              <Button size="sm">Go to My Cards</Button>
            </Link>
          }
        />
      ) : (
        <>
          <BudgetControl
            rawInput={rawBudget}
            onInputChange={handleBudgetInputChange}
            onSliderChange={handleSliderOrShortcut}
            onSelectShortcut={handleSliderOrShortcut}
            onResetBudget={handleResetBudget}
            savedBudgetPaise={savedBudgetPaise}
            currentBudgetPaise={budgetPaise}
            sliderConfig={sliderConfig}
            shortcuts={shortcuts}
            error={budgetError}
            isSimulating={isSimulating}
          />

          {simulationError && (
            <ErrorState
              title="Simulation failed"
              message={simulationError}
              onRetry={() => {
                if (budgetPaise !== null) {
                  runSimulation(budgetPaise, dashboard?.evaluationDate);
                }
              }}
              retrying={isSimulating}
            />
          )}

          {!simulation && isSimulating && (
            <div className="space-y-4">
              <Skeleton className="h-28 rounded-card" />
              <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-52 rounded-card" />
                <Skeleton className="h-52 rounded-card" />
                <Skeleton className="h-52 rounded-card" />
              </div>
            </div>
          )}

          {simulation && selectedPlan && (
            <div className="space-y-6">
              {selectedPlan.insufficientBudget && (
                <InsufficientBudgetNotice plan={selectedPlan} />
              )}

              <BudgetBreakdown plan={selectedPlan} />

              <StrategyComparison
                strategies={simulation.strategies}
                selectedStrategy={selectedStrategy}
                onSelectStrategy={setSelectedStrategy}
                stale={isResultsStale}
              />

              <FinancialImpactCard
                plan={selectedPlan}
                targetUtilization={targetUtilization}
                stale={isResultsStale}
              />

              <section aria-label="Card-wise repayment recommendations" className="space-y-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-ink">
                      Card-wise recommendations
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      {selectedPlan.strategyLabel} · Total allocated{' '}
                      <strong className="cp-tabular font-medium text-ink">
                        {formatPaiseToINR(sumRecommended)}
                      </strong>
                    </p>
                  </div>
                  {isResultsStale && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-status-warningText">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Updating results for new budget…
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedPlan.recommendations.map((rec) => (
                    <RepaymentRecommendationCard
                      key={rec.cardId}
                      recommendation={rec}
                      strategy={selectedStrategy}
                    />
                  ))}
                </div>
              </section>

              <PlanSaveSummary
                plan={selectedPlan}
                canSave={saveGate.allowed}
                saveBlockReason={saveGate.reason}
                shortfallAcknowledged={shortfallAcknowledged}
                onToggleShortfallAck={setShortfallAcknowledged}
                onSave={() => executeSave({ replaceActivePlan: false })}
                isSaving={isSaving}
                saveError={saveError}
              />
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={replaceDialog.open}
        onClose={() => {
          if (!isSaving) {
            setReplaceDialog({ open: false, message: null, error: null });
          }
        }}
        onConfirm={() => executeSave({ replaceActivePlan: true })}
        title="Replace your active repayment plan?"
        description={replaceDialog.message}
        note="Pending recommendations from your previous plan will be cancelled. Completed repayments and historical records are preserved."
        confirmLabel="Replace active plan"
        cancelLabel="Keep existing plan"
        confirmVariant="forest"
        loading={isSaving}
        error={replaceDialog.error}
      />
    </div>
  );
}
